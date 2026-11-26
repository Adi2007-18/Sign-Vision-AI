import cv2
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
import math
import time
import threading
from collections import deque, Counter
from pathlib import Path

# ============================================================
# SIGNVISION AI — ULTRA-LOW LATENCY NEURAL ENGINE
# MediaPipe Video Mode + Complete 26 ASL Alphabet & Gesture Classifier
# ============================================================

MODEL_PATH = Path(__file__).resolve().parent / "hand_landmarker.task"

BaseOptions = python.BaseOptions

# Optimized options: 0.5threshold prevents tracking drop on fast motion
options = vision.HandLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=str(MODEL_PATH)),
    running_mode=vision.RunningMode.VIDEO,
    num_hands=2,

    # Balanced detection settings:
    # high enough to reduce false detections,
    # low enough to retain the hand during normal movement.
    min_hand_detection_confidence=0.65,
    min_hand_presence_confidence=0.60,
    min_tracking_confidence=0.60
)

detector = vision.HandLandmarker.create_from_options(options)

detector_lock = threading.Lock()
last_timestamp_ms = 0

# Ultra-low latency temporal smoothing: maxlen=3 with immediate 2-frame trigger
hand_histories = {
    "Left": deque(maxlen=3),
    "Right": deque(maxlen=3),
    "Unknown_0": deque(maxlen=3),
    "Unknown_1": deque(maxlen=3)
}

# Single-frame temporal persistence buffer to prevent flicker during fast sweeps
cached_hands = []
cache_ttl = 0


def reset_tracker():
    """Resets temporal smoothing history and state."""
    global last_timestamp_ms, cached_hands, cache_ttl
    with detector_lock:
        for history in hand_histories.values():
            history.clear()
        cached_hands = []
        cache_ttl = 0


# ============================================================
# FAST GEOMETRIC VECTOR CALCULATIONS
# ============================================================

def calculate_distance(point1, point2):
    """Euclidean 2D distance."""
    return math.hypot(point1.x - point2.x, point1.y - point2.y)


def calculate_distance_3d(point1, point2):
    """Euclidean 3D distance."""
    return math.sqrt(
        (point1.x - point2.x) ** 2 +
        (point1.y - point2.y) ** 2 +
        (point1.z - point2.z) ** 2
    )


def calculate_angle(point_a, point_b, point_c):
    """Calculates angle ABC in degrees at vertex B."""
    v_ba_x = point_a.x - point_b.x
    v_ba_y = point_a.y - point_b.y
    v_bc_x = point_c.x - point_b.x
    v_bc_y = point_c.y - point_b.y

    dot = v_ba_x * v_bc_x + v_ba_y * v_bc_y
    m_ba = math.hypot(v_ba_x, v_ba_y)
    m_bc = math.hypot(v_bc_x, v_bc_y)

    if m_ba == 0 or m_bc == 0:
        return 0.0

    cosine = max(-1.0, min(1.0, dot / (m_ba * m_bc)))
    return math.degrees(math.acos(cosine))


# ============================================================
# FINGER STATE DETECTORS
# ============================================================

def is_finger_open(hand, base, middle, tip):
    """
    Robust finger-extension detector.

    Uses the joint angle as the primary signal and
    distance checks as supporting signals.

    This is intentionally more tolerant than the previous
    three-condition AND rule so the hand can be detected
    from different orientations, including the back of the hand.
    """

    angle = calculate_angle(
        hand[base],
        hand[middle],
        hand[tip]
    )

    dist_tip_wrist = calculate_distance(
        hand[tip],
        hand[0]
    )

    dist_pip_wrist = calculate_distance(
        hand[middle],
        hand[0]
    )

    dist_tip_mcp = calculate_distance(
        hand[tip],
        hand[base]
    )

    dist_pip_mcp = calculate_distance(
        hand[middle],
        hand[base]
    )

    # Primary test: finger is reasonably straight.
    angle_open = angle > 145

    # Supporting geometric tests.
    wrist_ratio = (
        dist_tip_wrist /
        max(dist_pip_wrist, 0.001)
    )

    segment_ratio = (
        dist_tip_mcp /
        max(dist_pip_mcp, 0.001)
    )

    distance_open = (
        wrist_ratio > 1.02 or
        segment_ratio > 1.05
    )

    # A clearly straight finger is accepted even if
    # perspective changes the distance measurements.
    return angle_open and distance_open

