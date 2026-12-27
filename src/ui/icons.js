/* Inline SVG icon factory — no external assets required. */

export const UI_ICONS = {
  play: '<svg viewBox="0 0 20 20" fill="none"><path d="M6.8 4.4v11.2a.7.7 0 0 0 1.06.6l9-5.6a.7.7 0 0 0 0-1.2l-9-5.6a.7.7 0 0 0-1.06.6Z" fill="currentColor"/></svg>',
  pause: '<svg viewBox="0 0 20 20" fill="none"><rect x="5" y="4" width="3.6" height="12" rx="1.2" fill="currentColor"/><rect x="11.4" y="4" width="3.6" height="12" rx="1.2" fill="currentColor"/></svg>',
  again: '<svg viewBox="0 0 20 20" fill="none"><path d="M4.3 8.3A6.1 6.1 0 1 1 5.7 14M4.3 8.3V4.5m0 3.8h3.8" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" fill="none"><path d="M8 4h8v4.2a4 4 0 0 1-8 0V4Z" fill="currentColor" opacity=".92"/><path d="M8 5.2H5.2v1.6A3.2 3.2 0 0 0 8.4 10M16 5.2h2.8v1.6A3.2 3.2 0 0 1 15.6 10M12 12.2V16M8.2 20h7.6M9.4 16h5.2l.8 4H8.6l.8-4Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  hourglass: '<svg viewBox="0 0 24 24" fill="none"><path d="M6.5 3.5h11M6.5 20.5h11M8 3.5c0 4.4 4 5 4 8.5 0-3.5 4-4.1 4-8.5M8 20.5c0-4.4 4-5 4-8.5 0 3.5 4 4.1 4 8.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M9.4 18.6c.6-2 1.7-3 2.6-4.2.9 1.2 2 2.2 2.6 4.2H9.4Z" fill="currentColor" opacity=".85"/></svg>',
  pauseBadge: '<svg viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.8" opacity=".55"/><rect x="8.5" y="7.5" width="2.7" height="9" rx="1" fill="currentColor"/><rect x="12.8" y="7.5" width="2.7" height="9" rx="1" fill="currentColor"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none"><path d="M12 2.8l2.1 5.6 5.6 2.1-5.6 2.1L12 18.2l-2.1-5.6-5.6-2.1 5.6-2.1L12 2.8Z" fill="currentColor"/><path d="M18.6 15.4l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9.9-2.3Z" fill="currentColor" opacity=".65"/></svg>',
};

const GRID_PALETTE = ['#ffc857', '#ff7a5c', '#4bd6b0', '#5b9dff', '#b18cff', '#ff8fb0', '#ffe9a8'];

function regularIcon(n) {
  const pad = 4.5;
  const size = 31;
  const cell = size / n;
  const gap = n >= 6 ? 0.45 : n >= 4 ? 0.7 : 1.05;
  let rects = '';
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const color = GRID_PALETTE[(r * 2 + c * 3 + n) % GRID_PALETTE.length];
      const x = pad + c * cell + gap / 2;
      const y = pad + r * cell + gap / 2;
      const w = cell - gap;
      const rad = Math.min(w * 0.28, 1.6);
      rects += `<rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${w.toFixed(2)}" height="${w.toFixed(2)}" rx="${rad.toFixed(2)}" fill="${color}"/>`;
    }
  }
  return `<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="2.5" y="2.5" width="35" height="35" rx="9" fill="#0b1224" stroke="rgba(255,255,255,.22)" stroke-width="1.2"/>${rects}</svg>`;
}

