// ============================================================
// SIGNVISION AI — ENTERPRISE CLIENT ENGINE
// Video Tracking Mode + HUD Canvas + Air Drawing + Game & Audio
// ============================================================

// DOM Elements: Viewport & Canvases
const camera = document.getElementById("camera");
const landmarkCanvas = document.getElementById("landmarkCanvas");
const airCanvas = document.getElementById("airCanvas");
const landmarkCtx = landmarkCanvas ? landmarkCanvas.getContext("2d") : null;
const airCtx = airCanvas ? airCanvas.getContext("2d") : null;
const cameraViewport = document.getElementById("cameraViewport");
const cameraMessage = document.getElementById("cameraMessage");

// Controls & Buttons
const startButton = document.getElementById("startCamera");
const stopButton = document.getElementById("stopCamera");
const flipButton = document.getElementById("flipCamera");
const btnScreenshot = document.getElementById("btnScreenshot");
const btnRecord = document.getElementById("btnRecord");
const recordBtnText = document.getElementById("recordBtnText");
const btnToggleLandmarks = document.getElementById("btnToggleLandmarks");
const btnToggleAudio = document.getElementById("btnToggleAudio");
const audioIcon = document.getElementById("audioIcon");
const recordingBadge = document.getElementById("recordingBadge");
const recordTimer = document.getElementById("recordTimer");
const airDrawBadge = document.getElementById("airDrawBadge");
const airStateIcon = document.getElementById("airStateIcon");
const airStateText = document.getElementById("airStateText");

// Telemetry Elements
const gestureElement = document.getElementById("gesture");
const rawGestureText = document.getElementById("rawGestureText");
const handednessTag = document.getElementById("handednessTag");
const confidenceElement = document.getElementById("confidence");
const confidenceBar = document.getElementById("confidenceBar");
const palmScale = document.getElementById("palmScale");
const handsElement = document.getElementById("hands");
const fingersElement = document.getElementById("fingers");
const fpsElement = document.getElementById("fps");
const latencyElement = document.getElementById("latency");
const trackingStatus = document.getElementById("trackingStatus");
const viewportModeTag = document.getElementById("viewportModeTag");

// Dual Hand Telemetry Elements
const hand1Element = document.getElementById("hand1");
const hand2Element = document.getElementById("hand2");
const hand1Type = document.getElementById("hand1Type");
const hand2Type = document.getElementById("hand2Type");
const hand1Fingers = document.getElementById("hand1Fingers");
const hand2Fingers = document.getElementById("hand2Fingers");
const hand1AngleIndex = document.getElementById("hand1AngleIndex");
const hand1AngleMiddle = document.getElementById("hand1AngleMiddle");
const hand2AngleIndex = document.getElementById("hand2AngleIndex");
const hand2AngleMiddle = document.getElementById("hand2AngleMiddle");

// Air Draw Palette Elements
const airDrawPalette = document.getElementById("airDrawPalette");
const colorSwatches = document.querySelectorAll(".color-swatch");
const sizeButtons = document.querySelectorAll(".size-btn");
const btnClearCanvas = document.getElementById("btnClearCanvas");
const btnUndoCanvas = document.getElementById("btnUndoCanvas");
const btnSaveArtwork = document.getElementById("btnSaveArtwork");

// Learn Mode Elements
const modeLearnPanel = document.getElementById("modeLearn");
const targetSignName = document.getElementById("targetSignName");
const targetSignSymbol = document.getElementById("targetSignSymbol");
const targetInstructions = document.getElementById("targetInstructions");
const matchPercentage = document.getElementById("matchPercentage");
const matchBar = document.getElementById("matchBar");
const holdTimerText = document.getElementById("holdTimerText");
const guidanceText = document.getElementById("guidanceText");
const guidanceBox = document.getElementById("guidanceBox");
const learnMasteredCount = document.getElementById("learnMasteredCount");
const btnPrevSign = document.getElementById("btnPrevSign");
const btnNextSign = document.getElementById("btnNextSign");
const signPills = document.querySelectorAll(".sign-pill");

// Challenge Game Elements
const modeChallengePanel = document.getElementById("modeChallenge");
const gameStartOverlay = document.getElementById("gameStartOverlay");
const gamePlayArea = document.getElementById("gamePlayArea");
const btnStartGame = document.getElementById("btnStartGame");
const gameTimer = document.getElementById("gameTimer");
const gameScore = document.getElementById("gameScore");
const gameStreak = document.getElementById("gameStreak");
const gameHighScore = document.getElementById("gameHighScore");
const gameTargetSign = document.getElementById("gameTargetSign");
const gameTargetEmoji = document.getElementById("gameTargetEmoji");
const gamePromptBar = document.getElementById("gamePromptBar");
const gameFeedback = document.getElementById("gameFeedback");

// History Elements
const historyTableBody = document.getElementById("historyTableBody");
const btnExportCSV = document.getElementById("btnExportCSV");
const btnExportJSON = document.getElementById("btnExportJSON");
const btnClearHistory = document.getElementById("btnClearHistory");

// Mode Tabs
const navTabs = document.querySelectorAll(".nav-tab");
const modePanels = document.querySelectorAll(".mode-panel");

// ============================================================
// STATE VARIABLES
// ============================================================
let cameraStream = null;
let detectionRunning = false;
let processingFrame = false;
let isFlipped = true;
let showLandmarks = true;
let soundEnabled = true;
let activeMode = "studio"; // studio | airdraw | learn | challenge | history

// Performance & Timing
let lastDetectionTime = performance.now();
let frameCounter = 0;
let currentFPS = 0;
let lastServerTimestamp = 0;

// Hidden capture buffer canvas
const captureCanvas = document.createElement("canvas");
const captureContext = captureCanvas.getContext("2d");

// Hand Skeleton Connections Definition (21 points)
const SKELETON_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
    [0, 5], [5, 6], [6, 7], [7, 8],       // Index
    [0, 9], [9, 10], [10, 11], [11, 12],  // Middle
    [0, 13], [13, 14], [14, 15], [15, 16],// Ring
    [0, 17], [17, 18], [18, 19], [19, 20],// Pinky
    [5, 9], [9, 13], [13, 17], [0, 17]    // Palm Arch
];

// ============================================================
// WEB AUDIO SYNTHESIZER (PROCEDURAL SOUND FX)
// ============================================================
let audioCtx = null;

function getAudioContext() {
    if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {
            audioCtx = new AudioContextClass();
        }
    }
    if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume();
    }
    return audioCtx;
}

