"""Small, optional SignVision AI static ASL classifier.

This module is intentionally separate from detector.py so the existing
working detector can remain untouched while the classifier is tested.

Expected project layout:
    models/asl_static_model.joblib
    models/asl_labels.json
    hand_landmarker.task

Usage:
    from asl_classifier import predict_hand
    letter, score = predict_hand(hand_landmarks)

`hand_landmarks` is one hand's 21 MediaPipe landmark objects. The return
value is (predicted_label, model_score); score is None if predict_proba is
not available. Returns (None, None) if the model is unavailable or the
landmarks cannot be processed.
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from threading import Lock
from typing import Any

import joblib
import numpy as np

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "models" / "asl_static_model.joblib"
LABELS_PATH = BASE_DIR / "models" / "asl_labels.json"

_model: Any = None
_labels: list[str] = []
_load_attempted = False
_load_error: str | None = None
_load_lock = Lock()


def load_model() -> bool:
    """Load the model once. Returns False rather than crashing the app."""
    global _model, _labels, _load_attempted, _load_error
    if _load_attempted:
        return _model is not None

    with _load_lock:
        if _load_attempted:
            return _model is not None
        _load_attempted = True
        try:
            if not MODEL_PATH.is_file():
                raise FileNotFoundError(f"Missing model file: {MODEL_PATH}")
            if not LABELS_PATH.is_file():
                raise FileNotFoundError(f"Missing labels file: {LABELS_PATH}")

            model = joblib.load(MODEL_PATH)
            with LABELS_PATH.open("r", encoding="utf-8") as file:
                metadata = json.load(file)
            labels = metadata.get("labels", [])
            if not isinstance(labels, list):
                raise ValueError("asl_labels.json must contain a 'labels' list")

            _model = model
            _labels = [str(label) for label in labels]
            _load_error = None
        except Exception as exc:  # optional feature must not break base detector
            _model = None
            _labels = []
            _load_error = f"{type(exc).__name__}: {exc}"

    return _model is not None


def get_load_error() -> str | None:
    """Return the most recent model-load error, if any."""
    if not _load_attempted:
        load_model()
    return _load_error


def get_labels() -> list[str]:
    """Return a copy of the model's label list."""
    if not _load_attempted:
        load_model()
    return list(_labels)


def extract_features(hand_landmarks: list[Any]) -> np.ndarray | None:
    """Extract 63 normalized xyz features exactly as the webcam tester does."""
    if hand_landmarks is None or len(hand_landmarks) != 21:
        return None

    wrist = hand_landmarks[0]
    palm_point = hand_landmarks[9]
    palm_size = math.sqrt(
        (palm_point.x - wrist.x) ** 2
        + (palm_point.y - wrist.y) ** 2
        + (palm_point.z - wrist.z) ** 2
    )
    if palm_size < 1e-6:
        return None

    features: list[float] = []
    for point in hand_landmarks:
        features.extend((
            (point.x - wrist.x) / palm_size,
            (point.y - wrist.y) / palm_size,
            (point.z - wrist.z) / palm_size,
        ))
    return np.asarray(features, dtype=np.float32).reshape(1, -1)


def predict_hand(hand_landmarks: list[Any]) -> tuple[str | None, float | None]:
    """Predict one hand independently; safe to call for either/both hands.

    Returns (letter, score). If the model is missing or prediction fails,
    returns (None, None), allowing the original geometric detector to run.
    """
    if not load_model():
        return None, None

    features = extract_features(hand_landmarks)
    if features is None:
        return None, None

    try:
        prediction = str(_model.predict(features)[0])
        score: float | None = None
        if hasattr(_model, "predict_proba"):
            probabilities = _model.predict_proba(features)[0]
            score = float(np.max(probabilities))
        return prediction, score
    except Exception:
        # Keep this optional module from breaking the original detector.
        return None, None