function pyraminxIcon() {
  return `<svg viewBox="0 0 40 40" aria-hidden="true">
    <path d="M20 4.5 36 32.5H4L20 4.5Z" fill="#0b1224" stroke="rgba(255,255,255,.25)" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M20 4.5 24.8 12.6H15.2L20 4.5Z" fill="#ffc857"/>
    <path d="M4 32.5 10.3 22.2l6.2 10.3H4Z" fill="#4bd6b0"/>
    <path d="M36 32.5H23.5l6.2-10.3L36 32.5Z" fill="#5b9dff"/>
    <path d="M15.2 12.6h9.6l4.9 9.6H10.3l4.9-9.6Z" fill="#ff7a5c" opacity=".92"/>
    <path d="M10.3 22.2h19.4L23.5 32.5h-7L10.3 22.2Z" fill="#1b2744"/>
    <path d="M10.3 22.2 20 30.6l9.7-8.4M15.2 12.6l4.8 10 4.8-10M20 4.5v26.1" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="1.1" stroke-linejoin="round"/>
  </svg>`;
}

function skewbIcon() {
  return `<svg viewBox="0 0 40 40" aria-hidden="true">
    <rect x="7" y="7" width="26" height="26" rx="6" transform="rotate(45 20 20)" fill="#0b1224" stroke="rgba(255,255,255,.24)" stroke-width="1.2"/>
    <path d="M20 8.8 34.4 20H20V8.8Z" fill="#ffc857"/>
    <path d="M34.4 20 20 31.2V20h14.4Z" fill="#4bd6b0"/>
    <path d="M20 31.2 5.6 20H20v11.2Z" fill="#5b9dff"/>
    <path d="M5.6 20 20 8.8V20H5.6Z" fill="#ff7a5c"/>
    <rect x="14.4" y="14.4" width="11.2" height="11.2" rx="2.4" transform="rotate(45 20 20)" fill="#0b1224" stroke="rgba(255,255,255,.32)" stroke-width="1.1"/>
  </svg>`;
}

function megaminxIcon() {
  const pts = (r) => Array.from({ length: 5 }, (_, i) => {
    const a = (-90 + i * 72) * Math.PI / 180;
    return `${(20 + r * Math.cos(a)).toFixed(2)},${(21 + r * Math.sin(a)).toFixed(2)}`;
  }).join(' ');
  return `<svg viewBox="0 0 40 40" aria-hidden="true">
    <polygon points="${pts(16)}" fill="#0b1224" stroke="rgba(255,255,255,.25)" stroke-width="1.2" stroke-linejoin="round"/>
    <polygon points="${pts(9.6)}" fill="#b18cff" opacity=".92"/>
    <polygon points="${pts(4.2)}" fill="#ffc857"/>
    <path d="M20 5 25.3 12.4 20 17.1 14.7 12.4 20 5Z" fill="#ff7a5c"/>
    <path d="M34.9 15.9 30 24.5l-6.3-4.1 3.1-7.5 8.1 3Z" fill="#4bd6b0"/>
    <path d="M29.2 33.6 20 31.5v-6.3l6.8-1.6 2.4 10Z" fill="#5b9dff" opacity=".92"/>
    <path d="M10.8 33.6 7.9 24.1l6.1-1.9 2.1 7.6-5.3 3.8Z" fill="#ffd9a0" opacity=".85"/>
    <path d="M5.1 15.9 13.1 12.7l3 7.3-5.8 3.7-5.2-7.8Z" fill="#ff8fb0" opacity=".9"/>
    <polygon points="${pts(9.6)}" fill="none" stroke="rgba(10,16,30,.65)" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M20 5v11.9M34.9 15.9l-8.2 3.5M29.2 33.6 23.3 24M10.8 33.6l3.9-10.5M5.1 15.9l8.6 3.8" stroke="rgba(10,16,30,.55)" stroke-width="1.2"/>
  </svg>`;
}

