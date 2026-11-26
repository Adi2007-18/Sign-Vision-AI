from flask import Flask, render_template, request, jsonify
import cv2
import numpy as np
import base64
from dotenv import load_dotenv

from detector import detect_hands, reset_tracker


# ============================================================
# SIGNVISION AI
# Flask + MediaPipe VIDEO Backend
# ============================================================

load_dotenv()

app = Flask(__name__)


# ============================================================
# STANDALONE PAGE ROUTES
# ============================================================

@app.route("/")
def home():
    return render_template("landing.html")


@app.route("/studio")
def studio():
    return render_template("studio.html")


@app.route("/challenge")
def challenge():
    return render_template("challenge.html")


@app.route("/draw")
def draw():
    return render_template("draw.html")


@app.route("/learn")
def learn():
    return render_template("learn.html")


@app.route("/recordings")
def recordings():
    return render_template("recordings.html")


@app.route("/history")
def history():
    return render_template("history.html")


# ============================================================
# RESET TRACKER API
# ============================================================

@app.route("/reset", methods=["POST"])
def reset():
    reset_tracker()
    return jsonify({"success": True, "message": "Tracker and smoothing reset successfully"})


# ============================================================
# AI DETECTION API (VIDEO MODE)
# ============================================================

@app.route("/detect", methods=["POST"])
def detect():
    try:
        data = request.json
        if not data or "image" not in data:
            return jsonify({"success": False, "error": "No image payload provided"}), 400

        image_data = data["image"]
        client_timestamp = data.get("timestamp")

        # Strip Base64 header if present
        if "," in image_data:
            image_data = image_data.split(",")[1]

        # Decode Base64 into bytes and numpy buffer
        image_bytes = base64.b64decode(image_data)
        image_array = np.frombuffer(image_bytes, np.uint8)

        # Decode image
        frame = cv2.imdecode(image_array, cv2.IMREAD_COLOR)
        if frame is None:
            return jsonify({
                "success": False,
                "error": "Could not decode image"
            })

        # OpenCV BGR -> RGB for MediaPipe
        rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)

        # Run SignVision AI Video Tracking Engine
        result = detect_hands(rgb, client_timestamp=client_timestamp)

        # Send rich telemetry to browser
        return jsonify({
            "success": True,
            "hands_detected": result["hands_detected"],
            "hands": result["hands"],
            "timestamp_ms": result.get("timestamp_ms")
        })
        

    except Exception as e:
        print("Detection error:", e)
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500


# ============================================================
# START SERVER
# ============================================================

if __name__ == "__main__":
    print("-----------------------------------------")
    print("       SIGNVISION AI ENTERPRISE SERVER")
    print("-----------------------------------------")
    print("Video Tracking Mode: ACTIVE")
    print("")
    print("Open in browser:")
    print("http://127.0.0.1:5000")
    print("-----------------------------------------")

    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )