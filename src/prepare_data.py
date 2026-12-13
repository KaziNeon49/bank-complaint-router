"""Build the training table from the CFPB consumer complaints (CC0).

Input : data/raw/part0.parquet  (Hugging Face: BEE-spoke-data/consumer-finance-complaints, has-text, shard 0)
Output: data/processed/complaints.parquet  with text, department, fraud flag, year

    python src/prepare_data.py
"""
import re
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / "data" / "raw" / "part0.parquet"
OUT = ROOT / "data" / "processed" / "complaints.parquet"

# CFPB product -> the bank team that would handle it
DEPARTMENT = {
    "Credit card or prepaid card": "Cards",
    "Credit card": "Cards",
    "Prepaid card": "Cards",
    "Checking or savings account": "Accounts",
    "Bank account or service": "Accounts",
    "Mortgage": "Home Loans",
    "Vehicle loan or lease": "Consumer Loans",
    "Payday loan, title loan, or personal loan": "Consumer Loans",
    "Payday loan, title loan, personal loan, or advance loan": "Consumer Loans",
    "Payday loan": "Consumer Loans",
    "Consumer Loan": "Consumer Loans",
    "Student loan": "Consumer Loans",
    "Money transfer, virtual currency, or money service": "Payments & Transfers",
    "Money transfers": "Payments & Transfers",
    "Debt collection": "Collections",
    "Credit reporting, credit repair services, or other personal consumer reports": "Credit Reporting",
    "Credit reporting or other personal consumer reports": "Credit Reporting",
    "Credit reporting": "Credit Reporting",
}

# CFPB issue / sub-issue wording that means fraud, scams or unauthorised activity
FRAUD = re.compile(r"fraud|scam|unauthori[sz]ed|identity theft|stolen|didn't authorize|did not authorize|not authorized", re.I)

PER_DEPT = 15_000   # cap per department so Credit Reporting (65% of rows) doesn't swamp the rest
SEED = 42


def clean(text: str) -> str:
    """CFPB masks private data as XX/XX/XXXX and {$1200.00}; normalise those so the model doesn't learn noise."""
    t = re.sub(r"\{\$[\d,]+(\.\d+)?\}", " amount ", text)
    t = re.sub(r"X{2,}[/X]*", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def main():
    cols = ["Date received", "Product", "Issue", "Sub-issue", "Consumer complaint narrative", "Tags", "Complaint ID"]
    df = pd.read_parquet(RAW, columns=cols)
    df["department"] = df["Product"].map(DEPARTMENT)
    df = df.dropna(subset=["department"])
    df["text"] = df["Consumer complaint narrative"].astype(str).map(clean)
    df = df[df["text"].str.len().between(80, 6000)]
    df["fraud"] = (df["Issue"].fillna("") + " | " + df["Sub-issue"].fillna("")).str.contains(FRAUD).astype(int)
    df["year"] = df["Date received"].str[:4].astype(int)
    df = df.drop_duplicates("text")

    # time split: learn from 2015-2022, test on 2023-2024 complaints the model has never seen
    df["split"] = (df["year"] >= 2023).map({True: "test", False: "train"})
    parts = []
    for (split, dept), g in df.groupby(["split", "department"]):
        cap = PER_DEPT if split == "train" else PER_DEPT // 4
        parts.append(g.sample(min(len(g), cap), random_state=SEED))
    out = pd.concat(parts).sample(frac=1, random_state=SEED)

    keep = ["Complaint ID", "Date received", "year", "split", "department", "Product", "Issue", "Sub-issue", "Tags", "fraud", "text"]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    out[keep].to_parquet(OUT, index=False)
    print(f"{len(out):,} complaints -> {OUT}")
    print(out.groupby(["split", "department"]).size().unstack(0).to_string())
    print("fraud share:", out.groupby("split")["fraud"].mean().round(3).to_dict())


if __name__ == "__main__":
    main()
