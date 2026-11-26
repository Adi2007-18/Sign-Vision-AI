/**
 * ============================================================
 * SIGNVISION AI — GAMIFIED CHALLENGE ARENA SCRIPT
 * Complete Arena Engine:
 * - Score Ticker with Multiplier Bonuses
 * - Holographic Circular SVG Countdown Timer
 * - Combo Streak Multiplier with Hyperdrive Flame Glow
 * - Live Accuracy Percentage Meter
 * - 4 Difficulty Presets (Cadet, Operative, Elite, Blitz)
 * - Persistent High-Tech Leaderboard & Call-Sign Entry
 * ============================================================
 */

class ChallengeArenaGame {
    constructor() {
        this.difficulty = 'easy'; // easy, medium, hard, insane
        this.diffPresets = {
            easy: {
                label: 'CADET (EASY)',
                timePerSign: 8.0,
                scoreMult: 1.0,
                signs: ['ONE', 'PEACE', 'THREE', 'FOUR', 'OPEN PALM', 'THUMBS UP']
            },
            medium: {
                label: 'OPERATIVE (MED)',
                timePerSign: 5.0,
                scoreMult: 1.25,
                signs: ['ONE', 'PEACE', 'THREE', 'FOUR', 'OPEN PALM', 'THUMBS UP', 'F (ASL)', 'L (ASL)', 'A (ASL)', 'B (ASL)', 'C (ASL)', 'D (ASL)']
            },
            hard: {
                label: 'ELITE (HARD)',
                timePerSign: 3.5,
                scoreMult: 1.75,
                signs: ['A (ASL)', 'B (ASL)', 'C (ASL)', 'D (ASL)', 'E (ASL)', 'F (ASL)', 'G (ASL)', 'H (ASL)', 'I (ASL)', 'K (ASL)', 'L (ASL)', 'O (ASL)', 'U (ASL)', 'V (ASL)', 'W (ASL)', 'Y (ASL)']
            },
            insane: {
                label: 'CYBER BLITZ',
                timePerSign: 2.5,
                scoreMult: 2.5,
                signs: [
                    'A (ASL)', 'B (ASL)', 'C (ASL)', 'D (ASL)', 'E (ASL)', 'F (ASL)', 'G (ASL)', 'H (ASL)',
                    'I (ASL)', 'J (ASL)', 'K (ASL)', 'L (ASL)', 'M (ASL)', 'N (ASL)', 'O (ASL)', 'P (ASL)',
                    'Q (ASL)', 'R (ASL)', 'S (ASL)', 'T (ASL)', 'U (ASL)', 'V (ASL)', 'W (ASL)', 'X (ASL)',
                    'Y (ASL)', 'Z (ASL)', 'ROCK', 'I LOVE YOU'
                ]
            }
        };

        // Game State
        this.isPlaying = false;
        this.isPaused = false;
        this.score = 0;
        this.streak = 0;
        this.maxStreak = 0;
        this.hits = 0;
        this.misses = 0;
        this.round = 1;
        this.maxRounds = 15;

        // Current Target & Timer
        this.currentTarget = '';
        this.roundDuration = 8.0;
        this.timeRemaining = 8.0;
        this.timerRaf = null;
        this.lastTimestamp = 0;
        this.holdMatchTime = 0;
        this.requiredHold = 0.55; // continuous match duration in seconds
        this.lastMatchFrameTime = null;
        this.roundResolved = false;
        this.roundTransitionTimer = null;

        // Target Hint Dictionary (All 26 ASL Letters + Gestures)
        this.hints = {
            'ONE': 'Extend your index finger upwards, keep others curled',
            'PEACE': 'Extend index and middle fingers in a V shape',
            "PEACE / 'V'": 'Extend index and middle fingers in a V shape',
            'THREE': 'Extend thumb, index, and middle fingers',
            'FOUR': 'Extend four fingers upright, tuck thumb across palm',
            'OPEN PALM': 'Spread all five fingers wide open facing camera',
            'THUMBS UP': 'Make a fist with thumb pointed straight up',
            'THUMBS DOWN': 'Make a fist with thumb pointed straight down',
            'A (ASL)': 'Fist with thumb resting upright against index finger',
            'B (ASL)': 'Four fingers upright together, thumb folded over palm',
            'C (ASL)': 'Curved fingers and thumb forming the letter C arc',
            'D (ASL)': 'Index finger upright, thumb touching middle & ring fingertips',
            'E (ASL)': 'All fingertips tightly curled down resting on thumb',
            'F (ASL)': 'Touch index tip to thumb tip (circle), extend other 3 fingers',
            "OK / 'F'": 'Touch index tip to thumb tip, extend middle, ring, pinky',
            'G (ASL)': 'Index finger and thumb extended horizontally forward',
            'H (ASL)': 'Index and middle fingers extended horizontally together',
            'I (ASL)': 'Extend pinky finger upright, curl other fingers with thumb',
            'J (ASL)': 'Pinky finger extended upright, curve hand downward in a J hook',
            'K (ASL)': 'Index finger upright, middle finger forward, thumb between them',
            'L (ASL)': 'Extend thumb and index finger at a 90-degree angle',
            'M (ASL)': 'Fist with thumb tucked underneath index, middle, ring fingers',
            'N (ASL)': 'Fist with thumb tucked underneath index and middle fingers',
            'O (ASL)': 'Touch all fingertips to thumb tip forming an O shape',
            'P (ASL)': 'Index and middle fingers pointed downward with thumb between them',
            'Q (ASL)': 'Index and thumb pointing downwards like an inverted pinch',
            'R (ASL)': 'Middle finger crossed over index finger pointing upright',
            'S (ASL)': 'Fist with thumb wrapped horizontally across the front of fingers',
            'T (ASL)': 'Thumb tucked upright between index and middle fingers',
            'U (ASL)': 'Index and middle fingers held upright side-by-side',
            'V (ASL)': 'Index and middle fingers spread in a V shape',
            'W (ASL)': 'Index, middle, and ring fingers spread upright',
            'X (ASL)': 'Index finger hooked/crooked upright, other fingers curled',
            'Y (ASL)': 'Extend thumb and pinky wide, middle 3 fingers curled',
            "CALL ME / 'Y'": 'Extend thumb and pinky wide, keep middle 3 fingers curled',
            'Z (ASL)': 'Trace a Z in the air with your extended index finger',
            'ROCK': 'Extend index and pinky fingers, curl middle and ring',
            'I LOVE YOU': 'Extend thumb, index, and pinky fingers (ILY sign)'
        };

        // Leaderboard storage
        this.leaderboard = this.loadLeaderboard();
    }

