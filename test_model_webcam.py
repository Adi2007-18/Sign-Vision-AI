"""
SignVision AI - Independent webcam test for the trained static ASL model.

Run from the project folder:
    python test_model_webcam.py

Press ESC or Q to quit.
Press A-I or K-Y to display the selected test label for your own notes.
The model prediction is shown continuously. Compare it with the real handshape.
"""

from pathlib import Path
import json
import math
import time

import cv2
import mediapipe as mp
import joblib
import numpy as np
from mediapipe.tasks import python
from mediapipe.tasks.python import vision

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "models" / "asl_static_model.joblib"
LABELS_PATH = BASE_DIR / "models" / "asl_labels.json"
LANDMARKER_PATH = BASE_DIR / "hand_landmarker.task"

BaseOptions = python.BaseOptions
LETTERS = list("ABCDEFGHI") + list("KLMNOPQRSTUVWXY")


def extract_features(hand):
    wrist = hand[0]
    palm_size = math.sqrt(
        (hand[9].x - wrist.x) ** 2
        + (hand[9].y - wrist.y) ** 2
        + (hand[9].z - wrist.z) ** 2
    )
    if palm_size < 1e-6:
        return None

    features = []
    for point in hand:
        features.extend([
            (point.x - wrist.x) / palm_size,
            (point.y - wrist.y) / palm_size,
            (point.z - wrist.z) / palm_size,
        ])
    return np.asarray(features, dtype=np.float32).reshape(1, -1)


def main():
    for path in (MODEL_PATH, LABELS_PATH, LANDMARKER_PATH):
        if not path.exists():
            raise FileNotFoundError(f"Required file not found: {path}")

    model = joblib.load(MODEL_PATH)
    with LABELS_PATH.open("r", encoding="utf-8") as file:
        metadata = json.load(file)

    print("Loaded trained model.")
    print("Labels:", ", ".join(metadata.get("labels", LETTERS)))
    print("Make a static ASL handshape. Press ESC or Q to quit.")
    print("Test with poses/recordings different from the training samples.")

    options = vision.HandLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=str(LANDMARKER_PATH)),
        running_mode=vision.RunningMode.VIDEO,
        num_hands=1,
        min_hand_detection_confidence=0.5,
        min_hand_presence_confidence=0.5,
        min_tracking_confidence=0.5,
    )
    landmarker = vision.HandLandmarker.create_from_options(options)

    camera = cv2.VideoCapture(0)
    if not camera.isOpened():
        landmarker.close()
        raise RuntimeError("Could not open webcam. Close other camera apps.")

    timestamp_ms = 0
    prediction_text = "NO HAND"
    confidence_text = ""
    selected_label = None
    last_prediction = None
    last_confidence = 0.0

    try:
        while True:
            ok, frame = camera.read()
            if not ok:
                break

            frame = cv2.flip(frame, 1)
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            timestamp_ms = max(timestamp_ms + 1, int(time.monotonic() * 1000))

            mp_image = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
            result = landmarker.detect_for_video(mp_image, timestamp_ms)

            if result.hand_landmarks:
                features = extract_features(result.hand_landmarks[0])
                if features is not None:
                    prediction = str(model.predict(features)[0])
                    last_prediction = prediction
                    prediction_text = f"PREDICTION: {prediction}"

                    if hasattr(model, "predict_proba"):
                        probabilities = model.predict_proba(features)[0]
                        last_confidence = float(np.max(probabilities))
                        confidence_text = (
                            f"Model score: {last_confidence * 100:.1f}% "
                            "(not a guarantee of correctness)"
                        )
                    else:
                        confidence_text = ""
            else:
                prediction_text = "NO HAND DETECTED"
                confidence_text = ""
                last_prediction = None

            cv2.putText(frame, prediction_text, (20, 40),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.9, (0, 255, 0), 2)
            if confidence_text:
                cv2.putText(frame, confidence_text, (20, 75),
                            cv2.FONT_HERSHEY_SIMPLEX, 0.55, (255, 255, 255), 1)

            label_note = selected_label or "not selected"
            cv2.putText(frame, f"Your test label: {label_note}", (20, 110),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 255, 0), 2)
            cv2.putText(frame, "Press A-I or K-Y to mark test letter | ESC/Q quit",
                        (20, frame.shape[0] - 20),
                        cv2.FONT_HERSHEY_SIMPLEX, 0.48, (255, 255, 255), 1)

            cv2.imshow("SignVision AI - Trained Model Test", frame)
            key = cv2.waitKey(1) & 0xFF

            if key in (27, ord("q"), ord("Q")):
                break
            elif key != 255:
                pressed = chr(key).upper()
                if pressed in LETTERS:
                    selected_label = pressed
                    if last_prediction is not None:
                        result_line = (
                            f"Test label: {selected_label} | "
                            f"Prediction: {last_prediction} | "
                            f"Match: {selected_label == last_prediction}"
                        )
                        print(result_line)

    finally:
        camera.release()
        cv2.destroyAllWindows()
        landmarker.close()


if __name__ == "__main__":
    main()
