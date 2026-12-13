import { loadModel, route } from "./router.js";

const $ = (id) => document.getElementById(id);
const esc = (s = "") => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const pct = (x, d = 0) => (x * 100).toFixed(d) + "%";

const DEPTS = {
  "Cards": { icon: '<rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h3"/>', action: "Cards team: check the disputed transactions and the card's status." },
  "Accounts": { icon: '<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18"/>', action: "Accounts team (checking, savings and debit cards): review account activity, holds and fees." },
  "Home Loans": { icon: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-6h4v6"/>', action: "Mortgage servicing: review payments, escrow and the loss-mitigation file." },
  "Consumer Loans": { icon: '<path d="M5 16h14l-1.5-5h-11z"/><circle cx="8" cy="17.5" r="1.6"/><circle cx="16" cy="17.5" r="1.6"/><path d="M7 11l1.5-4h7L17 11"/>', action: "Consumer lending: review the loan account and payment history." },
  "Payments & Transfers": { icon: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>', action: "Payments team: trace the transfer and its current status." },
  "Collections": { icon: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>', action: "Collections: verify the debt and the contact history." },
  "Credit Reporting": { icon: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>', action: "Credit bureau desk: investigate the data reported about the customer." },
};
const SLA = { High: "reply within 4 hours", Medium: "reply within 1 working day", Low: "reply within 3 working days" };
const EXAMPLES = [
  ["Debit card fraud", "Someone used my debit card at a gas station in another state. I never made these charges and now my checking account is overdrawn. I called three times and they still have not refunded me!"],
  ["Foreclosure", "My mortgage servicer lost my loan modification paperwork again and now they are threatening foreclosure on my home. I am a disabled veteran and I have sent the documents multiple times."],
  ["Transfer stuck", "I sent $500 to my sister through the bank's transfer app two weeks ago. It still shows pending, the money left my account and nobody answers the chat."],
  ["Debt collector", "A collection agency keeps calling me at work about a debt I already paid off in 2021. I asked them to send proof and they refuse. They call 5 times a day."],
  ["Wrong credit report", "There is a late payment on my credit report that is not mine. I disputed it with the bureau but they say it was verified. This is lowering my score."],
  ["Account frozen", "The bank froze my savings account without any notice and I cannot access my paycheck. I can't pay rent. This is absolutely unacceptable and ridiculous!!!"],
];

let inbox = [], inboxRouted = [], filter = "All";

// ------------------------------------------------------------ analyzer
function render(r, text) {
  const d = DEPTS[r.department];
  const FL = { Likely: ["fraud-on", "Likely fraud"], Check: ["fraud-check", "Check for fraud"], None: ["", "No sign"] }[r.fraud_level];
  const fraudOn = r.fraud_level === "Likely";
  const words = r.why;
  const hl = esc(text).replace(new RegExp(`\\b(${words.flatMap((w) => w.split(" ")).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") || "$^"})\\b`, "gi"), "<mark>$1</mark>");
  $("result").innerHTML = `
    <div class="route-top">
      <div class="dept-icon"><svg viewBox="0 0 24 24">${d.icon}</svg></div>
      <div><p class="eyebrow">Send to</p><h3>${esc(r.department)}</h3></div>
      <div class="conf"><b>${pct(r.confidence)}</b><span>confidence</span></div>
    </div>
    <div class="bars">${r.ranking.slice(0, 3).map((x, i) => `
      <div class="bar-row ${i ? "" : "top"}"><span>${esc(x.department)}</span><div class="bar"><i style="width:${Math.max(2, x.p * 100)}%"></i></div><em>${pct(x.p)}</em></div>`).join("")}
    </div>
    ${r.confidence < 0.6 ? `<p class="note">Low confidence: send to a person to check, not auto-route.</p>` : ""}
    <div class="badges">
      <div class="badge urg-${r.level.toLowerCase()}"><span>Urgency</span><b>${r.level}</b></div>
      <div class="badge ${FL[0]}"><span>Fraud check</span><b>${FL[1]}</b><small>model ${pct(r.fraud)}</small></div>
      <div class="badge mood-${r.mood.toLowerCase()}"><span>Customer</span><b>${r.mood}</b></div>
    </div>
    ${r.reasons.length ? `<div class="reasons"><p class="label">Why this urgency</p>${r.reasons.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : ""}
    <div class="action">
      <p class="label">Suggested next step</p>
      <p>${fraudOn ? "<b>Copy the Fraud team now.</b> " : r.fraud_level === "Check" ? "<b>Ask the Fraud team to take a look.</b> " : ""}${esc(d.action)} <span class="sla">Target: ${SLA[r.level]}.</span></p>
    </div>
    <details class="why"><summary>Words that decided the team</summary><p>${hl}</p></details>
    ${r.known < 5 ? `<p class="note">Very few known words. Write a full sentence or two for a reliable answer.</p>` : ""}`;
}
function analyze() {
  const t = $("text").value.trim();
  if (t.split(/\s+/).length < 5) { $("text").focus(); $("text").classList.add("shake"); setTimeout(() => $("text").classList.remove("shake"), 500); return; }
  render(route(t), t);
  if (innerWidth < 900) $("result").scrollIntoView({ behavior: "smooth", block: "start" });
}
$("routeBtn").addEventListener("click", analyze);
$("text").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) analyze(); });
$("text").addEventListener("input", () => { $("charCount").textContent = ($("text").value.trim().split(/\s+/).filter(Boolean).length) + " words"; });
$("examples").innerHTML = EXAMPLES.map(([n], i) => `<button type="button" data-i="${i}">${esc(n)}</button>`).join("");
$("examples").addEventListener("click", (e) => {
  const i = e.target.dataset.i; if (i === undefined) return;
  $("text").value = EXAMPLES[i][1]; $("text").dispatchEvent(new Event("input")); analyze();
});

// ------------------------------------------------------------ inbox
const ORDER = { High: 0, Medium: 1, Low: 2 };
function renderInbox() {
  const rows = inboxRouted.filter((r) => filter === "All" || r.department === filter);
  $("inboxRows").innerHTML = rows.map((r) => `
    <tr data-id="${r.id}">
      <td><span class="pill urg-${r.level.toLowerCase()}">${r.level}</span></td>
      <td><b>${esc(r.department)}</b><small>${pct(r.confidence)}</small></td>
      <td>${r.fraud_level === "Likely" ? '<span class="pill fraud-on">Likely</span>' : r.fraud_level === "Check" ? '<span class="pill fraud-check">Check</span>' : '<span class="dim">–</span>'}</td>
      <td class="snippet">${esc(r.text.slice(0, 150))}…</td>
      <td class="hide-sm ${r.department === r.true_department ? "agree" : "differ"}">${esc(r.true_department)}</td>
    </tr>`).join("");
}
async function loadInbox() {
  if (!inbox.length) inbox = await (await fetch("samples.json")).json();
  inboxRouted = inbox.map((s) => ({ ...s, ...route(s.text) })).sort((a, b) => ORDER[a.level] - ORDER[b.level] || b.fraud - a.fraud);
  const n = inboxRouted.length, agree = inboxRouted.filter((r) => r.department === r.true_department).length;
  const count = (lvl) => inboxRouted.filter((r) => r.level === lvl).length;
  $("inboxStats").innerHTML = `
    <div><b>${count("High")}</b><span>high urgency</span></div><div><b>${count("Medium")}</b><span>medium</span></div>
    <div><b>${inboxRouted.filter((r) => r.fraud_level === "Likely").length}</b><span>likely fraud</span></div>
    <div><b>${agree}/${n}</b><span>same team the customer filed under</span></div>`;
  const depts = ["All", ...Object.keys(DEPTS).filter((d) => inboxRouted.some((r) => r.department === d))];
  $("filters").innerHTML = depts.map((d) => `<button type="button" class="${d === filter ? "on" : ""}" data-d="${esc(d)}">${esc(d)} <em>${d === "All" ? n : inboxRouted.filter((r) => r.department === d).length}</em></button>`).join("");
  ["inboxStats", "filters", "tableWrap", "inboxCsv"].forEach((id) => $(id).classList.remove("hidden"));
  $("loadInbox").textContent = "↻ Sort again";
  renderInbox();
}
$("loadInbox").addEventListener("click", loadInbox);
$("filters").addEventListener("click", (e) => {
  const b = e.target.closest("[data-d]"); if (!b) return;
  filter = b.dataset.d; document.querySelectorAll("#filters button").forEach((x) => x.classList.toggle("on", x === b)); renderInbox();
});
$("inboxRows").addEventListener("click", (e) => {
  const tr = e.target.closest("tr"); if (!tr) return;
  const r = inboxRouted.find((x) => String(x.id) === tr.dataset.id);
  $("text").value = r.text; $("text").dispatchEvent(new Event("input")); render(route(r.text), r.text);
  $("try").scrollIntoView({ behavior: "smooth" });
});
$("inboxCsv").addEventListener("click", () => {
  const head = ["urgency", "department", "confidence", "fraud_probability", "reasons", "customer_mood", "filed_under", "complaint"];
  const rows = inboxRouted.map((r) => [r.level, r.department, r.confidence.toFixed(3), r.fraud_level + " (" + r.fraud.toFixed(3) + ")", r.reasons.join("; "), r.mood, r.true_department, r.text]);
  const csv = [head, ...rows].map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv" })); a.download = "sorted_inbox.csv"; a.click();
});

// ------------------------------------------------------------ results
async function renderStats() {
  const m = await (await fetch("metrics.json")).json();
  const a8 = m.auto_route["0.8"];
  $("stats").innerHTML = [
    [pct(m.department_accuracy, 1), "right team, all complaints", `${m.test_complaints.toLocaleString()} unseen complaints, 7 teams`],
    [pct(a8.accuracy, 1), "right team when confident", `${pct(a8.share)} of complaints, auto-routed`],
    [(m.fraud_pr_auc / m.fraud_base_rate).toFixed(1) + "×", "better than chance at finding fraud", `PR-AUC ${m.fraud_pr_auc.toFixed(2)} vs ${m.fraud_base_rate.toFixed(2)}`],
    [m.train_complaints.toLocaleString(), "complaints learned from", "CFPB database, 2015–2022"],
  ].map(([b, s, f]) => `<div class="stat"><b>${b}</b><span>${s}</span><small>${f}</small></div>`).join("");
}

// ------------------------------------------------------------ start
$("routeBtn").disabled = true; $("routeBtn").textContent = "Loading model…";
loadModel().then(() => {
  $("routeBtn").disabled = false; $("routeBtn").textContent = "Route this complaint";
  if (new URLSearchParams(location.search).has("demo")) { $("text").value = EXAMPLES[0][1]; analyze(); loadInbox(); }
});
renderStats();
addEventListener("scroll", () => document.querySelector(".nav").classList.toggle("scrolled", scrollY > 8));