function square1Icon() {
  return `<svg viewBox="0 0 40 40" aria-hidden="true">
    <rect x="6" y="6" width="28" height="28" rx="6" fill="#0b1224" stroke="rgba(255,255,255,.24)" stroke-width="1.2"/>
    <path d="M9 9h22v7.2H9z" fill="#f2eee2" opacity=".94"/>
    <path d="M9 23.8h22V31H9z" fill="#ffc857" opacity=".94"/>
    <rect x="9" y="16.2" width="22" height="7.6" fill="#1a2744"/>
    <path d="M20 6 28.5 9.8 20 13.6 12.6 10 20 6Z" fill="#f5f1e6"/>
    <path d="M23.5 9.2 33 13.2v6.2l-9.5-4V9.2Z" fill="#4bd6b0"/>
    <path d="M16.5 9.2 7 13.2v6.2l9.5-4V9.2Z" fill="#ff7a5c"/>
    <path d="M9 26.8h22M9 13.2h22M10 23.8 33 16.2M7 23.8 30 16.2" stroke="rgba(8,13,26,.55)" stroke-width="1.2"/>
    <path d="M6.8 17.2 33.2 22.8" stroke="rgba(255,255,255,.38)" stroke-width="1.4" stroke-linecap="round"/>
  </svg>`;
}

function mirrorIcon() {
  return `<svg viewBox="0 0 40 40" aria-hidden="true">
    <defs>
      <linearGradient id="mi-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#fff2c4"/><stop offset=".38" stop-color="#f3c66b"/><stop offset=".72" stop-color="#b97c2f"/><stop offset="1" stop-color="#ffe4a3"/>
      </linearGradient>
      <linearGradient id="mi-gold2" x1="1" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#ffe9b0"/><stop offset=".5" stop-color="#d79b43"/><stop offset="1" stop-color="#9a6525"/>
      </linearGradient>
    </defs>
    <rect x="5" y="5" width="30" height="30" rx="7" fill="#2a1d10" stroke="rgba(255,230,180,.35)" stroke-width="1.2"/>
    <rect x="8" y="8" width="11.2" height="10" rx="2.4" fill="url(#mi-gold)"/>
    <rect x="21" y="8" width="11.2" height="12.8" rx="2.4" fill="url(#mi-gold2)"/>
    <rect x="8" y="20" width="8.2" height="12" rx="2.4" fill="url(#mi-gold2)"/>
    <rect x="18.2" y="22.8" width="14" height="9.2" rx="2.4" fill="url(#mi-gold)"/>
    <path d="M9.5 9.5 17 12M22.5 9.5l8 5M9.5 21.5l5 4M20 24l11 5" stroke="rgba(255,255,255,.5)" stroke-width="1.1" stroke-linecap="round" opacity=".7"/>
  </svg>`;
}

function mastermorphixIcon() {
  return `<svg viewBox="0 0 40 40" aria-hidden="true">
    <path d="M20 4 36 31.5c.7 1.2-.2 2.5-1.6 2.5H5.6c-1.4 0-2.3-1.3-1.6-2.5L20 4Z" fill="#0b1224" stroke="rgba(255,255,255,.25)" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M20 5.6 27.8 19H12.2L20 5.6Z" fill="#f2e6c9"/>
    <path d="M12.2 19h15.6l5.4 9.4H6.8L12.2 19Z" fill="#2f9e6b"/>
    <path d="M6.8 28.4h11.4L12.3 33H6.2l.6-4.6ZM21.8 28.4h11.4l.6 4.6h-6.1l-5.9-4.6Z" fill="#f2ae3f"/>
    <path d="M12.2 19 20 28.4 27.8 19M20 5.6v22.8M6.8 28.4h26.4" fill="none" stroke="rgba(8,13,24,.55)" stroke-width="1.2" stroke-linejoin="round"/>
    <path d="M17.2 20.6h5.6L20 24.3l-2.8-3.7Z" fill="#d4554a"/>
  </svg>`;
}

export function puzzleIcon(meta) {
  if (meta.family === 'regular') return regularIcon(parseInt(meta.id, 10));
  switch (meta.id) {
    case 'pyraminx': return pyraminxIcon();
    case 'skewb': return skewbIcon();
    case 'megaminx': return megaminxIcon();
    case 'square1': return square1Icon();
    case 'mirror': return mirrorIcon();
    case 'mastermorphix': return mastermorphixIcon();
    default: return regularIcon(3);
  }
}
