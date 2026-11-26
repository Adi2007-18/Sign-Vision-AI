/**
 * ============================================================
 * SIGNVISION AI — RECORDINGS & REPLAY PAGE SCRIPT
 * Manages live session recording console, video player preview,
 * telemetry time-series inspector, and snapshot gallery.
 * ============================================================
 */

document.addEventListener('DOMContentLoaded', () => {
    const btnToggle = document.querySelector('#btnSessionRecordToggle');
    if (btnToggle) {
        btnToggle.addEventListener('click', () => {
            SessionRecorder.toggle();
        });
    }

    const btnSnap = document.querySelector('#btnCaptureSnapshotHere');
    if (btnSnap) {
        btnSnap.addEventListener('click', () => {
            Screenshot.capture();
        });
    }

    // Camera subscription to show live telemetry status on recordings page
    VisionCamera.subscribe(({ count }) => {
        const statusTag = document.querySelector('#recConsoleStatus');
        if (statusTag) {
            if (SessionRecorder.isRecording) {
                statusTag.textContent = 'RECORDING ACTIVE';
                statusTag.style.color = 'var(--neon-red)';
            } else {
                statusTag.textContent = count > 0 ? 'SENSORS LOCKED' : 'STANDBY';
                statusTag.style.color = 'var(--neon-cyan)';
            }
        }
    });
});
