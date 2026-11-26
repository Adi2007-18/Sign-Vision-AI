/**
 * ============================================================
 * SIGNVISION AI — HISTORY & ANALYTICS PAGE SCRIPT
 * Manages live gesture event logging, search/filters, frequency
 * analytics, handedness distribution meter, and CSV/JSON export.
 * ============================================================
 */

class GestureHistoryAnalytics {
    constructor() {
        this.historyEvents = this.loadHistory();
        this.currentFilterHand = 'all';
        this.searchQuery = '';
        this.lastSignLeft = '';
        this.lastSignRight = '';
        this.startTime = Date.now();
    }

    init() {
        this.renderTable();
        this.renderAnalytics();
        this.bindEvents();

        // Subscribe to VisionCamera
        VisionCamera.subscribe(({ hands }) => {
            this.trackGestures(hands);
        });

        // Update session runtime
        setInterval(() => {
            const runtimeEl = document.querySelector('#sessionRuntime');
            if (runtimeEl) {
                const sec = Math.floor((Date.now() - this.startTime) / 1000);
                const m = String(Math.floor(sec / 60)).padStart(2, '0');
                const s = String(sec % 60).padStart(2, '0');
                runtimeEl.textContent = `${m}:${s}`;
            }
        }, 1000);
    }

    bindEvents() {
        // Search Input
        const searchInput = document.querySelector('#historySearch');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.searchQuery = e.target.value.toLowerCase();
                this.renderTable();
            });
        }

        // Hand Filter Pills
        const filterPills = document.querySelectorAll('.filter-pill');
        filterPills.forEach(pill => {
            pill.addEventListener('click', () => {
                filterPills.forEach(p => p.classList.remove('active'));
                pill.classList.add('active');
                this.currentFilterHand = pill.dataset.hand;
                this.renderTable();
                AudioFX.click();
            });
        });

        // Export CSV
        const btnCsv = document.querySelector('#btnExportCsv');
        if (btnCsv) {
            btnCsv.addEventListener('click', () => this.exportCsv());
        }

        // Export JSON
        const btnJson = document.querySelector('#btnExportHistoryJson');
        if (btnJson) {
            btnJson.addEventListener('click', () => this.exportJson());
        }

        // Clear Log
        const btnClear = document.querySelector('#btnClearHistory');
        if (btnClear) {
            btnClear.addEventListener('click', () => {
                if (confirm('Clear gesture history log?')) {
                    this.historyEvents = [];
                    localStorage.removeItem('signvision_history');
                    this.renderTable();
                    this.renderAnalytics();
                    AudioFX.error();
                }
            });
        }
    }

    trackGestures(hands) {
        if (!hands || hands.length === 0) return;

        hands.forEach(hand => {
            const side = hand.handedness || 'Right';
            const gesture = hand.gesture;
            const score = Math.round((hand.score || 0.95) * 100);

            if (!gesture || gesture === 'NO HAND' || gesture === 'UNKNOWN') return;

            const lastSign = side === 'Left' ? this.lastSignLeft : this.lastSignRight;
            if (gesture !== lastSign) {
                if (side === 'Left') this.lastSignLeft = gesture;
                else this.lastSignRight = gesture;

                const timeStr = new Date().toTimeString().split(' ')[0];
                const newEvent = {
                    time: timeStr,
                    hand: side,
                    gesture: gesture,
                    duration: '1.5s',
                    confidence: `${score}%`
                };

                this.historyEvents.unshift(newEvent);
                if (this.historyEvents.length > 200) this.historyEvents.pop();

                this.saveHistory();
                this.renderTable();
                this.renderAnalytics();
            }
        });
    }

    renderTable() {
        const tbody = document.querySelector('#historyTableBody');
        if (!tbody) return;
        tbody.innerHTML = '';

        let filtered = this.historyEvents;
        if (this.currentFilterHand !== 'all') {
            filtered = filtered.filter(item => item.hand === this.currentFilterHand);
        }
        if (this.searchQuery) {
            filtered = filtered.filter(item => item.gesture.toLowerCase().includes(this.searchQuery));
        }

        filtered.slice(0, 50).forEach(ev => {
            const tr = document.createElement('tr');
            const handColor = ev.hand === 'Left' ? 'var(--neon-cyan)' : 'var(--neon-yellow)';
            tr.innerHTML = `
                <td style="color: var(--text-muted);">${ev.time}</td>
                <td><span style="color: ${handColor}; font-weight: 700;">${ev.hand.toUpperCase()}</span></td>
                <td><strong style="color: #ffffff;">${ev.gesture}</strong></td>
                <td>${ev.duration}</td>
                <td><span style="color: var(--neon-green);">${ev.confidence}</span></td>
            `;
            tbody.appendChild(tr);
        });

        const countEl = document.querySelector('#totalEventsCount');
        if (countEl) countEl.textContent = this.historyEvents.length;
    }

    renderAnalytics() {
        if (this.historyEvents.length === 0) return;

        // Calculate Frequencies
        const freqMap = {};
        let leftCount = 0;
        let rightCount = 0;
        let totalConf = 0;

        this.historyEvents.forEach(ev => {
            freqMap[ev.gesture] = (freqMap[ev.gesture] || 0) + 1;
            if (ev.hand === 'Left') leftCount++;
            else rightCount++;
            totalConf += parseInt(ev.confidence) || 90;
        });

        const sortedGestures = Object.entries(freqMap).sort((a, b) => b[1] - a[1]);
        const maxFreq = sortedGestures.length > 0 ? sortedGestures[0][1] : 1;

        // Render Bars
        const container = document.querySelector('#frequencyBars');
        if (container) {
            container.innerHTML = '';
            sortedGestures.slice(0, 6).forEach(([name, count]) => {
                const pct = Math.round((count / maxFreq) * 100);
                const barItem = document.createElement('div');
                barItem.className = 'freq-bar-item';
                barItem.innerHTML = `
                    <div class="freq-bar-label">
                        <span style="color: #ffffff; font-weight: 700;">${name}</span>
                        <span style="color: var(--neon-cyan);">${count} hits</span>
                    </div>
                    <div class="cyber-progress-bar">
                        <div class="progress-fill fill-cyan" style="width: ${pct}%;"></div>
                    </div>
                `;
                container.appendChild(barItem);
            });
        }

        // Handedness Split
        const totalHands = leftCount + rightCount || 1;
        const leftPct = Math.round((leftCount / totalHands) * 100);
        const rightPct = 100 - leftPct;

        const leftLabel = document.querySelector('#leftHandPercent');
        const rightLabel = document.querySelector('#rightHandPercent');
        const leftBar = document.querySelector('#splitBarLeft');
        const rightBar = document.querySelector('#splitBarRight');

        if (leftLabel) leftLabel.textContent = `${leftPct}%`;
        if (rightLabel) rightLabel.textContent = `${rightPct}%`;
        if (leftBar) leftBar.style.width = `${leftPct}%`;
        if (rightBar) rightBar.style.width = `${rightPct}%`;

        // Avg Confidence & Top Sign
        const avgConf = Math.round(totalConf / this.historyEvents.length);
        const avgEl = document.querySelector('#avgConfidenceVal');
        if (avgEl) avgEl.textContent = `${avgConf}%`;

        const topEl = document.querySelector('#topGestureVal');
        if (topEl && sortedGestures.length > 0) {
            topEl.textContent = sortedGestures[0][0];
        }
    }

    exportCsv() {
        if (this.historyEvents.length === 0) {
            alert('No history records to export.');
            return;
        }
        let csv = 'Timestamp,Hand,Gesture,Duration,Confidence\n';
        this.historyEvents.forEach(e => {
            csv += `"${e.time}","${e.hand}","${e.gesture}","${e.duration}","${e.confidence}"\n`;
        });
        const blob = new Blob([csv], { type: 'text/csv' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `SignVision_History_${Date.now()}.csv`;
        a.click();
    }

    exportJson() {
        if (this.historyEvents.length === 0) {
            alert('No history records to export.');
            return;
        }
        const blob = new Blob([JSON.stringify(this.historyEvents, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `SignVision_History_${Date.now()}.json`;
        a.click();
    }

    saveHistory() {
        try {
            localStorage.setItem('signvision_history', JSON.stringify(this.historyEvents.slice(0, 100)));
        } catch (e) {}
    }

    loadHistory() {
        try {
            const raw = localStorage.getItem('signvision_history');
            if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [
            { time: '15:20:10', hand: 'Right', gesture: 'PEACE', duration: '2.1s', confidence: '98%' },
            { time: '15:20:14', hand: 'Right', gesture: 'THUMBS UP', duration: '1.8s', confidence: '96%' },
            { time: '15:20:18', hand: 'Left', gesture: "OK / 'F'", duration: '1.4s', confidence: '94%' },
            { time: '15:20:24', hand: 'Right', gesture: 'A (ASL)', duration: '2.0s', confidence: '95%' }
        ];
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const History = new GestureHistoryAnalytics();
    History.init();
});
