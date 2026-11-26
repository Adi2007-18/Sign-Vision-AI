/**
 * ============================================================
 * SIGNVISION AI — AIR DRAWING STUDIO SCRIPT
 * Virtual spatial finger painter:
 * - Tracks index fingertip (landmark 8)
 * - Gesture controls: Point Index (ONE) to draw, Open Palm to hover, Fist to wipe
 * - Cyber neon color palette, brush thickness presets
 * - Undo stroke, clear canvas, and high-res artwork PNG exporter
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
        this.strokes = []; // array of { color, size, points }
        this.currentStroke = null;

        // Fist clear hold detection
        this.fistHoldTimer = 0;
        this.fistClearThreshold = 1.5; // seconds of continuous fist detection
        this.fistHasCleared = false;
        this.lastFrameTime = null;
        this.smoothedTip = null;
        this.smoothing = 0.35;

        this.reticle = null;
    }

    init() {
        this.airCanvas = document.querySelector('#airCanvas');
        if (this.airCanvas) {
            this.airCtx = this.airCanvas.getContext('2d');
            this.syncCanvas();
            window.addEventListener('resize', () => this.syncCanvas());
            if ('ResizeObserver' in window) {
                this.resizeObserver = new ResizeObserver(() => this.syncCanvas());
                const viewport = document.querySelector('#cameraViewport');
                if (viewport) this.resizeObserver.observe(viewport);
            }
        }

        this.reticle = document.querySelector('#spatialReticle');
        this.bindEvents();

        // Subscribe to VisionCamera stream
        VisionCamera.subscribe(({ hands }) => {
            this.processHands(hands);
        });
    }

    syncCanvas() {
        const video = document.querySelector('#camera');
        if (video && this.airCanvas) {
            const rect = video.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                // Preserve existing drawings on resize
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = this.airCanvas.width;
                tempCanvas.height = this.airCanvas.height;
                const tempCtx = tempCanvas.getContext('2d');
                tempCtx.drawImage(this.airCanvas, 0, 0);

                this.airCanvas.width = rect.width;
                this.airCanvas.height = rect.height;

                if (tempCanvas.width > 0) {
                    this.airCtx.drawImage(tempCanvas, 0, 0, this.airCanvas.width, this.airCanvas.height);
                }
            }
        }
    }

    bindEvents() {
        // Color Swatches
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
                    this.updateColorLabel(swatch.title || 'NEON');
                }
                AudioFX.click();
            });
        });

        // Brush Sizes
        const sizeBtns = document.querySelectorAll('.brush-size-btn');
        sizeBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                sizeBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.brushSize = parseInt(btn.dataset.size);
                const sizeLabel = document.querySelector('#brushSizeLabel');
                if (sizeLabel) sizeLabel.textContent = `${this.brushSize}px`;
                AudioFX.click();
            });
        });

        // Tool Actions
        const btnUndo = document.querySelector('#btnUndoStroke');
        if (btnUndo) btnUndo.addEventListener('click', () => this.undoStroke());

        const btnClear = document.querySelector('#btnClearCanvas');
        if (btnClear) btnClear.addEventListener('click', () => this.clearCanvas());

        const btnSave = document.querySelector('#btnSaveArtwork');
        if (btnSave) btnSave.addEventListener('click', () => this.exportArtwork());
    }

    updateColorLabel(name) {
        const label = document.querySelector('#colorLabel');
        if (label) label.textContent = name.toUpperCase();
    }

    processHands(hands) {
        const now = performance.now();
        const delta = this.lastFrameTime === null ? 0 : Math.min((now - this.lastFrameTime) / 1000, 0.25);
        this.lastFrameTime = now;

        if (!hands || hands.length === 0 || !this.airCtx) {
            this.stopDrawing();
            this.hideReticle();
            this.fistHoldTimer = 0;
            this.fistHasCleared = false;
            this.smoothedTip = null;
            return;
        }

        const primaryHand = hands[0];
        const gesture = primaryHand.gesture;
        const landmarks = primaryHand.landmarks;
        if (!landmarks || landmarks.length < 21) return;

        const w = this.airCanvas.width;
        const h = this.airCanvas.height;

        // Index fingertip position
        // The preview is mirrored with CSS, so mirror the fingertip too.
        const rawX = (1 - landmarks[8].x) * w;
        const rawY = landmarks[8].y * h;
        if (!this.smoothedTip) this.smoothedTip = { x: rawX, y: rawY };
        else {
            this.smoothedTip.x += (rawX - this.smoothedTip.x) * this.smoothing;
            this.smoothedTip.y += (rawY - this.smoothedTip.y) * this.smoothing;
        }
        const tipX = Math.max(0, Math.min(w, this.smoothedTip.x));
        const tipY = Math.max(0, Math.min(h, this.smoothedTip.y));

        // Update status tag & hints
        const statusTag = document.querySelector('#drawStatusTag');
        const hintDraw = document.querySelector('#hintDraw');
        const hintHover = document.querySelector('#hintHover');
        const hintClear = document.querySelector('#hintClear');

        // Gesture Mode Check
        const isPoint = gesture === 'ONE';
        const isPalm = gesture === 'OPEN PALM';
        const isFist = gesture === 'FIST';

        if (hintDraw) hintDraw.classList.toggle('active', isPoint);
        if (hintHover) hintHover.classList.toggle('active', isPalm);
        if (hintClear) hintClear.classList.toggle('active', isFist);

        if (isFist) {
            this.stopDrawing();
            this.hideReticle();
            if (statusTag) statusTag.textContent = 'CLEARING CANV...';

            this.fistHoldTimer += delta;
            if (this.fistHoldTimer >= this.fistClearThreshold && !this.fistHasCleared) {
                this.clearCanvas();
                this.fistHasCleared = true;
            }
            return;
        } else {
            this.fistHoldTimer = 0;
            this.fistHasCleared = false;
        }

        if (isPoint) {
            if (statusTag) statusTag.textContent = 'DRAWING ACTIVE';
            this.showReticle(tipX, tipY, true);
            this.drawPoint(tipX, tipY);
        } else if (isPalm) {
            if (statusTag) statusTag.textContent = 'HOVER MODE';
            this.stopDrawing();
            this.showReticle(tipX, tipY, false);
        } else {
            if (statusTag) statusTag.textContent = 'PAUSED';
            this.stopDrawing();
            this.hideReticle();
        }
    }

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
            this.airCtx.save();
            if (this.isEraser) {
                this.airCtx.globalCompositeOperation = 'destination-out';
                this.airCtx.beginPath();
                this.airCtx.arc(x, y, this.brushSize * 2, 0, Math.PI * 2);
                this.airCtx.fill();
            } else {
                this.airCtx.fillStyle = this.currentColor;
                this.airCtx.shadowColor = this.currentColor;
                this.airCtx.shadowBlur = this.brushSize * 2;
                this.airCtx.beginPath();
                this.airCtx.arc(x, y, this.brushSize / 2, 0, Math.PI * 2);
                this.airCtx.fill();
            }
            this.airCtx.restore();
            this.lastX = x;
            this.lastY = y;
            this.updateStrokeCount();
            return;
        }

        this.airCtx.save();
        if (this.isEraser) {
            this.airCtx.globalCompositeOperation = 'destination-out';
            this.airCtx.beginPath();
            this.airCtx.arc(x, y, this.brushSize * 2, 0, Math.PI * 2);
            this.airCtx.fill();
        } else {
            this.airCtx.globalCompositeOperation = 'source-over';
            this.airCtx.beginPath();
            this.airCtx.moveTo(this.lastX, this.lastY);
            this.airCtx.lineTo(x, y);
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

    stopDrawing() {
        this.isDrawing = false;
        this.lastX = null;
        this.lastY = null;
    }

    showReticle(x, y, isDrawingMode) {
        if (!this.reticle) return;
        this.reticle.style.display = 'block';
        this.reticle.style.left = `${x}px`;
        this.reticle.style.top = `${y}px`;
        this.reticle.style.borderColor = isDrawingMode ? (this.isEraser ? '#ff2a6d' : this.currentColor) : 'var(--neon-cyan)';
    }

    hideReticle() {
        if (this.reticle) this.reticle.style.display = 'none';
    }

    undoStroke() {
        if (this.strokes.length === 0) return;
        this.strokes.pop();
        this.redrawAll();
        this.updateStrokeCount();
        AudioFX.click();
    }

    clearCanvas() {
        this.strokes = [];
        if (this.airCtx) {
            this.airCtx.clearRect(0, 0, this.airCanvas.width, this.airCanvas.height);
        }
        this.updateStrokeCount();
        AudioFX.error();
    }

    redrawAll() {
        if (!this.airCtx) return;
        this.airCtx.clearRect(0, 0, this.airCanvas.width, this.airCanvas.height);

        this.strokes.forEach(stroke => {
            if (stroke.points.length < 2) return;
            this.airCtx.save();
            if (stroke.isEraser) {
                this.airCtx.globalCompositeOperation = 'destination-out';
                stroke.points.forEach(p => {
                    this.airCtx.beginPath();
                    this.airCtx.arc(p.x, p.y, stroke.size * 2, 0, Math.PI * 2);
                    this.airCtx.fill();
                });
            } else {
                this.airCtx.globalCompositeOperation = 'source-over';
                this.airCtx.beginPath();
                this.airCtx.moveTo(stroke.points[0].x, stroke.points[0].y);
                for (let i = 1; i < stroke.points.length; i++) {
                    this.airCtx.lineTo(stroke.points[i].x, stroke.points[i].y);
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

    updateStrokeCount() {
        const strokeEl = document.querySelector('#strokeCount');
        if (strokeEl) strokeEl.textContent = this.strokes.length;
    }

    exportArtwork() {
        if (!this.airCanvas) return;
        AudioFX.shutter();

        // Create high-res export with dark sci-fi background
        const exportCanvas = document.createElement('canvas');
        exportCanvas.width = 1920;
        exportCanvas.height = 1080;
        const eCtx = exportCanvas.getContext('2d');

        // Dark background
        eCtx.fillStyle = '#06080e';
        eCtx.fillRect(0, 0, exportCanvas.width, exportCanvas.height);

        // Draw grid
        eCtx.strokeStyle = 'rgba(0, 240, 255, 0.04)';
        eCtx.lineWidth = 1;
        for (let x = 0; x < exportCanvas.width; x += 40) {
            eCtx.beginPath(); eCtx.moveTo(x, 0); eCtx.lineTo(x, exportCanvas.height); eCtx.stroke();
        }
        for (let y = 0; y < exportCanvas.height; y += 40) {
            eCtx.beginPath(); eCtx.moveTo(0, y); eCtx.lineTo(exportCanvas.width, y); eCtx.stroke();
        }

        // Draw artwork
        eCtx.drawImage(this.airCanvas, 0, 0, exportCanvas.width, exportCanvas.height);

        // Watermark signature
        eCtx.fillStyle = '#00f0ff';
        eCtx.font = 'bold 20px Orbitron, sans-serif';
        eCtx.fillText('SIGNVISION AI // SPATIAL NEURAL ARTWORK', 40, exportCanvas.height - 40);

        const url = exportCanvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = url;
        a.download = `SignVision_Artwork_${Date.now()}.png`;
        a.click();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const AirDraw = new AirDrawingStudio();
    AirDraw.init();
});
