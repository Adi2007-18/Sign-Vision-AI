/**
 * ============================================================
 * SIGNVISION AI — ULTRA-LOW LATENCY CORE ENGINE
 * Performance Optimizations:
 * 1. 384x288 Frame Capture: 75% smaller base64 payload, 4x faster decode
 * 2. 60 FPS Decoupled EMA Landmark Interpolator: Zero jitter, buttery smooth tracking
 * 3. Non-blocking Network Dispatch with Stale-Frame Prevention
 * 4. Procedural Web Audio Synthesizer (CyberAudio)
 * 5. Composite High-Res Screenshot Engine & Synchronized Session Recorder
 * ============================================================
 */

// ============================================================
// 1. PROCEDURAL WEB AUDIO SYNTHESIZER
// ============================================================
class CyberAudioSynth {
    constructor() {
        this.ctx = null;
        this.enabled = true;
    }

    initContext() {
        if (!this.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (AudioCtx) {
                this.ctx = new AudioCtx();
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    toggle() {
        this.enabled = !this.enabled;
        return this.enabled;
    }

    playTone(freq, type = 'sine', duration = 0.1, gainVal = 0.08) {
        if (!this.enabled) return;
        this.initContext();
        if (!this.ctx) return;

        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, this.ctx.currentTime);

        gain.gain.setValueAtTime(gainVal, this.ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + duration);

        osc.connect(gain);
        gain.connect(this.ctx.destination);

        osc.start();
        osc.stop(this.ctx.currentTime + duration);
    }

    click() {
        this.playTone(1200, 'triangle', 0.04, 0.05);
    }

    shutter() {
        this.playTone(800, 'sine', 0.06, 0.1);
        setTimeout(() => this.playTone(1600, 'square', 0.08, 0.06), 60);
    }

    success() {
        this.playTone(523.25, 'sine', 0.1, 0.08); // C5
        setTimeout(() => this.playTone(659.25, 'sine', 0.12, 0.09), 80); // E5
        setTimeout(() => this.playTone(783.99, 'sine', 0.18, 0.1), 160); // G5
    }

    combo(multiplier = 2) {
        const base = 440 + Math.min(10, multiplier) * 55;
        this.playTone(base, 'triangle', 0.12, 0.1);
        setTimeout(() => this.playTone(base * 1.5, 'triangle', 0.2, 0.12), 90);
    }

    error() {
        this.playTone(180, 'sawtooth', 0.2, 0.08);
    }

    tick(isCritical = false) {
        this.playTone(isCritical ? 1400 : 880, 'sine', 0.04, isCritical ? 0.12 : 0.05);
    }
}

const AudioFX = new CyberAudioSynth();


// ============================================================
// 2. HUD VISUALIZER (6-ELEMENT FUTURISTIC HOLOGRAPHIC OVERLAY)
// ============================================================
class HUDVisualizer {
    constructor() {
        this.enabled = true;
        this.handConnections = [
            [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
            [0, 5], [5, 6], [6, 7], [7, 8],       // Index
            [0, 9], [9, 10], [10, 11], [11, 12],  // Middle
            [0, 13], [13, 14], [14, 15], [15, 16],// Ring
            [0, 17], [17, 18], [18, 19], [19, 20],// Pinky
            [5, 9], [9, 13], [13, 17]             // Palm
        ];

        this.fingerColors = {
            thumb: '#00a8ff',
            index: '#00f0ff',
            middle: '#00ff88',
            ring: '#b537f2',
            pinky: '#ff2a6d',
            palm: '#ffb700'
        };
    }

    getLandmarkColor(index) {
        if ([1, 2, 3, 4].includes(index)) return this.fingerColors.thumb;
        if ([5, 6, 7, 8].includes(index)) return this.fingerColors.index;
        if ([9, 10, 11, 12].includes(index)) return this.fingerColors.middle;
        if ([13, 14, 15, 16].includes(index)) return this.fingerColors.ring;
        if ([17, 18, 19, 20].includes(index)) return this.fingerColors.pinky;
        return this.fingerColors.palm;
    }

    render(ctx, canvas, hands) {
        if (!ctx) return;
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        if (!this.enabled || !hands || hands.length === 0) return;

        const w = canvas.width;
        const h = canvas.height;

        hands.forEach((handData, handIndex) => {
            const landmarks = handData.landmarks;
            if (!landmarks || landmarks.length < 21) return;

            const handedness = handData.handedness || (handIndex === 0 ? 'Right' : 'Left');
            const gesture = handData.gesture || 'TRACKING';
            const score = Math.round((handData.confidence || handData.score || 0.95) * 100);

            // Screen-space points
            const pts = landmarks.map(lm => ({
                x: lm.x * w,
                y: lm.y * h
            }));

            const xs = pts.map(p => p.x);
            const ys = pts.map(p => p.y);
            const pad = 24;
            const minX = Math.max(6, Math.min(...xs) - pad);
            const maxX = Math.min(w - 6, Math.max(...xs) + pad);
            const minY = Math.max(6, Math.min(...ys) - pad);
            const maxY = Math.min(h - 6, Math.max(...ys) + pad);

            // ELEMENT 4: Hand Bounding Box & 4 Tech Corner Brackets
            ctx.save();
            ctx.fillStyle = 'rgba(0, 240, 255, 0.04)';
            ctx.fillRect(minX, minY, maxX - minX, maxY - minY);

            ctx.strokeStyle = 'rgba(0, 240, 255, 0.3)';
            ctx.lineWidth = 1;
            ctx.strokeRect(minX, minY, maxX - minX, maxY - minY);

            const bLen = Math.min(22, Math.floor((maxX - minX) / 4), Math.floor((maxY - minY) / 4));
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 2.5;
            ctx.shadowColor = '#00f0ff';
            ctx.shadowBlur = 8;

            // TL
            ctx.beginPath();
            ctx.moveTo(minX, minY + bLen); ctx.lineTo(minX, minY); ctx.lineTo(minX + bLen, minY);
            ctx.stroke();
            // TR
            ctx.beginPath();
            ctx.moveTo(maxX - bLen, minY); ctx.lineTo(maxX, minY); ctx.lineTo(maxX, minY + bLen);
            ctx.stroke();
            // BL
            ctx.beginPath();
            ctx.moveTo(minX, maxY - bLen); ctx.lineTo(minX, maxY); ctx.lineTo(minX + bLen, maxY);
            ctx.stroke();
            // BR
            ctx.beginPath();
            ctx.moveTo(maxX - bLen, maxY); ctx.lineTo(maxX, maxY); ctx.lineTo(maxX, maxY - bLen);
            ctx.stroke();
            ctx.restore();

            // ELEMENT 2: Connecting Cybernetic Lines
            ctx.save();
            this.handConnections.forEach(([start, end]) => {
                const color = this.getLandmarkColor(end);
                ctx.beginPath();
                ctx.moveTo(pts[start].x, pts[start].y);
                ctx.lineTo(pts[end].x, pts[end].y);
                ctx.strokeStyle = color;
                ctx.lineWidth = 2.2;
                ctx.shadowColor = color;
                ctx.shadowBlur = 6;
                ctx.stroke();
            });
            ctx.restore();

            // ELEMENT 1 & 3: 21 Landmarks with Multi-Ring Glow & Individual Finger States
            const tipIndices = [4, 8, 12, 16, 20];
            const tipNames = { 4: 'THU', 8: 'IND', 12: 'MID', 16: 'RNG', 20: 'PNK' };
            const fingerKeys = { 4: 'thumb', 8: 'index', 12: 'middle', 16: 'ring', 20: 'pinky' };
            const states = hand.states || {};

            pts.forEach((pt, idx) => {
                const isTip = tipIndices.includes(idx);
                const color = this.getLandmarkColor(idx);
                const radius = isTip ? 8 : 5;
                const isOpen = isTip && states[fingerKeys[idx]];

                ctx.save();
                // Ambient outer halo (pulsates brighter if finger is extended)
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, radius + (isOpen ? 7 : (isTip ? 4 : 2)), 0, Math.PI * 2);
                ctx.fillStyle = isOpen ? '#00ff88' : color;
                ctx.globalAlpha = isOpen ? 0.35 : 0.22;
                ctx.shadowColor = isOpen ? '#00ff88' : color;
                ctx.shadowBlur = isOpen ? 16 : 10;
                ctx.fill();

                // Core dot
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
                ctx.fillStyle = isOpen ? '#00ff88' : color;
                ctx.globalAlpha = 1.0;
                ctx.shadowBlur = 8;
                ctx.fill();

                // Center pip
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, isTip ? 3 : 2, 0, Math.PI * 2);
                ctx.fillStyle = '#ffffff';
                ctx.fill();

                // Individual Fingertip State Tag
                if (isTip) {
                    ctx.font = 'bold 9px JetBrains Mono, monospace';
                    ctx.fillStyle = isOpen ? '#00ff88' : 'rgba(200, 220, 255, 0.6)';
                    ctx.fillText(tipNames[idx], pt.x - 9, pt.y - 12);
                }
                ctx.restore();
            });

            // ELEMENT 5 & 6: Floating Gesture Label & Hand Tracking Status Badge
            ctx.save();
            const fingersCount = hand.fingers !== undefined ? hand.fingers : (Object.values(states).filter(Boolean).length);
            const labelText = `${handedness.toUpperCase()}: ${gesture}`;
            const statusText = `● TRACKING: ACTIVE | ${score}%`;
            const fingersStatus = `FINGERS: T:${states.thumb ? '●' : '○'} I:${states.index ? '●' : '○'} M:${states.middle ? '●' : '○'} R:${states.ring ? '●' : '○'} P:${states.pinky ? '●' : '○'}`;

            ctx.font = 'bold 13px Orbitron, sans-serif';
            const labelWidth = ctx.measureText(labelText).width;
            ctx.font = '10px JetBrains Mono, monospace';
            const statusWidth = Math.max(ctx.measureText(statusText).width, ctx.measureText(fingersStatus).width);

            const badgeW = Math.max(labelWidth, statusWidth) + 24;
            const badgeH = 58;

            let bx1 = Math.max(6, Math.min(minX, w - badgeW - 6));
            let by1 = minY - badgeH - 8;
            if (by1 < 10) by1 = minY + 10;

            // Glass badge
            ctx.fillStyle = 'rgba(7, 13, 28, 0.92)';
            ctx.strokeStyle = '#00f0ff';
            ctx.lineWidth = 1.2;
            ctx.shadowColor = '#00f0ff';
            ctx.shadowBlur = 10;
            ctx.fillRect(bx1, by1, badgeW, badgeH);
            ctx.strokeRect(bx1, by1, badgeW, badgeH);

            // Element 6: Tracking Status Line
            ctx.fillStyle = '#00ff88';
            ctx.font = '10px JetBrains Mono, monospace';
            ctx.fillText(statusText, bx1 + 10, by1 + 15);

            // Element 5: Gesture Label
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 13px Orbitron, sans-serif';
            ctx.fillText(labelText, bx1 + 10, by1 + 33);

            // Live Individual Finger Status Row
            ctx.fillStyle = '#00f0ff';
            ctx.font = '10px JetBrains Mono, monospace';
            ctx.fillText(fingersStatus, bx1 + 10, by1 + 49);
            ctx.restore();
        });
    }
}

const Visualizer = new HUDVisualizer();


// ============================================================
// 3. VISION CAMERA (HIGH-SPEED & 60 FPS INTERPOLATOR)
// ============================================================
// ============================================================
// 3. VISION CAMERA — STABLE LOW-LATENCY ENGINE
// Camera preview stays smooth while AI detection runs at a
// controlled rate. This prevents request flooding and lag.
// ============================================================

class VisionCameraEngine {
    constructor() {
        this.videoEl = null;
        this.landmarkCanvas = null;
        this.landmarkCtx = null;
        this.stream = null;

        this.isRunning = false;
        this.isDetecting = false;

        this.clientTimestamp = 0;

        // ----------------------------------------------------
        // PERFORMANCE SETTINGS
        // ----------------------------------------------------

        // AI detection target.
        // 15 FPS is a good balance between responsiveness
        // and CPU/network usage.
        this.detectionFPS = 15;

        this.detectionInterval = 1000 / this.detectionFPS;
        this.lastDetectionTime = 0;

        // Abort very slow requests so stale frames don't pile up.
        this.requestTimeout = 1000;

        // ----------------------------------------------------
        // FPS / LATENCY TELEMETRY
        // ----------------------------------------------------

        this.fpsCounter = 0;
        this.fpsTimer = performance.now();
        this.activeFps = 0;

        this.detectionCounter = 0;
        this.detectionTimer = performance.now();
        this.detectionRate = 0;

        this.activeLatency = 0;

        // ----------------------------------------------------
        // SUBSCRIBERS
        // ----------------------------------------------------

        this.subscribers = [];

        // ----------------------------------------------------
        // AI CAPTURE CANVAS
        // ----------------------------------------------------

        // Keep the AI image small.
        // Camera preview itself remains high quality.
        this.captureCanvas = document.createElement('canvas');
        this.captureCanvas.width = 320;
        this.captureCanvas.height = 240;

        this.captureCtx = this.captureCanvas.getContext('2d', {
            alpha: false,
            desynchronized: true
        });

        // ----------------------------------------------------
        // LANDMARK INTERPOLATION
        // ----------------------------------------------------

        this.targetHands = [];
        this.smoothedHands = [];

        // Higher = more responsive.
        // Lower = smoother.
        this.smoothingAlpha = 0.75;

        // ----------------------------------------------------
        // LOOPS
        // ----------------------------------------------------

        this.renderAnimationId = null;
        this.detectionTimerId = null;
    }

