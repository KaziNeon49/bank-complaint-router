"""Export the trained router to JSON so the web demo can run it in the browser (no server).

    python src/export_web.py      -> web/model.json, web/samples.json, web/metrics.json

The browser repeats sklearn's steps exactly: clean -> lowercase -> tokens (\\b\\w\\w+\\b) -> drop English stop words
-> unigrams + bigrams -> sublinear tf * idf -> L2 norm -> linear scores -> softmax / sigmoid.
"""
import json
import random
import sys
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import ENGLISH_STOP_WORDS

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from urgency import urgency  # noqa: E402

WEB = ROOT / "web"
SCALE = 1000  # weights stored as integers (x1000) to keep the file small


def main():
    m = joblib.load(ROOT / "models" / "router.joblib")
    vec, dept, fraud = m["vectorizer"], m["department"], m["fraud"]
    terms = vec.get_feature_names_out().tolist()
    W = np.round(dept.coef_.T * SCALE).astype(int)          # terms x classes
    fw = np.round(fraud.coef_[0] * SCALE).astype(int)
    model = {
        "classes": dept.classes_.tolist(), "scale": SCALE,
        "terms": terms, "idf": np.round(vec.idf_, 4).tolist(),
        "W": W.tolist(), "b": np.round(dept.intercept_, 4).tolist(),
        "fw": fw.tolist(), "fb": round(float(fraud.intercept_[0]), 4), "fraud_threshold": m["fraud_threshold"],
        "stop": sorted(ENGLISH_STOP_WORDS),
    }
    WEB.mkdir(exist_ok=True)
    (WEB / "model.json").write_text(json.dumps(model, separators=(",", ":")))

    # a realistic inbox: 60 unseen 2023-24 complaints (public CFPB text), with the Python model's answers for checking the JS port
    df = pd.read_parquet(ROOT / "data" / "processed" / "complaints.parquet")
    test = df[(df.split == "test") & df.text.str.len().between(250, 1400)].sample(60, random_state=7)
    X = vec.transform(test.text)
    p, fp = dept.predict_proba(X), fraud.predict_proba(X)[:, 1]
    samples = [{"id": int(r["Complaint ID"]), "date": r["Date received"], "text": r["text"], "true_department": r["department"],
                "py_department": dept.classes_[p[i].argmax()], "py_confidence": round(float(p[i].max()), 4), "py_fraud": round(float(fp[i]), 4),
                "py_urgency": urgency(r["text"], fp[i], m["fraud_threshold"])["level"]}
               for i, (_, r) in enumerate(test.iterrows())]
    (WEB / "samples.json").write_text(json.dumps(samples, ensure_ascii=False))
    (WEB / "metrics.json").write_text((ROOT / "reports" / "metrics.json").read_text())
    kb = (WEB / "model.json").stat().st_size / 1024
    print(f"model.json {kb:.0f} KB · {len(terms):,} terms · {len(samples)} sample complaints")


if __name__ == "__main__":
    main()