function playSound(type) {
    if (!soundEnabled) return;
    try {
        const ctx = getAudioContext();
        if (!ctx) return;
        const now = ctx.currentTime;

        if (type === "click") {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(800, now);
            osc.frequency.exponentialRampToValueAtTime(400, now + 0.05);
            gain.gain.setValueAtTime(0.15, now);
            gain.gain.linearRampToValueAtTime(0.01, now + 0.05);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.05);
        } else if (type === "success") {
            // Harmonic chime: C5 (523.25), E5 (659.25), G5 (783.99), C6 (1046.50)
            [523.25, 659.25, 783.99, 1046.50].forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "triangle";
                osc.frequency.setValueAtTime(freq, now + idx * 0.06);
                gain.gain.setValueAtTime(0.2, now + idx * 0.06);
                gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.35);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + idx * 0.06);
                osc.stop(now + idx * 0.06 + 0.35);
            });
        } else if (type === "countdown") {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "square";
            osc.frequency.setValueAtTime(950, now);
            gain.gain.setValueAtTime(0.1, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 0.08);
        } else if (type === "gameover") {
            const notes = [440, 392, 349, 311];
            notes.forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = "sawtooth";
                osc.frequency.setValueAtTime(freq, now + idx * 0.12);
                gain.gain.setValueAtTime(0.18, now + idx * 0.12);
                gain.gain.linearRampToValueAtTime(0.01, now + idx * 0.12 + 0.2);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + idx * 0.12);
                osc.stop(now + idx * 0.12 + 0.2);
            });
        }
    } catch (e) {
        console.warn("Audio synth warning:", e);
    }
}

// ============================================================
// CAMERA INITIALIZATION & TRACKING LOOP
// ============================================================
async function startCamera() {
    try {
        cameraStream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 640 },
                height: { ideal: 480 },
                facingMode: "user"
            },
            audio: false
        });

        camera.srcObject = cameraStream;
        await camera.play();

        // Sync overlay canvas sizes with actual video dimensions
        updateCanvasDimensions();

        if (cameraMessage) cameraMessage.style.display = "none";
        startButton.innerHTML = '<span class="btn-icon">●</span> ACTIVE';
        startButton.classList.add("active");
        detectionRunning = true;
        trackingStatus.textContent = "VIDEO TRACKING";
        trackingStatus.style.color = "#00ff66";

        // Reset server tracker state
        fetch("/reset", { method: "POST" }).catch(() => {});

        playSound("click");
        requestAnimationFrame(detectionLoop);
    } catch (error) {
        console.error("Camera access error:", error);
        alert("Unable to access camera. Please allow camera permissions in your browser.");
    }
}

function stopCamera() {
    detectionRunning = false;
    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
        cameraStream = null;
    }
    camera.srcObject = null;
    if (cameraMessage) cameraMessage.style.display = "flex";
    startButton.innerHTML = '<span class="btn-icon">▶</span> START CAMERA';
    startButton.classList.remove("active");
    trackingStatus.textContent = "OFFLINE";
    trackingStatus.style.color = "#8290a8";

    // Clear canvases
    if (landmarkCtx) landmarkCtx.clearRect(0, 0, landmarkCanvas.width, landmarkCanvas.height);

    resetUI();
    playSound("click");
}

function updateCanvasDimensions() {
    const width = camera.videoWidth || 640;
    const height = camera.videoHeight || 480;
    if (landmarkCanvas) {
        landmarkCanvas.width = width;
        landmarkCanvas.height = height;
    }
    if (airCanvas && (airCanvas.width !== width || airCanvas.height !== height)) {
        // Preserve drawing buffer when resizing
        const tempCanvas = document.createElement("canvas");
        tempCanvas.width = airCanvas.width;
        tempCanvas.height = airCanvas.height;
        const tempCtx = tempCanvas.getContext("2d");
        tempCtx.drawImage(airCanvas, 0, 0);

        airCanvas.width = width;
        airCanvas.height = height;
        airCtx.drawImage(tempCanvas, 0, 0);
    }
    captureCanvas.width = width;
    captureCanvas.height = height;
}

// ============================================================
// CONTINUOUS DETECTION LOOP (VIDEO MODE STREAMING)
// ============================================================
async function detectionLoop() {
    if (!detectionRunning) return;

    if (!processingFrame && camera.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        processingFrame = true;
        const startTime = performance.now();
        await sendFrameToAI(startTime);
        processingFrame = false;
    }

    requestAnimationFrame(detectionLoop);
}

async function sendFrameToAI(clientStartTime) {
    try {
        updateCanvasDimensions();

        // Draw current video frame to hidden buffer canvas
        captureContext.save();
        if (isFlipped) {
            captureContext.translate(captureCanvas.width, 0);
            captureContext.scale(-1, 1);
        }
        captureContext.drawImage(camera, 0, 0, captureCanvas.width, captureCanvas.height);
        captureContext.restore();

        const imageData = captureCanvas.toDataURL("image/jpeg", 0.65);
        const clientTimestampMs = Math.round(performance.now());

        const response = await fetch("/detect", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                image: imageData,
                timestamp: clientTimestampMs
            })
        });

        const data = await response.json();
        const latency = Math.round(performance.now() - clientStartTime);
        if (latencyElement) latencyElement.textContent = `${latency}ms`;

        if (data.success) {
            lastServerTimestamp = data.timestamp_ms;
            handleDetectionResult(data);
        }
    } catch (error) {
        console.warn("Detection telemetry error:", error);
    }
}

// ============================================================
// PROCESS DETECTION RESULTS
// ============================================================
function handleDetectionResult(data) {
    const hands = data.hands || [];
    const handsDetected = data.hands_detected || 0;

    // 1. Update Futuristic Landmark Visualizer
    if (showLandmarks && landmarkCtx) {
        drawLandmarksHUD(hands);
    } else if (landmarkCtx) {
        landmarkCtx.clearRect(0, 0, landmarkCanvas.width, landmarkCanvas.height);
    }

    // 2. Dispatch to Active Workspace
    if (activeMode === "studio") {
        updateStudioDashboard(data);
    } else if (activeMode === "airdraw") {
        updateAirDraw(hands);
    } else if (activeMode === "learn") {
        updateLearnASL(hands);
    } else if (activeMode === "challenge") {
        updateChallengeGame(hands);
    }

    // 3. Log each detected hand independently
    hands.forEach(logGestureHistory);

    // 4. Update FPS Counter
    updateFPS();
}

