/* Wattwerk – Rechnen, Formatieren, Zonen */
(() => {
  const W = WW;
  W.$ = id => document.getElementById(id);
  W.esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  W.dec = (n, d) => Number(n).toLocaleString('de-DE', { minimumFractionDigits: d, maximumFractionDigits: d });
  W.fmt = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')}` : `${m}:${String(x).padStart(2, '0')}`; };
  W.fmtMin = s => { const m = Math.round(s / 60); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + ' min' : ''}`.trim() : `${m} min`; };
  W.parseDur = v => {
    v = String(v).trim().toLowerCase(); if (!v) return 0;
    if (v.includes(':')) { const p = v.split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + (p[1] || 0); }
    if (v.endsWith('s')) return parseFloat(v) || 0;
    return Math.round((parseFloat(v.replace(',', '.')) || 0) * 60);
  };
  W.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  W.ZN = ['Erholung', 'Grundlage', 'Tempo', 'Schwelle', 'VO2max', 'Anaerob', 'Neuromuskulär'];
  W.zoneIdx = (w, ftp = W.S.ftp) => { const p = w / ftp * 100; const z = W.S.zones; for (let i = 0; i < z.length; i++) if (p < z[i]) return i; return 6; };
  W.zc = (w, ftp = W.S.ftp) => W.S.zoneColors[W.zoneIdx(w, ftp)];
  W.FREE_COLOR = '#8a939b';

  /* Werte eines Schritts in Watt */
  W.toW = (v, unit, ftp = W.S.ftp) => unit === 'pct' ? v / 100 * ftp : v;
  W.freeW = (lvl, ftp = W.S.ftp) => ftp * (0.35 + (lvl ?? 50) / 100 * 0.8); // nur zur Darstellung und Schätzung

  /* Workout in konkrete Segmente auflösen */
  W.flatten = (wo, ftp = W.S.ftp) => {
    const out = [];
    if (!wo) return out;
    const push = (st, rep, of) => {
      const free = st.kind === 'free';
      const w0 = free ? W.freeW(st.level, ftp) : W.toW(st.p0, wo.unit, ftp);
      const w1 = free ? w0 : st.kind === 'ramp' ? W.toW(st.p1, wo.unit, ftp) : w0;
      out.push({ sid: st.id, name: st.name || '', dur: Math.max(1, st.dur || 0), w0, w1, free, level: st.level ?? 50, cad: st.cad || null, note: st.note || '', rep, of });
    };
    wo.items.forEach(it => {
      if (it.kind === 'repeat') { for (let r = 1; r <= it.n; r++) it.items.forEach(st => push(st, r, it.n)); }
      else push(it);
    });
    return out;
  };
  W.total = segs => segs.reduce((a, s) => a + s.dur, 0);
  W.targetAt = (segs, t) => {
    let acc = 0;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (t < acc + s.dur) { const f = (t - acc) / s.dur; return { i, w: s.w0 + (s.w1 - s.w0) * f, left: acc + s.dur - t, start: acc }; }
      acc += s.dur;
    }
    return null;
  };
  W.np = arr => {
    if (arr.length < 30) return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    let sum = 0, acc = 0, n = 0; const q = [];
    for (const p of arr) { q.push(p); sum += p; if (q.length > 30) sum -= q.shift(); if (q.length === 30) { acc += (sum / 30) ** 4; n++; } }
    return (acc / n) ** 0.25;
  };
  W.workoutStats = (segs, ftp = W.S.ftp) => {
    const arr = [];
    segs.forEach(s => { for (let k = 0; k < s.dur; k++) arr.push(s.w0 + (s.w1 - s.w0) * (k / s.dur)); });
    const d = arr.length, avg = d ? arr.reduce((a, b) => a + b, 0) / d : 0, n = W.np(arr), IF = ftp ? n / ftp : 0;
    return { d, avg, np: n, IF, tss: d / 3600 * IF * IF * 100, kj: avg * d / 1000, free: segs.some(s => s.free) };
  };
  W.statsHtml = st => [[W.fmt(st.d), 'Dauer'], [Math.round(st.avg) + ' W', 'Ø Leistung' + (st.free ? ' (geschätzt)' : '')], [Math.round(st.np) + ' W', 'Normalisiert'], [W.dec(st.IF, 2), 'Intensität (IF)'], [Math.round(st.tss), 'TSS'], [Math.round(st.kj), 'kJ']]
    .map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');
  W.mainZone = segs => { let best = 0, bw = 0; const t = W.total(segs) || 1; segs.forEach(s => { const w = (s.w0 + s.w1) / 2; const score = s.dur / t * w; if (!s.free && w > bw && s.dur >= 20) { bw = w; best = w; } }); return W.zc(best || W.S.ftp * 0.6); };

  /* Icons (lucide, 1,5er Strich) */
  const svg = d => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  W.IC = Object.fromEntries(Object.entries({
    up: '<path d="m18 15-6-6-6 6"/>', dn: '<path d="m6 9 6 6 6-6"/>',
    cp: '<rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
    x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', plus: '<path d="M5 12h14"/><path d="M12 5v14"/>', minus: '<path d="M5 12h14"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/>',
    trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>', redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    back: '<path d="m15 18-6-6 6-6"/>', more: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
    max: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
    repeat: '<path d="m17 2 4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="m7 22-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>',
    ungroup: '<rect width="8" height="6" x="5" y="4" rx="1"/><rect width="8" height="6" x="11" y="14" rx="1"/>',
    bike: '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
    list: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
    chart: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>', gear: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>', pause: '<rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/>',
    skip: '<polygon points="5 4 15 12 5 20 5 4"/><line x1="19" x2="19" y1="5" y2="19"/>', stop: '<rect width="14" height="14" x="5" y="5" rx="2"/>'
  }).map(([k, d]) => [k, svg(d)]));

  /* Hinweis-Toast */
  let tT;
  W.toast = m => { const el = W.$('toast'); if (!el) return; el.textContent = m; el.classList.add('show'); clearTimeout(tT); tT = setTimeout(() => el.classList.remove('show'), 3400); };
})();
