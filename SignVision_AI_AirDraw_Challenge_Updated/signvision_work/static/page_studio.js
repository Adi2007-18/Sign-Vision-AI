/**
 * ============================================================
 * SIGNVISION AI — STUDIO PAGE SCRIPT
 * Manages dual-hand live analysis, confidence meters, finger state
 * indicators, and joint vector diagnostics.
 * ============================================================
 */

document.addEventListener('DOMContentLoaded', () => {
    // Subscribe to VisionCamera detection stream
    VisionCamera.subscribe(({ hands, count }) => {
        updateStudioTelemetry(orderHands(hands), count);
    });

    const btnFlipCam = document.querySelector('#btnFlipCam');
    if (btnFlipCam) {
        let isFlipped = true;
        btnFlipCam.addEventListener('click', () => {
            isFlipped = !isFlipped;
            const video = document.querySelector('#camera');
            if (video) {
                video.style.transform = isFlipped ? 'scaleX(-1)' : 'scaleX(1)';
            }
            AudioFX.click();
        });
    }
});

function orderHands(hands) {
    const order = { Left: 0, Right: 1 };
    return [...(hands || [])].sort((first, second) => {
        return (order[first.handedness] ?? 2) - (order[second.handedness] ?? 2);
    });
}

function updateStudioTelemetry(hands, count) {
    const globalHandsCount = document.querySelector('#globalHandsCount');
    if (globalHandsCount) globalHandsCount.textContent = `${hands.length}/2`;

    // Hand 1 Telemetry
    const h1 = hands && hands.length > 0 ? hands[0] : null;
    const h1Card = document.querySelector('#hand1Card');
    const h1Gesture = document.querySelector('#h1Gesture');
    const h1Handedness = document.querySelector('#h1Handedness');
    const h1ConfVal = document.querySelector('#h1ConfidenceVal');
    const h1ConfBar = document.querySelector('#h1ConfidenceBar');

    if (h1) {
        h1Gesture.textContent = h1.gesture || 'UNKNOWN';
        h1Handedness.textContent = (h1.handedness || 'RIGHT').toUpperCase();
        const confPct = Math.round((h1.confidence ?? h1.score ?? 0.95) * 100);
        h1ConfVal.textContent = `${confPct}%`;
        h1ConfBar.style.width = `${confPct}%`;

        // Update finger states if landmarks present
        updateFingerPills('h1', h1);
        updateJointVectors(h1.landmarks);
    } else {
        h1Gesture.textContent = 'NO HAND';
        h1Handedness.textContent = 'STANDBY';
        h1ConfVal.textContent = '0%';
        h1ConfBar.style.width = '0%';
        resetFingerPills('h1');
    }

    // Hand 2 Telemetry
    const h2 = hands && hands.length > 1 ? hands[1] : null;
    const h2Card = document.querySelector('#hand2Card');
    const h2Gesture = document.querySelector('#h2Gesture');
    const h2Handedness = document.querySelector('#h2Handedness');
    const h2ConfVal = document.querySelector('#h2ConfidenceVal');
    const h2ConfBar = document.querySelector('#h2ConfidenceBar');

    if (h2) {
        h2Gesture.textContent = h2.gesture || 'UNKNOWN';
        h2Handedness.textContent = (h2.handedness || 'LEFT').toUpperCase();
        const confPct = Math.round((h2.confidence ?? h2.score ?? 0.95) * 100);
        h2ConfVal.textContent = `${confPct}%`;
        h2ConfBar.style.width = `${confPct}%`;
        updateFingerPills('h2', h2);
    } else {
        h2Gesture.textContent = 'NO HAND';
        h2Handedness.textContent = 'STANDBY';
        h2ConfVal.textContent = '0%';
        h2ConfBar.style.width = '0%';
        resetFingerPills('h2');
    }
}

function updateFingerPills(prefix, hand) {
    if (hand.states) {
        ['thumb', 'index', 'middle', 'ring', 'pinky'].forEach(finger => {
            setPill(`${prefix}_${finger}`, Boolean(hand.states[finger]));
        });
        return;
    }

    const landmarks = hand.landmarks;
    if (!landmarks || landmarks.length < 21) return;

    // Simple heuristic for finger extension
    const dThumb = dist(landmarks[4], landmarks[17]);
    const dPalm = dist(landmarks[0], landmarks[9]);
    const isThumbOpen = dThumb > dPalm * 0.7;
    const isIndexOpen = landmarks[8].y < landmarks[6].y;
    const isMiddleOpen = landmarks[12].y < landmarks[10].y;
    const isRingOpen = landmarks[16].y < landmarks[14].y;
    const isPinkyOpen = landmarks[20].y < landmarks[18].y;

    setPill(`${prefix}_thumb`, isThumbOpen);
    setPill(`${prefix}_index`, isIndexOpen);
    setPill(`${prefix}_middle`, isMiddleOpen);
    setPill(`${prefix}_ring`, isRingOpen);
    setPill(`${prefix}_pinky`, isPinkyOpen);
}

function setPill(id, isOpen) {
    const pill = document.querySelector(`#${id}`);
    if (pill) pill.classList.toggle('active', isOpen);
}

function resetFingerPills(prefix) {
    ['thumb', 'index', 'middle', 'ring', 'pinky'].forEach(f => {
        setPill(`${prefix}_${f}`, false);
    });
}

function updateJointVectors(landmarks) {
    if (!landmarks || landmarks.length < 21) return;
    const angleIndex = calcAngle(landmarks[5], landmarks[6], landmarks[8]);
    const thumbDist = dist(landmarks[4], landmarks[5]);
    const palmDist = dist(landmarks[0], landmarks[9]);

    const elAngle = document.querySelector('#telIndexAngle');
    if (elAngle) elAngle.textContent = `${Math.round(angleIndex)}°`;

    const elSpread = document.querySelector('#telThumbSpread');
    if (elSpread) elSpread.textContent = (thumbDist / (palmDist || 1)).toFixed(2);

    const elPalm = document.querySelector('#telPalmRatio');
    if (elPalm) elPalm.textContent = palmDist.toFixed(2);
}

function dist(p1, p2) {
    return Math.hypot(p1.x - p2.x, p1.y - p2.y);
}

function calcAngle(a, b, c) {
    const v1 = { x: a.x - b.x, y: a.y - b.y };
    const v2 = { x: c.x - b.x, y: c.y - b.y };
    const dot = v1.x * v2.x + v1.y * v2.y;
    const m1 = Math.hypot(v1.x, v1.y);
    const m2 = Math.hypot(v2.x, v2.y);
    if (m1 === 0 || m2 === 0) return 0;
    const cos = Math.max(-1, Math.min(1, dot / (m1 * m2)));
    return (Math.acos(cos) * 180) / Math.PI;
}
