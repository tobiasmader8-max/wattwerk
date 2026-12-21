/* Wattwerk – Fahren: ERG-Steuerung, Cockpit mit Leistungs- und Pulsgraph */
(() => {
  const W = WW, $ = W.$, IC = W.IC, live = W.live;
  const R = W.ride = { mode: 'idle', t: 0, last: 0, idx: -1, scale: 1, erg: true, samples: [], free: null, lastSec: -1, beeped: '', started: null, segs: [], wo: null, cadTarget: null, win: null };

  /* ---------- Töne und Ansagen ---------- */
  let actx = null;
  W.beep = (f = 880, d = .12, v = .18) => {
    const s = W.S.sound; if (!s.on) return;
    try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = f; g.gain.setValueAtTime(v * s.vol * 1.6, actx.currentTime); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + d); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + d); } catch {}
  };
  W.say = txt => {
    const s = W.S.sound; if (!s.on || !s.speak || !window.speechSynthesis) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(txt); u.lang = 'de-DE'; u.volume = s.vol; u.rate = 1.05; speechSynthesis.speak(u); } catch {}
  };
  let wake = null;
  const lock = async () => { try { wake = await navigator.wakeLock?.request('screen'); } catch {} };

  /* ---------- Ziel ---------- */
  const running = () => R.mode === 'running' || R.mode === 'paused';
  function curSeg() { return running() ? W.targetAt(R.segs, R.t) : null; }
  R.target = () => {
    if (running()) { const a = curSeg(); if (!a) return null; const s = R.segs[a.i]; return s.free ? { free: s.level } : { erg: Math.round(a.w * R.scale) }; }
    return R.free != null ? { erg: R.free } : null;
  };
  W.applyTarget = force => {
    if (!W.trainer) return;
    const t = R.target();
    if (!t || (!R.erg && t.erg != null)) { if (W.trainer.target) W.trainer.setTarget(null); return; }
    W.trainer.setTarget(t, force);
  };
  const setZone = w => { document.documentElement.style.setProperty('--zone', w == null ? W.FREE_COLOR : W.zc(w)); };

  /* ---------- Ablauf ---------- */
  function showOv(name, val, note) { $('ovN').textContent = name; $('ovW').textContent = val; $('ovE').textContent = note || ''; const ov = $('ov'); ov.classList.remove('show'); void ov.offsetWidth; ov.classList.add('show'); }
  async function countdown() {
    const c = $('cnt'), n = $('cntN'); c.classList.add('show');
    for (const k of [3, 2, 1]) { n.textContent = k; n.style.animation = 'none'; void n.offsetWidth; n.style.animation = ''; if (W.S.sound.countdown) W.beep(660, .15); await new Promise(r => setTimeout(r, 1000)); }
    c.classList.remove('show'); W.beep(1180, .35, .25);
  }
  const segLabel = s => s.free ? `frei, Widerstand ${s.level} %` : s.w0 === s.w1 ? `${Math.round(s.w0 * R.scale)} Watt` : `Rampe ${Math.round(s.w0 * R.scale)} bis ${Math.round(s.w1 * R.scale)} Watt`;
  async function start() {
    if (R.mode === 'count') return;
    if (R.mode === 'paused') { R.mode = 'running'; R.last = performance.now(); W.applyTarget(true); upd(); return; }
    if (R.mode === 'running') { R.mode = 'paused'; upd(); return; }
    const wo = W.active();
    if (!wo || !wo.items.length) { W.toast('Dieses Training ist leer – füge zuerst Intervalle hinzu'); location.hash = 'training'; return; }
    if (!W.trainer) W.toast('Kein Trainer verbunden – das Training läuft ohne ERG-Steuerung');
    R.wo = wo; R.segs = W.flatten(wo);
    Object.assign(R, { t: 0, idx: -1, samples: [], marks: [], lastSec: -1, beeped: '', started: new Date(), mode: 'count', free: null });
    $('frGo').textContent = 'Freie Fahrt starten';
    upd(); lock();
    await countdown();
    R.mode = 'running'; R.last = performance.now(); document.body.classList.add('riding'); upd();
  }
  function finish(abort) {
    const was = R.mode; R.mode = 'done'; document.body.classList.remove('riding');
    try { wake?.release(); } catch {}
    if (W.trainer) W.trainer.setTarget(null);
    try { speechSynthesis?.cancel(); } catch {}
    if (R.samples.length < 20) { if (was !== 'idle') W.toast('Fahrt beendet – zu kurz zum Speichern'); R.mode = 'idle'; upd(); W.renderRide(); return; }
    const sm = R.samples, pw = sm.map(s => s.p), hr = sm.map(s => s.h).filter(Boolean), cad = sm.map(s => s.c).filter(Boolean);
    const avg = pw.reduce((a, b) => a + b, 0) / pw.length, n = W.np(pw), IF = n / W.S.ftp;
    const ds = (arr, k = 2) => arr.filter((_, i) => i % k === 0);
    const rec = {
      id: Date.now(), date: R.started.getTime(), name: R.wo.name, ftp: W.S.ftp, dur: pw.length, avg: Math.round(avg), np: Math.round(n), max: Math.max(...pw),
      kj: Math.round(avg * pw.length / 1000), tss: Math.round(pw.length / 3600 * IF * IF * 100),
      hr: hr.length ? Math.round(hr.reduce((a, b) => a + b, 0) / hr.length) : null, hrMax: hr.length ? Math.max(...hr) : null,
      cad: cad.length ? Math.round(cad.reduce((a, b) => a + b, 0) / cad.length) : null, aborted: !!abort, weight: W.S.weight, hrMaxSet: W.S.hrMax, hrRest: W.S.hrRest, wp: W.S.wp, marks: R.marks.slice(),
      step: 2, trace: ds(pw), hrTrace: ds(sm.map(s => s.h || 0)), cadTrace: ds(sm.map(s => Math.round(s.c || 0))),
      segs: R.segs.map(({ name, dur, w0, w1, free, cad }) => ({ name, dur, w0: Math.round(w0 * (free ? 1 : R.scale)), w1: Math.round(w1 * (free ? 1 : R.scale)), free, cad: cad || null }))
    };
    const h = W.hist(); h.unshift(rec); W.saveHist(h);
    W.beep(880, .15); setTimeout(() => W.beep(1320, .4), 180);
    location.hash = 'auswertung/' + rec.id;
    R.mode = 'idle'; upd(); W.renderRide();
  }
  function skip() { if (!running()) return; const a = curSeg(); if (a) R.t = a.start + R.segs[a.i].dur + .001; }
  const setScale = d => { R.scale = W.clamp(Math.round((R.scale + d) * 100) / 100, .5, 1.5); $('iVal').textContent = Math.round(R.scale * 100) + ' %'; W.applyTarget(); W.renderRide(); };
  function toggleErg() { R.erg = !R.erg; $('ergBtn').textContent = R.erg ? 'ERG an' : 'ERG aus'; $('ergBtn').classList.toggle('g', R.erg); W.applyTarget(true); W.toast(R.erg ? 'ERG an – der Trainer hält die Zielwatt' : 'ERG aus – du fährst frei'); }

  /* ---------- Takt ---------- */
  function tick() {
    const now = performance.now();
    if (R.mode === 'running') {
      R.t += (now - R.last) / 1000; R.last = now;
      if (R.t >= W.total(R.segs)) { finish(false); return; }
      const a = curSeg(), s = R.segs[a.i];
      R.cadTarget = s.cad || null;
      if (a.i !== R.idx) {
        const first = R.idx === -1; R.idx = a.i; R.marks.push({ i: a.i, at: R.samples.length });
        if (!first) W.beep(1046, .3, .22);
        const val = s.free ? `Frei · ${s.level} %` : s.w0 === s.w1 ? `${Math.round(s.w0 * R.scale)} W` : `${Math.round(s.w0 * R.scale)} → ${Math.round(s.w1 * R.scale)} W`;
        showOv(s.name + (s.rep ? ` ${s.rep}/${s.of}` : ''), val, [s.cad ? `Kadenz ${s.cad}` : '', s.note].filter(Boolean).join(' · '));
        W.say(`${s.name}, ${segLabel(s)}${s.cad ? ', Kadenz ' + s.cad : ''}${s.note ? '. ' + s.note : ''}`);
        W.renderRide();
      }
      const left = Math.ceil(a.left);
      if (left <= 3 && left >= 1 && R.beeped !== left + '-' + a.i) { R.beeped = left + '-' + a.i; if (W.S.sound.countdown) W.beep(740, .1); }
      if (left === 10 && R.beeped !== 'n' + a.i && R.segs[a.i + 1]) { R.beeped = 'n' + a.i; const n = R.segs[a.i + 1]; W.say(`Gleich: ${n.name}, ${segLabel(n)}`); }
      const sec = Math.floor(R.t);
      if (sec !== R.lastSec) {
        R.lastSec = sec;
        R.samples.push({ p: W.fresh('P') ? Math.max(0, live.power || 0) : 0, c: W.fresh('C') ? live.cad : null, h: W.fresh('H') ? live.hr : null, tg: s.free ? null : Math.round(a.w * R.scale) });
      }
      W.applyTarget();
    } else R.last = now;
    light();
  }

  /* ---------- Darstellung ---------- */
  let lastDraw = 0;
  W.renderRide = () => {
    const wo = running() ? R.wo : W.active();
    const segs = running() ? R.segs : W.flatten(wo);
    // Auswahl
    const sel = $('rSel');
    sel.innerHTML = W.workouts.map(w => `<option value="${W.esc(w.id)}"${w.id === wo?.id ? ' selected' : ''}>${W.esc(w.name)}</option>`).join('');
    sel.disabled = running();
    const st = W.workoutStats(segs);
    $('rMeta').textContent = wo ? `${W.fmtMin(st.d)} · TSS ${Math.round(st.tss)} · IF ${W.dec(st.IF, 2)}` : '';
    // Graph
    const win = W.S.graphWindow === 'win' ? [Math.max(0, R.t - 300), Math.max(0, R.t - 300) + 600] : null;
    const sc = R.scale !== 1 && running() ? segs.map(s => s.free ? s : { ...s, w0: s.w0 * R.scale, w1: s.w1 * R.scale }) : segs;
    W.drawProfile($('rProf'), sc, { prog: R.mode === 'idle' ? null : R.t, trace: R.samples.map(s => s.p), hr: R.samples.map(s => s.h), win });
    document.querySelectorAll('#gWin button').forEach(b => b.classList.toggle('on', b.dataset.w === W.S.graphWindow));
    $('hrLeg').classList.toggle('hide', !R.samples.some(s => s.h) && !W.hrConnected());
    lastDraw = performance.now();
    light();
  };
  const MET = {
    cad: () => { const c = W.fresh('C') && live.cad != null ? Math.round(live.cad) : null; const t = R.cadTarget; return { v: c ?? '–', l: t ? `Kadenz · Ziel ${t}` : 'Kadenz U/min', warn: c != null && t && Math.abs(c - t) > 10 }; },
    hr: () => { const h = W.fresh('H') && live.hr ? live.hr : null; return { v: h ?? '–', l: h ? `Puls · ${Math.round(h / W.S.hrMax * 100)} % max` : 'Puls bpm', cls: 'hrv' }; },
    spd: () => ({ v: W.fresh('P') && live.spd != null ? W.dec(live.spd, 1) : '–', l: 'km/h' }),
    avg: () => { const s = R.samples; return { v: s.length ? Math.round(s.reduce((a, x) => a + x.p, 0) / s.length) : '–', l: 'Ø Watt' }; },
    np: () => ({ v: R.samples.length > 30 ? Math.round(W.np(R.samples.map(s => s.p))) : '–', l: 'NP Watt' }),
    kj: () => { const s = R.samples; return { v: Math.round(s.reduce((a, x) => a + x.p, 0) / 1000), l: 'Arbeit kJ' }; },
    left: () => ({ v: W.fmt(W.total(running() ? R.segs : W.flatten(W.active())) - (running() ? R.t : 0)), l: 'Rest gesamt' }),
    wkg: () => ({ v: W.fresh('P') && live.power != null ? W.dec(live.power / W.S.weight, 1) : '–', l: 'W/kg' }),
    el: () => ({ v: W.fmt(R.t), l: 'Fahrzeit' })
  };
  function metrics() {
    const on = W.S.metrics.filter(m => m.on);
    $('mstrip').classList.toggle('hide', !on.length);
    $('mstrip').innerHTML = on.map(m => { const r = MET[m.k](); return `<div class="${r.cls || ''}"><b class="${r.warn ? 'warn' : ''}">${r.v}</b><span>${r.l}</span></div>`; }).join('');
  }
  let disp = 0;
  function light() {
    const now = performance.now();
    const t = R.target();
    const a = curSeg(), s = a ? R.segs[a.i] : null;
    setZone(s?.free ? null : t?.erg ?? (s ? s.w0 : null) ?? W.S.ftp * .6);
    // Ziel
    if (t?.free != null) { $('tgt').innerHTML = `Frei<small>${t.free} %</small>`; $('tgtL').textContent = 'Widerstand'; }
    else { $('tgt').innerHTML = t ? `${t.erg}<small>W</small>` : '–'; $('tgtL').textContent = R.erg ? 'Ziel' : 'Ziel (ERG aus)'; }
    // Abweichung
    const p = W.fresh('P') ? live.power : null;
    $('pwDev').textContent = p != null && t?.erg != null ? (Math.abs(p - t.erg) <= 8 ? 'im Ziel' : (p > t.erg ? '+' : '−') + Math.abs(Math.round(p - t.erg)) + ' W zum Ziel') : '\u00a0';
    // Intervall-Rest
    if (a) {
      $('rest').textContent = W.fmt(Math.ceil(a.left)); $('restL').textContent = 'Intervall-Rest';
      $('restBar').style.transform = `scaleX(${((R.t - a.start) / s.dur).toFixed(4)})`;
      const nx = R.segs[a.i + 1];
      const warn = s.cad && W.fresh('C') && Math.abs(live.cad - s.cad) > 10;
      $('now').innerHTML = `<b>${W.esc(s.name)}${s.rep ? ` <span class="mute">${s.rep}/${s.of}</span>` : ''}</b>` +
        `<span class="sec">${a.i + 1} von ${R.segs.length}${R.mode === 'paused' ? ' · pausiert' : ''}</span>` +
        (s.note ? `<span class="note">${W.esc(s.note)}</span>` : '') +
        (s.cad ? `<span class="${warn ? 'warn' : 'sec'}">Kadenz ${s.cad}${warn ? ` · du fährst ${Math.round(live.cad)}` : ''}</span>` : '') +
        `<span class="nx">${nx ? `Danach: ${W.esc(nx.name)} · ${nx.free ? 'frei' : Math.round(nx.w0 * R.scale) + ' W'} · ${W.fmt(nx.dur)}` : 'Letztes Intervall'}</span>`;
    } else {
      const segs = W.flatten(W.active());
      $('rest').textContent = R.free != null ? '∞' : W.fmt(W.total(segs)); $('restL').textContent = R.free != null ? 'Freie Fahrt' : 'Dauer';
      $('restBar').style.transform = 'scaleX(0)';
      $('now').innerHTML = R.free != null ? `<b>Freie Fahrt</b><span class="sec">Der Trainer hält ${R.free} W – ändere den Wert mit dem Regler</span>` : segs[0] ? `<b>Bereit</b><span class="sec">Start mit ${W.esc(segs[0].name)} · ${segs[0].free ? 'frei' : Math.round(segs[0].w0) + ' W'}</span><span class="nx">Leertaste startet</span>` : '<b>Kein Training gewählt</b>';
    }
    $('ready').classList.toggle('hide', running() || R.mode === 'count');
    $('rkT').classList.toggle('ok', !!W.trainer); $('rkT').querySelector('span').textContent = W.trainer ? (W.trainer.kind === 'Demo' ? 'Demo-Trainer aktiv' : 'Trainer verbunden') : 'Trainer nicht verbunden';
    $('rkH').classList.toggle('ok', !!W.hrConnected()); $('rkH').querySelector('span').textContent = W.hrConnected() ? 'Puls kommt an' : 'Kein Puls (optional)';
    $('rkConn').classList.toggle('hide', !!W.trainer);
    metrics();
    if (R.mode === 'running' && now - lastDraw > 1000) W.renderRide();
  }
  function anim() {
    const p = W.fresh('P') ? live.power : 0;
    disp += (p - disp) * .15; if (Math.abs(p - disp) < .5) disp = p;
    $('pw').innerHTML = W.fresh('P') ? `${Math.round(disp)}<small>W</small>` : '–';
    requestAnimationFrame(anim);
  }
  function upd() {
    const m = R.mode;
    $('play').innerHTML = m === 'running' ? `${IC.pause} Pause` : m === 'paused' ? `${IC.play} Weiter` : m === 'count' ? '…' : `${IC.play} Start`;
    $('play').disabled = m === 'count';
    $('skip').disabled = $('stop').disabled = !running();
    $('free').style.opacity = running() ? .5 : 1;
    $('rStart').disabled = m === 'count';
  }

  /* ---------- Ereignisse ---------- */
  R.init = () => {
    $('play').onclick = start; $('rStart').onclick = start;
    $('stop').onclick = () => { if (running()) finish(true); };
    $('skip').onclick = skip;
    $('iUp').onclick = () => setScale(.05); $('iDn').onclick = () => setScale(-.05);
    $('ergBtn').onclick = toggleErg;
    $('rSel').onchange = e => { W.setActive(e.target.value); W.renderRide(); };
    $('rEdit').onclick = () => { location.hash = 'bearbeiten'; };
    $('rkConn').onclick = () => W.connectTrainer(); $('rkDemo').onclick = () => W.toggleDemo();
    $('gWin').onclick = e => { const b = e.target.closest('button[data-w]'); if (!b) return; W.S.graphWindow = b.dataset.w; W.saveSettings(); W.renderRide(); };
    $('focusBtn').onclick = async () => {
      const on = !document.body.classList.contains('focus');
      document.body.classList.toggle('focus', on);
      try { if (on) await document.documentElement.requestFullscreen?.(); else if (document.fullscreenElement) await document.exitFullscreen(); } catch {}
      W.renderRide();
    };
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.remove('focus'); });
    $('frR').oninput = e => { $('frV').textContent = e.target.value + ' W'; if (R.free != null) { R.free = +e.target.value; W.applyTarget(); } };
    $('frGo').onclick = () => {
      if (running()) { W.toast('Beende zuerst das Training'); return; }
      if (R.free != null) { R.free = null; $('frGo').textContent = 'Freie Fahrt starten'; if (W.trainer) W.trainer.setTarget(null); W.renderRide(); return; }
      R.free = +$('frR').value; $('frGo').textContent = 'Freie Fahrt beenden'; W.applyTarget(true); if (!W.trainer) W.toast('Kein Trainer verbunden'); W.renderRide();
    };
    document.addEventListener('keydown', e => {
      if (W.view !== 'fahren' || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
      if (e.key === ' ' && document.activeElement.tagName !== 'BUTTON') { e.preventDefault(); start(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); setScale(.05); }
      if (e.key === 'ArrowDown') { e.preventDefault(); setScale(-.05); }
      if (e.key === 'ArrowRight') skip();
    });
    $('frR').value = Math.round(W.S.ftp * .6 / 5) * 5; $('frV').textContent = $('frR').value + ' W';
    setInterval(tick, 250);
    setInterval(() => { if (W.trainer && W.trainer.kind !== 'Demo' && R.target()) W.applyTarget(true); }, 15000);
    requestAnimationFrame(anim);
    upd();
  };
})();
