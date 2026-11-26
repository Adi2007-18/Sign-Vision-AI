/**
 * ============================================================
 * SIGNVISION AI — AIR DRAWING STUDIO
 *
 * Controls:
 * - ASL I (pinky finger) = Draw
 * - OPEN PALM = Hover
 * - ASL F = Clear canvas (hold)
 *
 * Improvements:
 * - Correct mirrored horizontal tracking
 * - Tracks pinky fingertip (landmark 20)
 * - Faster cursor response
 * - Smooth line interpolation to reduce gaps
 * - Preserves colors, brush sizes, eraser, undo,
 *   clear button and PNG export
 * ============================================================
 */

class AirDrawingStudio {
    constructor() {
        this.airCanvas = null;
        this.airCtx = null;

        this.currentColor = '#00f0ff';
        this.brushSize = 6;
        this.isEraser = false;

        this.isDrawing = false;
        this.lastX = null;
        this.lastY = null;

        this.strokes = [];
        this.currentStroke = null;

        // Cursor smoothing
        this.smoothingFactor = 0.75;
        this.smoothedX = null;
        this.smoothedY = null;

        // Clear gesture timing
        this.fistHoldTimer = 0;
        this.fistClearThreshold = 1.2;
        this.lastClearTime = 0;
        this.clearTriggered = false;

        this.lastFrameTime = 0;

        this.reticle = null;
    }

    init() {
        this.airCanvas = document.querySelector('#airCanvas');

        if (this.airCanvas) {
            this.airCtx = this.airCanvas.getContext('2d');

            this.syncCanvas();

            window.addEventListener('resize', () => {
                this.syncCanvas();
            });
        }

        this.reticle = document.querySelector('#spatialReticle');

        this.bindEvents();

        // Receive hand detection results
        VisionCamera.subscribe(({ hands }) => {
            this.processHands(hands);
        });
    }

    // ========================================================
    // CANVAS SIZE
    // ========================================================

    syncCanvas() {
        const video = document.querySelector('#camera');

        if (!video || !this.airCanvas) return;

        const rect = video.getBoundingClientRect();

        if (rect.width <= 0 || rect.height <= 0) return;

        // Preserve existing artwork during resizing
        const tempCanvas = document.createElement('canvas');

        tempCanvas.width = this.airCanvas.width;
        tempCanvas.height = this.airCanvas.height;

        const tempCtx = tempCanvas.getContext('2d');

        if (tempCanvas.width > 0 && tempCanvas.height > 0) {
            tempCtx.drawImage(this.airCanvas, 0, 0);
        }

        this.airCanvas.width = rect.width;
        this.airCanvas.height = rect.height;

        if (tempCanvas.width > 0 && tempCanvas.height > 0) {
            this.airCtx.drawImage(
                tempCanvas,
                0,
                0,
                this.airCanvas.width,
                this.airCanvas.height
            );
        }

        // Re-render stored strokes at the new canvas size
        if (this.strokes.length > 0) {
            this.redrawAll();
        }
    }

    // ========================================================
    // BUTTON EVENTS
    // ========================================================

    bindEvents() {

        // Color selection
        const swatches = document.querySelectorAll('.color-swatch');

        swatches.forEach(swatch => {

            swatch.addEventListener('click', () => {

                swatches.forEach(s => s.classList.remove('active'));

                swatch.classList.add('active');

                const colorVal = swatch.dataset.color;

                if (colorVal === 'eraser') {

                    this.isEraser = true;

                    this.updateColorLabel('ERASER');

                } else {

                    this.isEraser = false;

                    this.currentColor = colorVal;

                    this.updateColorLabel(
                        swatch.title || 'NEON'
                    );
                }

                AudioFX.click();
            });
        });

        // Brush sizes
        const sizeBtns = document.querySelectorAll('.brush-size-btn');

        sizeBtns.forEach(btn => {

            btn.addEventListener('click', () => {

                sizeBtns.forEach(b => b.classList.remove('active'));

                btn.classList.add('active');

                this.brushSize = parseInt(btn.dataset.size);

                const sizeLabel = document.querySelector('#brushSizeLabel');

                if (sizeLabel) {
                    sizeLabel.textContent = `${this.brushSize}px`;
                }

                AudioFX.click();
            });
        });

        // Undo
        const btnUndo = document.querySelector('#btnUndoStroke');

        if (btnUndo) {
            btnUndo.addEventListener('click', () => {
                this.undoStroke();
            });
        }

        // Clear button
        const btnClear = document.querySelector('#btnClearCanvas');

        if (btnClear) {
            btnClear.addEventListener('click', () => {
                this.clearCanvas();
            });
        }

        // Save artwork
        const btnSave = document.querySelector('#btnSaveArtwork');

        if (btnSave) {
            btnSave.addEventListener('click', () => {
                this.exportArtwork();
            });
        }
    }

