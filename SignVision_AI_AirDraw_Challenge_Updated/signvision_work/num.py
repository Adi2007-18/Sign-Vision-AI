import cv2
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
import math
import time
from collections import deque, Counter


# ============================================================
# SIGNVISION AI
# AI-Powered Real-Time Hand Sign Detection
# Step 2.5 - Two-Hand Detection
# ============================================================


# ============================================================
# LOAD HAND LANDMARKER MODEL
# ============================================================

MODEL_PATH = "hand_landmarker.task"

BaseOptions = python.BaseOptions

options = vision.HandLandmarkerOptions(
    base_options=BaseOptions(model_asset_path=MODEL_PATH),
    running_mode=vision.RunningMode.VIDEO,
    num_hands=2,
    min_hand_detection_confidence=0.4,
    min_hand_presence_confidence=0.4,
    min_tracking_confidence=0.4,
)

detector = vision.HandLandmarker.create_from_options(options)


# Hand Landmark detector is initialized above


# ============================================================
# HAND CONNECTIONS
# ============================================================

HAND_CONNECTIONS = [

    # Thumb
    (0, 1),
    (1, 2),
    (2, 3),
    (3, 4),

    # Index
    (0, 5),
    (5, 6),
    (6, 7),
    (7, 8),

    # Middle
    (0, 9),
    (9, 10),
    (10, 11),
    (11, 12),

    # Ring
    (0, 13),
    (13, 14),
    (14, 15),
    (15, 16),

    # Pinky
    (0, 17),
    (17, 18),
    (18, 19),
    (19, 20),

    # Palm
    (5, 9),
    (9, 13),
    (13, 17)
]


# ============================================================
# DISTANCE
# ============================================================

def calculate_distance(point1, point2):

    return math.sqrt(
        (point1.x - point2.x) ** 2 +
        (point1.y - point2.y) ** 2
    )


# ============================================================
# ANGLE
# ============================================================

def calculate_angle(point_a, point_b, point_c):

    vector_ba_x = point_a.x - point_b.x
    vector_ba_y = point_a.y - point_b.y

    vector_bc_x = point_c.x - point_b.x
    vector_bc_y = point_c.y - point_b.y

    dot_product = (
        vector_ba_x * vector_bc_x +
        vector_ba_y * vector_bc_y
    )

    magnitude_ba = math.sqrt(
        vector_ba_x ** 2 +
        vector_ba_y ** 2
    )

    magnitude_bc = math.sqrt(
        vector_bc_x ** 2 +
        vector_bc_y ** 2
    )

    if magnitude_ba == 0 or magnitude_bc == 0:
        return 0

    cosine_angle = dot_product / (
        magnitude_ba * magnitude_bc
    )

    cosine_angle = max(
        -1,
        min(1, cosine_angle)
    )

    return math.degrees(
        math.acos(cosine_angle)
    )


# ============================================================
# FINGER STATE DETECTORS & ASL RECOGNITION ENGINE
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


def get_finger_states(hand, palm_size=None):
    """Returns boolean array [thumb, index, middle, ring, pinky]."""
    if palm_size is None:
        palm_size = calculate_distance(hand[0], hand[9])
    thumb = is_thumb_open(hand, palm_size)
    index = is_finger_open(hand, 5, 6, 8)
    middle = is_finger_open(hand, 9, 10, 12)
    ring = is_finger_open(hand, 13, 14, 16)
    pinky = is_finger_open(hand, 17, 18, 20)
    return [thumb, index, middle, ring, pinky]


def count_fingers(states):
    return sum(states)