    // ========================================================
    // INITIALIZATION
    // ========================================================

    init(videoSelector = '#camera', canvasSelector = '#landmarkCanvas') {
        this.videoEl = document.querySelector(videoSelector);
        this.landmarkCanvas = document.querySelector(canvasSelector);

        if (this.landmarkCanvas) {
            this.landmarkCtx = this.landmarkCanvas.getContext('2d', {
                alpha: true,
                desynchronized: true
            });
        }

        window.addEventListener('resize', () => {
            this.syncCanvasDimensions();
        });

        this.syncCanvasDimensions();
    }

    // ========================================================
    // SUBSCRIBER SYSTEM
    // ========================================================

    subscribe(callback) {
        if (typeof callback !== 'function') return;

        this.subscribers.push(callback);

        // Return unsubscribe function.
        return () => {
            const index = this.subscribers.indexOf(callback);

            if (index !== -1) {
                this.subscribers.splice(index, 1);
            }
        };
    }

    notifySubscribers(payload) {
        this.subscribers.forEach(callback => {
            try {
                callback(payload);
            } catch (error) {
                console.error('VisionCamera subscriber error:', error);
            }
        });
    }

    // ========================================================
    // CANVAS SIZE
    // ========================================================

    syncCanvasDimensions() {
        if (!this.videoEl || !this.landmarkCanvas) return;

        const rect = this.videoEl.getBoundingClientRect();

        if (rect.width <= 0 || rect.height <= 0) return;

        const width = Math.max(1, Math.round(rect.width));
        const height = Math.max(1, Math.round(rect.height));

        // Only resize when actually necessary.
        // Constant canvas resizing causes unnecessary work.
        if (
            this.landmarkCanvas.width !== width ||
            this.landmarkCanvas.height !== height
        ) {
            this.landmarkCanvas.width = width;
            this.landmarkCanvas.height = height;
        }
    }