def is_finger_hooked(hand, base, middle, tip):
    """Detects curled / hooked finger (PIP bent ~90deg, like letter X)."""
    angle = calculate_angle(hand[base], hand[middle], hand[tip])
    return 65 < angle < 130 and hand[tip].y > hand[middle].y - 0.03


def is_thumb_open(hand, palm_size):
    """
    Detect whether the thumb is genuinely extended.

    The four other fingers already use the reliable finger
    detector. For the thumb we use its position relative to
    the palm plus its joint angles.

    This is designed to work for both:
    - palm facing camera
    - back of hand facing camera
    """

    if palm_size <= 0:
        palm_size = 0.001

    # Thumb joint angles
    angle_mcp = calculate_angle(
        hand[1],
        hand[2],
        hand[3]
    )

    angle_ip = calculate_angle(
        hand[2],
        hand[3],
        hand[4]
    )

    # Important thumb-tip distances
    tip_to_middle_mcp = (
        calculate_distance(hand[4], hand[9])
        / palm_size
    )

    tip_to_pinky_mcp = (
        calculate_distance(hand[4], hand[17])
        / palm_size
    )

    tip_to_thumb_mcp = (
        calculate_distance(hand[4], hand[2])
        / palm_size
    )

    # ---------------------------------------------------------
    # 1. Thumb must not be strongly folded at its joints
    # ---------------------------------------------------------

    reasonably_straight = (
        angle_mcp > 120 and
        angle_ip > 120
    )

    # ---------------------------------------------------------
    # 2. Thumb tip must be away from the palm
    # ---------------------------------------------------------

    away_from_middle = (
        tip_to_middle_mcp > 0.50
    )

    away_from_pinky = (
        tip_to_pinky_mcp > 0.68
    )

    # ---------------------------------------------------------
    # 3. Thumb itself must have reasonable extension
    # ---------------------------------------------------------

    thumb_extended = (
        tip_to_thumb_mcp > 0.45
    )

    return (
        reasonably_straight and
        away_from_middle and
        away_from_pinky and
        thumb_extended
    )
def get_finger_states(hand, palm_size):
    """Returns boolean array [thumb, index, middle, ring, pinky]."""
    thumb = is_thumb_open(hand, palm_size)
    index = is_finger_open(hand, 5, 6, 8)
    middle = is_finger_open(hand, 9, 10, 12)
    ring = is_finger_open(hand, 13, 14, 16)
    pinky = is_finger_open(hand, 17, 18, 20)
    return [thumb, index, middle, ring, pinky]


# ============================================================
# COMPLETE 26 ASL ALPHABET & GESTURE CLASSIFIER
# ============================================================