def recognize_gesture(hand, states, palm_size=None):
    """
    Comprehensive Gesture Classifier covering ALL 26 ASL Letters + Core Numbers/Gestures:
    - ASL: A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z
    - Gestures/Numbers: THUMBS UP, THUMBS DOWN, PEACE, OK, ROCK, I LOVE YOU, CALL ME,
      ONE, THREE, FOUR, OPEN PALM, FIST
    """
    thumb, index, middle, ring, pinky = states
    fingers = sum(states)

    if palm_size is None:
        palm_size = calculate_distance(hand[0], hand[9])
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
    if middle and ring and pinky and d_ti < 0.40:
        return "F (ASL)"

    if index and middle and ring and not pinky:
        return "W (ASL)"

    if thumb and index and not middle and not ring and pinky:
        return "I LOVE YOU"

    if thumb and index and middle and not ring and not pinky:
        return "THREE"

    # -------------------------------------------------------------
    # 4. TWO FINGERS EXTENDED
    # -------------------------------------------------------------
    if thumb and not index and not middle and not ring and pinky:
        return "Y (ASL)"

    if not thumb and index and not middle and not ring and pinky:
        return "ROCK"

    if thumb and index and not middle and not ring and not pinky:
        if index_pointing_down:
            return "Q (ASL)"
        if index_horizontal and abs(hand[4].y - hand[8].y) < palm_size * 0.35:
            return "G (ASL)"
        angle_l = calculate_angle(hand[4], hand[2], hand[8])
        if 50 < angle_l < 135:
            return "L (ASL)"
        return "L (ASL)"

    # Index + Middle combinations (Peace, U, P, H, R, K)
    if index and middle and not ring and not pinky:
        if index_pointing_down:
            return "P (ASL)"
        if index_horizontal and d_im < 0.20:
            return "H (ASL)"
        if abs(hand[8].x - hand[12].x) < palm_size * 0.10:
            return "R (ASL)"
        if d_tm < 0.45 and d_ti < 0.45:
            return "K (ASL)"
        if d_im >= 0.14:
            return "PEACE"
        else:
            return "U (ASL)"

    # -------------------------------------------------------------
    # 5. ONE FINGER EXTENDED
    # -------------------------------------------------------------
    if not thumb and not index and not middle and not ring and pinky:
        if abs(hand[20].x - hand[17].x) > palm_size * 0.4:
            return "J (ASL)"
        return "I (ASL)"

    if thumb and not index and not middle and not ring and not pinky:
        if thumb_pointing_up:
            return "THUMBS UP"
        elif thumb_pointing_down:
            return "THUMBS DOWN"
        return "THUMBS UP"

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
    # 7. HIGH-PRECISION FALLBACKS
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
# SMOOTH GESTURE
# ============================================================

def smooth_gesture(history, new_gesture):
    history.append(new_gesture)
    if len(history) >= 2 and history[-1] == history[-2]:
        return new_gesture
    if len(history) < 2:
        return new_gesture
    return Counter(history).most_common(1)[0][0]


# ============================================================
# COLOR PALETTE & FUTURISTIC HUD VISUALIZATION
# ============================================================

FINGER_COLORS = {
    "thumb": (0, 165, 255),    # Neon Amber / Orange
    "index": (255, 255, 0),    # Electric Cyan
    "middle": (0, 255, 128),   # Spring Neon Green
    "ring": (255, 100, 200),   # Synthwave Magenta
    "pinky": (100, 150, 255),  # Coral Blue
    "palm": (220, 240, 255)    # Bright White / Cyan
}

def get_landmark_color(index):
    if index in [1, 2, 3, 4]:
        return FINGER_COLORS["thumb"]
    elif index in [5, 6, 7, 8]:
        return FINGER_COLORS["index"]
    elif index in [9, 10, 11, 12]:
        return FINGER_COLORS["middle"]
    elif index in [13, 14, 15, 16]:
        return FINGER_COLORS["ring"]
    elif index in [17, 18, 19, 20]:
        return FINGER_COLORS["pinky"]
    return FINGER_COLORS["palm"]