    // ========================================================
    // START CAMERA
    // ========================================================

    async start() {
        if (this.isRunning) return;

        try {
            if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                throw new Error('Camera API is not supported by this browser.');
            }

            this.stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    width: {
                        ideal: 1280
                    },

                    height: {
                        ideal: 720
                    },

                    facingMode: 'user',

                    // We do NOT force 60 FPS.
                    // Browser chooses an appropriate camera rate.
                    frameRate: {
                        ideal: 30,
                        min: 24
                    }
                },

                audio: false
            });

            if (!this.videoEl) {
                throw new Error('Camera video element #camera was not found.');
            }

            this.videoEl.srcObject = this.stream;

            this.videoEl.setAttribute('playsinline', '');
            this.videoEl.muted = true;

            await this.videoEl.play();

            this.isRunning = true;
            this.isDetecting = false;
            // Hide the standby overlay once the camera is active
const standbys = document.querySelectorAll('.camera-standby-overlay');

standbys.forEach(overlay => {
    overlay.style.display = 'none';
});

// Update camera button state
const camBtn = document.querySelector('#btnToggleCamera');

if (camBtn) {
    camBtn.classList.add('cam-active');

    const text = camBtn.querySelector('#camBtnText');

    if (text) {
        text.textContent = 'CAM ON';
    }
}
            this.clientTimestamp = 0;
            this.lastDetectionTime = 0;

            this.targetHands = [];
            this.smoothedHands = [];

            this.fpsCounter = 0;
            this.fpsTimer = performance.now();

            this.detectionCounter = 0;
            this.detectionTimer = performance.now();

            this.syncCanvasDimensions();

            // Start smooth visual rendering.
            this.startRenderLoop();

            // Start controlled AI detection.
            this.startDetectionLoop();

            this.updateCameraStatus(true);

            console.log(
                `SignVision AI camera started — AI target: ${this.detectionFPS} FPS`
            );

        } catch (error) {
            console.error('Camera start error:', error);

            this.isRunning = false;

            if (this.stream) {
                this.stream.getTracks().forEach(track => track.stop());
                this.stream = null;
            }

            this.updateCameraStatus(false);

            alert(
                'Could not start the camera.\n\n' +
                'Please allow camera permission and try again.'
            );
        }
    }

    // ========================================================
    // STOP CAMERA
    // ========================================================

    stop() {
        this.isRunning = false;
        this.isDetecting = false;

        if (this.detectionTimerId) {
            clearTimeout(this.detectionTimerId);
            this.detectionTimerId = null;
        }

        if (this.renderAnimationId) {
            cancelAnimationFrame(this.renderAnimationId);
            this.renderAnimationId = null;
        }

        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
            this.stream = null;
        }

        if (this.videoEl) {
            this.videoEl.pause();
            this.videoEl.srcObject = null;
        }

        this.targetHands = [];
        this.smoothedHands = [];

        if (this.landmarkCtx && this.landmarkCanvas) {
            this.landmarkCtx.clearRect(
                0,
                0,
                this.landmarkCanvas.width,
                this.landmarkCanvas.height
            );
        }

        this.updateCameraStatus(false);

        console.log('SignVision AI camera stopped.');
    }

    // ========================================================
    // CAMERA STATUS
    // ========================================================

    updateCameraStatus(active) {
        const status = document.querySelector('#trackingStatus');

        if (status) {
            status.textContent = active ? 'SCANNING' : 'OFFLINE';
        }

        const globalStatus = document.querySelector('#globalStatus');

        if (globalStatus) {
            globalStatus.textContent = active ? 'CAMERA ACTIVE' : 'CAMERA OFFLINE';
        }
    }

    // ========================================================
    // SMOOTH 60 FPS RENDER LOOP
    // ========================================================

    startRenderLoop() {
        if (this.renderAnimationId) {
            cancelAnimationFrame(this.renderAnimationId);
        }

        const render = () => {
            if (!this.isRunning) return;

            const now = performance.now();

            // Visual FPS.
            this.fpsCounter++;

            if (now - this.fpsTimer >= 1000) {
                this.activeFps = this.fpsCounter;

                this.fpsCounter = 0;
                this.fpsTimer = now;

                const globalFps = document.querySelector('#globalFps');

                if (globalFps) {
                    globalFps.textContent = this.activeFps;
                }

                const localFps = document.querySelector('#fps');

                if (localFps) {
                    localFps.textContent = this.activeFps;
                }
            }

            // Smooth landmarks between AI updates.
            this.interpolateLandmarks();

            // Draw HUD.
            if (
                this.landmarkCtx &&
                this.landmarkCanvas
            ) {
                Visualizer.render(
                    this.landmarkCtx,
                    this.landmarkCanvas,
                    this.smoothedHands
                );
            }

            this.renderAnimationId = requestAnimationFrame(render);
        };

        this.renderAnimationId = requestAnimationFrame(render);
    }

    // ========================================================
    // LANDMARK INTERPOLATION
    // ========================================================

    interpolateLandmarks() {
        if (
            !this.targetHands ||
            this.targetHands.length === 0
        ) {
            this.smoothedHands = [];
            return;
        }

        // If hand count changes, initialize directly.
        if (
            this.smoothedHands.length !==
            this.targetHands.length
        ) {
            this.smoothedHands = JSON.parse(
                JSON.stringify(this.targetHands)
            );

            return;
        }

        const alpha = this.smoothingAlpha;

        this.targetHands.forEach((targetHand, handIndex) => {
            const smoothHand =
                this.smoothedHands[handIndex];

            if (!smoothHand) return;

            // Copy metadata immediately.
            smoothHand.gesture = targetHand.gesture;
            smoothHand.raw_gesture = targetHand.raw_gesture;
            smoothHand.handedness = targetHand.handedness;
            smoothHand.confidence = targetHand.confidence;
            smoothHand.tracking_status =
                targetHand.tracking_status;

            smoothHand.temporal_locked =
                targetHand.temporal_locked;

            smoothHand.fingers = targetHand.fingers;
            smoothHand.states = targetHand.states;
            smoothHand.angles = targetHand.angles;
            smoothHand.bbox = targetHand.bbox;
            smoothHand.palm_size = targetHand.palm_size;

            // Smooth only landmark coordinates.
            if (
                targetHand.landmarks &&
                smoothHand.landmarks
            ) {
                targetHand.landmarks.forEach(
                    (targetPoint, landmarkIndex) => {

                        const smoothPoint =
                            smoothHand.landmarks[landmarkIndex];

                        if (!smoothPoint) return;

                        smoothPoint.x +=
                            (targetPoint.x - smoothPoint.x) *
                            alpha;

                        smoothPoint.y +=
                            (targetPoint.y - smoothPoint.y) *
                            alpha;

                        smoothPoint.z +=
                            (targetPoint.z - smoothPoint.z) *
                            alpha;
                    }
                );
            }
        });
    }

    // ========================================================
    // CONTROLLED AI DETECTION LOOP
    // ========================================================

    startDetectionLoop() {
        if (this.detectionTimerId) {
            clearTimeout(this.detectionTimerId);
        }

        this.scheduleNextDetection();
    }

    scheduleNextDetection() {
        if (!this.isRunning) return;

        const now = performance.now();

        const elapsed =
            now - this.lastDetectionTime;

        const waitTime = Math.max(
            0,
            this.detectionInterval - elapsed
        );

        this.detectionTimerId = setTimeout(
            () => this.runScheduledDetection(),
            waitTime
        );
    }

    async runScheduledDetection() {
        if (!this.isRunning) return;

        const now = performance.now();

        // Never allow overlapping requests.
        if (
            !this.isDetecting &&
            this.videoEl &&
            this.videoEl.readyState >= 2
        ) {
            this.lastDetectionTime = now;

            await this.detectFrame();
        }

        if (this.isRunning) {
            this.scheduleNextDetection();
        }
    }

    // ========================================================
    // DETECT ONE FRAME
    // ========================================================

    async detectFrame() {
        if (
            !this.videoEl ||
            !this.captureCtx ||
            this.isDetecting
        ) {
            return;
        }

        this.isDetecting = true;

        const startTime = performance.now();

        try {
            // ------------------------------------------------
            // Monotonic timestamp
            // ------------------------------------------------

            this.clientTimestamp = Math.max(
                Date.now(),
                this.clientTimestamp + 1
            );

            // ------------------------------------------------
            // Capture small AI frame
            // ------------------------------------------------

            this.captureCtx.drawImage(
                this.videoEl,
                0,
                0,
                this.captureCanvas.width,
                this.captureCanvas.height
            );

            // JPEG is much smaller than PNG.
            const base64Data =
                this.captureCanvas.toDataURL(
                    'image/jpeg',
                    0.55
                );

            // ------------------------------------------------
            // Abort stale requests
            // ------------------------------------------------

            const controller =
                new AbortController();

            const timeoutId = setTimeout(
                () => controller.abort(),
                this.requestTimeout
            );

            // ------------------------------------------------
            // Send frame to Flask
            // ------------------------------------------------

            const response = await fetch(
                '/detect',
                {
                    method: 'POST',

                    headers: {
                        'Content-Type': 'application/json'
                    },

                    body: JSON.stringify({
                        image: base64Data,
                        timestamp: this.clientTimestamp
                    }),

                    signal: controller.signal
                }
            );

            clearTimeout(timeoutId);

            if (!response.ok) {
                throw new Error(
                    `Detection server returned HTTP ${response.status}`
                );
            }

            const data = await response.json();

            this.activeLatency = Math.round(
                performance.now() - startTime
            );

            // ------------------------------------------------
            // Detection-rate telemetry
            // ------------------------------------------------

            this.detectionCounter++;

            const telemetryNow =
                performance.now();

            if (
                telemetryNow -
                this.detectionTimer >=
                1000
            ) {
                this.detectionRate =
                    this.detectionCounter;

                this.detectionCounter = 0;
                this.detectionTimer =
                    telemetryNow;

                const detectionFps =
                    document.querySelector(
                        '#detectionFps'
                    );

                if (detectionFps) {
                    detectionFps.textContent =
                        this.detectionRate;
                }
            }

            // ------------------------------------------------
            // Latency telemetry
            // ------------------------------------------------

            const globalLatency =
                document.querySelector(
                    '#globalLatency'
                );

            if (globalLatency) {
                globalLatency.textContent =
                    `${this.activeLatency}ms`;
            }

            const localLatency =
                document.querySelector('#latency');

            if (localLatency) {
                localLatency.textContent =
                    `${this.activeLatency}ms`;
            }

            // ------------------------------------------------
            // Successful detection
            // ------------------------------------------------

            if (data.success) {
                const hands =
                    data.hands || [];

                const count =
                    data.hands_detected || 0;

                // Give the render loop new targets.
                this.targetHands = hands;

                // ------------------------------------------------
                // Global hand count
                // ------------------------------------------------

                const globalHands =
                    document.querySelector(
                        '#globalHandsCount'
                    );

                if (globalHands) {
                    globalHands.textContent =
                        `${count}/2`;
                }

                // ------------------------------------------------
                // Tracking status
                // ------------------------------------------------

                const trackingStatus =
                    document.querySelector(
                        '#trackingStatus'
                    );

                if (trackingStatus) {
                    trackingStatus.textContent =
                        count > 0
                            ? 'TRACKING ACTIVE'
                            : 'SCANNING';
                }

                // ------------------------------------------------
                // Notify page modules
                // ------------------------------------------------

                this.notifySubscribers({
                    hands: hands,
                    count: count,
                    latency: this.activeLatency,
                    fps: this.activeFps,
                    detectionRate: this.detectionRate,
                    timestamp: this.clientTimestamp
                });
            }

        } catch (error) {

            // Ignore aborted/stale requests.
            if (error.name !== 'AbortError') {
                console.warn(
                    'Detection request:',
                    error.message
                );
            }

        } finally {
            this.isDetecting = false;
        }
    }

    // ========================================================
    // RESET TRACKER
    // ========================================================

    async reset() {
        try {
            const response =
                await fetch(
                    '/reset',
                    {
                        method: 'POST',
                        headers: {
                            'Content-Type':
                                'application/json'
                        }
                    }
                );

            const data =
                await response.json();

            if (data.success) {
                this.targetHands = [];
                this.smoothedHands = [];

                console.log(
                    'SignVision AI tracker reset.'
                );
            }

        } catch (error) {
            console.error(
                'Tracker reset failed:',
                error
            );
        }
    }
}