    updateColorLabel(name) {
        const label = document.querySelector('#colorLabel');

        if (label) {
            label.textContent = name.toUpperCase();
        }
    }

    // ========================================================
    // HAND DETECTION
    // ========================================================

    processHands(hands) {

        if (!hands || hands.length === 0 || !this.airCtx) {

            this.stopDrawing();
            this.hideReticle();

            this.smoothedX = null;
            this.smoothedY = null;

            this.fistHoldTimer = 0;
            this.clearTriggered = false;

            return;
        }

        const primaryHand = hands[0];

        const gesture = String(
            primaryHand.gesture || ''
        ).trim().toUpperCase();

        const landmarks = primaryHand.landmarks;

        if (!landmarks || landmarks.length < 21) return;

        const w = this.airCanvas.width;
        const h = this.airCanvas.height;

        /*
         * ASL I:
         * Pinky fingertip = landmark 20
         *
         * IMPORTANT:
         * Camera video is mirrored in style.css.
         * Canvas is not mirrored.
         *
         * Therefore horizontal X must be inverted.
         */

        const tipX = (1 - landmarks[20].x) * w;
        const tipY = landmarks[20].y * h;

        // ====================================================
        // GESTURE RECOGNITION
        // ====================================================

        const isDraw = (
            gesture === 'I (ASL)' ||
            gesture === 'I' ||
            gesture === 'ASL I'
        );

        const isClear = (
            gesture === 'F (ASL)' ||
            gesture === 'F' ||
            gesture === 'ASL F'
        );

        const isPalm = gesture === 'OPEN PALM';

        // UI elements
        const statusTag = document.querySelector('#drawStatusTag');

        const hintDraw = document.querySelector('#hintDraw');
        const hintHover = document.querySelector('#hintHover');
        const hintClear = document.querySelector('#hintClear');

        if (hintDraw) {
            hintDraw.classList.toggle('active', isDraw);
        }

        if (hintHover) {
            hintHover.classList.toggle('active', isPalm);
        }

        if (hintClear) {
            hintClear.classList.toggle('active', isClear);
        }

        // ====================================================
        // ASL F — CLEAR CANVAS
        // ====================================================

        if (isClear) {

            this.stopDrawing();

            this.hideReticle();

            this.smoothedX = null;
            this.smoothedY = null;

            if (statusTag) {
                statusTag.textContent = 'CLEARING CANVAS...';
            }

            const now = performance.now();

            if (this.lastClearTime === 0) {
                this.lastClearTime = now;
            }

            this.fistHoldTimer = now - this.lastClearTime;

            if (
                this.fistHoldTimer >=
                this.fistClearThreshold * 1000
            ) {

                if (!this.clearTriggered) {

                    this.clearCanvas();

                    this.clearTriggered = true;
                }
            }

            return;

        } else {

            this.lastClearTime = 0;
            this.fistHoldTimer = 0;
            this.clearTriggered = false;
        }

        // ====================================================
        // ASL I — DRAW
        // ====================================================

        if (isDraw) {

            if (statusTag) {
                statusTag.textContent = 'DRAWING ACTIVE';
            }

            // Smooth cursor movement
            if (this.smoothedX === null) {

                this.smoothedX = tipX;
                this.smoothedY = tipY;

            } else {

                this.smoothedX +=
                    (tipX - this.smoothedX) *
                    this.smoothingFactor;

                this.smoothedY +=
                    (tipY - this.smoothedY) *
                    this.smoothingFactor;
            }

            const drawX = this.smoothedX;
            const drawY = this.smoothedY;

            this.showReticle(drawX, drawY, true);

            this.drawPoint(drawX, drawY);

        }

        // ====================================================
        // OPEN PALM — HOVER
        // ====================================================

        else if (isPalm) {

            if (statusTag) {
                statusTag.textContent = 'HOVER MODE';
            }

            this.stopDrawing();

            this.smoothedX = null;
            this.smoothedY = null;

            // Hover cursor uses index fingertip
            const hoverX = (1 - landmarks[8].x) * w;
            const hoverY = landmarks[8].y * h;

            this.showReticle(hoverX, hoverY, false);

        }

        // ====================================================
        // OTHER GESTURES — PAUSE
        // ====================================================

        else {

            if (statusTag) {
                statusTag.textContent = 'PAUSED';
            }

            this.stopDrawing();

            this.hideReticle();

            this.smoothedX = null;
            this.smoothedY = null;
        }
    }

