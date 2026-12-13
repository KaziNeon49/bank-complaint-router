# Bank Complaint Router 🏦📨

Reads a bank customer's written complaint and decides, in a fraction of a second:

1. **Which team handles it.** One of 7 departments: Cards, Accounts, Home Loans, Consumer Loans, Payments & Transfers, Collections, Credit Reporting.
2. **Is it possible fraud?** If so, copy the fraud team.
3. **How urgent is it?** High / Medium / Low, with the reasons (money lost, customer locked out of funds, foreclosure, legal threat, vulnerable customer or hardship, repeat contact, anger).

**Live demo:** https://bank-complaint-router.netlify.app. The model runs entirely in the browser, so nothing you type is sent anywhere.

**Tools:** Python · pandas · scikit-learn (TF-IDF + logistic regression) · matplotlib/seaborn · plain JavaScript for the web demo

![Auto-routing trade-off](images/03_auto_routing.png)

## Results

Trained on **95,320** complaints from 2015–2022. Tested on **26,250 complaints from 2023–2024** that the model never saw, which is the same situation a bank faces when it deploys a model.

| | Result |
|---|---|
| Right department, all complaints | **80.8%** (macro-F1 0.81, 7 classes, random = 14%) |
| Right department when the model is confident (≥ 0.8) | **91.4%**, on 67% of complaints |
| Right department at confidence ≥ 0.9 | **94.1%**, on 53% of complaints |
| Fraud flag, PR-AUC | **0.52** vs 0.12 for random (4.3× better) |

- **What this means for a bank:** two-thirds of complaints can be routed automatically with about 91% accuracy. People then only read the uncertain third.
- **Mistakes happen between neighbouring teams.** About 1 in 4 transfer complaints are routed to Accounts, because Zelle and wire problems are usually about money leaving a checking account. About 15% of Collections complaints go to Credit Reporting, because a debt on a credit report is often both. See `images/02_confusion.png`.
- **The model learned real banking language.** The top words are things like *escrow, foreclosure, loan modification* (Home Loans), *Experian, Equifax, inquiries* (Credit Reporting) and *Zelle, wire, Venmo* (Payments). See `images/04_top_words.png`.

Per-department scores are in [`reports/department_report.txt`](reports/department_report.txt) and all numbers are in [`reports/metrics.json`](reports/metrics.json).

## How it works

| Step | What happens |
|---|---|
| Clean | CFPB hides private data as `XXXX` and `{$1200.00}`. These are removed or normalised so the model doesn't learn them. |
| Features | TF-IDF on words and word pairs, 20,000 terms, English stop words removed. A 100,000-term version scored only 0.4 points higher and is too big for a browser. |
| Department | Logistic regression (7 classes) with a confidence score. Below 0.6, the demo says *send to a person*. |
| Fraud | A second logistic regression. Label: the CFPB issue mentions fraud, scams, identity theft or unauthorised activity. Shows **Likely** at ≥ 0.8. Shows **Check** at ≥ 0.5, or when the customer says money was taken ("I never made these charges", "stolen"). |
| Urgency | **Rules, not a model**, because CFPB has no urgency label. Each signal adds points and is shown as a reason. See [`src/urgency.py`](src/urgency.py). |

The browser demo (`web/js/router.js`) repeats the same steps from a JSON export of the model. I checked it against Python on 60 complaints: the department and urgency match on all 60, and the probabilities differ by at most 0.0002.

## Honest limits

- **US data, English only.** Bangladeshi banks use different products and write in Bangla and Banglish, so the same method would need local complaints to retrain.
- **The labels are the customer's own choice** of product on the CFPB form, so some "mistakes" are really mislabelled complaints.
- **The fraud flag finds about half of fraud complaints** at the strict threshold (precision 53%, recall 50%). It is a triage aid, not a fraud decision.
- **Urgency rules are a starting point.** A real bank would tune them with its complaints team.

## Data

[CFPB Consumer Complaint Database](https://www.consumerfinance.gov/data-research/consumer-complaints/), published by the US Consumer Financial Protection Bureau (public domain, CC0). I used the Hugging Face mirror [`BEE-spoke-data/consumer-finance-complaints`](https://huggingface.co/datasets/BEE-spoke-data/consumer-finance-complaints) (`has-text` config, first shard: 563,191 complaints with the customer's narrative). Each department is capped at 15,000 training complaints so Credit Reporting (65% of the raw data) doesn't swamp the others.

## Run it

```bash
pip install -r requirements.txt
# 1. download one shard (~300 MB) into data/raw/part0.parquet
mkdir -p data/raw && curl -L -o data/raw/part0.parquet https://huggingface.co/datasets/BEE-spoke-data/consumer-finance-complaints/resolve/main/has-text/train-00000-of-00003.parquet
python src/prepare_data.py          # -> data/processed/complaints.parquet
jupyter nbconvert --to notebook --execute --inplace notebooks/complaint_router.ipynb   # trains, evaluates, saves models/router.joblib
python src/export_web.py            # -> web/model.json, web/samples.json
python -m http.server 8000 --directory web
```

## Project structure

```
src/prepare_data.py     clean text, map CFPB products to departments, time split
src/urgency.py          transparent urgency + fraud-level rules
src/export_web.py       export the model to JSON for the browser
notebooks/              training and evaluation, with all charts
models/router.joblib    vectorizer + department model + fraud model
web/                    the demo website (HTML, CSS, JS; no server needed)
```

---
Built by **Kazi Rashadul Haque** · [Portfolio](https://kazi-rashadul-haque.netlify.app) · Built with Claude Code as my coding assistant.