// ============================================================
// GLOBAL CAMERA INSTANCE
// ============================================================



const VisionCamera = new VisionCameraEngine();


// ============================================================
// 4. COMPOSITE HIGH-RES SCREENSHOT ENGINE
// ============================================================
class ScreenshotEngine {
    constructor() {
        this.modal = null;
        this.imgPreview = null;
        this.downloadBtn = null;
        this.copyBtn = null;
        this.timestampEl = null;
        this.lastBlob = null;
    }

    init() {
        this.modal = document.querySelector('#screenshotModal');
        this.imgPreview = document.querySelector('#snapshotImg');
        this.downloadBtn = document.querySelector('#btnDownloadScreenshot');
        this.copyBtn = document.querySelector('#btnCopyScreenshot');
        this.timestampEl = document.querySelector('#snapshotTimestamp');

        const btnClose = document.querySelector('#btnCloseScreenshot');
        if (btnClose) btnClose.addEventListener('click', () => this.close());
        const backdrop = document.querySelector('.cyber-modal-backdrop');
        if (backdrop) backdrop.addEventListener('click', () => this.close());

        const btnTrigger = document.querySelector('#btnScreenshot');
        if (btnTrigger) btnTrigger.addEventListener('click', () => this.capture());

        if (this.copyBtn) {
            this.copyBtn.addEventListener('click', () => this.copyToClipboard());
        }

        // Global [SPACE] key listener
        window.addEventListener('keydown', (e) => {
            if (e.code === 'Space' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
                e.preventDefault();
                this.capture();
            } else if (e.code === 'Escape' && this.modal && this.modal.style.display !== 'none') {
                this.close();
            }
        });
    }