    init() {
        this.bindEvents();
        this.renderLeaderboard('all');

        // Subscribe to Camera stream
        VisionCamera.subscribe(({ hands }) => {
            if (this.isPlaying && !this.isPaused) {
                this.checkGestureMatch(hands);
            }
        });
    }

    bindEvents() {
        // Difficulty Presets
        const diffBtns = document.querySelectorAll('.diff-btn');
        diffBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                if (this.isPlaying) return;
                diffBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.difficulty = btn.dataset.diff;
                this.updateDifficultyDisplay();
                AudioFX.click();
            });
        });

        // Start / Restart / Pause Buttons
        const btnStart = document.querySelector('#btnStartGame');
        if (btnStart) btnStart.addEventListener('click', () => this.startGame());

        const btnRestart = document.querySelector('#btnRestartGame');
        if (btnRestart) btnRestart.addEventListener('click', () => this.restartGame());

        const btnPause = document.querySelector('#btnPauseGame');
        if (btnPause) {
            btnPause.addEventListener('click', () => {
                this.togglePause();
            });
        }

        // Leaderboard filter tabs
        const lbTabs = document.querySelectorAll('.lb-tab');
        lbTabs.forEach(tab => {
            tab.addEventListener('click', () => {
                lbTabs.forEach(t => t.classList.remove('active'));
                tab.classList.add('active');
                this.renderLeaderboard(tab.dataset.filter);
                AudioFX.click();
            });
        });

        // Score Modal actions
        const btnSubmitModal = document.querySelector('#btnSubmitScoreModal');
        if (btnSubmitModal) btnSubmitModal.addEventListener('click', () => this.openSubmitModal());

        const btnCloseModal = document.querySelector('#btnCloseScoreModal');
        if (btnCloseModal) btnCloseModal.addEventListener('click', () => this.closeSubmitModal());

        const btnCancelModal = document.querySelector('#btnCancelScoreSubmit');
        if (btnCancelModal) btnCancelModal.addEventListener('click', () => this.closeSubmitModal());

        const btnConfirmModal = document.querySelector('#btnConfirmScoreSubmit');
        if (btnConfirmModal) btnConfirmModal.addEventListener('click', () => this.saveScoreToLeaderboard());

        const btnClearLb = document.querySelector('#btnClearLeaderboard');
        if (btnClearLb) {
            btnClearLb.addEventListener('click', () => {
                if (confirm('Reset the leaderboard scores?')) {
                    localStorage.removeItem('signvision_leaderboard');
                    this.leaderboard = this.getDefaultLeaderboard();
                    this.renderLeaderboard('all');
                }
            });
        }

        const btnExportLb = document.querySelector('#btnExportLeaderboard');
        if (btnExportLb) {
            btnExportLb.addEventListener('click', () => {
                const blob = new Blob([JSON.stringify(this.leaderboard, null, 2)], { type: 'application/json' });
                const a = document.createElement('a');
                a.href = URL.createObjectURL(blob);
                a.download = `SignVision_Leaderboard_${Date.now()}.json`;
                a.click();
            });
        }
    }

    updateDifficultyDisplay() {
        const preset = this.diffPresets[this.difficulty];
        const labelEl = document.querySelector('#activeDiffLabel');
        if (labelEl) labelEl.textContent = preset.label;
    }

    async startGame() {
        if (!VisionCamera.isRunning) {
            await VisionCamera.start();
        }

        AudioFX.success();

        // Reset state
        if (this.roundTransitionTimer) {
            clearTimeout(this.roundTransitionTimer);
            this.roundTransitionTimer = null;
        }
        this.roundResolved = false;
        this.lastMatchFrameTime = null;
        this.holdMatchTime = 0;
        this.score = 0;
        this.streak = 0;
        this.maxStreak = 0;
        this.hits = 0;
        this.misses = 0;
        this.round = 1;
        this.isPlaying = true;
        this.isPaused = false;

        const standby = document.querySelector('#gameStandbyOverlay');
        if (standby) standby.style.display = 'none';

        const btnPause = document.querySelector('#btnPauseGame');
        if (btnPause) btnPause.disabled = false;

        const statusTag = document.querySelector('#gameStatusTag');
        if (statusTag) statusTag.textContent = 'BATTLE IN PROGRESS';

        this.updateHUD();
        this.nextRound();
    }

    restartGame() {
        this.stopGameLoop();
        this.startGame();
    }

    togglePause() {
        if (!this.isPlaying) return;
        this.isPaused = !this.isPaused;
        const btnPause = document.querySelector('#btnPauseGame');
        if (btnPause) {
            btnPause.textContent = this.isPaused ? '▶ RESUME' : '⏸️ PAUSE';
        }
        if (!this.isPaused) {
            this.lastTimestamp = performance.now();
            this.runTimer();
        }
    }

    nextRound() {
        if (!this.isPlaying) return;

        const preset = this.diffPresets[this.difficulty];
        this.roundDuration = preset.timePerSign;
        this.timeRemaining = this.roundDuration;
        this.holdMatchTime = 0;
        this.lastMatchFrameTime = null;
        this.roundResolved = false;

        // Pick random target sign different from current
        const pool = preset.signs;
        let nextTarget = pool[Math.floor(Math.random() * pool.length)];
        if (nextTarget === this.currentTarget && pool.length > 1) {
            nextTarget = pool[(pool.indexOf(nextTarget) + 1) % pool.length];
        }
        this.currentTarget = nextTarget;

        // Update target card
        const targetName = document.querySelector('#targetSignName');
        if (targetName) targetName.textContent = this.currentTarget;

        const targetHint = document.querySelector('#targetSignHint');
        if (targetHint) targetHint.textContent = this.hints[this.currentTarget] || 'Align hand pose with target';

        const roundEl = document.querySelector('#roundNumber');
        if (roundEl) roundEl.textContent = this.round;

        // Start timer
        this.lastTimestamp = performance.now();
        this.runTimer();
    }

    runTimer() {
        if (!this.isPlaying || this.isPaused) return;

        const now = performance.now();
        const delta = (now - this.lastTimestamp) / 1000;
        this.lastTimestamp = now;

        this.timeRemaining = Math.max(0, this.timeRemaining - delta);

        // Update circular SVG timer
        const timerCircle = document.querySelector('#timerProgressCircle');
        const timerCard = document.querySelector('.timer-card');
        const totalCircumference = 264; // 2 * PI * 42

        if (timerCircle) {
            const fraction = this.timeRemaining / this.roundDuration;
            const offset = totalCircumference * (1 - fraction);
            timerCircle.style.strokeDashoffset = offset;
        }

        const secInt = Math.floor(this.timeRemaining);
        const secDec = Math.floor((this.timeRemaining % 1) * 10);
        const secEl = document.querySelector('#timerSeconds');
        const decEl = document.querySelector('#timerDecimals');
        if (secEl) secEl.textContent = String(secInt).padStart(2, '0');
        if (decEl) decEl.textContent = `.${secDec}`;

        const roundTimeEl = document.querySelector('#roundTimeRemaining');
        if (roundTimeEl) roundTimeEl.textContent = `${this.timeRemaining.toFixed(1)}s`;

        // Urgency bar on target card
        const urgencyFill = document.querySelector('#targetUrgencyFill');
        if (urgencyFill) {
            urgencyFill.style.width = `${(this.timeRemaining / this.roundDuration) * 100}%`;
        }

        // Critical Time warning (< 2.0s)
        if (this.timeRemaining < 2.0) {
            if (timerCard) timerCard.classList.add('timer-critical');
            if (urgencyFill) urgencyFill.style.background = '#ff2a6d';
            if (Math.floor(this.timeRemaining * 4) % 2 === 0) {
                AudioFX.tick(true);
            }
        } else {
            if (timerCard) timerCard.classList.remove('timer-critical');
            if (urgencyFill) urgencyFill.style.background = '#00f0ff';
        }

        // Time ran out
        if (this.timeRemaining <= 0) {
            this.handleTimeout();
            return;
        }

        this.timerRaf = requestAnimationFrame(() => this.runTimer());
    }

    checkGestureMatch(hands) {
        if (!this.isPlaying || this.isPaused || this.roundResolved) return;

        const now = performance.now();
        const delta = this.lastMatchFrameTime === null
            ? 0
            : Math.min(Math.max((now - this.lastMatchFrameTime) / 1000, 0), 0.20);
        this.lastMatchFrameTime = now;

        // A missing hand or wrong sign breaks the continuous hold requirement.
        const matched = Array.isArray(hands) && hands.some(
            h => h && this.isSignEqual(h.gesture, this.currentTarget)
        );

        if (matched) {
            this.holdMatchTime += delta;
            if (this.holdMatchTime >= this.requiredHold) {
                this.handleHit();
            }
        } else {
            this.holdMatchTime = 0;
        }
    }

    isSignEqual(detected, target) {
        if (!detected || !target) return false;
        if (detected === target) return true;

        // Clean ASL suffixes for direct letter matches (e.g. 'A' matches 'A (ASL)')
        const cleanD = detected.replace(' (ASL)', '').trim().toUpperCase();
        const cleanT = target.replace(' (ASL)', '').trim().toUpperCase();
        if (cleanD === cleanT) return true;

        // Compound and semantic aliases
        if ((target.includes('PEACE') || target.includes('V')) && (detected.includes('PEACE') || detected.includes('V'))) return true;
        if ((target.includes('OK') || target.includes('F')) && (detected.includes('OK') || detected.includes('F'))) return true;
        if ((target.includes('CALL ME') || target.includes('Y')) && (detected.includes('CALL ME') || detected.includes('Y'))) return true;
        if ((target.includes('ONE') || target.includes('1')) && (detected.includes('ONE') || detected.includes('1'))) return true;

        return false;
    }

    handleHit() {
        if (this.roundResolved || !this.isPlaying) return;
        this.roundResolved = true;
        this.cancelTimer();
        this.hits++;
        this.streak++;
        if (this.streak > this.maxStreak) this.maxStreak = this.streak;

        // Calculate score with combo multiplier & difficulty bonus
        const mult = this.getMultiplier();
        const diffBonus = this.diffPresets[this.difficulty].scoreMult;
        const points = Math.round(100 * mult * diffBonus);
        this.score += points;

        // Sound effect
        if (this.streak % 5 === 0) {
            AudioFX.combo(mult);
        } else {
            AudioFX.success();
        }

        // Floating score popup
        this.showScorePopup(`+${points}`);
        this.showFeedbackBanner(`MATCH CONFIRMED!`, `+${points} PTS`);

        this.updateHUD();

        this.roundTransitionTimer = setTimeout(() => {
            this.roundTransitionTimer = null;
            if (!this.isPlaying) return;
            this.round++;
            this.nextRound();
        }, 650);
    }

    handleTimeout() {
        if (this.roundResolved || !this.isPlaying) return;
        this.roundResolved = true;
        this.cancelTimer();
        this.misses++;
        this.streak = 0;
        AudioFX.error();

        this.showFeedbackBanner(`TIME EXPIRED!`, `STREAK RESET`, true);
        this.updateHUD();

        this.roundTransitionTimer = setTimeout(() => {
            this.roundTransitionTimer = null;
            if (!this.isPlaying) return;
            this.round++;
            if (this.round > this.maxRounds) {
                this.endGame();
            } else {
                this.nextRound();
            }
        }, 800);
    }

    cancelTimer() {
        if (this.timerRaf) {
            cancelAnimationFrame(this.timerRaf);
            this.timerRaf = null;
        }
    }

    getMultiplier() {
        if (this.streak >= 20) return 10.0;
        if (this.streak >= 15) return 5.0;
        if (this.streak >= 10) return 3.0;
        if (this.streak >= 6) return 2.0;
        if (this.streak >= 3) return 1.5;
        return 1.0;
    }

    updateHUD() {
        // Score ticker
        const scoreEl = document.querySelector('#gameScore');
        if (scoreEl) scoreEl.textContent = String(this.score).padStart(6, '0');

        // Streak Multiplier
        const mult = this.getMultiplier();
        const streakBadge = document.querySelector('#streakMultiplier');
        if (streakBadge) {
            streakBadge.textContent = `${mult.toFixed(1)}X`;
            streakBadge.classList.toggle('on-fire', mult >= 5.0);
        }

        const streakCountEl = document.querySelector('#currentStreak');
        if (streakCountEl) streakCountEl.textContent = this.streak;

        // Streak dots
        const dots = document.querySelectorAll('#streakDots .s-dot');
        const litCount = Math.min(5, Math.floor(this.streak / 3));
        dots.forEach((dot, idx) => {
            dot.classList.toggle('lit', idx < litCount);
            dot.classList.toggle('fire', mult >= 5.0);
        });

        // Accuracy Calculation
        const total = this.hits + this.misses;
        const acc = total > 0 ? Math.round((this.hits / total) * 100) : 100;
        const accEl = document.querySelector('#gameAccuracy');
        if (accEl) accEl.textContent = `${acc}%`;

        const accBar = document.querySelector('#accuracyBar');
        if (accBar) accBar.style.width = `${acc}%`;

        const hitsEl = document.querySelector('#hitsCount');
        if (hitsEl) hitsEl.textContent = this.hits;
        const missesEl = document.querySelector('#missesCount');
        if (missesEl) missesEl.textContent = this.misses;
    }

    showScorePopup(text) {
        const popup = document.querySelector('#scorePopup');
        if (!popup) return;
        popup.textContent = text;
        popup.style.opacity = '1';
        popup.style.transform = 'translateY(-14px)';
        setTimeout(() => {
            popup.style.opacity = '0';
            popup.style.transform = 'translateY(0)';
        }, 600);
    }

    showFeedbackBanner(title, sub, isError = false) {
        const banner = document.querySelector('#matchFeedback');
        if (!banner) return;
        const titleEl = document.querySelector('#feedbackTitle');
        const subEl = document.querySelector('#feedbackSub');
        const iconEl = document.querySelector('#feedbackIcon');

        if (titleEl) titleEl.textContent = title;
        if (subEl) subEl.textContent = sub;
        if (iconEl) iconEl.textContent = isError ? '❌' : '⚡';

        banner.style.borderColor = isError ? 'var(--neon-red)' : 'var(--neon-green)';
        if (subEl) subEl.style.color = isError ? 'var(--neon-red)' : 'var(--neon-green)';
        banner.style.display = 'block';

        setTimeout(() => {
            banner.style.display = 'none';
        }, 550);
    }

    endGame() {
        this.isPlaying = false;
        this.cancelTimer();
        AudioFX.combo(5);

        const statusTag = document.querySelector('#gameStatusTag');
        if (statusTag) statusTag.textContent = 'MISSION COMPLETE';

        this.openSubmitModal();
    }

    stopGameLoop() {
        this.isPlaying = false;
        this.cancelTimer();
        if (this.roundTransitionTimer) {
            clearTimeout(this.roundTransitionTimer);
            this.roundTransitionTimer = null;
        }
        this.roundResolved = false;
        this.holdMatchTime = 0;
        this.lastMatchFrameTime = null;
    }

    // ============================================================
    // LEADERBOARD & CALLSIGN MODAL
    // ============================================================
    loadLeaderboard() {
        try {
            const raw = localStorage.getItem('signvision_leaderboard');
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return this.getDefaultLeaderboard();
    }

    getDefaultLeaderboard() {
        return [
            { callsign: 'NEO_PILOT', score: 14250, acc: 96, streak: 22, diff: 'elite', date: '2026-09-08' },
            { callsign: 'CYBER_VIPER', score: 11800, acc: 92, streak: 18, diff: 'medium', date: '2026-09-08' },
            { callsign: 'NEXUS_ONE', score: 9450, acc: 88, streak: 14, diff: 'insane', date: '2026-09-07' },
            { callsign: 'GHOST_OPS', score: 7800, acc: 85, streak: 11, diff: 'easy', date: '2026-09-06' },
            { callsign: 'SYNTH_CHROME', score: 6200, acc: 82, streak: 9, diff: 'medium', date: '2026-09-05' }
        ];
    }

    renderLeaderboard(filter = 'all') {
        const tbody = document.querySelector('#leaderboardBody');
        if (!tbody) return;
        tbody.innerHTML = '';

        let filtered = [...this.leaderboard];
        if (filter !== 'all') {
            filtered = filtered.filter(item => item.diff === filter);
        }
        filtered.sort((a, b) => b.score - a.score);

        filtered.slice(0, 10).forEach((entry, idx) => {
            const tr = document.createElement('tr');
            let rankHtml = `<span class="rank-badge">#${idx + 1}</span>`;
            if (idx === 0) rankHtml = `<span class="rank-badge rank-gold">🥇 #1</span>`;
            else if (idx === 1) rankHtml = `<span class="rank-badge rank-silver">🥈 #2</span>`;
            else if (idx === 2) rankHtml = `<span class="rank-badge rank-bronze">🥉 #3</span>`;

            tr.innerHTML = `
                <td>${rankHtml}</td>
                <td><strong>${entry.callsign}</strong></td>
                <td style="color: var(--neon-yellow); font-weight: 800;">${entry.score.toLocaleString()}</td>
                <td>${entry.acc}%</td>
                <td>${entry.streak}</td>
                <td><span class="badge-tag">${entry.diff.toUpperCase()}</span></td>
            `;
            tbody.appendChild(tr);
        });
    }

    openSubmitModal() {
        const modal = document.querySelector('#submitScoreModal');
        if (!modal) return;

        const finalScoreEl = document.querySelector('#modalFinalScore');
        if (finalScoreEl) finalScoreEl.textContent = this.score.toLocaleString();

        const accEl = document.querySelector('#modalAccuracy');
        const total = this.hits + this.misses;
        const acc = total > 0 ? Math.round((this.hits / total) * 100) : 100;
        if (accEl) accEl.textContent = `${acc}%`;

        const streakEl = document.querySelector('#modalMaxStreak');
        if (streakEl) streakEl.textContent = this.maxStreak;

        const diffEl = document.querySelector('#modalDifficulty');
        if (diffEl) diffEl.textContent = this.difficulty.toUpperCase();

        modal.style.display = 'flex';
        const input = document.querySelector('#playerCallsign');
        if (input) input.focus();
    }

    closeSubmitModal() {
        const modal = document.querySelector('#submitScoreModal');
        if (modal) modal.style.display = 'none';
    }

    saveScoreToLeaderboard() {
        const input = document.querySelector('#playerCallsign');
        const callsign = (input && input.value.trim()) ? input.value.trim().toUpperCase() : 'ANONYMOUS';

        const total = this.hits + this.misses;
        const acc = total > 0 ? Math.round((this.hits / total) * 100) : 100;

        const newEntry = {
            callsign,
            score: this.score,
            acc,
            streak: this.maxStreak,
            diff: this.difficulty,
            date: new Date().toISOString().substring(0, 10)
        };

        this.leaderboard.push(newEntry);
        localStorage.setItem('signvision_leaderboard', JSON.stringify(this.leaderboard));

        this.closeSubmitModal();
        this.renderLeaderboard('all');
        AudioFX.success();
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const Arena = new ChallengeArenaGame();
    Arena.init();
});