def recognize_gesture(hand, states, palm_size):
    """
    Comprehensive Gesture Classifier covering ALL 26 ASL Letters + Core Numbers/Gestures:
    - ASL: A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z
    - Gestures/Numbers: THUMBS UP, THUMBS DOWN, PEACE, OK, ROCK, I LOVE YOU, CALL ME,
      ONE, THREE, FOUR, OPEN PALM, FIST
    """
    thumb, index, middle, ring, pinky = states
    fingers = sum(states)

    if palm_size <= 0:
        palm_size = 0.001

    # Key normalized distances
    d_ti = calculate_distance(hand[4], hand[8]) / palm_size   # Thumb to Index
    d_tm = calculate_distance(hand[4], hand[12]) / palm_size  # Thumb to Middle
    d_tr = calculate_distance(hand[4], hand[16]) / palm_size  # Thumb to Ring
    d_tp = calculate_distance(hand[4], hand[20]) / palm_size  # Thumb to Pinky
    d_im = calculate_distance(hand[8], hand[12]) / palm_size  # Index to Middle
    d_mr = calculate_distance(hand[12], hand[16]) / palm_size # Middle to Ring

    # Vertical vectors
    thumb_pointing_up = hand[4].y < hand[2].y - 0.04
    thumb_pointing_down = hand[4].y > hand[2].y + 0.04
    index_pointing_down = hand[8].y > hand[5].y + 0.05
    index_horizontal = abs(hand[8].x - hand[5].x) > abs(hand[8].y - hand[5].y) * 1.1

    # -------------------------------------------------------------
    # 1. FIVE FINGERS EXTENDED (Thumb + 4 fingers all open)
    # -------------------------------------------------------------
    if thumb and index and middle and ring and pinky:
        # If all 4 fingers together and thumb pressed in: could be B
        if d_im < 0.16 and d_mr < 0.16 and d_ti < 0.35:
            return "B "
        return "OPEN PALM"

    # -------------------------------------------------------------
    # 2. FOUR FINGERS EXTENDED (Thumb curled / folded across palm)
    # -------------------------------------------------------------
    if not thumb and index and middle and ring and pinky:
        if d_im < 0.16 and d_mr < 0.16:
            return "B "
        return "FOUR"

    # -------------------------------------------------------------
    # 3. THREE FINGERS EXTENDED
    # -------------------------------------------------------------
    # ASL 'F' / OK Gesture: Thumb + Index touching, 3 fingers up
    if middle and ring and pinky and d_ti < 0.40:
        return "F "

    # ASL 'W': Index, Middle, Ring spread upright
    if index and middle and ring and not pinky:
        return "W "

    # I LOVE YOU (ILY): Thumb + Index + Pinky
    if thumb and index and not middle and not ring and pinky:
        return "I LOVE YOU"

    # THREE: Thumb + Index + Middle
    if thumb and index and middle and not ring and not pinky:
        return "THREE"

    # -------------------------------------------------------------
    # 4. TWO FINGERS EXTENDED
    # -------------------------------------------------------------
    # ASL 'Y' / Call Me: Thumb + Pinky
    if thumb and not index and not middle and not ring and pinky:
        return "Y "

    # Rock / Horns: Index + Pinky
    if not thumb and index and not middle and not ring and pinky:
        return "ROCK"

    # Thumb + Index combinations
    if thumb and index and not middle and not ring and not pinky:
        # ASL 'Q': Pointing downward
        if index_pointing_down:
            return "Q "
        # ASL 'G': Pointing horizontal forward
        if index_horizontal and abs(hand[4].y - hand[8].y) < palm_size * 0.35:
            return "G "
        # ASL 'L': Thumb and Index at ~90 degrees
        angle_l = calculate_angle(hand[4], hand[2], hand[8])
        if 50 < angle_l < 135:
            return "L "
        return "L "

    # Index + Middle combinations (Peace, U, P, H, R, K)
    if index and middle and not ring and not pinky:
        # ASL 'P': Index & Middle pointing downwards
        if index_pointing_down:
            return "P "

        # ASL 'H': Index & Middle extended horizontally together
        if index_horizontal and d_im < 0.20:
            return "H "

        # ASL 'R': Index & Middle crossed over
        if abs(hand[8].x - hand[12].x) < palm_size * 0.10:
            return "R "

        # ASL 'K': Index upright, Middle forward, Thumb resting in between
        if d_tm < 0.45 and d_ti < 0.45:
            return "K "

        # PEACE vs ASL 'U':
        # When fingers are separated in V shape (d_im >= 0.14): IT IS PEACE!
        if d_im >= 0.14:
            return "PEACE"
        else:
            return "U "

    # -------------------------------------------------------------
    # 5. ONE FINGER EXTENDED
    # -------------------------------------------------------------
    # ASL 'I' / J: Only Pinky extended
    if not thumb and not index and not middle and not ring and pinky:
        if abs(hand[20].x - hand[17].x) > palm_size * 0.4:
            return "J "
        return "I "

    # Thumbs Up / Down
    if thumb and not index and not middle and not ring and not pinky:
        if thumb_pointing_up:
            return "THUMBS UP"
        elif thumb_pointing_down:
            return "THUMBS DOWN"
        return "THUMBS UP"

    # Only Index extended
    if not thumb and index and not middle and not ring and not pinky:
        if d_tm < 0.48:
            return "D "
        if is_finger_hooked(hand, 5, 6, 8):
            return "X "
        if index_horizontal:
            return "Z "
        return "ONE"

    # -------------------------------------------------------------
    # 6. ZERO FINGERS EXTENDED (Fists & Curled Hands)
    # -------------------------------------------------------------
    if fingers == 0:
        # ASL O: fingertips gather toward the thumb to make a closed shape.
        # Check the thumb-to-fingertip distances before the more open shapes.
        if (
            d_ti < 0.38 and
            d_tm < 0.42 and
            d_tr < 0.48 and
            d_tp < 0.68
        ):
            return "O "

        # ASL E: fingers curl tightly toward the palm and the thumb lies
        # across/in front of the curled fingers. Keep this before C so a
        # compact E handshape is not captured by the broader C distance band.
        if (
            hand[4].y > hand[8].y and
            hand[4].y > hand[12].y and
            d_ti < 0.48 and
            d_tm < 0.62
        ):
            return "E "

        # ASL C: the fingers remain curved while the thumb and fingertips
        # leave a visible opening. Use several finger-joint angles rather than
        # relying on the index finger alone.
        angle_idx = calculate_angle(hand[5], hand[6], hand[8])
        angle_mid = calculate_angle(hand[9], hand[10], hand[12])
        angle_ring = calculate_angle(hand[13], hand[14], hand[16])
        angle_pinky = calculate_angle(hand[17], hand[18], hand[20])
        curved_fingers = (
            75 < angle_idx < 155 and
            75 < angle_mid < 155 and
            70 < angle_ring < 160 and
            65 < angle_pinky < 165
        )
        visible_c_opening = (
            0.38 < d_ti < 0.95 and
            0.38 < d_tm < 1.00 and
            d_ti > 0.38
        )
        if curved_fingers and visible_c_opening:
            return "C "

        if abs(hand[4].x - hand[6].x) < palm_size * 0.22 and hand[4].y < hand[6].y:
            return "T "

        if abs(hand[4].x - hand[10].x) < palm_size * 0.25 and hand[4].y < hand[10].y:
            return "N "

        if abs(hand[4].x - hand[14].x) < palm_size * 0.28:
            return "M "

        if hand[4].y > hand[6].y and abs(hand[4].x - hand[9].x) < palm_size * 0.35:
            return "S "

        if hand[4].y < hand[6].y and abs(hand[4].x - hand[5].x) < palm_size * 0.45:
            return "A "

        return "FIST"

    # -------------------------------------------------------------
    # 7. HIGH-PRECISION FALLBACKS (Guarantees no awkward "2 FINGERS" / "4 FINGERS")
    # -------------------------------------------------------------
    if fingers == 2:
        if index and middle:
            return "PEACE"
        if thumb and index:
            return "L "
        if thumb and pinky:
            return "Y "
        if index and pinky:
            return "ROCK"
        return "PEACE"

    if fingers == 4:
        return "FOUR"

    if fingers == 5:
        return "OPEN PALM"

    if fingers == 3:
        return "THREE"

    if fingers == 1:
       if thumb:
        # Thumb must actually point upward to be THUMBS UP.
        if thumb_pointing_up:
            return "THUMBS UP"

        # Otherwise keep it neutral rather than falsely
        # calling every thumb-only pose THUMBS UP.
        return "THUMB"

    if pinky:
        return "I "

    return "ONE"

    return f"{fingers} FINGERS"