    capture() {
        const video = document.querySelector('#camera');
        const hudCanvas = document.querySelector('#landmarkCanvas');
        const airCanvas = document.querySelector('#airCanvas');

        if (!video || !VisionCamera.isRunning) {
            alert('Camera is not active. Please start camera first.');
            return;
        }

        AudioFX.shutter();

        // Composite canvas matching resolution
        const composite = document.createElement('canvas');
        composite.width = 1280;
        composite.height = 720;
        const ctx = composite.getContext('2d');

        // Draw mirrored camera
        ctx.save();
        ctx.translate(composite.width, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(video, 0, 0, composite.width, composite.height);
        ctx.restore();

        // Overlay HUD
        if (hudCanvas) {
            ctx.drawImage(hudCanvas, 0, 0, composite.width, composite.height);
        }

        // Overlay Air drawings
        if (airCanvas) {
            ctx.drawImage(airCanvas, 0, 0, composite.width, composite.height);
        }

        // Dark vignette
        const gradient = ctx.createRadialGradient(
            composite.width / 2, composite.height / 2, composite.width * 0.3,
            composite.width / 2, composite.height / 2, composite.width * 0.7
        );
        gradient.addColorStop(0, 'rgba(0,0,0,0)');
        gradient.addColorStop(1, 'rgba(4, 7, 15, 0.45)');
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, composite.width, composite.height);

        // Watermark frame
        ctx.save();
        ctx.strokeStyle = '#00f0ff';
        ctx.lineWidth = 2;
        ctx.strokeRect(16, 16, composite.width - 32, composite.height - 32);

        ctx.fillStyle = '#00f0ff';
        ctx.font = 'bold 16px Orbitron, sans-serif';
        ctx.fillText('SIGNVISION AI // VERIFIED NEURAL CAPTURE', 32, 48);

        const timeStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
        ctx.font = '12px JetBrains Mono, monospace';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        ctx.fillText(`TIMESTAMP: ${timeStr} | FPS: ${VisionCamera.activeFps} | VIDEO TRACKING LOCK`, 32, composite.height - 32);
        ctx.restore();

        const dataUrl = composite.toDataURL('image/png');
        if (this.imgPreview) this.imgPreview.src = dataUrl;
        if (this.timestampEl) this.timestampEl.textContent = timeStr;
        if (this.downloadBtn) {
            this.downloadBtn.href = dataUrl;
            this.downloadBtn.download = `SignVision_Capture_${Date.now()}.png`;
        }

        composite.toBlob(blob => {
            this.lastBlob = blob;
        });

        const galleryGrid = document.querySelector('#snapshotGalleryGrid');
        if (galleryGrid) {
            const emptyMsg = document.querySelector('#emptyGalleryMsg');
            if (emptyMsg) emptyMsg.style.display = 'none';

            const card = document.createElement('div');
            card.className = 'snapshot-thumb-card';
            card.innerHTML = `<img src="${dataUrl}" alt="Snapshot">`;
            card.onclick = () => {
                this.imgPreview.src = dataUrl;
                this.modal.style.display = 'flex';
            };
            galleryGrid.prepend(card);

            const countEl = document.querySelector('#galleryCount');
            if (countEl) {
                const total = galleryGrid.querySelectorAll('.snapshot-thumb-card').length;
                countEl.textContent = `${total} IMAGES`;
            }
        }

        if (this.modal) {
            this.modal.style.display = 'flex';
        }
    }

