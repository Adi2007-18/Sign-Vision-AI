
import cv2
import mediapipe as mp
import time

from pathlib import Path
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
from asl_classifier import load_model, predict_hand, get_load_error

print("Loading trained ASL model...")

if not load_model():
    print("Model failed to load:", get_load_error())
    raise SystemExit(1)

print("Model loaded successfully!")
print("Press Q or ESC to quit.")

model_path = Path(__file__).resolve().parent / "hand_landmarker.task"

options = vision.HandLandmarkerOptions(
    base_options=python.BaseOptions(
        model_asset_path=str(model_path)
    ),
    running_mode=vision.RunningMode.VIDEO,
    num_hands=2,
    min_hand_detection_confidence=0.3,
    min_hand_presence_confidence=0.3,
    min_tracking_confidence=0.3,
)

landmarker = vision.HandLandmarker.create_from_options(options)
camera = cv2.VideoCapture(0)

if not camera.isOpened():
    landmarker.close()
    raise SystemExit("Could not open webcam. Close other camera apps.")

timestamp_ms = 0
try:
    while True:
        ok, frame = camera.read()
        if not ok:
            break

        frame = cv2.flip(frame, 1)
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        timestamp_ms = max(timestamp_ms + 1, int(time.monotonic() * 1000))

        result = landmarker.detect_for_video(
            mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb),
            timestamp_ms,
        )

        lines = []
        if result.hand_landmarks:
            for i, hand in enumerate(result.hand_landmarks):
                letter, score = predict_hand(hand)
                confidence = (
                    f" ({score * 100:.1f}%)" if score is not None else ""
                )
                lines.append(f"Hand {i + 1}: {letter or 'No prediction'}{confidence}")

        if not lines:
            lines = ["No hands detected"]

        for i, line in enumerate(lines):
            cv2.putText(
                frame, line, (20, 40 + i * 40),
                cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 0), 2
            )

        cv2.imshow("SignVision AI - Classifier Test", frame)
        key = cv2.waitKey(1) & 0xFF
        if key in (27, ord("q"), ord("Q")):
            break
finally:
    camera.release()
    cv2.destroyAllWindows()
    landmarker.close()