function drawLandmarksHUD(hands) {
    landmarkCtx.clearRect(0, 0, landmarkCanvas.width, landmarkCanvas.height);
    if (!hands || hands.length === 0) return;

    const w = landmarkCanvas.width;
    const h = landmarkCanvas.height;

    // Finger color map for 21 landmarks
    // 0: Wrist, 1-4: Thumb, 5-8: Index, 9-12: Middle, 13-16: Ring, 17-20: Pinky
    const FINGER_COLORS = {
        wrist: "#ffffff",
        thumb: "#00eaff",
        index: "#00ff66",
        middle: "#ffe600",
        ring: "#ff0055",
        pinky: "#b026ff"
    };

    function getLandmarkColor(idx) {
        if (idx === 0) return FINGER_COLORS.wrist;
        if (idx >= 1 && idx <= 4) return FINGER_COLORS.thumb;
        if (idx >= 5 && idx <= 8) return FINGER_COLORS.index;
        if (idx >= 9 && idx <= 12) return FINGER_COLORS.middle;
        if (idx >= 13 && idx <= 16) return FINGER_COLORS.ring;
        return FINGER_COLORS.pinky;
    }

    hands.forEach((handObj, hIdx) => {
        const landmarks = handObj.landmarks;
        if (!landmarks || landmarks.length < 21) return;

        const isLeft = handObj.handedness === "Left";
        const primaryColor = isLeft ? "#00eaff" : "#ffe600";
        const boneGlowColor = isLeft ? "rgba(0, 234, 255, 0.8)" : "rgba(255, 230, 0, 0.8)";

        // Convert 21 normalized coordinates to canvas space
        const pts = landmarks.map(lm => ({
            x: lm.x * w,
            y: lm.y * h,
            z: lm.z
        }));

        // ----------------------------------------------------
        // 1. COMPUTE HAND BOUNDING BOX
        // ----------------------------------------------------
        let minX = w, maxX = 0, minY = h, maxY = 0;
        pts.forEach(p => {
            if (p.x < minX) minX = p.x;
            if (p.x > maxX) maxX = p.x;
            if (p.y < minY) minY = p.y;
            if (p.y > maxY) maxY = p.y;
        });
        const pad = 24;
        minX = Math.max(0, minX - pad);
        maxX = Math.min(w, maxX + pad);
        minY = Math.max(0, minY - pad);
        maxY = Math.min(h, maxY + pad);
        const boxWidth = Math.round(maxX - minX);
        const boxHeight = Math.round(maxY - minY);

        // ----------------------------------------------------
        // 2. DRAW HAND BOUNDING BOX (TECH RETICLES & CORNERS)
        // ----------------------------------------------------
        landmarkCtx.save();
        // Semi-transparent tech background
        landmarkCtx.fillStyle = isLeft ? "rgba(0, 234, 255, 0.04)" : "rgba(255, 230, 0, 0.04)";
        landmarkCtx.fillRect(minX, minY, boxWidth, boxHeight);

        // Bounding box border
        landmarkCtx.strokeStyle = isLeft ? "rgba(0, 234, 255, 0.35)" : "rgba(255, 230, 0, 0.35)";
        landmarkCtx.lineWidth = 1;
        landmarkCtx.setLineDash([4, 4]);
        landmarkCtx.strokeRect(minX, minY, boxWidth, boxHeight);
        landmarkCtx.setLineDash([]); // Reset dash

        // 4 Solid Sci-Fi Corner Brackets
        const cornerLen = 18;
        landmarkCtx.strokeStyle = primaryColor;
        landmarkCtx.lineWidth = 2.5;
        landmarkCtx.shadowColor = primaryColor;
        landmarkCtx.shadowBlur = 10;

        // Top-Left
        landmarkCtx.beginPath();
        landmarkCtx.moveTo(minX, minY + cornerLen);
        landmarkCtx.lineTo(minX, minY);
        landmarkCtx.lineTo(minX + cornerLen, minY);
        landmarkCtx.stroke();

        // Top-Right
        landmarkCtx.beginPath();
        landmarkCtx.moveTo(maxX - cornerLen, minY);
        landmarkCtx.lineTo(maxX, minY);
        landmarkCtx.lineTo(maxX, minY + cornerLen);
        landmarkCtx.stroke();

        // Bottom-Left
        landmarkCtx.beginPath();
        landmarkCtx.moveTo(minX, maxY - cornerLen);
        landmarkCtx.lineTo(minX, maxY);
        landmarkCtx.lineTo(minX + cornerLen, maxY);
        landmarkCtx.stroke();

        // Bottom-Right
        landmarkCtx.beginPath();
        landmarkCtx.moveTo(maxX - cornerLen, maxY);
        landmarkCtx.lineTo(maxX, maxY);
        landmarkCtx.lineTo(maxX, maxY - cornerLen);
        landmarkCtx.stroke();
        landmarkCtx.restore();

        // ----------------------------------------------------
        // 3. GESTURE LABEL (PROMINENT FLOATING BADGE ABOVE HAND)
        // ----------------------------------------------------
        landmarkCtx.save();
        const gestureText = `GESTURE: ${handObj.gesture}`;
        landmarkCtx.font = "bold 13px Orbitron, sans-serif";
        const textMetrics = landmarkCtx.measureText(gestureText);
        const badgeW = textMetrics.width + 24;
        const badgeH = 26;
        const badgeX = minX;
        const badgeY = Math.max(badgeH + 4, minY - 10);

        // Pill Background
        landmarkCtx.fillStyle = "rgba(6, 12, 28, 0.92)";
        landmarkCtx.strokeStyle = primaryColor;
        landmarkCtx.lineWidth = 1.5;
        landmarkCtx.shadowColor = primaryColor;
        landmarkCtx.shadowBlur = 12;

        landmarkCtx.beginPath();
        landmarkCtx.roundRect(badgeX, badgeY - badgeH, badgeW, badgeH, 6);
        landmarkCtx.fill();
        landmarkCtx.stroke();

        // Gesture Text
        landmarkCtx.fillStyle = primaryColor;
        landmarkCtx.shadowBlur = 0;
        landmarkCtx.fillText(gestureText, badgeX + 12, badgeY - 8);
        landmarkCtx.restore();

        // ----------------------------------------------------
        // 4. HAND TRACKING STATUS (TEMPORAL TRACKING BADGE)
        // ----------------------------------------------------
        landmarkCtx.save();
        const confPct = Math.round(handObj.confidence * 100);
        const statusText = `● TRACKING: ACTIVE [TEMPORAL LOCK] | ${handObj.handedness.toUpperCase()} (${confPct}%)`;
        landmarkCtx.font = "bold 10px Rajdhani, sans-serif";
        const statusMetrics = landmarkCtx.measureText(statusText);
        const statusW = statusMetrics.width + 18;
        const statusH = 20;
        const statusX = minX;
        const statusY = maxY + statusH + 4;

        landmarkCtx.fillStyle = "rgba(4, 9, 20, 0.88)";
        landmarkCtx.strokeStyle = "#00ff66";
        landmarkCtx.lineWidth = 1;
        landmarkCtx.beginPath();
        landmarkCtx.roundRect(statusX, statusY - statusH, statusW, statusH, 4);
        landmarkCtx.fill();
        landmarkCtx.stroke();

        // Green active tracking dot & label
        landmarkCtx.fillStyle = "#00ff66";
        landmarkCtx.fillText(statusText, statusX + 8, statusY - 5);
        landmarkCtx.restore();

        // ----------------------------------------------------
        // 5. CONNECTING LINES (CYBERNETIC SKELETON WITH GLOW)
        // ----------------------------------------------------
        landmarkCtx.save();
        landmarkCtx.shadowColor = boneGlowColor;
        landmarkCtx.shadowBlur = 8;
        landmarkCtx.lineWidth = 2.5;

        SKELETON_CONNECTIONS.forEach(([start, end]) => {
            const p1 = pts[start];
            const p2 = pts[end];
            const segColor = getLandmarkColor(end);

            landmarkCtx.beginPath();
            landmarkCtx.moveTo(p1.x, p1.y);
            landmarkCtx.lineTo(p2.x, p2.y);
            landmarkCtx.strokeStyle = segColor;
            landmarkCtx.stroke();
        });
        landmarkCtx.restore();

        // ----------------------------------------------------
        // 6. 21 LANDMARK POINTS (GLOWING NODES & RETICLES)
        // ----------------------------------------------------
        landmarkCtx.save();
        pts.forEach((p, idx) => {
            const isFingertip = [4, 8, 12, 16, 20].includes(idx);
            const isWrist = idx === 0;
            const nodeColor = getLandmarkColor(idx);
            const radius = isFingertip ? 7 : (isWrist ? 6 : 4.5);

            // Outer Radiant Glow Halo
            landmarkCtx.beginPath();
            landmarkCtx.arc(p.x, p.y, radius + 5, 0, Math.PI * 2);
            landmarkCtx.fillStyle = nodeColor;
            landmarkCtx.globalAlpha = 0.25;
            landmarkCtx.fill();
            landmarkCtx.globalAlpha = 1.0;

            // Main Joint Circle with Glow
            landmarkCtx.shadowColor = nodeColor;
            landmarkCtx.shadowBlur = 12;
            landmarkCtx.beginPath();
            landmarkCtx.arc(p.x, p.y, radius, 0, Math.PI * 2);
            landmarkCtx.fillStyle = nodeColor;
            landmarkCtx.fill();

            // Inner Bright White Core
            landmarkCtx.shadowBlur = 0;
            landmarkCtx.beginPath();
            landmarkCtx.arc(p.x, p.y, radius * 0.4, 0, Math.PI * 2);
            landmarkCtx.fillStyle = "#ffffff";
            landmarkCtx.fill();

            // Fingertip Outer Target Ring & Reticle
            if (isFingertip) {
                landmarkCtx.beginPath();
                landmarkCtx.arc(p.x, p.y, radius + 8, 0, Math.PI * 2);
                landmarkCtx.strokeStyle = nodeColor;
                landmarkCtx.lineWidth = 1.2;
                landmarkCtx.stroke();

                // Crosshair tick marks on fingertips
                const tick = 4;
                landmarkCtx.beginPath();
                landmarkCtx.moveTo(p.x - radius - 8 - tick, p.y);
                landmarkCtx.lineTo(p.x - radius - 8, p.y);
                landmarkCtx.moveTo(p.x + radius + 8, p.y);
                landmarkCtx.lineTo(p.x + radius + 8 + tick, p.y);
                landmarkCtx.moveTo(p.x, p.y - radius - 8 - tick);
                landmarkCtx.lineTo(p.x, p.y - radius - 8);
                landmarkCtx.moveTo(p.x, p.y + radius + 8);
                landmarkCtx.lineTo(p.x, p.y + radius + 8 + tick);
                landmarkCtx.strokeStyle = "#ffffff";
                landmarkCtx.lineWidth = 1;
                landmarkCtx.stroke();
            }
        });
        landmarkCtx.restore();
    });
}

