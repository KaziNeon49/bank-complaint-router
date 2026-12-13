"""Transparent urgency rules for a complaint.

CFPB data has no "urgency" label, so this is NOT a trained model: it is a short list of
signals a complaints team would escalate on, each with a weight and a reason shown to the agent.
The same rules run in the web demo (web/js/router.js).
"""
import re

SIGNALS = [
    # (name, weight, regex)
    ("Money lost or account misused", 2, r"\b(stolen|unauthori[sz]ed|hacked|fraud\w*|scam\w*|identity theft|(did ?n[o']?t|never) (make|made|authori[sz]e|recogni[sz]e)|drained|wiped out)\b"),
    ("Customer locked out of money", 2, r"\b(frozen|freeze|locked|blocked|restricted|closed my account|can ?not access|can'?t access|unable to access|hold on my (funds|account))\b"),
    ("Home, car or wages at risk", 2, r"\b(foreclos\w*|evict\w*|repossess\w*|garnish\w*|lien)\b"),
    ("Legal or regulator threat", 1, r"\b(lawsuit|sue|suing|attorney|lawyer|legal action|court|regulator|cfpb)\b"),
    ("Vulnerable customer or hardship", 1, r"\b(elderly|disabled|disability|veteran|deployed|medical|hospital|cancer|widow\w*|senior citizen|hardship|(can'?t|cannot|unable to) (pay|afford) (my )?(rent|bills|mortgage|food)|no money for (food|rent))\b"),
    ("Repeat contact, still unresolved", 1, r"\b((two|three|four|five|six|several|many|multiple|numerous|\d+) times|for months|for weeks|still (not|no|hasn'?t|haven'?t|have not|has not|waiting|shows?)|again and again|third time|fourth time)\b"),
]
SIGNALS = [(n, w, re.compile(p, re.I)) for n, w, p in SIGNALS]
ANGRY = re.compile(r"\b(horrible|unacceptable|ridiculous|worst|disgusting|outrageous|incompetent|terrible|furious|fed up)\b", re.I)


def mood(text: str) -> str:
    caps = len(re.findall(r"\b[A-Z]{4,}\b", re.sub(r"\bX{2,}\b", "", text)))
    score = len(ANGRY.findall(text)) + min(text.count("!"), 5) / 2 + (caps >= 3)
    return "Angry" if score >= 3 else "Frustrated" if score >= 1 else "Calm"


def fraud_level(text: str, fraud_prob: float, fraud_threshold: float = 0.8) -> str:
    """Likely = the model is sure; Check = the model leans that way or the customer says money was taken."""
    if fraud_prob >= fraud_threshold:
        return "Likely"
    if fraud_prob >= 0.5 or SIGNALS[0][2].search(text):
        return "Check"
    return "None"


def urgency(text: str, fraud_prob: float = 0.0, fraud_threshold: float = 0.8) -> dict:
    reasons, points = [], 0
    if fraud_prob >= fraud_threshold:
        reasons.append("Likely fraud (model)"); points += 4
    for name, weight, rx in SIGNALS:
        if rx.search(text):
            reasons.append(name); points += weight
    m = mood(text)
    if m == "Angry":
        reasons.append("Very upset customer"); points += 1
    level = "High" if points >= 4 else "Medium" if points >= 2 else "Low"
    return {"level": level, "points": points, "reasons": reasons, "mood": m, "fraud_level": fraud_level(text, fraud_prob, fraud_threshold)}
