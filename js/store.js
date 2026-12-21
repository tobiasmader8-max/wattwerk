/* Wattwerk – Speicher, Datenmodell, Einstellungen, Migration */
window.WW = {};
(() => {
  const W = WW;
  const ls = {
    get(k, d) { try { const v = localStorage.getItem('ww.' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem('ww.' + k, JSON.stringify(v)); return true; } catch { return false; } },
    del(k) { try { localStorage.removeItem('ww.' + k); } catch {} }
  };
  W.ls = ls;
  W.nid = () => Math.random().toString(36).slice(2, 10);

  /* ---------- Einstellungen ---------- */
  W.METRICS = {
    cad: 'Kadenz', hr: 'Puls', spd: 'Geschwindigkeit', avg: 'Ø Leistung', np: 'Normalisierte Leistung',
    kj: 'Arbeit', left: 'Restzeit gesamt', wkg: 'Watt pro kg', el: 'Fahrzeit'
  };
  W.ACCENTS = [['#e8431b', 'Signal-Orange'], ['#d92d3a', 'Rot'], ['#2563eb', 'Blau'], ['#15803d', 'Grün'], ['#0e7490', 'Petrol']];
  W.DEF = {
    ftp: 250, hrMax: 185, hrRest: 55, weight: 75, wp: 20,
    zones: [55, 75, 90, 105, 120, 150],
    zoneColors: ['#8fa3b0', '#2f80ed', '#1fae5f', '#f2c230', '#f2884a', '#e8453c', '#c2388f'],
    metrics: ['cad', 'hr', 'spd', 'avg', 'kj', 'left', 'el', 'np', 'wkg'].map((k, i) => ({ k, on: i < 7 })),
    graphWindow: 'all',
    sound: { on: true, vol: 0.6, countdown: true, speak: false },
    theme: 'auto', accent: '#e8431b', welcomed: false
  };
  const clone = o => JSON.parse(JSON.stringify(o));
  function loadSettings() {
    const s = Object.assign(clone(W.DEF), ls.get('settings', {}));
    s.sound = Object.assign(clone(W.DEF.sound), s.sound || {});
    if (!Array.isArray(s.zones) || s.zones.length !== 6) s.zones = clone(W.DEF.zones);
    if (!Array.isArray(s.zoneColors) || s.zoneColors.length !== 7) s.zoneColors = clone(W.DEF.zoneColors);
    const known = new Set((s.metrics || []).map(m => m.k));
    s.metrics = (s.metrics || []).filter(m => W.METRICS[m.k]);
    Object.keys(W.METRICS).forEach(k => { if (!known.has(k)) s.metrics.push({ k, on: false }); });
    return s;
  }
  W.S = loadSettings();
  W.saveSettings = () => ls.set('settings', W.S);

  /* ---------- Workouts ---------- */
  // Workout: {id,name,unit:'w'|'pct',items:[Schritt|Gruppe],updated}
  // Schritt: {id,kind:'steady'|'ramp'|'free',name,dur,p0,p1,cad,note,level}
  // Gruppe:  {id,kind:'repeat',n,items:[Schritte]}
  W.step = (kind, name, dur, p0, p1 = p0, extra = {}) => ({ id: W.nid(), kind, name, dur, p0, p1, ...extra });
  W.group = (n, items) => ({ id: W.nid(), kind: 'repeat', n, items });

  const P = (n, d, a, b) => W.step(b != null && b !== a ? 'ramp' : 'steady', n, d, a, b ?? a);
  W.PRESETS = [
    ['Sweet Spot 3 × 10', 'Lange Blöcke knapp unter der Schwelle', () => [P('Einfahren', 600, 50, 75), W.group(3, [P('Sweet Spot', 600, 90), P('Erholung', 300, 55)]), P('Ausfahren', 480, 60, 40)]],
    ['VO2max 5 × 3', 'Harte Drei-Minuten-Intervalle', () => [P('Einfahren', 720, 50, 80), P('Öffner', 60, 105), P('Locker', 180, 55), W.group(5, [W.step('steady', 'VO2max', 180, 115, 115, { cad: 95, note: 'Hohe Kadenz, ruhiger Oberkörper' }), P('Erholung', 180, 50)]), P('Ausfahren', 480, 60, 40)]],
    ['Über-Unter 2 × 4', 'Wechsel um die Schwelle', () => [P('Einfahren', 600, 50, 75), W.group(4, [P('Unter', 120, 95), W.step('steady', 'Über', 60, 110, 110, { note: 'Kurz drüber, nicht überziehen' })]), P('Erholung', 300, 50), W.group(4, [P('Unter', 120, 95), P('Über', 60, 110)]), P('Ausfahren', 480, 55, 40)]],
    ['Tabata 2 × 8', 'Kurz, sehr hart', () => [P('Einfahren', 600, 50, 75), W.group(8, [W.step('steady', 'Vollgas', 20, 170, 170, { cad: 105 }), P('Pause', 10, 40)]), P('Erholung', 300, 50), W.group(8, [W.step('steady', 'Vollgas', 20, 170, 170, { cad: 105 }), P('Pause', 10, 40)]), P('Ausfahren', 480, 55, 40)]],
    ['Sprints frei', 'Sprints ohne ERG, dazwischen locker', () => [P('Einfahren', 600, 50, 75), W.group(6, [W.step('free', 'Sprint', 15, 0, 0, { level: 70, note: 'Vollgas, gern im Stehen' }), P('Erholung', 225, 50)]), P('Ausfahren', 480, 55, 40)]],
    ['Grundlage 60′', 'Ruhige Ausdauer', () => [P('Einfahren', 300, 45, 65), W.step('steady', 'Grundlage', 3000, 68, 68, { cad: 90 }), P('Ausfahren', 300, 60, 40)]],
    ['Pyramide', 'Stufen hoch und wieder runter', () => { const a = [P('Einfahren', 600, 50, 75)]; [[60, 100], [120, 105], [180, 110], [240, 115], [180, 110], [120, 105], [60, 100]].forEach(([d, p], i, r) => { a.push(P('Stufe ' + (i + 1), d, p)); if (i < r.length - 1) a.push(P('Erholung', d / 2, 50)); }); a.push(P('Ausfahren', 480, 55, 40)); return a; }]
  ];
  W.fromPreset = i => { const p = W.PRESETS[i]; return { id: W.nid(), name: p[0], unit: 'pct', items: p[2](), updated: Date.now() }; };

  function migrate() {
    if (ls.get('v2', false)) return;
    const out = [];
    const conv = (name, segs) => ({ id: W.nid(), name: name || 'Training', unit: 'w', updated: Date.now(),
      items: (segs || []).map(s => W.step(s.w0 === s.w1 ? 'steady' : 'ramp', s.name || 'Block', s.dur || 60, s.w0 || 0, s.w1 ?? s.w0 ?? 0)) });
    const cur = ls.get('cur', null);
    if (cur && cur.ftp) { W.S.ftp = cur.ftp; W.saveSettings(); }
    for (const w of ls.get('lib', [])) if (w && w.segs && w.segs.length) out.push(conv(w.name, w.segs));
    if (cur && cur.segs && cur.segs.length && !out.some(w => w.name === cur.name)) out.unshift(conv(cur.name, cur.segs));
    if (!out.length) [0, 1, 4].forEach(i => out.push(W.fromPreset(i)));
    ls.set('workouts', out);
    ls.set('active', out[0].id);
    ls.set('v2', true);
  }
  migrate();

  W.workouts = ls.get('workouts', []);
  W.saveWorkouts = () => { if (!ls.set('workouts', W.workouts)) W.toast?.('Speichern fehlgeschlagen – der Browser-Speicher ist voll oder gesperrt'); };
  W.getW = id => W.workouts.find(w => w.id === id);
  W.activeId = ls.get('active', W.workouts[0]?.id);
  W.active = () => W.getW(W.activeId) || W.workouts[0] || null;
  W.setActive = id => { W.activeId = id; ls.set('active', id); };

  /* ---------- Verlauf ---------- */
  W.hist = () => ls.get('hist', []);
  W.saveHist = h => {
    let list = h.slice(0, 80);
    while (!ls.set('hist', list) && list.length > 5) list = list.slice(0, list.length - 5);
  };

  /* ---------- Backup ---------- */
  W.exportAll = () => JSON.stringify({ app: 'wattwerk', v: 2, settings: W.S, workouts: W.workouts, hist: W.hist() }, null, 1);
  W.importAll = txt => {
    const d = JSON.parse(txt);
    if (!d || d.app !== 'wattwerk') throw new Error('Keine Wattwerk-Sicherung');
    if (d.settings) ls.set('settings', d.settings);
    if (Array.isArray(d.workouts)) ls.set('workouts', d.workouts);
    if (Array.isArray(d.hist)) ls.set('hist', d.hist);
    ls.set('v2', true);
  };
  W.resetAll = () => { ['settings', 'workouts', 'hist', 'active', 'v2', 'cur', 'lib'].forEach(ls.del); };
})();