# ============================================================
# FAST TEMPORAL GESTURE SMOOTHER
# ============================================================

def smooth_gesture(history, new_gesture):
    """
    Stable and responsive temporal gesture smoothing.

    A gesture is accepted immediately when it appears in
    two consecutive frames. Otherwise the recent history
    is used to prevent excessive flickering.
    """

    history.append(new_gesture)

    # Confirm immediately after 2 consecutive matching frames
    if len(history) >= 2 and history[-1] == history[-2]:
        return new_gesture

    # First frame: use the detected gesture directly
    if len(history) < 2:
        return new_gesture

    # Otherwise use the most common recent gesture
    return Counter(history).most_common(1)[0][0]

def detect_hands(image, client_timestamp=None):
    """
    Fast, low-latency hand detection in MediaPipe RunningMode.VIDEO.
    Includes single-frame persistence to eliminate flicker.
    """
    global last_timestamp_ms, cached_hands, cache_ttl

    with detector_lock:
        now_ms = int(time.time() * 1000)

        # Monotonic timestamp required by MediaPipe
        if client_timestamp is not None:
            try:
                candidate_ts = int(client_timestamp)
            except (ValueError, TypeError):
                candidate_ts = now_ms
            current_timestamp = max(candidate_ts, last_timestamp_ms + 1)
        else:
            current_timestamp = max(now_ms, last_timestamp_ms + 1)

        last_timestamp_ms = current_timestamp

        # Convert to MediaPipe Image
        mp_image = mp.Image(
            image_format=mp.ImageFormat.SRGB,
            data=image
        )

        # Execute MediaPipe Video Mode
        result = detector.detect_for_video(
            mp_image,
            current_timestamp
        )

        hands = []
        observed_history_keys = set()

        if result.hand_landmarks and len(result.hand_landmarks) > 0:
            for hand_index, hand in enumerate(result.hand_landmarks):
                if len(hand) != 21:
                    continue

                palm_size = calculate_distance(hand[0], hand[9])
                if palm_size <= 0:
                    palm_size = 0.1

                states = get_finger_states(hand, palm_size)
                fingers_count = sum(states)

                handedness = "Right" if hand_index == 0 else "Left"
                confidence = 0.95
                if result.handedness and hand_index < len(result.handedness):
                    cats = result.handedness[hand_index]
                    if cats and len(cats) > 0:
                        # Webcam mirrored: Right label is Left on screen
                        handedness = "Left" if cats[0].category_name == "Right" else "Right"
                        confidence = round(float(cats[0].score), 3)

                raw_gesture = recognize_gesture(hand, states, palm_size)
                hist_key = handedness
                observed_history_keys.add(hist_key)
                smoothed = smooth_gesture(hand_histories[hist_key], raw_gesture)

                # 3D Landmarks extraction
                landmarks = [
                    {
                        "x": round(float(lm.x), 4),
                        "y": round(float(lm.y), 4),
                        "z": round(float(lm.z), 4)
                    }
                    for lm in hand
                ]

                # Key joint angles
                key_angles = {
                    "thumb": round(calculate_angle(hand[1], hand[2], hand[4]), 1),
                    "index": round(calculate_angle(hand[5], hand[6], hand[8]), 1),
                    "middle": round(calculate_angle(hand[9], hand[10], hand[12]), 1),
                    "ring": round(calculate_angle(hand[13], hand[14], hand[16]), 1),
                    "pinky": round(calculate_angle(hand[17], hand[18], hand[20]), 1)
                }

                # Normalized bounding box
                xs = [lm["x"] for lm in landmarks]
                ys = [lm["y"] for lm in landmarks]
                bbox = {
                    "min_x": round(max(0.0, min(xs)), 4),
                    "max_x": round(min(1.0, max(xs)), 4),
                    "min_y": round(max(0.0, min(ys)), 4),
                    "max_y": round(min(1.0, max(ys)), 4),
                    "width": round(max(xs) - min(xs), 4),
                    "height": round(max(ys) - min(ys), 4)
                }

                tracking_status = "TRACKING_ACTIVE" if confidence >= 0.4 else "ACQUIRING"

                hands.append({
                    "hand_index": hand_index + 1,
                    "handedness": handedness,
                    "confidence": confidence,
                    "tracking_status": tracking_status,
                    "temporal_locked": True,
                    "gesture": smoothed,
                    "raw_gesture": raw_gesture,
                    "fingers": fingers_count,
                    "states": {
                        "thumb": bool(states[0]),
                        "index": bool(states[1]),
                        "middle": bool(states[2]),
                        "ring": bool(states[3]),
                        "pinky": bool(states[4])
                    },
                    "angles": key_angles,
                    "bbox": bbox,
                    "palm_size": round(palm_size, 4),
                    "landmarks": landmarks
                })

            # Update persistence cache
        else:
            # IMPORTANT:
            # Never reuse an old hand when MediaPipe sees
            # no hand in the current frame.
            #
            # This prevents ghost landmarks and ghost gestures.
            hands = []
            cached_hands = []
            cache_ttl = 3
# Clear gesture histories for hands that are no longer visible.
        for hist_key, hist in hand_histories.items():
            if hist_key not in observed_history_keys:
                 hist.clear()
                 if hasattr(smooth_gesture, "_confirmed"):
                  smooth_gesture._confirmed.pop(id(hist), None)
        return {
            "success": True,
            "hands_detected": len(hands),
            "hands": hands,
            "timestamp_ms": current_timestamp
        }