// ============================================================
// STUDIO DASHBOARD TELEMETRY UPDATES
// ============================================================
function updateStudioDashboard(data) {
    const hands = [...(data.hands || [])].sort((first, second) => {
        const order = { Left: 0, Right: 1 };
        return (order[first.handedness] ?? 2) - (order[second.handedness] ?? 2);
    });
    const handsDetected = data.hands_detected || 0;

    handsElement.textContent = handsDetected;

    if (hands.length >= 1) {
        const h1 = hands[0];
        gestureElement.textContent = h1.gesture;
        rawGestureText.textContent = h1.raw_gesture;
        handednessTag.textContent = `${h1.handedness.toUpperCase()} HAND`;
        handednessTag.style.color = h1.handedness === "Left" ? "#00eaff" : "#ffe600";

        const confPct = Math.round(h1.confidence * 100);
        confidenceElement.textContent = `${confPct}%`;
        confidenceBar.style.width = `${confPct}%`;
        fingersElement.textContent = h1.fingers;
        palmScale.textContent = `${h1.palm_size}px`;

        // Update Hand 1 Card
        hand1Element.textContent = h1.gesture;
        hand1Type.textContent = h1.handedness;
        updateFingerChips(hand1Fingers, h1.states);
        if (h1.angles) {
            hand1AngleIndex.textContent = `${h1.angles.index}°`;
            hand1AngleMiddle.textContent = `${h1.angles.middle}°`;
        }
    } else {
        gestureElement.textContent = "WAITING...";
        rawGestureText.textContent = "STANDBY";
        handednessTag.textContent = "NO HAND";
        confidenceElement.textContent = "--%";
        confidenceBar.style.width = "0%";
        fingersElement.textContent = "0";
        palmScale.textContent = "--";
        hand1Element.textContent = "NOT DETECTED";
        hand1Type.textContent = "--";
        resetFingerChips(hand1Fingers);
    }

    if (hands.length >= 2) {
        const h2 = hands[1];
        hand2Element.textContent = h2.gesture;
        hand2Type.textContent = h2.handedness;
        updateFingerChips(hand2Fingers, h2.states);
        if (h2.angles) {
            hand2AngleIndex.textContent = `${h2.angles.index}°`;
            hand2AngleMiddle.textContent = `${h2.angles.middle}°`;
        }
    } else {
        hand2Element.textContent = "NOT DETECTED";
        hand2Type.textContent = "--";
        resetFingerChips(hand2Fingers);
    }
}

function updateFingerChips(container, states) {
    if (!container || !states) return;
    const chips = container.querySelectorAll(".f-chip");
    chips.forEach(chip => {
        const finger = chip.getAttribute("data-finger");
        if (states[finger]) {
            chip.classList.add("active");
        } else {
            chip.classList.remove("active");
        }
    });
}

function resetFingerChips(container) {
    if (!container) return;
    container.querySelectorAll(".f-chip").forEach(c => c.classList.remove("active"));
}

