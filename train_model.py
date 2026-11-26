"""
SignVision AI - Train a static ASL landmark classifier.

Expected CSV:
  data/asl_landmarks.csv
Columns:
  label, x0, y0, z0, ... x20, y20, z20

Run from the project folder:
  python train_model.py

This script validates the dataset, performs a stratified hold-out evaluation,
prints per-letter metrics, and saves the trained model under models/.
Note: random row splitting can overestimate real-world accuracy when adjacent
webcam frames are very similar. Test again with new webcam samples.
"""

from pathlib import Path
import sys
import json
import numpy as np
import pandas as pd
import joblib

from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix

BASE_DIR = Path(__file__).resolve().parent
DATA_PATH = BASE_DIR / "data" / "asl_landmarks.csv"
MODEL_DIR = BASE_DIR / "models"
MODEL_PATH = MODEL_DIR / "asl_static_model.joblib"
LABELS_PATH = MODEL_DIR / "asl_labels.json"

FEATURE_COLUMNS = [
    f"{axis}{i}"
    for i in range(21)
    for axis in ("x", "y", "z")
]


def main():
    if not DATA_PATH.exists():
        print(f"ERROR: Dataset not found:\n  {DATA_PATH}")
        print("Put asl_landmarks.csv inside the project's data folder.")
        return 1

    try:
        df = pd.read_csv(DATA_PATH)
    except Exception as exc:
        print(f"ERROR: Could not read CSV: {exc}")
        return 1

    required = ["label"] + FEATURE_COLUMNS
    missing = [column for column in required if column not in df.columns]
    if missing:
        print("ERROR: CSV is missing required columns:")
        print(", ".join(missing))
        print("Expected one label column and 63 landmark feature columns.")
        return 1

    df = df[required].copy()
    df["label"] = df["label"].astype(str).str.strip().str.upper()
    df[FEATURE_COLUMNS] = df[FEATURE_COLUMNS].apply(
        pd.to_numeric, errors="coerce"
    )
    before = len(df)
    df = df.replace([np.inf, -np.inf], np.nan)
    df = df.dropna(subset=required)
    dropped = before - len(df)

    # The static alphabet excludes movement-based J and Z.
    expected_labels = list("ABCDEFGHI") + list("KLMNOPQRSTUVWXY")
    df = df[df["label"].isin(expected_labels)]

    counts = df["label"].value_counts().reindex(expected_labels, fill_value=0)
    print("\n=== SIGNVISION AI DATASET CHECK ===")
    print(f"CSV: {DATA_PATH}")
    print(f"Valid rows: {len(df):,}")
    print(f"Rows removed for invalid/missing values: {dropped:,}")
    print("\nSamples per label:")
    for label, count in counts.items():
        print(f"  {label}: {count}")

    absent = counts[counts == 0].index.tolist()
    too_small = counts[counts < 2].index.tolist()
    if absent:
        print("\nERROR: Missing labels: " + ", ".join(absent))
        return 1
    if too_small:
        print("\nERROR: At least two samples per label are required.")
        return 1

    X = df[FEATURE_COLUMNS].to_numpy(dtype=np.float32)
    y = df["label"].to_numpy()

    X_train, X_test, y_train, y_test = train_test_split(
        X, y,
        test_size=0.20,
        random_state=42,
        stratify=y,
    )

    print("\nTraining Random Forest classifier...")
    model = RandomForestClassifier(
        n_estimators=400,
        min_samples_leaf=2,
        class_weight="balanced_subsample",
        random_state=42,
        n_jobs=-1,
    )
    model.fit(X_train, y_train)
    predictions = model.predict(X_test)

    accuracy = accuracy_score(y_test, predictions)
    print("\n=== HOLD-OUT EVALUATION ===")
    print(f"Overall accuracy: {accuracy * 100:.2f}%")
    print("\nPer-letter precision / recall / F1:")
    print(classification_report(
        y_test, predictions,
        labels=expected_labels,
        zero_division=0,
        digits=3,
    ))

    cm = confusion_matrix(y_test, predictions, labels=expected_labels)
    print("Confusion matrix (rows=true labels, columns=predicted labels):")
    print("Labels order: " + " ".join(expected_labels))
    for label, row in zip(expected_labels, cm):
        print(f"{label}: " + " ".join(str(int(v)) for v in row))

    MODEL_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, MODEL_PATH)
    with LABELS_PATH.open("w", encoding="utf-8") as file:
        json.dump(
            {
                "labels": expected_labels,
                "feature_columns": FEATURE_COLUMNS,
                "model_type": "RandomForestClassifier",
                "dataset_rows": int(len(df)),
                "holdout_accuracy": float(accuracy),
                "note": (
                    "Random stratified row split; accuracy may be optimistic "
                    "if nearby frames from the same recording appear in both sets."
                ),
            },
            file,
            indent=2,
        )

    print("\n=== SAVED ===")
    print(f"Model:  {MODEL_PATH}")
    print(f"Labels: {LABELS_PATH}")
    print("\nNext: test the model on new webcam examples before integrating it.")
    print("J and Z are not included because they require movement recognition.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