def draw_glowing_point(frame, x, y, radius=6, color=(255, 255, 0), is_tip=False):
    """Draws multi-ring glowing point with diffuse halo and bright center pip."""
    halo_radius = radius + (7 if is_tip else 4)
    halo_color = (int(color[0] * 0.35), int(color[1] * 0.35), int(color[2] * 0.35))
    cv2.circle(frame, (x, y), halo_radius, halo_color, 2, cv2.LINE_AA)
    cv2.circle(frame, (x, y), radius, color, -1, cv2.LINE_AA)
    pip_radius = 3 if is_tip else 2
    cv2.circle(frame, (x, y), pip_radius, (255, 255, 255), -1, cv2.LINE_AA)


# ============================================================
# DRAW HAND (COMPLETE 6-ELEMENT ENTERPRISE HUD)
# ============================================================

def draw_hand(frame, hand, w, h, gesture="DETECTING", hand_idx=1, handedness=None, score=None):
    """
    Renders the 6 required visual overlay elements:
    1. 21 landmark points color-coded by finger with glowing halos
    2. Cybernetic connecting bone lines
    3. Glowing effect on joints & fingertips
    4. Hand bounding box with 4 corner tech brackets
    5. Floating gesture label badge anchored above the hand
    6. Hand tracking status badge (TRACKING: ACTIVE [TEMPORAL LOCK])
    """
    points = []
    xs = []
    ys = []

    for landmark in hand:
        x = int(landmark.x * w)
        y = int(landmark.y * h)
        points.append((x, y))
        xs.append(x)
        ys.append(y)

    # Calculate bounding box with padding
    pad = 22
    min_x = max(0, min(xs) - pad)
    max_x = min(w - 1, max(xs) + pad)
    min_y = max(0, min(ys) - pad)
    max_y = min(h - 1, max(ys) + pad)

    # 1. Semi-transparent Bounding Box Tint
    overlay = frame.copy()
    cv2.rectangle(overlay, (min_x, min_y), (max_x, max_y), (10, 25, 45), -1)
    cv2.addWeighted(overlay, 0.25, frame, 0.75, 0, frame)

    # Bounding Box Outline (Thin cyan)
    cv2.rectangle(frame, (min_x, min_y), (max_x, max_y), (180, 140, 0), 1)

    # 2. Tech Bracket Corners (4 Corners)
    bracket_len = min(22, max(8, (max_x - min_x) // 5), max(8, (max_y - min_y) // 5))
    bracket_color = (255, 255, 0)  # Bright Cyan
    bracket_thick = 2

    # Top-Left Bracket
    cv2.line(frame, (min_x, min_y), (min_x + bracket_len, min_y), bracket_color, bracket_thick)
    cv2.line(frame, (min_x, min_y), (min_x, min_y + bracket_len), bracket_color, bracket_thick)

    # Top-Right Bracket
    cv2.line(frame, (max_x, min_y), (max_x - bracket_len, min_y), bracket_color, bracket_thick)
    cv2.line(frame, (max_x, min_y), (max_x, min_y + bracket_len), bracket_color, bracket_thick)

    # Bottom-Left Bracket
    cv2.line(frame, (min_x, max_y), (min_x + bracket_len, max_y), bracket_color, bracket_thick)
    cv2.line(frame, (min_x, max_y), (min_x, max_y - bracket_len), bracket_color, bracket_thick)

    # Bottom-Right Bracket
    cv2.line(frame, (max_x, max_y), (max_x - bracket_len, max_y), bracket_color, bracket_thick)
    cv2.line(frame, (max_x, max_y), (max_x, max_y - bracket_len), bracket_color, bracket_thick)

    # 3. Connecting Bone Lines
    for start, end in HAND_CONNECTIONS:
        color = get_landmark_color(end)
        bone_color = (
            int(color[0] * 0.7 + 255 * 0.3),
            int(color[1] * 0.7 + 180 * 0.3),
            int(color[2] * 0.7)
        )
        cv2.line(frame, points[start], points[end], bone_color, 2, cv2.LINE_AA)

    # 4. 21 Landmark Points with Multi-Ring Glow
    tip_indices = {4, 8, 12, 16, 20}
    for index, (px, py) in enumerate(points):
        is_tip = index in tip_indices
        radius = 8 if is_tip else 5
        color = get_landmark_color(index)
        draw_glowing_point(frame, px, py, radius=radius, color=color, is_tip=is_tip)

    # 5. Floating Gesture Label Badge & Hand Tracking Status Badge
    label_prefix = f"{handedness.upper()} : " if handedness else f"HAND {hand_idx} : "
    label_str = f"{label_prefix}{gesture}"
    (label_w, label_h), baseline = cv2.getTextSize(label_str, cv2.FONT_HERSHEY_SIMPLEX, 0.62, 2)

    status_str = "TRACKING: ACTIVE [TEMPORAL LOCK]" + (f" ({int(score * 100)}%)" if score else "")
    (stat_w, stat_h), _ = cv2.getTextSize(status_str, cv2.FONT_HERSHEY_SIMPLEX, 0.38, 1)

    badge_w = max(label_w, stat_w) + 24
    badge_h = label_h + stat_h + 20

    # Position badge above hand if space permits, else inside top of box
    if min_y - badge_h - 8 > 0:
        bx1 = max(4, min(min_x, w - badge_w - 4))
        by1 = min_y - badge_h - 8
    else:
        bx1 = max(4, min(min_x, w - badge_w - 4))
        by1 = min_y + 8

    bx2 = bx1 + badge_w
    by2 = by1 + badge_h

    # Translucent badge background
    badge_overlay = frame.copy()
    cv2.rectangle(badge_overlay, (bx1, by1), (bx2, by2), (10, 15, 30), -1)
    cv2.addWeighted(badge_overlay, 0.85, frame, 0.15, 0, frame)
    cv2.rectangle(frame, (bx1, by1), (bx2, by2), (0, 240, 255), 1)

    # Element 6: Tracking Status Line with green pulsing dot
    cv2.circle(frame, (bx1 + 10, by1 + 10), 3, (0, 255, 0), -1, cv2.LINE_AA)
    cv2.putText(frame, status_str, (bx1 + 18, by1 + 13), cv2.FONT_HERSHEY_SIMPLEX, 0.36, (0, 255, 120), 1, cv2.LINE_AA)

    # Element 5: Gesture Label
    cv2.putText(frame, label_str, (bx1 + 10, by1 + 14 + label_h + 3), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (0, 255, 255), 2, cv2.LINE_AA)


# ============================================================
# DRAW HUD CORNERS
# ============================================================

def draw_corner_hud(frame, w, h):

    line_length = 35
    thickness = 2

    # Top left
    cv2.line(
        frame,
        (10, 10),
        (10 + line_length, 10),
        (255, 180, 0),
        thickness
    )

    cv2.line(
        frame,
        (10, 10),
        (10, 10 + line_length),
        (255, 180, 0),
        thickness
    )

    # Top right
    cv2.line(
        frame,
        (w - 10, 10),
        (w - 10 - line_length, 10),
        (255, 180, 0),
        thickness
    )

    cv2.line(
        frame,
        (w - 10, 10),
        (w - 10, 10 + line_length),
        (255, 180, 0),
        thickness
    )

    # Bottom left
    cv2.line(
        frame,
        (10, h - 10),
        (10 + line_length, h - 10),
        (255, 180, 0),
        thickness
    )

    cv2.line(
        frame,
        (10, h - 10),
        (10, h - 10 - line_length),
        (255, 180, 0),
        thickness
    )

    # Bottom right
    cv2.line(
        frame,
        (w - 10, h - 10),
        (w - 10 - line_length, h - 10),
        (255, 180, 0),
        thickness
    )

    cv2.line(
        frame,
        (w - 10, h - 10),
        (w - 10, h - 10 - line_length),
        (255, 180, 0),
        thickness
    )


# ============================================================
# MAIN LOOP
# ============================================================

def run_desktop_app():
    cap = cv2.VideoCapture(0)
    if not cap.isOpened():
        print("Cannot open webcam")
        return

    frame_timestamp = 0
    print("SignVision AI Started...")

    gesture_history_1 = deque(maxlen=7)
    gesture_history_2 = deque(maxlen=7)

    previous_time = 0
    fps = 0

    while True:

        success, frame = cap.read()

        if not success:
            break


        # Mirror camera

        frame = cv2.flip(
            frame,
            1
        )

        h, w, _ = frame.shape


        # ========================================================
        # FPS
        # ========================================================

        current_time = time.time()

        if previous_time != 0:

            fps = 1 / (
                current_time - previous_time
            )

        previous_time = current_time


        # ========================================================
        # CONVERT IMAGE
        # ========================================================

        rgb = cv2.cvtColor(
            frame,
            cv2.COLOR_BGR2RGB
        )


        mp_image = mp.Image(
            image_format=mp.ImageFormat.SRGB,
            data=rgb
        )


        # ========================================================
        # DETECT HANDS
        # ========================================================

        result = detector.detect_for_video(
            mp_image,
            frame_timestamp
        )

        frame_timestamp += 1


        # ========================================================
        # NUMBER OF HANDS
        # ========================================================

        hands_detected = len(
            result.hand_landmarks
        )


        # ========================================================
        # DEFAULT VALUES
        # ========================================================

        gesture_1 = "NO HAND"
        gesture_2 = "NO HAND"

        fingers_1 = 0
        fingers_2 = 0


        # ========================================================
        # PROCESS HAND 1
        # ========================================================

        if hands_detected >= 1:

            hand_1 = result.hand_landmarks[0]
            palm_size_1 = calculate_distance(hand_1[0], hand_1[9])

            states_1 = get_finger_states(
                hand_1,
                palm_size_1
            )

            fingers_1 = count_fingers(
                states_1
            )

            raw_gesture_1 = recognize_gesture(
                hand_1,
                states_1,
                palm_size_1
            )

            gesture_1 = smooth_gesture(
                gesture_history_1,
                raw_gesture_1
            )

            handedness_1 = "Hand 1"
            score_1 = 0.95
            if result.handedness and len(result.handedness) > 0 and len(result.handedness[0]) > 0:
                cat = result.handedness[0][0].category_name
                handedness_1 = "Left" if cat == "Right" else "Right"
                score_1 = result.handedness[0][0].score

            draw_hand(
                frame,
                hand_1,
                w,
                h,
                gesture=gesture_1,
                hand_idx=1,
                handedness=handedness_1,
                score=score_1
            )


        else:

            gesture_history_1.clear()


        # ========================================================
        # PROCESS HAND 2
        # ========================================================

        if hands_detected >= 2:

            hand_2 = result.hand_landmarks[1]
            palm_size_2 = calculate_distance(hand_2[0], hand_2[9])

            states_2 = get_finger_states(
                hand_2,
                palm_size_2
            )

            fingers_2 = count_fingers(
                states_2
            )

            raw_gesture_2 = recognize_gesture(
                hand_2,
                states_2,
                palm_size_2
            )

            gesture_2 = smooth_gesture(
                gesture_history_2,
                raw_gesture_2
            )

            handedness_2 = "Hand 2"
            score_2 = 0.95
            if result.handedness and len(result.handedness) > 1 and len(result.handedness[1]) > 0:
                cat = result.handedness[1][0].category_name
                handedness_2 = "Left" if cat == "Right" else "Right"
                score_2 = result.handedness[1][0].score

            draw_hand(
                frame,
                hand_2,
                w,
                h,
                gesture=gesture_2,
                hand_idx=2,
                handedness=handedness_2,
                score=score_2
            )


        else:

            gesture_history_2.clear()


        # ========================================================
        # HUD
        # ========================================================

        draw_corner_hud(
            frame,
            w,
            h
        )


        # ========================================================
        # TITLE
        # ========================================================

        cv2.putText(
            frame,
            "SIGNVISION AI",
            (30, 42),
            cv2.FONT_HERSHEY_SIMPLEX,
            1,
            (255, 255, 0),
            2
        )


        # ========================================================
        # AI ACTIVE
        # ========================================================

        cv2.circle(
            frame,
            (w - 145, 32),
            6,
            (0, 255, 0),
            -1
        )

        cv2.putText(
            frame,
            "AI ACTIVE",
            (w - 130, 38),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (0, 255, 0),
            2
        )


        # ========================================================
        # INFORMATION PANEL
        # ========================================================

        panel_x = w - 320
        panel_y = 65
        panel_width = 290
        panel_height = 270

        overlay = frame.copy()

        cv2.rectangle(
            overlay,
            (panel_x, panel_y),
            (
                panel_x + panel_width,
                panel_y + panel_height
            ),
            (10, 10, 25),
            -1
        )

        cv2.addWeighted(
            overlay,
            0.75,
            frame,
            0.25,
            0,
            frame
        )

        cv2.rectangle(
            frame,
            (panel_x, panel_y),
            (
                panel_x + panel_width,
                panel_y + panel_height
            ),
            (255, 180, 0),
            1
        )


        # ========================================================
        # PANEL TITLE
        # ========================================================

        cv2.putText(
            frame,
            "LIVE ANALYSIS",
            (panel_x + 20, panel_y + 30),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.65,
            (255, 255, 0),
            2
        )


        # ========================================================
        # HAND 1
        # ========================================================

        cv2.putText(
            frame,
            "HAND 1",
            (panel_x + 20, panel_y + 65),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (180, 180, 180),
            1
        )

        cv2.putText(
            frame,
            gesture_1,
            (panel_x + 20, panel_y + 90),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7,
            (255, 255, 0),
            2
        )

        cv2.putText(
            frame,
            f"Fingers: {fingers_1}",
            (panel_x + 20, panel_y + 115),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (255, 255, 255),
            1
        )


        # ========================================================
        # HAND 2
        # ========================================================

        cv2.putText(
            frame,
            "HAND 2",
            (panel_x + 20, panel_y + 155),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (180, 180, 180),
            1
        )

        cv2.putText(
            frame,
            gesture_2,
            (panel_x + 20, panel_y + 180),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.7,
            (255, 255, 0),
            2
        )

        cv2.putText(
            frame,
            f"Fingers: {fingers_2}",
            (panel_x + 20, panel_y + 205),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (255, 255, 255),
            1
        )


        # ========================================================
        # TOTAL HANDS
        # ========================================================

        cv2.putText(
            frame,
            f"Hands Detected: {hands_detected}/2",
            (panel_x + 20, panel_y + 240),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (255, 255, 255),
            1
        )


        # ========================================================
        # FPS
        # ========================================================

        cv2.putText(
            frame,
            f"FPS: {int(fps)}",
            (panel_x + 20, panel_y + 260),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.5,
            (255, 255, 255),
            1
        )


        # ========================================================
        # BOTTOM STATUS
        # ========================================================

        cv2.putText(
            frame,
            "REAL-TIME COMPUTER VISION",
            (30, h - 25),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.55,
            (180, 180, 180),
            1
        )


        # ========================================================
        # SHOW
        # ========================================================

        cv2.imshow(
            "SignVision AI - Two Hand Detection",
            frame
        )


        # ========================================================
        # EXIT
        # ========================================================

        if cv2.waitKey(1) & 0xFF == ord("q"):
            break


    # ============================================================
    # CLEANUP
    # ============================================================

    cap.release()

    cv2.destroyAllWindows()

    print("SignVision AI Stopped.")

if __name__ == "__main__":
    run_desktop_app()
