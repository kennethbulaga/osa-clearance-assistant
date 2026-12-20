(() => {
    const ROOT_ID = 'ssc-bot-root';

    // If already running, restore the live panel instead of resetting
    if (window.__sscBotRunning) {
        const existingHost = document.getElementById(ROOT_ID);
        if (existingHost && existingHost.__sscRestore) {
            existingHost.__sscRestore();
        }
        return;
    }

    // --- CONFIG ---
    const API_URL = `${window.location.origin}/postperstud`;

    // --- HELPERS ---
    const delay = (ms) => new Promise((r) => setTimeout(r, ms));

    const parseIdsWithStats = (raw) => {
        const valid = raw.match(/(?<!\d)\d{8}(?!\d)/g) || [];
        const unique = [...new Set(valid)];
        return {
            ids: unique,
            duplicates: valid.length - unique.length,
        };
    };

    const escapeHtml = (str) =>
        String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');

    const fetchJsonSafe = async (url) => {
        const res = await fetch(url, { method: 'GET', credentials: 'include' });
        if (!res.ok) {
            throw new Error(`HTTP ${res.status}`);
        }
        const text = await res.text();
        try {
            return JSON.parse(text);
        } catch {
            const err = new Error('Non-JSON response (session likely expired)');
            err.isSessionExpired = true;
            throw err;
        }
    };

    // --- ICONS (1.75px stroke, consistent geometry) ---
    const BRAND_ICON_URL = chrome.runtime.getURL('icons/icon48.png');
    const ICONS = {
        brand: `<img class="ssc-brand-logo" src="${BRAND_ICON_URL}" alt="" width="22" height="22" />`,
        close: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`,
        minimize: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/></svg>`,
        upload: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>`,
        play: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg>`,
        stop: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="2"/></svg>`,
        check: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="20 6 9 17 4 12"/></svg>`,
        skip: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>`,
        alert: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>`,
        xCircle: `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/></svg>`,
        refresh: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.3L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16"/><path d="M8 16H3v5"/></svg>`,
    };

    // --- STYLES (Shadow DOM isolated) ---
    const STYLES = `
        :host {
            --bg-base: #111318;
            --bg-elevated: #181b22;
            --bg-input: #0c0e12;
            --bg-hover: #222631;
            --border: rgba(255, 255, 255, 0.09);
            --border-strong: rgba(255, 255, 255, 0.16);
            --text-primary: #f1f5f9;
            --text-secondary: #94a3b8;
            --text-muted: #64748b;
            --accent: #10b981;
            --accent-hover: #34d399;
            --accent-ink: #031d13;
            --accent-soft: rgba(16, 185, 129, 0.14);
            --success: #34d399;
            --warning: #fbbf24;
            --warning-soft: rgba(251, 191, 36, 0.12);
            --danger: #f87171;
            --danger-soft: rgba(248, 113, 113, 0.12);
            --danger-border: rgba(248, 113, 113, 0.28);
            --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
            --font-mono: ui-monospace, "SFMono-Regular", Menlo, Consolas, monospace;
            --shadow-lg: 0 20px 48px rgba(0, 0, 0, 0.55), 0 4px 12px rgba(0, 0, 0, 0.35);
            --shadow-md: 0 12px 32px rgba(0, 0, 0, 0.45), 0 2px 8px rgba(0, 0, 0, 0.3);
            --radius-lg: 14px;
            --radius-md: 10px;
            --radius-sm: 7px;
            --ease: cubic-bezier(0.16, 1, 0.3, 1);

            all: initial;
            font-family: var(--font-sans);
            color: var(--text-primary);
            -webkit-font-smoothing: antialiased;
        }

        *, *::before, *::after {
            box-sizing: border-box;
        }

        ::selection {
            background: rgba(16, 185, 129, 0.28);
            color: #ecfdf5;
        }

        /* Overlay & Input Modal */
        .ssc-overlay {
            position: fixed;
            inset: 0;
            background: rgba(6, 8, 12, 0.74);
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
            z-index: 2147483647;
            opacity: 1;
            transition: opacity 160ms var(--ease), display 160ms;
            transition-behavior: allow-discrete;
        }

        @starting-style {
            .ssc-overlay {
                opacity: 0;
            }
        }

        .ssc-overlay[hidden] {
            display: none;
            opacity: 0;
        }

        .ssc-modal {
            width: 100%;
            max-width: 440px;
            background: var(--bg-base);
            border: 1px solid var(--border);
            border-radius: var(--radius-lg);
            box-shadow: var(--shadow-lg);
            overflow: hidden;
            contain: layout style paint;
            opacity: 1;
            translate: 0 0;
            scale: 1;
            transition: opacity 180ms var(--ease), translate 180ms var(--ease), scale 180ms var(--ease);
        }

        @starting-style {
            .ssc-modal {
                opacity: 0;
                translate: 0 8px;
                scale: 0.98;
            }
        }

        .ssc-modal-header,
        .ssc-panel-header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 14px 16px;
            background: var(--bg-elevated);
            border-bottom: 1px solid var(--border);
        }

        .ssc-brand {
            display: flex;
            align-items: center;
            gap: 10px;
            min-width: 0;
        }

        .ssc-brand-logo {
            width: 22px;
            height: 22px;
            border-radius: 5px;
            object-fit: cover;
            flex-shrink: 0;
            display: block;
        }

        .ssc-title {
            font-size: 13.5px;
            font-weight: 600;
            letter-spacing: -0.01em;
            color: var(--text-primary);
            white-space: nowrap;
        }

        .ssc-modal-body {
            padding: 16px;
            display: flex;
            flex-direction: column;
            gap: 12px;
        }

        .ssc-hint-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
        }

        .ssc-mode-switch {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 4px;
            padding: 4px;
            background: var(--bg-input);
            border: 1px solid var(--border);
            border-radius: var(--radius-md);
        }

        .ssc-mode-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            height: 32px;
            border: 1px solid transparent;
            border-radius: var(--radius-sm);
            background: transparent;
            color: var(--text-secondary);
            font-family: var(--font-sans);
            font-size: 12.5px;
            font-weight: 600;
            cursor: pointer;
            transition: background 150ms ease, color 150ms ease, border-color 150ms ease;
        }

        .ssc-mode-btn:hover:not(.is-active) {
            color: var(--text-primary);
            background: rgba(255, 255, 255, 0.04);
        }

        .ssc-mode-btn.is-active[data-mode="clear"] {
            background: var(--accent-soft);
            border-color: rgba(16, 185, 129, 0.3);
            color: var(--success);
        }

        .ssc-mode-btn.is-active[data-mode="unclear"] {
            background: var(--warning-soft);
            border-color: rgba(251, 191, 36, 0.3);
            color: var(--warning);
        }

        .ssc-mode-btn:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 1px;
        }

        .ssc-mode-tag {
            font-size: 10.5px;
            font-weight: 600;
            padding: 2px 7px;
            border-radius: 999px;
            letter-spacing: 0.01em;
        }

        .ssc-mode-tag.is-clear {
            color: var(--success);
            background: var(--accent-soft);
        }

        .ssc-mode-tag.is-unclear {
            color: var(--warning);
            background: var(--warning-soft);
        }

        .ssc-hint {
            margin: 0;
            font-size: 12.5px;
            line-height: 1.5;
            color: var(--text-secondary);
        }

        .ssc-hint-actions {
            display: flex;
            align-items: center;
            gap: 6px;
            flex-shrink: 0;
        }

        .ssc-btn-compact {
            height: 28px;
            padding: 0 10px;
            font-size: 12px;
            flex-shrink: 0;
        }

        .ssc-textarea {
            width: 100%;
            height: 200px;
            background: var(--bg-input);
            color: var(--text-primary);
            border: 1px solid var(--border-strong);
            border-radius: var(--radius-md);
            padding: 12px;
            font-family: var(--font-mono);
            font-size: 12.5px;
            line-height: 1.6;
            font-variant-numeric: tabular-nums;
            caret-color: var(--accent);
            resize: vertical;
            min-height: 140px;
            max-height: 360px;
            outline: none;
            transition: border-color 150ms ease, box-shadow 150ms ease;
        }

        .ssc-textarea::placeholder {
            color: var(--text-muted);
        }

        .ssc-textarea:focus {
            border-color: var(--accent);
            box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.16);
        }

        .ssc-modal-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 12px 16px;
            background: var(--bg-elevated);
            border-top: 1px solid var(--border);
        }

        .ssc-id-meta {
            display: flex;
            flex-direction: column;
            gap: 2px;
            min-width: 0;
        }

        .ssc-id-count {
            font-size: 12px;
            font-weight: 500;
            color: var(--text-secondary);
            font-variant-numeric: tabular-nums;
            transition: color 150ms ease;
        }

        .ssc-id-count.is-valid { color: var(--success); }
        .ssc-id-count.is-error { color: var(--warning); }

        .ssc-shortcut {
            font-size: 11px;
            color: var(--text-muted);
        }

        /* Buttons */
        .ssc-icon-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            width: 28px;
            height: 28px;
            border-radius: var(--radius-sm);
            border: 1px solid transparent;
            background: transparent;
            color: var(--text-secondary);
            cursor: pointer;
            transition: background 150ms ease, color 150ms ease, border-color 150ms ease;
        }

        .ssc-icon-btn:hover:not(:disabled) {
            background: var(--bg-hover);
            color: var(--text-primary);
        }

        .ssc-icon-btn:disabled {
            opacity: 0.35;
            cursor: not-allowed;
        }

        .ssc-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 7px;
            height: 34px;
            padding: 0 14px;
            border-radius: var(--radius-sm);
            border: 1px solid transparent;
            font-family: var(--font-sans);
            font-size: 12.5px;
            font-weight: 600;
            cursor: pointer;
            white-space: nowrap;
            transition: background 150ms ease, border-color 150ms ease, color 150ms ease, transform 100ms ease, opacity 150ms ease;
        }

        .ssc-btn:active:not(:disabled) {
            transform: scale(0.98);
        }

        .ssc-btn:disabled {
            opacity: 0.45;
            cursor: not-allowed;
        }

        .ssc-btn-primary {
            background: var(--accent);
            color: var(--accent-ink);
        }

        .ssc-btn-primary:hover:not(:disabled) {
            background: var(--accent-hover);
        }

        .ssc-btn-warning {
            background: var(--warning);
            color: #1c1302;
        }

        .ssc-btn-warning:hover:not(:disabled) {
            background: #fcd34d;
        }

        .ssc-btn-secondary {
            background: rgba(255, 255, 255, 0.05);
            border-color: var(--border-strong);
            color: var(--text-primary);
        }

        .ssc-btn-secondary:hover:not(:disabled) {
            background: var(--bg-hover);
        }

        .ssc-btn-danger {
            background: var(--danger-soft);
            border-color: var(--danger-border);
            color: var(--danger);
            height: 30px;
            padding: 0 11px;
            font-size: 12px;
        }

        .ssc-btn-danger:hover:not(:disabled) {
            background: rgba(248, 113, 113, 0.2);
        }

        .ssc-btn:focus-visible,
        .ssc-icon-btn:focus-visible,
        .ssc-restore-pill:focus-visible {
            outline: 2px solid var(--accent);
            outline-offset: 2px;
        }

        /* Live Floating Panel */
        .ssc-panel {
            position: fixed;
            top: 20px;
            right: 20px;
            width: 392px;
            max-width: calc(100vw - 32px);
            height: min(580px, calc(100vh - 40px));
            background: var(--bg-base);
            border: 1px solid var(--border);
            border-radius: var(--radius-lg);
            box-shadow: var(--shadow-lg);
            display: flex;
            flex-direction: column;
            overflow: hidden;
            contain: layout style paint;
            z-index: 2147483646;
            transform-origin: top right;
            opacity: 1;
            translate: 0 0;
            scale: 1;
            transition: opacity 180ms var(--ease), translate 180ms var(--ease), scale 180ms var(--ease), display 180ms;
            transition-behavior: allow-discrete;
        }

        @starting-style {
            .ssc-panel {
                opacity: 0;
                translate: 0 -8px;
                scale: 0.97;
            }
        }

        .ssc-panel[hidden] {
            display: none;
            opacity: 0;
            translate: 0 -8px;
            scale: 0.97;
        }

        .ssc-header-actions {
            display: flex;
            align-items: center;
            gap: 4px;
        }

        .ssc-status-dot {
            width: 8px;
            height: 8px;
            border-radius: 50%;
            background: var(--accent);
            flex-shrink: 0;
        }

        @media (prefers-reduced-motion: no-preference) {
            .ssc-status-dot.is-running {
                animation: sscPulse 1.6s ease-in-out infinite;
            }
        }

        .ssc-status-dot.is-stopping { background: var(--warning); animation: none; }
        .ssc-status-dot.is-done { background: var(--success); animation: none; }
        .ssc-status-dot.is-halted { background: var(--danger); animation: none; }

        /* Progress & Summary */
        .ssc-progress-section {
            padding: 12px 16px;
            background: var(--bg-base);
            border-bottom: 1px solid var(--border);
            display: flex;
            flex-direction: column;
            gap: 10px;
            flex-shrink: 0;
        }

        .ssc-progress-row {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
            gap: 8px;
        }

        .ssc-progress-label {
            font-size: 12px;
            font-weight: 500;
            color: var(--text-secondary);
            font-variant-numeric: tabular-nums;
        }

        .ssc-progress-pct {
            font-family: var(--font-mono);
            font-size: 12px;
            font-weight: 600;
            color: var(--text-primary);
            font-variant-numeric: tabular-nums;
        }

        .ssc-progress-track {
            width: 100%;
            height: 6px;
            background: rgba(255, 255, 255, 0.07);
            border-radius: 999px;
            overflow: hidden;
        }

        .ssc-progress-fill {
            width: 100%;
            height: 100%;
            background: var(--accent);
            border-radius: 999px;
            transform-origin: left center;
            transform: scaleX(0);
            transition: transform 220ms var(--ease);
        }

        .ssc-progress-fill.is-unclear {
            background: var(--warning);
        }

        .ssc-stats {
            display: grid;
            grid-template-columns: repeat(3, 1fr);
            gap: 8px;
        }

        .ssc-stat {
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 6px 9px;
            background: var(--bg-elevated);
            border: 1px solid var(--border);
            border-radius: var(--radius-sm);
        }

        .ssc-stat-label {
            font-size: 11px;
            color: var(--text-secondary);
        }

        .ssc-stat-val {
            font-family: var(--font-mono);
            font-size: 12px;
            font-weight: 600;
            font-variant-numeric: tabular-nums;
        }

        .ssc-stat-val.is-cleared { color: var(--success); }
        .ssc-stat-val.is-uncleared { color: var(--warning); }
        .ssc-stat-val.is-skipped { color: var(--text-secondary); }
        .ssc-stat-val.is-failed { color: var(--danger); }

        /* Log Feed */
        .ssc-log-feed {
            flex: 1;
            overflow-y: auto;
            padding: 8px 10px;
            display: flex;
            flex-direction: column;
            gap: 4px;
            scroll-behavior: smooth;
        }

        .ssc-log-feed::-webkit-scrollbar,
        .ssc-textarea::-webkit-scrollbar {
            width: 6px;
        }

        .ssc-log-feed::-webkit-scrollbar-track,
        .ssc-textarea::-webkit-scrollbar-track {
            background: transparent;
        }

        .ssc-log-feed::-webkit-scrollbar-thumb,
        .ssc-textarea::-webkit-scrollbar-thumb {
            background: rgba(255, 255, 255, 0.14);
            border-radius: 999px;
        }

        .ssc-log-feed::-webkit-scrollbar-thumb:hover,
        .ssc-textarea::-webkit-scrollbar-thumb:hover {
            background: rgba(255, 255, 255, 0.24);
        }

        .ssc-log-row {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 7px 10px;
            border-radius: var(--radius-sm);
            background: rgba(255, 255, 255, 0.02);
            border: 1px solid rgba(255, 255, 255, 0.04);
            font-size: 12px;
            line-height: 1.4;
        }

        .ssc-log-left {
            display: flex;
            align-items: center;
            gap: 8px;
            min-width: 0;
        }

        .ssc-log-idx {
            font-family: var(--font-mono);
            font-size: 11px;
            color: var(--text-muted);
            font-variant-numeric: tabular-nums;
            min-width: 34px;
        }

        .ssc-log-id {
            font-family: var(--font-mono);
            font-size: 12.5px;
            font-weight: 600;
            color: var(--text-primary);
            font-variant-numeric: tabular-nums;
        }

        .ssc-badge {
            display: inline-flex;
            align-items: center;
            gap: 5px;
            padding: 2px 8px;
            border-radius: 999px;
            font-size: 11px;
            font-weight: 500;
            white-space: nowrap;
            max-width: 190px;
            overflow: hidden;
            text-overflow: ellipsis;
        }

        .ssc-badge.is-pending {
            color: var(--text-secondary);
            background: rgba(255, 255, 255, 0.06);
        }

        .ssc-badge.is-cleared {
            color: var(--success);
            background: var(--accent-soft);
        }

        .ssc-badge.is-skipped {
            color: var(--text-secondary);
            background: rgba(148, 163, 184, 0.12);
        }

        .ssc-badge.is-warning {
            color: var(--warning);
            background: var(--warning-soft);
        }

        .ssc-badge.is-failed {
            color: var(--danger);
            background: var(--danger-soft);
        }

        .ssc-log-notice {
            padding: 8px 10px;
            border-radius: var(--radius-sm);
            font-size: 12px;
            line-height: 1.45;
            color: var(--text-secondary);
            background: rgba(255, 255, 255, 0.03);
            border: 1px solid var(--border);
        }

        .ssc-log-notice.is-warning {
            color: var(--warning);
            background: var(--warning-soft);
            border-color: rgba(251, 191, 36, 0.24);
        }

        .ssc-log-notice.is-danger {
            color: var(--danger);
            background: var(--danger-soft);
            border-color: var(--danger-border);
        }

        .ssc-log-notice.is-success {
            color: var(--success);
            background: var(--accent-soft);
            border-color: rgba(16, 185, 129, 0.25);
        }

        /* Panel Footer */
        .ssc-panel-footer {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 8px;
            padding: 10px 14px;
            background: var(--bg-elevated);
            border-top: 1px solid var(--border);
            flex-shrink: 0;
        }

        .ssc-footer-status {
            font-size: 11.5px;
            color: var(--text-secondary);
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        .ssc-footer-actions {
            display: flex;
            align-items: center;
            gap: 8px;
        }

        /* Minimized Restore Pill */
        .ssc-restore-pill {
            position: fixed;
            bottom: 24px;
            right: 24px;
            display: inline-flex;
            align-items: center;
            gap: 9px;
            height: 42px;
            padding: 0 14px 0 10px;
            background: var(--bg-elevated);
            color: var(--text-primary);
            border: 1px solid var(--border-strong);
            border-radius: 999px;
            box-shadow: var(--shadow-md);
            cursor: pointer;
            z-index: 2147483646;
            font-family: var(--font-sans);
            font-size: 12.5px;
            font-weight: 600;
            font-variant-numeric: tabular-nums;
            opacity: 1;
            translate: 0 0;
            transition: opacity 160ms var(--ease), translate 160ms var(--ease), border-color 150ms ease, background 150ms ease, display 160ms;
            transition-behavior: allow-discrete;
        }

        @starting-style {
            .ssc-restore-pill {
                opacity: 0;
                translate: 0 8px;
            }
        }

        .ssc-restore-pill[hidden] {
            display: none;
            opacity: 0;
            translate: 0 8px;
        }

        .ssc-restore-pill:hover {
            translate: 0 -2px;
            border-color: var(--accent);
            background: var(--bg-hover);
        }

        @keyframes sscPulse {
            0%, 100% { opacity: 1; }
            50% { opacity: 0.35; }
        }

        @media (prefers-reduced-motion: reduce) {
            .ssc-modal,
            .ssc-panel,
            .ssc-restore-pill {
                translate: none;
                scale: none;
                transition-duration: 100ms;
            }
            @starting-style {
                .ssc-modal,
                .ssc-panel,
                .ssc-restore-pill {
                    translate: none;
                    scale: none;
                }
            }
            .ssc-panel[hidden],
            .ssc-restore-pill[hidden] {
                translate: none;
                scale: none;
            }
            .ssc-restore-pill:hover {
                translate: none;
            }
        }
    `;

    // --- UI CONTROLLER ---
    const ui = {
        _host: null,
        _shadow: null,
        _aborted: false,
        _stats: { done: 0, skipped: 0, failed: 0 },

        mountRoot: () => {
            const old = document.getElementById(ROOT_ID);
            if (old) old.remove();

            const host = document.createElement('div');
            host.id = ROOT_ID;
            const shadow = host.attachShadow({ mode: 'open' });

            const style = document.createElement('style');
            style.textContent = STYLES;
            shadow.appendChild(style);

            document.body.appendChild(host);
            ui._host = host;
            ui._shadow = shadow;
            return shadow;
        },

        destroyRoot: () => {
            if (ui._host) {
                ui._host.remove();
                ui._host = null;
                ui._shadow = null;
            }
        },

        showInputModal: () =>
            new Promise((resolve) => {
                const shadow = ui.mountRoot();
                const overlay = document.createElement('div');
                overlay.className = 'ssc-overlay';
                overlay.innerHTML = `
                    <div class="ssc-modal" role="dialog" aria-modal="true" aria-labelledby="ssc-modal-heading">
                        <div class="ssc-modal-header">
                            <div class="ssc-brand">
                                ${ICONS.brand}
                                <span class="ssc-title" id="ssc-modal-heading">OSA Clearance Assistant</span>
                            </div>
                            <button type="button" class="ssc-icon-btn" id="ssc-close-modal" aria-label="Close" title="Close (Esc)">
                                ${ICONS.close}
                            </button>
                        </div>
                        <div class="ssc-modal-body">
                            <div class="ssc-mode-switch" role="radiogroup" aria-label="Clearance action">
                                <button type="button" class="ssc-mode-btn is-active" data-mode="clear" role="radio" aria-checked="true">
                                    ${ICONS.check}
                                    <span>Clear</span>
                                </button>
                                <button type="button" class="ssc-mode-btn" data-mode="unclear" role="radio" aria-checked="false">
                                    ${ICONS.xCircle}
                                    <span>Unclear</span>
                                </button>
                            </div>
                            <div class="ssc-hint-row">
                                <p class="ssc-hint">
                                    Paste any text or upload JSON. 8-digit IDs are extracted and comma-separated automatically.
                                </p>
                                <div class="ssc-hint-actions">
                                    <button type="button" id="ssc-format-btn" class="ssc-btn ssc-btn-secondary ssc-btn-compact" title="Extract 8-digit IDs and separate by comma">
                                        <span>Format</span>
                                    </button>
                                    <button type="button" id="ssc-upload-btn" class="ssc-btn ssc-btn-secondary ssc-btn-compact">
                                        ${ICONS.upload}
                                        <span>Upload JSON</span>
                                    </button>
                                </div>
                                <input type="file" id="ssc-file-input" accept=".json,application/json" hidden />
                            </div>
                            <textarea
                                id="ssc-textarea"
                                class="ssc-textarea"
                                spellcheck="false"
                                placeholder="20250001, 20250002, 20250003"
                            ></textarea>
                        </div>
                        <div class="ssc-modal-footer">
                            <div class="ssc-id-meta">
                                <span id="ssc-id-count" class="ssc-id-count">0 IDs ready</span>
                                <span class="ssc-shortcut">Ctrl + Enter to start</span>
                            </div>
                            <button type="button" id="ssc-start-btn" class="ssc-btn ssc-btn-primary">
                                ${ICONS.play}
                                <span id="ssc-start-label">Clear IDs</span>
                            </button>
                        </div>
                    </div>
                `;
                shadow.appendChild(overlay);

                const textarea = shadow.getElementById('ssc-textarea');
                const countEl = shadow.getElementById('ssc-id-count');
                const startBtn = shadow.getElementById('ssc-start-btn');
                const startLabel = shadow.getElementById('ssc-start-label');
                const closeBtn = shadow.getElementById('ssc-close-modal');
                const formatBtn = shadow.getElementById('ssc-format-btn');
                const uploadBtn = shadow.getElementById('ssc-upload-btn');
                const fileInput = shadow.getElementById('ssc-file-input');
                const modeBtns = shadow.querySelectorAll('.ssc-mode-btn');

                let selectedMode = 'clear';

                const setMode = (mode) => {
                    selectedMode = mode;
                    modeBtns.forEach((btn) => {
                        const active = btn.dataset.mode === mode;
                        btn.classList.toggle('is-active', active);
                        btn.setAttribute('aria-checked', String(active));
                    });
                    if (mode === 'unclear') {
                        startBtn.className = 'ssc-btn ssc-btn-warning';
                        startLabel.textContent = 'Unclear IDs';
                    } else {
                        startBtn.className = 'ssc-btn ssc-btn-primary';
                        startLabel.textContent = 'Clear IDs';
                    }
                };

                modeBtns.forEach((btn) => {
                    btn.addEventListener('click', () => setMode(btn.dataset.mode));
                });

                const updateCount = (sourceName = '', duplicatesOverride = null) => {
                    const { ids, duplicates } = parseIdsWithStats(textarea.value);
                    const dupCount = duplicatesOverride !== null ? duplicatesOverride : duplicates;
                    const dupNote = dupCount > 0 ? ` (${dupCount} duplicate${dupCount !== 1 ? 's' : ''} skipped)` : '';
                    const srcNote = sourceName ? ` from ${sourceName}` : '';
                    countEl.textContent = `${ids.length} ID${ids.length !== 1 ? 's' : ''} ready${srcNote}${dupNote}`;
                    countEl.className = ids.length > 0 ? 'ssc-id-count is-valid' : 'ssc-id-count';
                };

                const formatTextarea = (sourceName = '') => {
                    const { ids, duplicates } = parseIdsWithStats(textarea.value);
                    if (ids.length === 0) {
                        updateCount();
                        return;
                    }
                    textarea.value = ids.join(', ');
                    updateCount(sourceName, duplicates);
                };

                const loadJsonFile = async (file) => {
                    if (!file) return;
                    try {
                        const text = await file.text();
                        const parsed = JSON.parse(text);
                        if (!Array.isArray(parsed)) {
                            countEl.textContent = 'JSON file must be an array of IDs';
                            countEl.className = 'ssc-id-count is-error';
                            return;
                        }
                        const raw = parsed.map((item) => String(item).trim()).join('\n');
                        const { ids, duplicates } = parseIdsWithStats(raw);
                        if (ids.length === 0) {
                            countEl.textContent = `No 8-digit IDs found in ${file.name}`;
                            countEl.className = 'ssc-id-count is-error';
                            return;
                        }
                        textarea.value = ids.join(', ');
                        updateCount(file.name, duplicates);
                    } catch {
                        countEl.textContent = `Could not read ${file.name} as JSON`;
                        countEl.className = 'ssc-id-count is-error';
                    } finally {
                        fileInput.value = '';
                    }
                };

                const close = () => {
                    document.removeEventListener('keydown', onKeyDown);
                    ui.destroyRoot();
                    resolve(null);
                };

                const submit = () => {
                    const { ids } = parseIdsWithStats(textarea.value);
                    if (ids.length === 0) {
                        countEl.textContent = 'Paste at least one 8-digit ID';
                        countEl.className = 'ssc-id-count is-error';
                        textarea.focus();
                        return;
                    }
                    document.removeEventListener('keydown', onKeyDown);
                    overlay.remove();
                    resolve({ ids, mode: selectedMode });
                };

                const onKeyDown = (e) => {
                    if (e.key === 'Escape') {
                        e.preventDefault();
                        close();
                    } else if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                        e.preventDefault();
                        submit();
                    }
                };

                textarea.addEventListener('input', () => updateCount());
                textarea.addEventListener('paste', () => {
                    setTimeout(() => formatTextarea(), 0);
                });
                formatBtn.addEventListener('click', () => formatTextarea());
                uploadBtn.addEventListener('click', () => fileInput.click());
                fileInput.addEventListener('change', () => loadJsonFile(fileInput.files?.[0]));
                closeBtn.addEventListener('click', close);
                overlay.addEventListener('click', (e) => {
                    if (e.target === overlay) close();
                });
                startBtn.addEventListener('click', submit);
                document.addEventListener('keydown', onKeyDown);

                setTimeout(() => textarea.focus(), 0);
            }),

        createLogPanel: (total, mode = 'clear') => {
            const isClear = mode === 'clear';
            const shadow = ui._shadow || ui.mountRoot();
            const existingPanel = shadow.querySelector('.ssc-panel');
            const existingPill = shadow.querySelector('.ssc-restore-pill');
            if (existingPanel) existingPanel.remove();
            if (existingPill) existingPill.remove();

            const panel = document.createElement('section');
            panel.className = 'ssc-panel';
            panel.setAttribute('aria-label', 'OSA Clearance Assistant progress');
            panel.innerHTML = `
                <div class="ssc-panel-header">
                    <div class="ssc-brand">
                        ${ICONS.brand}
                        <span class="ssc-title">OSA Clearance Assistant</span>
                        <span class="ssc-mode-tag ${isClear ? 'is-clear' : 'is-unclear'}">${isClear ? 'Clear' : 'Unclear'}</span>
                        <span id="ssc-status-dot" class="ssc-status-dot is-running" title="Running"></span>
                    </div>
                    <div class="ssc-header-actions">
                        <button type="button" class="ssc-icon-btn" id="ssc-min-btn" title="Minimize" aria-label="Minimize">
                            ${ICONS.minimize}
                        </button>
                        <button type="button" class="ssc-icon-btn" id="ssc-close-panel-btn" title="Close" aria-label="Close" style="display:none">
                            ${ICONS.close}
                        </button>
                    </div>
                </div>

                <div class="ssc-progress-section">
                    <div class="ssc-progress-row">
                        <span id="ssc-progress-text" class="ssc-progress-label">0 / ${total} processed</span>
                        <span id="ssc-progress-pct" class="ssc-progress-pct">0%</span>
                    </div>
                    <div class="ssc-progress-track">
                        <div id="ssc-progress-bar" class="ssc-progress-fill ${isClear ? '' : 'is-unclear'}"></div>
                    </div>
                    <div class="ssc-stats">
                        <div class="ssc-stat">
                            <span class="ssc-stat-label">${isClear ? 'Cleared' : 'Uncleared'}</span>
                            <span id="ssc-stat-done" class="ssc-stat-val ${isClear ? 'is-cleared' : 'is-uncleared'}">0</span>
                        </div>
                        <div class="ssc-stat">
                            <span class="ssc-stat-label">Skipped</span>
                            <span id="ssc-stat-skipped" class="ssc-stat-val is-skipped">0</span>
                        </div>
                        <div class="ssc-stat">
                            <span class="ssc-stat-label">Failed</span>
                            <span id="ssc-stat-failed" class="ssc-stat-val is-failed">0</span>
                        </div>
                    </div>
                </div>

                <div id="ssc-log-feed" class="ssc-log-feed" role="log" aria-live="polite"></div>

                <div class="ssc-panel-footer">
                    <span id="ssc-footer-status" class="ssc-footer-status">Running…</span>
                    <div id="ssc-footer-actions" class="ssc-footer-actions">
                        <button type="button" id="ssc-stop-btn" class="ssc-btn ssc-btn-danger">
                            ${ICONS.stop}
                            <span>Stop</span>
                        </button>
                    </div>
                </div>
            `;
            shadow.appendChild(panel);

            const pill = document.createElement('button');
            pill.type = 'button';
            pill.className = 'ssc-restore-pill';
            pill.hidden = true;
            pill.setAttribute('aria-label', 'Restore OSA Clearance Assistant');
            pill.innerHTML = `${ICONS.brand}<span id="ssc-pill-text">0 / ${total}</span>`;
            shadow.appendChild(pill);

            const togglePanel = (show) => {
                panel.hidden = !show;
                pill.hidden = show;
            };

            if (ui._host) {
                ui._host.__sscRestore = () => togglePanel(true);
            }

            pill.addEventListener('click', () => togglePanel(true));
            shadow.getElementById('ssc-min-btn').addEventListener('click', () => togglePanel(false));
            shadow.getElementById('ssc-close-panel-btn').addEventListener('click', () => ui.destroyRoot());

            const stopBtn = shadow.getElementById('ssc-stop-btn');
            stopBtn.addEventListener('click', () => {
                ui._aborted = true;
                stopBtn.disabled = true;
                stopBtn.innerHTML = `${ICONS.stop}<span>Stopping…</span>`;
                ui.setStatusDot('is-stopping', 'Stopping');
                ui.setFooterStatus('Finishing current student…');
                ui.addNotice('Stopping after the current student finishes.', 'is-warning');
            });
        },

        setStatusDot: (stateClass, title) => {
            const dot = ui._shadow?.getElementById('ssc-status-dot');
            if (!dot) return;
            dot.className = `ssc-status-dot ${stateClass}`;
            dot.title = title;
        },

        setFooterStatus: (text) => {
            const el = ui._shadow?.getElementById('ssc-footer-status');
            if (el) el.textContent = text;
        },

        setProgress: (current, total) => {
            const ratio = total > 0 ? Math.min(1, Math.max(0, current / total)) : 0;
            const pct = Math.round(ratio * 100);
            const bar = ui._shadow?.getElementById('ssc-progress-bar');
            const label = ui._shadow?.getElementById('ssc-progress-text');
            const pctEl = ui._shadow?.getElementById('ssc-progress-pct');
            const pillText = ui._shadow?.getElementById('ssc-pill-text');
            if (bar) bar.style.transform = `scaleX(${ratio})`;
            if (label) label.textContent = `${current} / ${total} processed`;
            if (pctEl) pctEl.textContent = `${pct}%`;
            if (pillText) pillText.textContent = `${current} / ${total}`;
        },

        updateStats: () => {
            const d = ui._shadow?.getElementById('ssc-stat-done');
            const s = ui._shadow?.getElementById('ssc-stat-skipped');
            const f = ui._shadow?.getElementById('ssc-stat-failed');
            if (d) d.textContent = String(ui._stats.done);
            if (s) s.textContent = String(ui._stats.skipped);
            if (f) f.textContent = String(ui._stats.failed);
        },

        addStudentRow: (index, total, idNo) => {
            const feed = ui._shadow?.getElementById('ssc-log-feed');
            if (!feed) return null;
            const row = document.createElement('div');
            row.className = 'ssc-log-row';
            row.innerHTML = `
                <div class="ssc-log-left">
                    <span class="ssc-log-idx">${index + 1}/${total}</span>
                    <span class="ssc-log-id">${escapeHtml(idNo)}</span>
                </div>
                <span class="ssc-badge is-pending">Checking…</span>
            `;
            feed.appendChild(row);
            feed.scrollTop = feed.scrollHeight;
            return row;
        },

        setRowOutcome: (row, variant, iconHtml, text) => {
            if (!row) return;
            const badge = row.querySelector('.ssc-badge');
            if (!badge) return;
            badge.className = `ssc-badge ${variant}`;
            badge.title = text;
            badge.innerHTML = `${iconHtml}<span>${escapeHtml(text)}</span>`;
        },

        addNotice: (text, variant = '') => {
            const feed = ui._shadow?.getElementById('ssc-log-feed');
            if (!feed) return;
            const el = document.createElement('div');
            el.className = `ssc-log-notice ${variant}`.trim();
            el.textContent = text;
            feed.appendChild(el);
            feed.scrollTop = feed.scrollHeight;
        },

        finishPanel: (state, onNewBatch) => {
            const closeBtn = ui._shadow?.getElementById('ssc-close-panel-btn');
            if (closeBtn) closeBtn.style.display = 'inline-flex';

            const pillText = ui._shadow?.getElementById('ssc-pill-text');
            if (pillText) pillText.textContent = state === 'halted' ? 'Halted' : state === 'stopped' ? 'Stopped' : 'Done';

            if (state === 'halted') {
                ui.setStatusDot('is-halted', 'Session expired');
                ui.setFooterStatus('Paused. Sign in again to continue.');
            } else if (state === 'stopped') {
                ui.setStatusDot('is-stopping', 'Stopped');
                ui.setFooterStatus('Stopped');
            } else {
                ui.setStatusDot('is-done', 'Completed');
                ui.setFooterStatus('All done');
            }

            const actions = ui._shadow?.getElementById('ssc-footer-actions');
            if (!actions) return;
            actions.innerHTML = `
                <button type="button" id="ssc-new-batch" class="ssc-btn ssc-btn-primary">
                    ${ICONS.refresh}
                    <span>New Batch</span>
                </button>
            `;
            ui._shadow.getElementById('ssc-new-batch').addEventListener('click', onNewBatch);
        },
    };

    // --- CORE ---
    const runBot = async () => {
        const selection = await ui.showInputModal();
        if (!selection) return;

        const { ids: studentIds, mode } = selection;
        const isClear = mode === 'clear';

        window.__sscBotRunning = true;
        ui._aborted = false;
        ui._stats = { done: 0, skipped: 0, failed: 0 };

        const total = studentIds.length;
        ui.createLogPanel(total, mode);
        ui.addNotice(
            isClear
                ? `Starting clearance for ${total} student${total !== 1 ? 's' : ''}.`
                : `Starting unclear for ${total} student${total !== 1 ? 's' : ''}.`
        );

        let processed = 0;
        let sessionHalted = false;

        for (const [index, id_no] of studentIds.entries()) {
            if (ui._aborted) break;

            ui.setProgress(index, total);
            const row = ui.addStudentRow(index, total, id_no);

            try {
                // PROBE with id=0 (reads current state without toggling)
                const probeUrl = `${API_URL}?id=0&id_no=${id_no}&_=${Date.now()}`;
                const data = await fetchJsonSafe(probeUrl);

                if (!Array.isArray(data) || data.length === 0) {
                    ui.setRowOutcome(row, 'is-warning', ICONS.alert, 'Not found');
                    ui._stats.failed++;
                } else {
                    const realGuid = data[0].id;
                    const currentStatus = data[0].cleared;
                    const alreadyDone = isClear ? currentStatus === 'Y' : currentStatus !== 'Y';

                    if (alreadyDone) {
                        ui.setRowOutcome(
                            row,
                            'is-skipped',
                            ICONS.skip,
                            isClear ? 'Already cleared' : 'Already uncleared'
                        );
                        ui._stats.skipped++;
                    } else {
                        await delay(300);

                        // STRIKE with the student's actual GUID (toggles clearance state)
                        const strikeUrl = `${API_URL}?id=${encodeURIComponent(realGuid)}&id_no=${id_no}&_=${Date.now()}`;
                        const verify = await fetchJsonSafe(strikeUrl);
                        const record = Array.isArray(verify) ? verify[0] : null;

                        const succeeded = isClear
                            ? Boolean(record && (record.cleared === 'Y' || record.clr_text === 'Uncheck'))
                            : Boolean(record && record.cleared !== 'Y' && record.clr_text !== 'Uncheck');

                        if (succeeded) {
                            ui.setRowOutcome(
                                row,
                                isClear ? 'is-cleared' : 'is-warning',
                                ICONS.check,
                                isClear ? 'Cleared' : 'Uncleared'
                            );
                            ui._stats.done++;
                        } else {
                            ui.setRowOutcome(row, 'is-failed', ICONS.xCircle, 'Server refused');
                            ui._stats.failed++;
                        }
                    }
                }
            } catch (e) {
                ui.setRowOutcome(row, 'is-warning', ICONS.alert, e.message);
                ui._stats.failed++;

                if (e.isSessionExpired) {
                    sessionHalted = true;
                    ui.addNotice('Your session expired. Sign back into the portal, then run the remaining IDs.', 'is-danger');
                    break;
                }
            }

            ui.updateStats();
            processed = index + 1;
            if (!ui._aborted && index < total - 1) {
                await delay(1500);
            }
        }

        ui.setProgress(processed, total);
        ui.updateStats();
        window.__sscBotRunning = false;

        const finalState = sessionHalted ? 'halted' : ui._aborted ? 'stopped' : 'done';
        ui.finishPanel(finalState, () => runBot());
    };

    runBot();
})();