    // ========================================================
    // DRAWING ENGINE
    // ========================================================

    drawPoint(x, y) {

        if (!this.isDrawing) {

            this.isDrawing = true;

            this.currentStroke = {
                color: this.currentColor,
                size: this.brushSize,
                isEraser: this.isEraser,
                points: [{ x, y }]
            };

            this.strokes.push(this.currentStroke);

            this.lastX = x;
            this.lastY = y;

            this.updateStrokeCount();

            return;
        }

        const dx = x - this.lastX;
        const dy = y - this.lastY;

        const distance = Math.sqrt(
            dx * dx + dy * dy
        );

        /*
         * Interpolate between detection points.
         * This helps avoid gaps because hand detection
         * updates are not continuous.
         */

        const spacing = Math.max(
            2,
            this.brushSize * 0.5
        );

        const steps = Math.max(
            1,
            Math.ceil(distance / spacing)
        );

        this.airCtx.save();

        if (this.isEraser) {

            this.airCtx.globalCompositeOperation =
                'destination-out';

            this.airCtx.beginPath();

            this.airCtx.arc(
                x,
                y,
                this.brushSize * 2,
                0,
                Math.PI * 2
            );

            this.airCtx.fill();

        } else {

            this.airCtx.globalCompositeOperation =
                'source-over';

            this.airCtx.beginPath();

            this.airCtx.moveTo(
                this.lastX,
                this.lastY
            );

            for (let i = 1; i <= steps; i++) {

                const t = i / steps;

                const interpolatedX =
                    this.lastX + dx * t;

                const interpolatedY =
                    this.lastY + dy * t;

                this.airCtx.lineTo(
                    interpolatedX,
                    interpolatedY
                );
            }

            this.airCtx.strokeStyle = this.currentColor;

            this.airCtx.lineWidth = this.brushSize;

            this.airCtx.lineCap = 'round';

            this.airCtx.lineJoin = 'round';

            this.airCtx.shadowColor = this.currentColor;

            this.airCtx.shadowBlur = this.brushSize * 2;

            this.airCtx.stroke();
        }

        this.airCtx.restore();

        if (this.currentStroke) {
            this.currentStroke.points.push({ x, y });
        }

        this.lastX = x;
        this.lastY = y;
    }

    // ========================================================
    // STOP DRAWING
    // ========================================================

    stopDrawing() {

        this.isDrawing = false;

        this.lastX = null;
        this.lastY = null;

        this.currentStroke = null;
    }

    // ========================================================
    // RETICLE
    // ========================================================

    showReticle(x, y, isDrawingMode) {

        if (!this.reticle) return;

        this.reticle.style.display = 'block';

        this.reticle.style.left = `${x}px`;

        this.reticle.style.top = `${y}px`;

        this.reticle.style.borderColor =
            isDrawingMode
                ? (this.isEraser ? '#ff2a6d' : this.currentColor)
                : 'var(--neon-cyan)';
    }

    hideReticle() {

        if (this.reticle) {
            this.reticle.style.display = 'none';
        }
    }

    // ========================================================
    // UNDO
    // ========================================================

    undoStroke() {

        if (this.strokes.length === 0) return;

        this.strokes.pop();

        this.stopDrawing();

        this.redrawAll();

        this.updateStrokeCount();

        AudioFX.click();
    }

    // ========================================================
    // CLEAR CANVAS
    // ========================================================

