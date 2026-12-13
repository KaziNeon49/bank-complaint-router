// The trained router, run in the browser. Mirrors src/prepare_data.py (clean), sklearn's TfidfVectorizer
// and LogisticRegression, and src/urgency.py. web/model.json comes from src/export_web.py.

let M = null, INDEX = null, STOP = null;

export async function loadModel(url = "model.json") {
  M = await (await fetch(url)).json();
  INDEX = new Map(M.terms.map((t, i) => [t, i]));
  STOP = new Set(M.stop);
  return M;
}

// same masking as training: CFPB hides amounts as {$1200.00} and dates/names as XXXX
export function clean(text) {
  return text.replace(/\{\$[\d,]+(\.\d+)?\}/g, " amount ").replace(/\$\s?[\d,]+(\.\d+)?/g, " amount ")
    .replace(/X{2,}[/X]*/g, " ").replace(/\s+/g, " ").trim();
}

function features(text) {
  const toks = (clean(text).toLowerCase().match(/[\p{L}\p{N}_]{2,}/gu) || []).filter((t) => !STOP.has(t));
  const counts = new Map();
  const add = (g) => { const i = INDEX.get(g); if (i !== undefined) counts.set(i, (counts.get(i) || 0) + 1); };
  toks.forEach((t, k) => { add(t); if (k + 1 < toks.length) add(t + " " + toks[k + 1]); });
  const x = new Map(); let norm = 0;
  for (const [i, c] of counts) { const v = (1 + Math.log(c)) * M.idf[i]; x.set(i, v); norm += v * v; }
  norm = Math.sqrt(norm) || 1;
  for (const [i, v] of x) x.set(i, v / norm);
  return x;
}

export function route(text) {
  const x = features(text), K = M.classes.length, s = M.scale;
  const z = M.b.slice(); let f = M.fb;
  for (const [i, v] of x) { const w = M.W[i]; for (let k = 0; k < K; k++) z[k] += v * w[k] / s; f += v * M.fw[i] / s; }
  const mx = Math.max(...z), e = z.map((v) => Math.exp(v - mx)), sum = e.reduce((a, b) => a + b, 0);
  const p = e.map((v) => v / sum);
  const order = [...p.keys()].sort((a, b) => p[b] - p[a]);
  const best = order[0];
  // why: words that pushed the complaint towards the chosen team the most
  const why = [...x].map(([i, v]) => ({ term: M.terms[i], w: v * M.W[i][best] / s })).filter((d) => d.w > 0)
    .sort((a, b) => b.w - a.w).slice(0, 6).map((d) => d.term);
  const fraud = 1 / (1 + Math.exp(-f));
  return {
    department: M.classes[best], confidence: p[best],
    ranking: order.map((k) => ({ department: M.classes[k], p: p[k] })),
    fraud, why, known: x.size, ...urgency(text, fraud, M.fraud_threshold),
  };
}

// ---- urgency: transparent rules, same as src/urgency.py
const SIGNALS = [
  ["Money lost or account misused", 2, /\b(stolen|unauthori[sz]ed|hacked|fraud\w*|scam\w*|identity theft|(did ?n[o']?t|never) (make|made|authori[sz]e|recogni[sz]e)|drained|wiped out)\b/i],
  ["Customer locked out of money", 2, /\b(frozen|freeze|locked|blocked|restricted|closed my account|can ?not access|can'?t access|unable to access|hold on my (funds|account))\b/i],
  ["Home, car or wages at risk", 2, /\b(foreclos\w*|evict\w*|repossess\w*|garnish\w*|lien)\b/i],
  ["Legal or regulator threat", 1, /\b(lawsuit|sue|suing|attorney|lawyer|legal action|court|regulator|cfpb)\b/i],
  ["Vulnerable customer or hardship", 1, /\b(elderly|disabled|disability|veteran|deployed|medical|hospital|cancer|widow\w*|senior citizen|hardship|(can'?t|cannot|unable to) (pay|afford) (my )?(rent|bills|mortgage|food)|no money for (food|rent))\b/i],
  ["Repeat contact, still unresolved", 1, /\b((two|three|four|five|six|several|many|multiple|numerous|\d+) times|for months|for weeks|still (not|no|hasn'?t|haven'?t|have not|has not|waiting|shows?)|again and again|third time|fourth time)\b/i],
];
const ANGRY = /\b(horrible|unacceptable|ridiculous|worst|disgusting|outrageous|incompetent|terrible|furious|fed up)\b/gi;

export function mood(text) {
  const caps = (text.replace(/\bX{2,}\b/g, "").match(/\b[A-Z]{4,}\b/g) || []).length;
  const score = (text.match(ANGRY) || []).length + Math.min((text.match(/!/g) || []).length, 5) / 2 + (caps >= 3 ? 1 : 0);
  return score >= 3 ? "Angry" : score >= 1 ? "Frustrated" : "Calm";
}

export function fraudLevel(text, p, th = 0.8) {
  if (p >= th) return "Likely";
  return p >= 0.5 || SIGNALS[0][2].test(text) ? "Check" : "None";
}

export function urgency(text, fraudProb = 0, th = 0.8) {
  const reasons = []; let points = 0;
  if (fraudProb >= th) { reasons.push("Likely fraud (model)"); points += 4; }
  for (const [name, w, rx] of SIGNALS) if (rx.test(text)) { reasons.push(name); points += w; }
  const m = mood(text);
  if (m === "Angry") { reasons.push("Very upset customer"); points += 1; }
  return { level: points >= 4 ? "High" : points >= 2 ? "Medium" : "Low", points, reasons, mood: m, fraud_level: fraudLevel(text, fraudProb, th) };
}