// ============================================================
// AIR DRAWING ENGINE (VIRTUAL FINGER PAINTING)
// ============================================================
let brushColor = "#00eaff";
let brushSize = 8;
let isEraser = false;
let isDrawing = false;
let lastDrawPoint = null;
let strokeHistory = []; // For Undo functionality

function updateAirDraw(hands) {
    if (!airCtx) return;
    if (hands.length === 0) {
        lastDrawPoint = null;
        if (airDrawBadge) {
            airDrawBadge.style.display = "flex";
            airStateIcon.textContent = "❓";
            airStateText.textContent = "NO HAND";
        }
        return;
    }

    const hand = hands[0];
    const indexTip = hand.landmarks[8];
    const states = hand.states;

    const w = airCanvas.width;
    const h = airCanvas.height;
    const currentPoint = {
        x: indexTip.x * w,
        y: indexTip.y * h
    };

    // Gestural State Classifier:
    // Drawing Trigger: Index finger open, while Middle, Ring, Pinky are closed (ONE or POINTING)
    const wantsToDraw = states.index && !states.middle && !states.ring && !states.pinky;
    // Wipe / Clear Trigger: Fist with 0 fingers held
    const wantsToWipe = hand.fingers === 0;

    if (wantsToWipe) {
        if (airDrawBadge) {
            airDrawBadge.style.display = "flex";
            airStateIcon.textContent = "✊";
            airStateText.textContent = "FIST (WIPING)";
        }
        // Save current canvas snapshot before clearing
        saveStrokeState();
        airCtx.clearRect(0, 0, w, h);
        lastDrawPoint = null;
        return;
    }

    if (wantsToDraw) {
        if (airDrawBadge) {
            airDrawBadge.style.display = "flex";
            airStateIcon.textContent = "✏️";
            airStateText.textContent = "DRAWING";
            airDrawBadge.classList.add("drawing");
        }

        if (!isDrawing) {
            saveStrokeState();
            isDrawing = true;
        }

        if (lastDrawPoint) {
            airCtx.beginPath();
            airCtx.moveTo(lastDrawPoint.x, lastDrawPoint.y);
            airCtx.lineTo(currentPoint.x, currentPoint.y);

            if (isEraser) {
                airCtx.globalCompositeOperation = "destination-out";
                airCtx.lineWidth = brushSize * 2.5;
                airCtx.lineCap = "round";
                airCtx.lineJoin = "round";
                airCtx.stroke();
                airCtx.globalCompositeOperation = "source-over";
            } else {
                airCtx.strokeStyle = brushColor;
                airCtx.lineWidth = brushSize;
                airCtx.lineCap = "round";
                airCtx.lineJoin = "round";
                airCtx.shadowColor = brushColor;
                airCtx.shadowBlur = 10;
                airCtx.stroke();
            }
        }
        lastDrawPoint = currentPoint;
    } else {
        // Hover mode (Open Palm or other gestures)
        if (airDrawBadge) {
            airDrawBadge.style.display = "flex";
            airStateIcon.textContent = "🖐";
            airStateText.textContent = "HOVER";
            airDrawBadge.classList.remove("drawing");
        }
        isDrawing = false;
        lastDrawPoint = null;
    }
}

function saveStrokeState() {
    if (strokeHistory.length > 20) strokeHistory.shift();
    strokeHistory.push(airCtx.getImageData(0, 0, airCanvas.width, airCanvas.height));
}

function undoCanvas() {
    if (strokeHistory.length > 0) {
        const prev = strokeHistory.pop();
        airCtx.putImageData(prev, 0, 0);
        playSound("click");
    }
}

function clearCanvas() {
    saveStrokeState();
    airCtx.clearRect(0, 0, airCanvas.width, airCanvas.height);
    playSound("click");
}

function saveArtworkPNG() {
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = airCanvas.width;
    exportCanvas.height = airCanvas.height;
    const expCtx = exportCanvas.getContext("2d");

    // Dark backdrop for neon contrast
    expCtx.fillStyle = "#050812";
    expCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

    // Overlay air drawing
    expCtx.drawImage(airCanvas, 0, 0);

    // Watermark
    expCtx.font = "14px Orbitron, sans-serif";
    expCtx.fillStyle = "rgba(0, 234, 255, 0.6)";
    expCtx.fillText("SignVision AI • Air Canvas Artwork", 20, exportCanvas.height - 20);

    const link = document.createElement("a");
    link.download = `SignVision_Art_${Date.now()}.png`;
    link.href = exportCanvas.toDataURL("image/png");
    link.click();
    playSound("success");
}

// ============================================================
// LEARNING ASL TUTOR ENGINE
// ============================================================
const ASL_LESSONS = [
    {
        name: "PEACE / 'V'",
        symbol: "✌️",
        instructions: "Extend Index and Middle fingers upright in a V shape. Tuck thumb over folded ring and pinky fingers.",
        matchSign: "PEACE / 'V'"
    },
    {
        name: "OK / 'F'",
        symbol: "👌",
        instructions: "Touch the tips of your thumb and index finger to form a circle. Extend your middle, ring, and pinky upright.",
        matchSign: "OK / 'F'"
    },
    {
        name: "L (ASL)",
        symbol: "👆",
        instructions: "Extend thumb and index finger outward at a sharp 90-degree right angle. Fold middle, ring, and pinky into palm.",
        matchSign: "L (ASL)"
    },
    {
        name: "W (ASL)",
        symbol: "🖖",
        instructions: "Extend index, middle, and ring fingers spread apart to form a 'W'. Tuck thumb holding pinky down.",
        matchSign: "W (ASL)"
    },
    {
        name: "B (ASL)",
        symbol: "✋",
        instructions: "Hold all four fingers flat and straight together pointing upward. Fold thumb tightly across palm.",
        matchSign: "B (ASL)"
    },
    {
        name: "I (ASL)",
        symbol: "🤙",
        instructions: "Extend only your pinky finger straight upward. Fold index, middle, and ring into a tight fist with thumb over them.",
        matchSign: "I (ASL)"
    },
    {
        name: "A (ASL)",
        symbol: "✊",
        instructions: "Form a solid fist with all fingers folded. Rest thumb upright alongside the outer edge of your index finger.",
        matchSign: "A (ASL)"
    },
    {
        name: "THUMBS UP",
        symbol: "👍",
        instructions: "Make a tight fist and extend your thumb straight up toward the ceiling.",
        matchSign: "THUMBS UP"
    },
    {
        name: "ROCK",
        symbol: "🤘",
        instructions: "Extend index and pinky fingers upright. Fold middle and ring fingers down tightly.",
        matchSign: "ROCK"
    },
    {
        name: "I LOVE YOU",
        symbol: "🤟",
        instructions: "American Sign Language ILY: Extend thumb, index, and pinky fingers together while folding middle and ring.",
        matchSign: "I LOVE YOU"
    },
    {
        name: "CALL ME / 'Y'",
        symbol: "🤙",
        instructions: "Extend only your thumb and pinky fingers outward like a telephone receiver. Fold three center fingers.",
        matchSign: "CALL ME / 'Y'"
    },
    {
        name: "OPEN PALM",
        symbol: "🖐️",
        instructions: "Extend all 5 fingers fully spread outward facing directly into the camera.",
        matchSign: "OPEN PALM"
    }
];

