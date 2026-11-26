/**
 * ============================================================
 * SIGNVISION AI — ASL LEARN ACADEMY SCRIPT
 * Interactive 26-Letter Sign Language Academy:
 * - 26 ASL alphabet signs with anatomical guidance
 * - Real-time pose similarity match gauge (0% - 100%)
 * - 1.2s Hold-to-Master circular lock ring
 * - Interactive alphabet grid with mastered status tracking
 * ============================================================
 */

class ASLLearnAcademy {
    constructor() {
        this.letters = [
            { char: 'A', tag: 'A (ASL)', desc: 'Make a tight fist, resting your thumb upright alongside the index finger.' },
            { char: 'B', tag: 'B (ASL)', desc: 'Hold all four fingers flat and straight upright together. Fold your thumb across your palm.' },
            { char: 'C', tag: 'C (ASL)', desc: 'Curve all fingers and thumb into a smooth semi-circular C arc.' },
            { char: 'D', tag: 'D (ASL)', desc: 'Extend your index finger straight up, touching thumb tip to the curled middle and ring fingers.' },
            { char: 'E', tag: 'E (ASL)', desc: 'Curl all fingers tightly down with tips resting on top of the folded thumb.' },
            { char: 'F', tag: 'F (ASL)', desc: 'Touch thumb and index finger tips to form a circle (OK gesture), extending other three fingers up.' },
            { char: 'G', tag: 'G (ASL)', desc: 'Point index finger horizontally forward with thumb parallel like a mini-pincher.' },
            { char: 'H', tag: 'H (ASL)', desc: 'Extend index and middle fingers together horizontally with thumb tucked below.' },
            { char: 'I', tag: 'I (ASL)', desc: 'Extend your pinky finger straight up while curling all other fingers into your palm.' },
            { char: 'J', tag: 'J (ASL)', desc: 'Extend pinky and trace a J-curve in the air downwards and forward.' },
            { char: 'K', tag: 'K (ASL)', desc: 'Extend index and middle fingers upright, placing thumb tip between them pointing up.' },
            { char: 'L', tag: 'L (ASL)', desc: 'Extend index finger up and thumb outward to create a sharp 90-degree L shape.' },
            { char: 'M', tag: 'M (ASL)', desc: 'Tuck thumb under your first three curled fingers so its tip pokes through.' },
            { char: 'N', tag: 'N (ASL)', desc: 'Tuck thumb under index and middle fingers with tips resting on palm.' },
            { char: 'O', tag: 'O (ASL)', desc: 'Touch all four fingertips to the thumb tip to form an O circle.' },
            { char: 'P', tag: 'P (ASL)', desc: 'Make an inverted K-hand pointing downwards towards the ground.' },
            { char: 'Q', tag: 'Q (ASL)', desc: 'Index and thumb pointing downwards like an inverted pinch.' },
            { char: 'R', tag: 'R (ASL)', desc: 'Cross your index and middle fingers upright like making a wish.' },
            { char: 'S', tag: 'S (ASL)', desc: 'Make a tight fist with thumb folded horizontally across all fingers.' },
            { char: 'T', tag: 'T (ASL)', desc: 'Tuck thumb under the index finger while other fingers curl into palm.' },
            { char: 'U', tag: 'U (ASL)', desc: 'Hold index and middle fingers together pointing straight up, thumb folded.' },
            { char: 'V', tag: 'V (ASL)', desc: 'Extend index and middle fingers in a spread V shape (peace sign).' },
            { char: 'W', tag: 'W (ASL)', desc: 'Extend index, middle, and ring fingers spread upwards forming a W.' },
            { char: 'X', tag: 'X (ASL)', desc: 'Curl index finger into a hook while other fingers remain in a fist.' },
            { char: 'Y', tag: 'Y (ASL)', desc: 'Extend thumb and pinky finger outward while keeping middle three fingers tucked.' },
            { char: 'Z', tag: 'Z (ASL)', desc: 'Use your index finger to trace the letter Z in the air.' }
        ];

        this.currentIndex = 0;
        this.masteredSet = new Set(this.loadMastered());
        this.holdTimer = 0;
        this.holdThreshold = 1.2; // 1.2 seconds hold
        this.currentMatchPercent = 0;
    }

    init() {
        this.renderAlphabetGrid();
        this.updateCurrentLesson();
        this.bindEvents();

        // Subscribe to Camera stream
        VisionCamera.subscribe(({ hands }) => {
            this.evaluatePose(hands);
        });
    }

    bindEvents() {
        const btnPrev = document.querySelector('#btnPrevLesson');
        if (btnPrev) {
            btnPrev.addEventListener('click', () => {
                this.currentIndex = (this.currentIndex - 1 + this.letters.length) % this.letters.length;
                this.updateCurrentLesson();
                AudioFX.click();
            });
        }

        const btnNext = document.querySelector('#btnNextLesson');
        if (btnNext) {
            btnNext.addEventListener('click', () => {
                this.currentIndex = (this.currentIndex + 1) % this.letters.length;
                this.updateCurrentLesson();
                AudioFX.click();
            });
        }
    }

