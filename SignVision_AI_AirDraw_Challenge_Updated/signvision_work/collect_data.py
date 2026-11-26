import cv2
import mediapipe as mp
import csv
import time
import math
from pathlib import Path
from mediapipe.tasks import python
from mediapipe.tasks.python import vision

# ==============================
# SIGNVISION AI - DATA COLLECTOR
# ==============================

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "hand_landmarker.task"
DATA_DIR = BASE_DIR / "data"
CSV_PATH = DATA_DIR / "asl_landmarks.csv"

DATA_DIR.mkdir(exist_ok=True)

# Static ASL letters. J and Z require movement recognition.
LETTERS = list("ABCDEFGHI") + list("KLMNOPQRSTUVWXY")

FEATURE_COLUMNS = [
    f"{axis}{i}" for i in range(21) for axis in ("x", "y", "z")
]
CSV_COLUMNS = ["label"] + FEATURE_COLUMNS

if not MODEL_PATH.exists():
    raise FileNotFoundError(
        f"Missing model: {MODEL_PATH}\n"
        "Place hand_landmarker.task beside collect_data.py."
    )

BaseOptions = python.BaseOptions

options = vision.HandLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=str(MODEL_PATH)),
    running_mode=vision.RunningMode.VIDEO,
    num_hands=1,
    min_hand_detection_confidence=0.5,
    min_hand_presence_confidence=0.5,
    min_tracking_confidence=0.5,
)

landmarker = vision.HandLandmarker.create_from_options(options)


def extract_features(hand):
    """Normalize 21 3D landmarks relative to wrist and palm size."""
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

    return features


# Create CSV with a header if this is the first run.
if not CSV_PATH.exists():
    with CSV_PATH.open("w", newline="", encoding="utf-8") as file:
        csv.writer(file).writerow(CSV_COLUMNS)


def count_samples():
    counts = {letter: 0 for letter in LETTERS}
    with CSV_PATH.open("r", newline="", encoding="utf-8") as file:
        for row in csv.DictReader(file):
            label = row.get("label")
            if label in counts:
                counts[label] += 1
    return counts


def main():
    detector_timestamp = 0
    current_label = None
    recording = False
    last_capture = 0.0
    capture_interval = 0.15
    total = count_samples()

    camera = cv2.VideoCapture(0)
    if not camera.isOpened():
        raise RuntimeError(
            "Could not open webcam. Close other apps using the camera."
        )

    print("SignVision AI data collector started.")
    print("Press a letter key (A-I, K-Y) to select its label.")
    print("Press SPACE to start/stop collecting that label.")
    print("Press C to clear the selected label. Press ESC to exit.")
    print(f"Data will be saved to: {CSV_PATH}")

    try:
        while True:
            ok, frame = camera.read()
            if not ok:
                print("Could not read webcam frame.")
                break

            frame = cv2.flip(frame, 1)
            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

            detector_timestamp = max(
                detector_timestamp + 1, int(time.monotonic() * 1000)
            )
            mp_image = mp.Image(
                image_format=mp.ImageFormat.SRGB,
                data=rgb,
            )
            result = landmarker.detect_for_video(
                mp_image, detector_timestamp
            )

            hand = (
                result.hand_landmarks[0]
                if result.hand_landmarks
                else None
            )

            status = "NO HAND DETECTED"
            color = (0, 0, 255)

            if hand:
                status = "HAND DETECTED"
                color = (0, 255, 0)

                if recording and current_label:
                    now = time.monotonic()
                    if now - last_capture >= capture_interval:
                        features = extract_features(hand)

                        if features is not None:
                            with CSV_PATH.open(
                                "a", newline="", encoding="utf-8"
                            ) as file:
                                csv.writer(file).writerow(
                                    [current_label] + features
                                )

                            total[current_label] += 1
                            last_capture = now

            cv2.putText(
                frame, status, (20, 35),
                cv2.FONT_HERSHEY_SIMPLEX, 0.8, color, 2
            )

            label_text = current_label or "NOT SELECTED"
            cv2.putText(
                frame, f"Label: {label_text}", (20, 70),
                cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 255, 255), 2
            )

            mode = "RECORDING" if recording else "PAUSED"
            cv2.putText(
                frame, f"Mode: {mode}", (20, 105),
                cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2
            )

            count = total.get(current_label, 0) if current_label else 0
            cv2.putText(
                frame, f"Samples for label: {count}", (20, 140),
                cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 255, 255), 2
            )

            cv2.putText(
                frame, "Letter=select | SPACE=record/pause | C=clear | ESC=quit",
                (20, frame.shape[0] - 20),
                cv2.FONT_HERSHEY_SIMPLEX, 0.48, (255, 255, 255), 1
            )

            cv2.imshow("SignVision AI - Data Collector", frame)
            key = cv2.waitKey(1) & 0xFF

            if key == 27:  # ESC
                break
            elif key == ord(" "):
                if current_label:
                    recording = not recording
                    last_capture = 0.0
                else:
                    print("Select a letter before starting collection.")
            elif key in (ord("c"), ord("C")):
                current_label = "C"
                recording = False
                print("Selected C. Make its ASL handshape, "
                        "then press SPACE to record.")
            elif key != 255:
                pressed = chr(key).upper()
                if pressed in LETTERS:
                    current_label = pressed
                    recording = False
                    print(
                        f"Selected {pressed}. Make its ASL handshape, "
                        "then press SPACE to record."
                    )

    finally:
        camera.release()
        cv2.destroyAllWindows()
        landmarker.close()

    print("\nSample totals:")
    for letter in LETTERS:
        print(f"{letter}: {total[letter]}")
    print(f"\nSaved data: {CSV_PATH}")


if __name__ == "__main__":
    main()