let currentLessonIndex = 0;
let matchHoldStartTime = 0;
let masteredSigns = new Set();

function setupLearnMode() {
    const lesson = ASL_LESSONS[currentLessonIndex];
    targetSignName.textContent = lesson.name;
    targetSignSymbol.textContent = lesson.symbol;
    targetInstructions.textContent = lesson.instructions;
    matchHoldStartTime = 0;
    updateMatchMeter(0);
}

function updateLearnASL(hands) {
    if (hands.length === 0) {
        updateMatchMeter(0);
        guidanceText.textContent = "Place your hand in front of the camera";
        matchHoldStartTime = 0;
        return;
    }

    const currentHand = hands[0];
    const target = ASL_LESSONS[currentLessonIndex];
    const detected = currentHand.gesture;
    const isMatching = detected === target.matchSign;

    if (isMatching) {
        if (!matchHoldStartTime) {
            matchHoldStartTime = performance.now();
        }
        const holdDuration = performance.now() - matchHoldStartTime;
        const holdProgress = Math.min(1.0, holdDuration / 1200); // 1.2s confirmation
        const pct = Math.round(holdProgress * 100);

        updateMatchMeter(pct);
        guidanceText.textContent = `PERFECT POSE! Hold steady: ${Math.round((1200 - holdDuration) / 100) / 10}s`;

        if (holdDuration >= 1200) {
            // Mastered this sign!
            masteredSigns.add(target.name);
            learnMasteredCount.textContent = masteredSigns.size;
            playSound("success");
            guidanceText.textContent = "🌟 EXCELLENT! SIGN MASTERED!";

            // Advance to next lesson after short celebration
            setTimeout(() => {
                currentLessonIndex = (currentLessonIndex + 1) % ASL_LESSONS.length;
                setupLearnMode();
            }, 1000);
        }
    } else {
        matchHoldStartTime = 0;
        updateMatchMeter(15);
        guidanceText.textContent = `Detected "${detected}". Check the finger guide above!`;
    }
}

function updateMatchMeter(percent) {
    if (matchPercentage) matchPercentage.textContent = `${percent}%`;
    if (matchBar) matchBar.style.width = `${percent}%`;
}

// ============================================================
// CHALLENGE SPEEDRUN GAME ENGINE
// ============================================================
let gameRunning = false;
let gameSecondsLeft = 60;
let currentScore = 0;
let currentStreak = 0;
let highScore = parseInt(localStorage.getItem("signvision_highscore") || "0", 10);
let gameTargetItem = null;
let gameInterval = null;
let promptHoldStart = 0;

if (gameHighScore) gameHighScore.textContent = highScore;

function startGame() {
    gameRunning = true;
    gameSecondsLeft = 60;
    currentScore = 0;
    currentStreak = 0;
    gameScore.textContent = "0";
    gameStreak.textContent = "0x";
    gameTimer.textContent = "60s";

    gameStartOverlay.style.display = "none";
    gamePlayArea.style.display = "block";

    nextGamePrompt();
    playSound("click");

    clearInterval(gameInterval);
    gameInterval = setInterval(() => {
        gameSecondsLeft--;
        gameTimer.textContent = `${gameSecondsLeft}s`;

        if (gameSecondsLeft <= 10) {
            playSound("countdown");
            gameTimer.style.color = "#ff0055";
        }

        if (gameSecondsLeft <= 0) {
            endGame();
        }
    }, 1000);
}

function nextGamePrompt() {
    promptHoldStart = 0;
    const randomIndex = Math.floor(Math.random() * ASL_LESSONS.length);
    gameTargetItem = ASL_LESSONS[randomIndex];
    gameTargetSign.textContent = gameTargetItem.name;
    gameTargetEmoji.textContent = gameTargetItem.symbol;
    gameFeedback.textContent = `PERFORM [ ${gameTargetItem.name} ]`;
    gameFeedback.style.color = "#00eaff";
    if (gamePromptBar) gamePromptBar.style.width = "0%";
}

function updateChallengeGame(hands) {
    if (!gameRunning || !gameTargetItem) return;
    if (hands.length === 0) {
        promptHoldStart = 0;
        if (gamePromptBar) gamePromptBar.style.width = "0%";
        return;
    }

    const currentGesture = hands[0].gesture;
    if (currentGesture === gameTargetItem.matchSign) {
        if (!promptHoldStart) promptHoldStart = performance.now();
        const heldTime = performance.now() - promptHoldStart;
        const progress = Math.min(1.0, heldTime / 600); // 0.6s snap match
        if (gamePromptBar) gamePromptBar.style.width = `${Math.round(progress * 100)}%`;

        if (heldTime >= 600) {
            // Correct sign scored!
            currentStreak++;
            const points = 100 * Math.min(currentStreak, 5);
            currentScore += points;
            gameScore.textContent = currentScore;
            gameStreak.textContent = `${currentStreak}x`;
            gameFeedback.textContent = `+${points} SPEEDRUN HIT! 🔥`;
            gameFeedback.style.color = "#00ff66";
            playSound("success");

            if (currentScore > highScore) {
                highScore = currentScore;
                localStorage.setItem("signvision_highscore", highScore);
                gameHighScore.textContent = highScore;
            }

            nextGamePrompt();
        }
    } else {
        promptHoldStart = 0;
        if (gamePromptBar) gamePromptBar.style.width = "0%";
    }
}

function endGame() {
    gameRunning = false;
    clearInterval(gameInterval);
    playSound("gameover");
    alert(`⚡ GAME OVER!\nFinal Score: ${currentScore}\nLongest Streak: ${currentStreak}x\nPersonal Best: ${highScore}`);
    gameStartOverlay.style.display = "flex";
    gamePlayArea.style.display = "none";
}

// ============================================================
// GESTURE HISTORY TIMELINE & EXPORT
// ============================================================
let historyLogs = [];
const gestureHistoryState = new Map();

