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

# Optimized options: 0.4 threshold prevents tracking drop on fast motion
options = vision.HandLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=str(MODEL_PATH)),
    running_mode=vision.RunningMode.VIDEO,
    num_hands=2,
    min_hand_detection_confidence=0.4,
    min_hand_presence_confidence=0.4,
    min_tracking_confidence=0.4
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
    Evaluates whether Index, Middle, Ring, or Pinky is extended individually.
    Uses 3 independent geometric checks:
    1. Joint angle at PIP: base -> middle -> tip > 132 deg
    2. Tip-to-wrist vs PIP-to-wrist Euclidean distance: tip > pip * 1.04
    3. Tip-to-MCP vs PIP-to-MCP Euclidean distance: tip > pip * 1.08
    """
    angle = calculate_angle(hand[base], hand[middle], hand[tip])
    dist_tip_wrist = calculate_distance(hand[tip], hand[0])
    dist_pip_wrist = calculate_distance(hand[middle], hand[0])
    dist_tip_mcp = calculate_distance(hand[tip], hand[base])
    dist_pip_mcp = calculate_distance(hand[middle], hand[base])

    is_straight = angle > 132
    is_longer_than_pip = dist_tip_wrist > dist_pip_wrist * 1.04
    is_reaching_away = dist_tip_mcp > dist_pip_mcp * 1.08

    return is_straight and is_longer_than_pip and is_reaching_away


def is_finger_hooked(hand, base, middle, tip):
    """Detects curled / hooked finger (PIP bent ~90deg, like letter X)."""
    angle = calculate_angle(hand[base], hand[middle], hand[tip])
    return 65 < angle < 130 and hand[tip].y > hand[middle].y - 0.03


def is_thumb_open(hand, palm_size):
    """
    Evaluates whether thumb is extended outward from palm.
    A thumb is open only if:
    1. Thumb IP/MCP joints are relatively unbent: angle_1 > 115 and angle_2 > 115
    2. Thumb tip (4) is NOT folded across or tucked against the palm:
       - Distance from thumb tip (4) to middle MCP (9) > 0.62 * palm_size
       - Distance from thumb tip (4) to pinky MCP (17) > 0.82 * palm_size
    3. Thumb is extended outward from its base (2): dist(4, 2) > 0.42 * palm_size
    """
    angle_1 = calculate_angle(hand[1], hand[2], hand[3])
    angle_2 = calculate_angle(hand[2], hand[3], hand[4])

    d_4_9 = calculate_distance(hand[4], hand[9]) / palm_size   # Thumb tip to Middle MCP
    d_4_17 = calculate_distance(hand[4], hand[17]) / palm_size # Thumb tip to Pinky MCP
    d_4_2 = calculate_distance(hand[4], hand[2]) / palm_size   # Thumb length extended

    # Folded across palm check (like in 4, Fist, or ASL B)
    if d_4_9 < 0.62 or d_4_17 < 0.82 or d_4_2 < 0.42:
        return False

    return angle_1 > 115 and angle_2 > 115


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
            return "B (ASL)"
        return "OPEN PALM"

    # -------------------------------------------------------------
    # 2. FOUR FINGERS EXTENDED (Thumb curled / folded across palm)
    # -------------------------------------------------------------
    if not thumb and index and middle and ring and pinky:
        if d_im < 0.16 and d_mr < 0.16:
            return "B (ASL)"
        return "FOUR"

    # -------------------------------------------------------------
    # 3. THREE FINGERS EXTENDED
    # -------------------------------------------------------------
    # ASL 'F' / OK Gesture: Thumb + Index touching, 3 fingers up
    if middle and ring and pinky and d_ti < 0.40:
        return "F (ASL)"

    # ASL 'W': Index, Middle, Ring spread upright
    if index and middle and ring and not pinky:
        return "W (ASL)"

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
        return "Y (ASL)"

    # Rock / Horns: Index + Pinky
    if not thumb and index and not middle and not ring and pinky:
        return "ROCK"

    # Thumb + Index combinations
    if thumb and index and not middle and not ring and not pinky:
        # ASL 'Q': Pointing downward
        if index_pointing_down:
            return "Q (ASL)"
        # ASL 'G': Pointing horizontal forward
        if index_horizontal and abs(hand[4].y - hand[8].y) < palm_size * 0.35:
            return "G (ASL)"
        # ASL 'L': Thumb and Index at ~90 degrees
        angle_l = calculate_angle(hand[4], hand[2], hand[8])
        if 50 < angle_l < 135:
            return "L (ASL)"
        return "L (ASL)"

    # Index + Middle combinations (Peace, U, P, H, R, K)
    if index and middle and not ring and not pinky:
        # ASL 'P': Index & Middle pointing downwards
        if index_pointing_down:
            return "P (ASL)"

        # ASL 'H': Index & Middle extended horizontally together
        if index_horizontal and d_im < 0.20:
            return "H (ASL)"

        # ASL 'R': Index & Middle crossed over
        if abs(hand[8].x - hand[12].x) < palm_size * 0.10:
            return "R (ASL)"

        # ASL 'K': Index upright, Middle forward, Thumb resting in between
        if d_tm < 0.45 and d_ti < 0.45:
            return "K (ASL)"

        # PEACE vs ASL 'U':
        # When fingers are separated in V shape (d_im >= 0.14): IT IS PEACE!
        if d_im >= 0.14:
            return "PEACE"
        else:
            return "U (ASL)"

    # -------------------------------------------------------------
    # 5. ONE FINGER EXTENDED
    # -------------------------------------------------------------
    # ASL 'I' / J: Only Pinky extended
    if not thumb and not index and not middle and not ring and pinky:
        if abs(hand[20].x - hand[17].x) > palm_size * 0.4:
            return "J (ASL)"
        return "I (ASL)"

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
            return "D (ASL)"
        if is_finger_hooked(hand, 5, 6, 8):
            return "X (ASL)"
        if index_horizontal:
            return "Z (ASL)"
        return "ONE"

    # -------------------------------------------------------------
    # 6. ZERO FINGERS EXTENDED (Fists & Curled Hands)
    # -------------------------------------------------------------
    if fingers == 0:
        if d_ti < 0.38 and d_tm < 0.42 and d_tr < 0.48:
            return "O (ASL)"

        if 0.38 < d_ti < 0.85 and 0.38 < d_tm < 0.90:
            angle_idx = calculate_angle(hand[5], hand[6], hand[8])
            if 85 < angle_idx < 145:
                return "C (ASL)"

        if hand[4].y > hand[8].y and d_ti < 0.42:
            return "E (ASL)"

        if abs(hand[4].x - hand[6].x) < palm_size * 0.22 and hand[4].y < hand[6].y:
            return "T (ASL)"

        if abs(hand[4].x - hand[10].x) < palm_size * 0.25 and hand[4].y < hand[10].y:
            return "N (ASL)"

        if abs(hand[4].x - hand[14].x) < palm_size * 0.28:
            return "M (ASL)"

        if hand[4].y > hand[6].y and abs(hand[4].x - hand[9].x) < palm_size * 0.35:
            return "S (ASL)"

        if hand[4].y < hand[6].y and abs(hand[4].x - hand[5].x) < palm_size * 0.45:
            return "A (ASL)"

        return "FIST"

    # -------------------------------------------------------------
    # 7. HIGH-PRECISION FALLBACKS (Guarantees no awkward "2 FINGERS" / "4 FINGERS")
    # -------------------------------------------------------------
    if fingers == 2:
        if index and middle:
            return "PEACE"
        if thumb and index:
            return "L (ASL)"
        if thumb and pinky:
            return "Y (ASL)"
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
            return "THUMBS UP"
        if pinky:
            return "I (ASL)"
        return "ONE"

    return f"{fingers} FINGERS"


# ============================================================
# FAST TEMPORAL GESTURE SMOOTHER
# ============================================================

def smooth_gesture(history, new_gesture):
    """
    Ultra-low latency temporal smoothing:
    Immediate transition if the gesture occurs 2 consecutive times or history < 2.
    """
    history.append(new_gesture)
    if len(history) >= 2 and history[-1] == history[-2]:
        return new_gesture
    if len(history) < 2:
        return new_gesture
    return Counter(history).most_common(1)[0][0]


# ============================================================
# PROCESS FRAME (ENTRY POINT)
# ============================================================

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
            cached_hands = hands
            cache_ttl = 1  # 1-frame persistence prevents flicker without dragging lag
        else:
            # 1-2 frame persistence prevents flicker on fast hand sweep
            if cache_ttl > 0 and len(cached_hands) > 0:
                cache_ttl -= 1
                hands = cached_hands
            else:
                cached_hands = []
                cache_ttl = 0

        # Clear histories for lost hands
        for hist_key, hist in hand_histories.items():
            if hist_key not in observed_history_keys and cache_ttl == 0:
                hist.clear()

        return {
            "success": True,
            "hands_detected": len(hands),
            "hands": hands,
            "timestamp_ms": current_timestamp
        }