    async copyToClipboard() {
        if (!this.lastBlob) return;
        try {
            await navigator.clipboard.write([
                new ClipboardItem({ 'image/png': this.lastBlob })
            ]);
            AudioFX.success();
            alert('Image copied to clipboard!');
        } catch (err) {
            console.warn('Clipboard write error:', err);
            alert('Could not copy image to clipboard in this browser.');
        }
    }

    close() {
        if (this.modal) this.modal.style.display = 'none';
    }
}

const Screenshot = new ScreenshotEngine();


// ============================================================
// 5. SYNCHRONIZED SESSION RECORDER
// ============================================================
class SessionRecorderEngine {
    constructor() {
        this.mediaRecorder = null;
        this.recordedChunks = [];
        this.telemetryLog = [];
        this.isRecording = false;
        this.startTime = 0;
        this.timerInterval = null;
        this.frameCount = 0;
        this.compositeCanvas = document.createElement('canvas');
        this.compositeCanvas.width = 1280;
        this.compositeCanvas.height = 720;
        this.compositeCtx = this.compositeCanvas.getContext('2d');
        this.recordAnimFrame = null;
    }

    init() {
        const recordBtn = document.querySelector('#btnRecord');
        if (recordBtn) {
            recordBtn.addEventListener('click', () => this.toggle());
        }

        window.addEventListener('keydown', (e) => {
            if (e.code === 'KeyR' && !['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) {
                e.preventDefault();
                this.toggle();
            }
        });

        VisionCamera.subscribe((telemetry) => {
            if (this.isRecording) {
                this.frameCount++;
                this.telemetryLog.push({
                    timestamp: telemetry.timestamp,
                    elapsed_ms: Date.now() - this.startTime,
                    hands_detected: telemetry.count,
                    hands: telemetry.hands.map(h => ({
                        gesture: h.gesture,
                        handedness: h.handedness,
                        confidence: h.confidence,
                        landmarks: h.landmarks
                    }))
                });

                const eventsEl = document.querySelector('#recEventsCount');
                if (eventsEl) eventsEl.textContent = this.telemetryLog.length;
                const eventsTotal = document.querySelector('#recEventsTotal');
                if (eventsTotal) eventsTotal.textContent = this.telemetryLog.length;
                const framesTotal = document.querySelector('#recFramesCount');
                if (framesTotal) framesTotal.textContent = this.frameCount;
            }
        });
    }

    toggle() {
        if (this.isRecording) {
            this.stop();
        } else {
            this.start();
        }
    }

    start() {
        if (this.isRecording) return;
        if (!VisionCamera.isRunning) {
            alert('Please start camera first before recording.');
            return;
        }

        AudioFX.click();
        this.recordedChunks = [];
        this.telemetryLog = [];
        this.frameCount = 0;
        this.startTime = Date.now();
        this.isRecording = true;

        const stream = this.compositeCanvas.captureStream(30);
        const options = { mimeType: 'video/webm;codecs=vp9' };

        try {
            this.mediaRecorder = new MediaRecorder(stream, options);
        } catch (e) {
            this.mediaRecorder = new MediaRecorder(stream);
        }

        this.mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
                this.recordedChunks.push(e.data);
            }
        };