function logGestureHistory(handObj) {
    const gesture = handObj.gesture;
    if (gesture === "UNKNOWN" || gesture === "WAITING..." || gesture.includes("FINGERS")) return;

    const handKey = handObj.handedness || `Hand ${handObj.hand_index}`;
    const previous = gestureHistoryState.get(handKey);
    const now = Date.now();
    if (!previous || gesture !== previous.gesture) {
        if (previous && previous.startTime) {
            const durationSec = Math.round((now - previous.startTime) / 100) / 10;
            if (historyLogs.length > 0) {
                historyLogs[historyLogs.length - 1].duration = `${durationSec}s`;
            }
        }

        const logEntry = {
            time: new Date().toLocaleTimeString(),
            hand: handObj.handedness,
            gesture: gesture,
            duration: "Active...",
            confidence: `${Math.round(handObj.confidence * 100)}%`
        };

        historyLogs.unshift(logEntry);
        if (historyLogs.length > 100) historyLogs.pop();
        gestureHistoryState.set(handKey, { gesture, startTime: now });
        renderHistoryTable();
    }
}

function renderHistoryTable() {
    if (!historyTableBody) return;
    if (historyLogs.length === 0) {
        historyTableBody.innerHTML = '<tr class="empty-row"><td colspan="5">No gestures logged yet.</td></tr>';
        return;
    }

    historyTableBody.innerHTML = historyLogs.slice(0, 15).map(log => `
        <tr>
            <td>${log.time}</td>
            <td><span class="history-hand-badge ${log.hand.toLowerCase()}">${log.hand}</span></td>
            <td><strong>${log.gesture}</strong></td>
            <td>${log.duration}</td>
            <td><span class="history-conf">${log.confidence}</span></td>
        </tr>
    `).join("");
}

function exportHistoryCSV() {
    if (historyLogs.length === 0) {
        alert("No history logs available to export.");
        return;
    }
    const headers = ["Time", "Hand", "Gesture", "Duration", "Confidence"];
    const rows = historyLogs.map(l => [l.time, l.hand, l.gesture, l.duration, l.confidence]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(r => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `SignVision_History_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    playSound("click");
}

function exportHistoryJSON() {
    if (historyLogs.length === 0) {
        alert("No history logs available to export.");
        return;
    }
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(historyLogs, null, 2));
    const link = document.createElement("a");
    link.setAttribute("href", dataStr);
    link.setAttribute("download", `SignVision_History_${Date.now()}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    playSound("click");
}

function clearHistory() {
    historyLogs = [];
    gestureHistoryState.clear();
    renderHistoryTable();
    playSound("click");
}

// ============================================================
// SCREENSHOT & VIDEO RECORDING ENGINE
// ============================================================
function captureScreenshot() {
    const shotCanvas = document.createElement("canvas");
    shotCanvas.width = camera.videoWidth || 640;
    shotCanvas.height = camera.videoHeight || 480;
    const shotCtx = shotCanvas.getContext("2d");

    // 1. Draw camera frame
    shotCtx.save();
    if (isFlipped) {
        shotCtx.translate(shotCanvas.width, 0);
        shotCtx.scale(-1, 1);
    }
    shotCtx.drawImage(camera, 0, 0, shotCanvas.width, shotCanvas.height);
    shotCtx.restore();

    // 2. Overlay air drawing if present
    if (airCanvas) {
        shotCtx.drawImage(airCanvas, 0, 0);
    }

    // 3. Overlay landmark HUD if active
    if (showLandmarks && landmarkCanvas) {
        shotCtx.drawImage(landmarkCanvas, 0, 0);
    }

    // 4. Futuristic Watermark & Telemetry Banner
    shotCtx.fillStyle = "rgba(5, 8, 18, 0.75)";
    shotCtx.fillRect(0, shotCanvas.height - 38, shotCanvas.width, 38);

    shotCtx.font = "bold 13px Orbitron, sans-serif";
    shotCtx.fillStyle = "#00eaff";
    shotCtx.fillText("SIGNVISION AI ENTERPRISE", 20, shotCanvas.height - 15);

    shotCtx.font = "11px Inter, sans-serif";
    shotCtx.fillStyle = "#ffffff";
    const meta = `${new Date().toLocaleString()} | GESTURE: ${gestureElement.textContent} | CONF: ${confidenceElement.textContent}`;
    shotCtx.fillText(meta, shotCanvas.width - shotCtx.measureText(meta).width - 20, shotCanvas.height - 15);

    // Trigger instant PNG download
    const link = document.createElement("a");
    link.download = `SignVision_Snapshot_${Date.now()}.png`;
    link.href = shotCanvas.toDataURL("image/png");
    link.click();

    playSound("click");
}

// Video Recording via MediaRecorder
let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;
let recordTimerInterval = null;
let recordSeconds = 0;

function toggleRecording() {
    if (!isRecording) {
        startRecording();
    } else {
        stopRecording();
    }
}

function startRecording() {
    if (!cameraStream) {
        alert("Please start the camera before recording.");
        return;
    }

    const recCanvas = document.createElement("canvas");
    recCanvas.width = camera.videoWidth || 640;
    recCanvas.height = camera.videoHeight || 480;
    const recCtx = recCanvas.getContext("2d");

    // Continuous composite draw loop for recording stream
    let renderActive = true;
    function renderRecFrame() {
        if (!renderActive) return;
        recCtx.save();
        if (isFlipped) {
            recCtx.translate(recCanvas.width, 0);
            recCtx.scale(-1, 1);
        }
        recCtx.drawImage(camera, 0, 0, recCanvas.width, recCanvas.height);
        recCtx.restore();

        if (airCanvas) recCtx.drawImage(airCanvas, 0, 0);
        if (showLandmarks && landmarkCanvas) recCtx.drawImage(landmarkCanvas, 0, 0);

        requestAnimationFrame(renderRecFrame);
    }
    renderRecFrame();

    const compositeStream = recCanvas.captureStream(30);
    recordedChunks = [];

    try {
        mediaRecorder = new MediaRecorder(compositeStream, { mimeType: "video/webm;codecs=vp8" });
    } catch (e) {
        mediaRecorder = new MediaRecorder(compositeStream);
    }

    mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
            recordedChunks.push(event.data);
        }
    };

    mediaRecorder.onstop = () => {
        renderActive = false;
        const blob = new Blob(recordedChunks, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.style.display = "none";
        a.href = url;
        a.download = `SignVision_Video_${Date.now()}.webm`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
        }, 100);
        playSound("success");
    };

    mediaRecorder.start(100);
    isRecording = true;
    btnRecord.classList.add("recording");
    recordBtnText.textContent = "STOP REC";
    recordingBadge.style.display = "flex";

    recordSeconds = 0;
    recordTimer.textContent = "00:00";
    clearInterval(recordTimerInterval);
    recordTimerInterval = setInterval(() => {
        recordSeconds++;
        const mins = String(Math.floor(recordSeconds / 60)).padStart(2, "0");
        const secs = String(recordSeconds % 60).padStart(2, "0");
        recordTimer.textContent = `${mins}:${secs}`;
    }, 1000);

    playSound("click");
}