    renderAlphabetGrid() {
        const grid = document.querySelector('#alphabetGrid');
        if (!grid) return;
        grid.innerHTML = '';

        this.letters.forEach((item, idx) => {
            const tile = document.createElement('div');
            tile.className = 'letter-tile';
            if (idx === this.currentIndex) tile.classList.add('active');
            if (this.masteredSet.has(item.char)) tile.classList.add('mastered');
            tile.textContent = item.char;

            tile.addEventListener('click', () => {
                this.currentIndex = idx;
                this.updateCurrentLesson();
                AudioFX.click();
            });

            grid.appendChild(tile);
        });

        const masteredEl = document.querySelector('#masteredCount');
        if (masteredEl) masteredEl.textContent = `${this.masteredSet.size}/26`;
    }

    updateCurrentLesson() {
        const lesson = this.letters[this.currentIndex];

        const charEl = document.querySelector('#lessonSignChar');
        if (charEl) charEl.textContent = lesson.char;

        const titleEl = document.querySelector('#lessonTitle');
        if (titleEl) titleEl.textContent = `ASL SIGN: '${lesson.char}'`;

        const badgeEl = document.querySelector('#learnSignBadge');
        if (badgeEl) badgeEl.textContent = `TARGET: ASL '${lesson.char}'`;

        const instEl = document.querySelector('#lessonInstructions');
        if (instEl) instEl.textContent = lesson.desc;

        const statusBadge = document.querySelector('#lessonStatusBadge');
        if (statusBadge) {
            const isMastered = this.masteredSet.has(lesson.char);
            statusBadge.textContent = isMastered ? 'MASTERED' : 'IN PROGRESS';
            statusBadge.style.color = isMastered ? 'var(--neon-green)' : 'var(--neon-cyan)';
        }

        // Update active tile
        const tiles = document.querySelectorAll('.letter-tile');
        tiles.forEach((t, i) => {
            t.classList.toggle('active', i === this.currentIndex);
        });

        this.holdTimer = 0;
        this.updateHoldRing(0);
    }

    evaluatePose(hands) {
        const lesson = this.letters[this.currentIndex];
        const matchVal = document.querySelector('#matchPercentVal');
        const matchBar = document.querySelector('#matchPercentBar');

        if (!hands || hands.length === 0) {
            this.currentMatchPercent = 0;
            if (matchVal) matchVal.textContent = '0%';
            if (matchBar) matchBar.style.width = '0%';
            this.holdTimer = 0;
            this.updateHoldRing(0);
            return;
        }

        const hand = hands[0];
        const detected = hand.gesture || '';

        // Calculate matching score
        let match = 0;
        const cleanD = detected.replace(' (ASL)', '').trim().toUpperCase();
        const cleanChar = lesson.char.toUpperCase();

        if (cleanD === cleanChar || detected === lesson.tag) {
            match = 98;
        } else if ((cleanChar === 'V' || cleanChar === '2') && (detected.includes('PEACE') || detected.includes('V'))) {
            match = 96;
        } else if (cleanChar === 'Y' && (detected.includes('CALL ME') || detected.includes('Y'))) {
            match = 96;
        } else if (cleanChar === 'F' && (detected.includes('OK') || detected.includes('F'))) {
            match = 96;
        } else if (detected.includes(cleanChar) || lesson.tag.includes(detected)) {
            match = 92;
        } else {
            // Partial heuristic match when hand is tracked
            match = Math.min(45, Math.round((hand.confidence || 0.4) * 50));
        }

        this.currentMatchPercent = match;
        if (matchVal) matchVal.textContent = `${match}%`;
        if (matchBar) matchBar.style.width = `${match}%`;

        // Check if hold lock condition met (match >= 90%)
        if (match >= 90) {
            this.holdTimer += 0.033;
            const fraction = Math.min(1, this.holdTimer / this.holdThreshold);
            this.updateHoldRing(fraction);

            if (this.holdTimer >= this.holdThreshold) {
                this.handleMastery();
            }
        } else {
            this.holdTimer = Math.max(0, this.holdTimer - 0.04);
            this.updateHoldRing(this.holdTimer / this.holdThreshold);
        }
    }

    updateHoldRing(fraction) {
        const overlay = document.querySelector('#holdLockOverlay');
        const circle = document.querySelector('#holdProgressCircle');
        if (!overlay || !circle) return;

        if (fraction > 0.05) {
            overlay.style.display = 'flex';
            const total = 314; // 2 * PI * 50
            circle.style.strokeDashoffset = total * (1 - fraction);
        } else {
            overlay.style.display = 'none';
        }
    }

    handleMastery() {
        const lesson = this.letters[this.currentIndex];
        AudioFX.combo(4);

        this.masteredSet.add(lesson.char);
        localStorage.setItem('signvision_asl_mastered', JSON.stringify([...this.masteredSet]));

        this.renderAlphabetGrid();

        // Advance to next unmastered sign
        setTimeout(() => {
            this.currentIndex = (this.currentIndex + 1) % this.letters.length;
            this.updateCurrentLesson();
        }, 700);
    }

    loadMastered() {
        try {
            const raw = localStorage.getItem('signvision_asl_mastered');
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const Academy = new ASLLearnAcademy();
    Academy.init();
});