    clearCanvas() {

        this.strokes = [];

        this.stopDrawing();

        if (this.airCtx) {

            this.airCtx.clearRect(
                0,
                0,
                this.airCanvas.width,
                this.airCanvas.height
            );
        }

        this.updateStrokeCount();

        AudioFX.error();
    }

    // ========================================================
    // REDRAW ALL STROKES
    // ========================================================

    redrawAll() {

        if (!this.airCtx) return;

        this.airCtx.clearRect(
            0,
            0,
            this.airCanvas.width,
            this.airCanvas.height
        );

        this.strokes.forEach(stroke => {

            if (stroke.points.length === 0) return;

            this.airCtx.save();

            if (stroke.isEraser) {

                this.airCtx.globalCompositeOperation =
                    'destination-out';

                stroke.points.forEach(point => {

                    this.airCtx.beginPath();

                    this.airCtx.arc(
                        point.x,
                        point.y,
                        stroke.size * 2,
                        0,
                        Math.PI * 2
                    );

                    this.airCtx.fill();
                });

            } else {

                this.airCtx.globalCompositeOperation =
                    'source-over';

                this.airCtx.beginPath();

                this.airCtx.moveTo(
                    stroke.points[0].x,
                    stroke.points[0].y
                );

                for (
                    let i = 1;
                    i < stroke.points.length;
                    i++
                ) {

                    this.airCtx.lineTo(
                        stroke.points[i].x,
                        stroke.points[i].y
                    );
                }

                this.airCtx.strokeStyle = stroke.color;

                this.airCtx.lineWidth = stroke.size;

                this.airCtx.lineCap = 'round';

                this.airCtx.lineJoin = 'round';

                this.airCtx.shadowColor = stroke.color;

                this.airCtx.shadowBlur = stroke.size * 2;

                this.airCtx.stroke();
            }

            this.airCtx.restore();
        });
    }

    // ========================================================
    // STROKE COUNT
    // ========================================================

    updateStrokeCount() {

        const strokeEl = document.querySelector('#strokeCount');

        if (strokeEl) {
            strokeEl.textContent = this.strokes.length;
        }
    }

    // ========================================================
    // EXPORT ARTWORK
    // ========================================================

    exportArtwork() {

        if (!this.airCanvas) return;

        AudioFX.shutter();

        const exportCanvas = document.createElement('canvas');

        exportCanvas.width = 1920;
        exportCanvas.height = 1080;

        const eCtx = exportCanvas.getContext('2d');

        // Background
        eCtx.fillStyle = '#06080e';

        eCtx.fillRect(
            0,
            0,
            exportCanvas.width,
            exportCanvas.height
        );

        // Grid
        eCtx.strokeStyle = 'rgba(0, 240, 255, 0.04)';

        eCtx.lineWidth = 1;

        for (
            let x = 0;
            x < exportCanvas.width;
            x += 40
        ) {

            eCtx.beginPath();

            eCtx.moveTo(x, 0);

            eCtx.lineTo(x, exportCanvas.height);

            eCtx.stroke();
        }

        for (
            let y = 0;
            y < exportCanvas.height;
            y += 40
        ) {

            eCtx.beginPath();

            eCtx.moveTo(0, y);

            eCtx.lineTo(exportCanvas.width, y);

            eCtx.stroke();
        }

        // Artwork
        eCtx.drawImage(
            this.airCanvas,
            0,
            0,
            exportCanvas.width,
            exportCanvas.height
        );

        // Watermark
        eCtx.fillStyle = '#00f0ff';

        eCtx.font = 'bold 20px Orbitron, sans-serif';

        eCtx.fillText(
            'SIGNVISION AI // SPATIAL NEURAL ARTWORK',
            40,
            exportCanvas.height - 40
        );

        const url = exportCanvas.toDataURL('image/png');

        const a = document.createElement('a');

        a.href = url;

        a.download =
            `SignVision_Artwork_${Date.now()}.png`;

        a.click();
    }
}

// ============================================================
// INITIALIZE AIR DRAWING STUDIO
// ============================================================

document.addEventListener('DOMContentLoaded', () => {

    const AirDraw = new AirDrawingStudio();

    AirDraw.init();

});