function stopRecording() {
    if (mediaRecorder && isRecording) {
        mediaRecorder.stop();
        isRecording = false;
        btnRecord.classList.remove("recording");
        recordBtnText.textContent = "RECORD";
        recordingBadge.style.display = "none";
        clearInterval(recordTimerInterval);
    }
}

// ============================================================
// FPS CALCULATION
// ============================================================
function updateFPS() {
    frameCounter++;
    const currentTime = performance.now();
    const elapsed = currentTime - lastDetectionTime;

    if (elapsed >= 1000) {
        currentFPS = Math.round((frameCounter * 1000) / elapsed);
        if (fpsElement) fpsElement.textContent = currentFPS;
        frameCounter = 0;
        lastDetectionTime = currentTime;
    }
}

function resetUI() {
    if (gestureElement) gestureElement.textContent = "WAITING...";
    if (rawGestureText) rawGestureText.textContent = "STANDBY";
    if (handednessTag) handednessTag.textContent = "NO HAND";
    if (handsElement) handsElement.textContent = "0";
    if (fingersElement) fingersElement.textContent = "0";
    if (fpsElement) fpsElement.textContent = "0";
    if (confidenceElement) confidenceElement.textContent = "--%";
    if (confidenceBar) confidenceBar.style.width = "0%";
    if (palmScale) palmScale.textContent = "--";
    if (hand1Element) hand1Element.textContent = "NOT DETECTED";
    if (hand2Element) hand2Element.textContent = "NOT DETECTED";
    if (hand1Type) hand1Type.textContent = "--";
    if (hand2Type) hand2Type.textContent = "--";
    resetFingerChips(hand1Fingers);
    resetFingerChips(hand2Fingers);
}

// ============================================================
// EVENT LISTENERS & NAVIGATION
// ============================================================
startButton.addEventListener("click", startCamera);
stopButton.addEventListener("click", stopCamera);

flipButton.addEventListener("click", () => {
    isFlipped = !isFlipped;
    camera.style.transform = isFlipped ? "scaleX(-1)" : "scaleX(1)";
    playSound("click");
});

btnScreenshot.addEventListener("click", captureScreenshot);
btnRecord.addEventListener("click", toggleRecording);

btnToggleLandmarks.addEventListener("click", () => {
    showLandmarks = !showLandmarks;
    btnToggleLandmarks.classList.toggle("active", showLandmarks);
    if (!showLandmarks && landmarkCtx) {
        landmarkCtx.clearRect(0, 0, landmarkCanvas.width, landmarkCanvas.height);
    }
    playSound("click");
});

btnToggleAudio.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    btnToggleAudio.classList.toggle("active", soundEnabled);
    audioIcon.textContent = soundEnabled ? "🔊" : "🔇";
    playSound("click");
});

// Mode Navigation Tabs
navTabs.forEach(tab => {
    tab.addEventListener("click", () => {
        const mode = tab.getAttribute("data-mode");
        switchMode(mode);
    });
});

function switchMode(mode) {
    activeMode = mode;
    navTabs.forEach(t => t.classList.toggle("active", t.getAttribute("data-mode") === mode));

    // Hide all mode panels
    document.getElementById("modeStudio").style.display = mode === "studio" ? "block" : "none";
    document.getElementById("modeLearn").style.display = mode === "learn" ? "block" : "none";
    document.getElementById("modeChallenge").style.display = mode === "challenge" ? "block" : "none";
    document.getElementById("modeHistory").style.display = mode === "history" ? "block" : "none";

    // Air Draw controls toggle
    if (airDrawPalette) {
        airDrawPalette.style.display = mode === "airdraw" ? "block" : "none";
    }
    if (airCanvas) {
        airCanvas.style.pointerEvents = mode === "airdraw" ? "auto" : "none";
    }

    if (viewportModeTag) {
        viewportModeTag.textContent = `${mode.toUpperCase()} MODE`;
    }

    if (mode === "learn") {
        setupLearnMode();
    } else if (mode === "challenge") {
        gameStartOverlay.style.display = "flex";
        gamePlayArea.style.display = "none";
    }

    playSound("click");
}

// Air Draw Controls Listeners
colorSwatches.forEach(swatch => {
    swatch.addEventListener("click", () => {
        colorSwatches.forEach(s => s.classList.remove("active"));
        swatch.classList.add("active");
        const color = swatch.getAttribute("data-color");
        if (color === "eraser") {
            isEraser = true;
        } else {
            isEraser = false;
            brushColor = color;
        }
        playSound("click");
    });
});

sizeButtons.forEach(btn => {
    btn.addEventListener("click", () => {
        sizeButtons.forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        brushSize = parseInt(btn.getAttribute("data-size"), 10);
        playSound("click");
    });
});

if (btnClearCanvas) btnClearCanvas.addEventListener("click", clearCanvas);
if (btnUndoCanvas) btnUndoCanvas.addEventListener("click", undoCanvas);
if (btnSaveArtwork) btnSaveArtwork.addEventListener("click", saveArtworkPNG);

// Learn Mode Navigation
if (btnNextSign) {
    btnNextSign.addEventListener("click", () => {
        currentLessonIndex = (currentLessonIndex + 1) % ASL_LESSONS.length;
        setupLearnMode();
        playSound("click");
    });
}
if (btnPrevSign) {
    btnPrevSign.addEventListener("click", () => {
        currentLessonIndex = (currentLessonIndex - 1 + ASL_LESSONS.length) % ASL_LESSONS.length;
        setupLearnMode();
        playSound("click");
    });
}
signPills.forEach((pill, idx) => {
    pill.addEventListener("click", () => {
        signPills.forEach(p => p.classList.remove("active"));
        pill.classList.add("active");
        currentLessonIndex = idx % ASL_LESSONS.length;
        setupLearnMode();
        playSound("click");
    });
});

// Challenge Game
if (btnStartGame) btnStartGame.addEventListener("click", startGame);

// History Actions
if (btnExportCSV) btnExportCSV.addEventListener("click", exportHistoryCSV);
if (btnExportJSON) btnExportJSON.addEventListener("click", exportHistoryJSON);
if (btnClearHistory) btnClearHistory.addEventListener("click", clearHistory);

// Keyboard Shortcuts
window.addEventListener("keydown", (e) => {
    if (e.code === "Space" && e.target === document.body) {
        e.preventDefault();
        captureScreenshot();
    } else if (e.key === "r" || e.key === "R") {
        toggleRecording();
    }
});

// Cleanup on tab close
window.addEventListener("beforeunload", () => {
    if (cameraStream) {
        cameraStream.getTracks().forEach(track => track.stop());
    }
});