        this.mediaRecorder.onstop = () => {
            this.handleRecordingComplete();
        };

        this.mediaRecorder.start(250);
        this.renderRecordStream();

        const recBtn = document.querySelector('#btnRecord');
        if (recBtn) {
            recBtn.classList.add('recording-active');
            const txt = recBtn.querySelector('#recordBtnText');
            if (txt) txt.textContent = 'STOP REC';
        }

        const sessionToggle = document.querySelector('#btnSessionRecordToggle');
        if (sessionToggle) {
            sessionToggle.classList.add('recording-active');
            const txt = sessionToggle.querySelector('#sessionRecBtnLabel');
            if (txt) txt.textContent = 'STOP & EXPORT SESSION';
        }

        const liveBadge = document.querySelector('#recordingLiveBadge');
        if (liveBadge) liveBadge.style.display = 'flex';

        const activeBanner = document.querySelector('#activeRecBanner');
        if (activeBanner) activeBanner.style.display = 'flex';

        this.timerInterval = setInterval(() => {
            const elapsed = Date.now() - this.startTime;
            const sec = Math.floor(elapsed / 1000);
            const m = String(Math.floor(sec / 60)).padStart(2, '0');
            const s = String(sec % 60).padStart(2, '0');
            const dec = Math.floor((elapsed % 1000) / 100);

            const timerText = `${m}:${s}`;
            const timerDetailed = `${m}:${s}.${dec}`;

            const recTimerEl = document.querySelector('#recTimerText');
            if (recTimerEl) recTimerEl.textContent = timerText;

            const recDurationEl = document.querySelector('#recDurationText');
            if (recDurationEl) recDurationEl.textContent = timerDetailed;
        }, 100);
    }

    renderRecordStream() {
        if (!this.isRecording) return;

        const video = document.querySelector('#camera');
        const hudCanvas = document.querySelector('#landmarkCanvas');
        const airCanvas = document.querySelector('#airCanvas');

        if (video && video.readyState >= 2) {
            this.compositeCtx.save();
            this.compositeCtx.translate(1280, 0);
            this.compositeCtx.scale(-1, 1);
            this.compositeCtx.drawImage(video, 0, 0, 1280, 720);
            this.compositeCtx.restore();

            if (hudCanvas) {
                this.compositeCtx.drawImage(hudCanvas, 0, 0, 1280, 720);
            }
            if (airCanvas) {
                this.compositeCtx.drawImage(airCanvas, 0, 0, 1280, 720);
            }
        }

        this.recordAnimFrame = requestAnimationFrame(() => this.renderRecordStream());
    }

    stop() {
        if (!this.isRecording) return;
        AudioFX.click();
        this.isRecording = false;

        if (this.timerInterval) {
            clearInterval(this.timerInterval);
            this.timerInterval = null;
        }

        if (this.recordAnimFrame) {
            cancelAnimationFrame(this.recordAnimFrame);
            this.recordAnimFrame = null;
        }

        if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
            this.mediaRecorder.stop();
        }

        const recBtn = document.querySelector('#btnRecord');
        if (recBtn) {
            recBtn.classList.remove('recording-active');
            const txt = recBtn.querySelector('#recordBtnText');
            if (txt) txt.textContent = 'REC SESSION';
        }

        const sessionToggle = document.querySelector('#btnSessionRecordToggle');
        if (sessionToggle) {
            sessionToggle.classList.remove('recording-active');
            const txt = sessionToggle.querySelector('#sessionRecBtnLabel');
            if (txt) txt.textContent = 'START SESSION RECORDING';
        }

        const liveBadge = document.querySelector('#recordingLiveBadge');
        if (liveBadge) liveBadge.style.display = 'none';

        const activeBanner = document.querySelector('#activeRecBanner');
        if (activeBanner) activeBanner.style.display = 'none';
    }

    handleRecordingComplete() {
        const videoBlob = new Blob(this.recordedChunks, { type: 'video/webm' });
        const videoUrl = URL.createObjectURL(videoBlob);

        const telemetryBlob = new Blob([JSON.stringify(this.telemetryLog, null, 2)], { type: 'application/json' });
        const telemetryUrl = URL.createObjectURL(telemetryBlob);

        const replayCard = document.querySelector('#replayCard');
        if (replayCard) {
            replayCard.style.display = 'flex';
            const player = document.querySelector('#recordedVideoPlayer');
            if (player) player.src = videoUrl;

            const jsonBox = document.querySelector('#telemetryJsonBox');
            if (jsonBox) {
                jsonBox.textContent = JSON.stringify(this.telemetryLog.slice(0, 15), null, 2) + 
                    `\n... (${this.telemetryLog.length} total events logged)`;
            }

            const evCount = document.querySelector('#telemetryEventCount');
            if (evCount) evCount.textContent = `${this.telemetryLog.length} EVENTS`;

            const btnDownloadWebm = document.querySelector('#btnDownloadWebm');
            if (btnDownloadWebm) {
                btnDownloadWebm.href = videoUrl;
                btnDownloadWebm.download = `SignVision_Session_${Date.now()}.webm`;
            }

            const btnDownloadJson = document.querySelector('#btnDownloadJson');
            if (btnDownloadJson) {
                btnDownloadJson.href = telemetryUrl;
                btnDownloadJson.download = `SignVision_Telemetry_${Date.now()}.json`;
            }

            const btnCopyJson = document.querySelector('#btnCopyJson');
            if (btnCopyJson) {
                btnCopyJson.onclick = async () => {
                    await navigator.clipboard.writeText(JSON.stringify(this.telemetryLog, null, 2));
                    alert('Telemetry JSON copied to clipboard!');
                };
            }
        } else {
            const a = document.createElement('a');
            a.href = videoUrl;
            a.download = `SignVision_Session_${Date.now()}.webm`;
            a.click();
        }
    }
}

