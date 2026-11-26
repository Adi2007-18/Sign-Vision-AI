import cv2
import mediapipe as mp
from mediapipe.tasks import python
from mediapipe.tasks.python import vision
import math


# ============================================================
# SIGNVISION AI
# AI-Powered Real-Time Hand Sign Detection
# Step 2.2 - Gesture Recognition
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
    min_hand_detection_confidence=0.5,
    min_hand_presence_confidence=0.5,
    min_tracking_confidence=0.5,
)

detector = vision.HandLandmarker.create_from_options(options)


# ============================================================
# OPEN WEBCAM
# ============================================================

cap = cv2.VideoCapture(0)

if not cap.isOpened():
    print("Cannot open webcam")
    exit()

frame_timestamp = 0

print("SignVision AI Started...")


# ============================================================
# CALCULATE ANGLE
# ============================================================

def calculate_angle(point_a, point_b, point_c):

    vector_ba_x = point_a.x - point_b.x
    vector_ba_y = point_a.y - point_b.y

    vector_bc_x = point_c.x - point_b.x
    vector_bc_y = point_c.y - point_b.y

    dot_product = (
        vector_ba_x * vector_bc_x
        + vector_ba_y * vector_bc_y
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
# CHECK FINGER
# ============================================================

def is_finger_open(hand, base, middle, tip):

    angle = calculate_angle(
        hand[base],
        hand[middle],
        hand[tip]
    )

    return angle > 150


# ============================================================
# CHECK THUMB
# ============================================================

def is_thumb_open(hand):

    angle_1 = calculate_angle(
        hand[1],
        hand[2],
        hand[3]
    )

    angle_2 = calculate_angle(
        hand[2],
        hand[3],
        hand[4]
    )

    return angle_1 > 130 and angle_2 > 130


# ============================================================
# GET FINGER STATES
# ============================================================

def get_finger_states(hand):

    thumb = is_thumb_open(hand)

    index = is_finger_open(
        hand, 5, 6, 8
    )

    middle = is_finger_open(
        hand, 9, 10, 12
    )

    ring = is_finger_open(
        hand, 13, 14, 16
    )

    pinky = is_finger_open(
        hand, 17, 18, 20
    )

    return [
        thumb,
        index,
        middle,
        ring,
        pinky
    ]


# ============================================================
# COUNT FINGERS
# ============================================================

def count_fingers(states):

    return sum(states)


# ============================================================
# GESTURE RECOGNITION
# ============================================================

def recognize_gesture(states):

    thumb, index, middle, ring, pinky = states

    fingers = count_fingers(states)


    # --------------------------------------------------------
    # FIST
    # --------------------------------------------------------

    if fingers == 0:
        return "FIST"


    # --------------------------------------------------------
    # ONE
    # --------------------------------------------------------

    if (
        not thumb
        and index
        and not middle
        and not ring
        and not pinky
    ):
        return "ONE"


    # --------------------------------------------------------
    # PEACE
    # --------------------------------------------------------

    if (
        not thumb
        and index
        and middle
        and not ring
        and not pinky
    ):
        return "PEACE"


    # --------------------------------------------------------
    # THREE
    # --------------------------------------------------------

    if (
        thumb
        and index
        and middle
        and not ring
        and not pinky
    ):
        return "THREE"


    # --------------------------------------------------------
    # OPEN PALM
    # --------------------------------------------------------

    if fingers == 5:
        return "OPEN PALM"


    # --------------------------------------------------------
    # FOUR
    # --------------------------------------------------------

    if (
        not thumb
        and index
        and middle
        and ring
        and pinky
    ):
        return "FOUR"


    # --------------------------------------------------------
    # UNKNOWN
    # --------------------------------------------------------

    return "UNKNOWN"


# ============================================================
# MAIN LOOP
# ============================================================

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


    # BGR → RGB

    rgb = cv2.cvtColor(
        frame,
        cv2.COLOR_BGR2RGB
    )


    # MediaPipe image

    mp_image = mp.Image(
        image_format=mp.ImageFormat.SRGB,
        data=rgb
    )


    # Detect hands

    result = detector.detect_for_video(
        mp_image,
        frame_timestamp
    )

    frame_timestamp += 1


    # ========================================================
    # PROCESS HANDS
    # ========================================================

    if result.hand_landmarks:

        hands_detected = len(
            result.hand_landmarks
        )


        for hand_index, hand in enumerate(
            result.hand_landmarks
        ):


            # Get finger states

            states = get_finger_states(
                hand
            )


            # Count fingers

            fingers = count_fingers(
                states
            )


            # Recognize gesture

            gesture = recognize_gesture(
                states
            )


            print(
                f"Hand {hand_index + 1}: "
                f"{gesture} | "
                f"Fingers: {fingers}"
            )


            # =================================================
            # DRAW LANDMARKS
            # =================================================

            for landmark in hand:

                x = int(
                    landmark.x * w
                )

                y = int(
                    landmark.y * h
                )


                # Neon cyan

                cv2.circle(
                    frame,
                    (x, y),
                    6,
                    (255, 255, 0),
                    -1
                )


                # Dark center

                cv2.circle(
                    frame,
                    (x, y),
                    2,
                    (0, 0, 0),
                    -1
                )


            # =================================================
            # DISPLAY FINGER COUNT
            # =================================================

            text_y = 85 + (
                hand_index * 80
            )


            cv2.putText(
                frame,
                f"Fingers: {fingers}",
                (30, text_y),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.75,
                (255, 255, 0),
                2
            )


            # =================================================
            # DISPLAY GESTURE
            # =================================================

            cv2.putText(
                frame,
                f"Gesture: {gesture}",
                (30, text_y + 35),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.75,
                (255, 255, 0),
                2
            )


    else:

        hands_detected = 0


    # ========================================================
    # TITLE
    # ========================================================

    cv2.putText(
        frame,
        "SIGNVISION AI",
        (30, 40),
        cv2.FONT_HERSHEY_SIMPLEX,
        1,
        (255, 255, 0),
        2
    )


    # ========================================================
    # HAND COUNT
    # ========================================================

    cv2.putText(
        frame,
        f"Hands Detected: {hands_detected}",
        (30, h - 25),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.7,
        (255, 255, 0),
        2
    )


    # ========================================================
    # SHOW CAMERA
    # ========================================================

    cv2.imshow(
        "SignVision AI - Hand Sign Detection",
        frame
    )


    # ========================================================
    # EXIT WITH Q
    # ========================================================

    if cv2.waitKey(1) & 0xFF == ord("q"):
        break


# ============================================================
# CLEANUP
# ============================================================

cap.release()

cv2.destroyAllWindows()

print("SignVision AI Stopped.")