const SessionRecorder = new SessionRecorderEngine();


// ============================================================
// 6. GLOBAL INITIALIZATION
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
    VisionCamera.init();
    Screenshot.init();
    SessionRecorder.init();

    const btnToggleHUD = document.querySelector('#btnToggleLandmarks');
    if (btnToggleHUD) {
        btnToggleHUD.addEventListener('click', () => {
            Visualizer.enabled = !Visualizer.enabled;
            btnToggleHUD.classList.toggle('active', Visualizer.enabled);
            AudioFX.click();
        });
    }

    const btnToggleAudio = document.querySelector('#btnToggleAudio');
    if (btnToggleAudio) {
        btnToggleAudio.addEventListener('click', () => {
            const isEnabled = AudioFX.toggle();
            btnToggleAudio.classList.toggle('active', isEnabled);
            const icon = document.querySelector('#audioIcon');
            if (icon) icon.textContent = isEnabled ? '🔊' : '🔇';
        });
    }

    const btnToggleCam = document.querySelector('#btnToggleCamera');
    if (btnToggleCam) {
        btnToggleCam.addEventListener('click', () => {
            AudioFX.click();
            VisionCamera.toggle();
        });
    }

    const btnStartHero = document.querySelector('#btnStartCamera');
    if (btnStartHero) {
        btnStartHero.addEventListener('click', () => {
            AudioFX.click();
            VisionCamera.start();
        });
    }

    const btnResetTracker = document.querySelector('#btnResetTracker');
    if (btnResetTracker) {
        btnResetTracker.addEventListener('click', async () => {
            AudioFX.click();
            try {
                await fetch('/reset', { method: 'POST' });
                alert('Temporal smoothing cache reset successfully.');
            } catch (e) {
                console.error('Reset error:', e);
            }
        });
    }
});
