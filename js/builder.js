/* Wattwerk – Bibliothek und Training-Editor */
(() => {
  const W = WW, $ = W.$, esc = W.esc, IC = W.IC;
  const B = W.builder = { sel: null, open: {}, undo: [], redo: [] };

  /* ---------- Bibliothek ---------- */
  function renderWelcome() {
    const el = $('welcome');
    if (W.S.welcomed) { el.classList.add('hide'); return; }
    el.classList.remove('hide');
    $('wFtp').value = W.S.ftp;
  }
  B.renderLib = () => {
    renderWelcome();
    const list = W.workouts.slice().sort((a, b) => (b.updated || 0) - (a.updated || 0));
    $('lib').innerHTML = `<div class="wc new" id="newW" role="button" tabindex="0"><span class="sec">${IC.plus}</span><b>Neues Training</b><span class="small">Leer anfangen und Intervalle selbst festlegen</span></div>` +
      list.map(w => {
        const segs = W.flatten(w), st = W.workoutStats(segs);
        return `<div class="wc" style="--hz:${W.mainZone(segs)}" data-id="${esc(w.id)}">
          <h3>${esc(w.name)}</h3>
          <div class="meta">${W.fmtMin(st.d)} · TSS ${Math.round(st.tss)} · IF ${W.dec(st.IF, 2)}${w.unit === 'pct' ? ' · % FTP' : ''}</div>
          ${W.miniSvg(segs)}
          <div class="acts"><button class="p" data-a="ride">${IC.play} Fahren</button><button class="q" data-a="edit">${IC.edit} Bearbeiten</button><span style="flex:1"></span>
          <button class="q ic" data-a="dup" title="Duplizieren" aria-label="Duplizieren">${IC.cp}</button><button class="q ic" data-a="del" title="Löschen" aria-label="Löschen">${IC.trash}</button></div></div>`;
      }).join('');
    $('presets').innerHTML = W.PRESETS.map((p, i) => `<button data-p="${i}" title="${esc(p[1])}">${esc(p[0])}</button>`).join('');
  };
  function openEditor(id) { W.setActive(id); B.sel = null; B.undo = []; B.redo = []; location.hash = 'bearbeiten'; }
  B.newWorkout = () => {
    const w = { id: W.nid(), name: 'Mein Training', unit: 'pct', updated: Date.now(), items: [W.step('ramp', 'Einfahren', 600, 50, 75), W.step('steady', 'Block', 600, 85), W.step('ramp', 'Ausfahren', 300, 60, 40)] };
    W.workouts.push(w); W.saveWorkouts(); openEditor(w.id);
  };
  let delArm = null;
  function libClick(e) {
    if (e.target.closest('#newW')) { B.newWorkout(); return; }
    const b = e.target.closest('button[data-a]'), card = e.target.closest('.wc[data-id]');
    if (!card) return;
    const id = card.dataset.id, w = W.getW(id);
    if (!b) { openEditor(id); return; }
    const a = b.dataset.a;
    if (a === 'ride') { W.setActive(id); location.hash = 'fahren'; }
    if (a === 'edit') openEditor(id);
    if (a === 'dup') { const c = JSON.parse(JSON.stringify(w)); c.id = W.nid(); c.name = w.name + ' (Kopie)'; c.updated = Date.now(); reid(c.items); W.workouts.push(c); W.saveWorkouts(); B.renderLib(); W.toast('Kopie angelegt'); }
    if (a === 'del') {
      if (delArm !== id) { delArm = id; b.classList.add('p'); b.title = 'Zum Löschen nochmal tippen'; W.toast(`„${w.name}“ löschen? Zum Bestätigen nochmal tippen`); setTimeout(() => { if (delArm === id) { delArm = null; B.renderLib(); } }, 3500); return; }
      delArm = null; W.workouts = W.workouts.filter(x => x.id !== id); W.saveWorkouts(); B.renderLib(); W.toast(`„${w.name}“ gelöscht`);
    }
  }
  const reid = items => items.forEach(it => { it.id = W.nid(); if (it.items) reid(it.items); });

  /* ---------- Editor: Hilfen ---------- */
  const cur = () => W.active();
  const snap = () => JSON.stringify(cur());
  const pushUndo = (s = snap()) => { B.undo.push(s); if (B.undo.length > 80) B.undo.shift(); B.redo = []; updUndo(); };
  const restore = s => { const o = JSON.parse(s); const i = W.workouts.findIndex(w => w.id === o.id); if (i >= 0) W.workouts[i] = o; };
  function updUndo() { $('eUndo').disabled = !B.undo.length; $('eRedo').disabled = !B.redo.length; }
  function touch() { const w = cur(); if (!w) return; w.updated = Date.now(); W.saveWorkouts(); }
  // Pfad: "3" (oben) oder "3.1" (in Gruppe 3)
  const at = p => { const w = cur(), [a, b] = String(p).split('.').map(Number); return b == null ? w.items[a] : w.items[a].items[b]; };
  const listOf = p => { const w = cur(), [a, b] = String(p).split('.').map(Number); return b == null ? [w.items, a] : [w.items[a].items, b]; };
  const findPath = sid => { const w = cur(); for (let i = 0; i < w.items.length; i++) { const it = w.items[i]; if (it.id === sid) return String(i); if (it.items) { const j = it.items.findIndex(x => x.id === sid); if (j >= 0) return i + '.' + j; } } return null; };
  const unitTxt = () => cur().unit === 'pct' ? '%' : 'W';
  const snapV = () => cur().unit === 'pct' ? 1 : 5;

  /* ---------- Editor: Darstellung ---------- */
  function valueFields(st, p) {
    const u = unitTxt();
    if (st.kind === 'free') return `<label>Widerstand<input type="number" min="0" max="100" step="5" data-p="${p}" data-f="level" value="${st.level ?? 50}" inputmode="numeric"></label><span>%</span>`;
    if (st.kind === 'ramp') return `<label>Start<input type="number" min="0" max="2000" data-p="${p}" data-f="p0" value="${st.p0}" inputmode="numeric"></label><label>Ende<input type="number" min="0" max="2000" data-p="${p}" data-f="p1" value="${st.p1}" inputmode="numeric"></label><span>${u}</span>`;
    return `<label>${u === '%' ? '% FTP' : 'Watt'}<input type="number" min="0" max="2000" data-p="${p}" data-f="p0" value="${st.p0}" inputmode="numeric"></label><span class="wv">${u === '%' ? Math.round(W.toW(st.p0, 'pct')) + ' W' : Math.round(st.p0 / W.S.ftp * 100) + ' %'}</span>`;
  }
  const kindName = { steady: 'Block', ramp: 'Rampe', free: 'Frei' };
  function stepRow(st, p) {
    const w = cur(), free = st.kind === 'free';
    const avgW = free ? 0 : (W.toW(st.p0, w.unit) + W.toW(st.kind === 'ramp' ? st.p1 : st.p0, w.unit)) / 2;
    const open = B.open[st.id];
    return `<div class="it k-${st.kind}${B.sel === st.id ? ' sel' : ''}" data-path="${p}" data-sid="${st.id}">
      <span class="grip" data-drag="${p}" aria-label="Ziehen zum Verschieben" title="Ziehen zum Verschieben">${IC.grip}</span>
      <span class="zs${free ? ' free' : ''}" style="background:${free ? '' : W.zc(avgW)}"></span>
      <label class="nmw"><span class="kind">${kindName[st.kind]}${free ? '' : ' · ' + W.ZN[W.zoneIdx(avgW)]}</span><input data-p="${p}" data-f="name" value="${esc(st.name)}" aria-label="Name"></label>
      <label class="durw">Dauer<input data-p="${p}" data-f="dur" value="${W.fmt(st.dur)}" inputmode="numeric"></label>
      <div class="vals">${valueFields(st, p)}</div>
      <div class="acts">
        <button class="q ic" data-a="more" title="Kadenz und Hinweis" aria-label="Kadenz und Hinweis" aria-expanded="${!!open}">${IC.more}</button>
        <button class="q ic" data-a="dup" title="Duplizieren" aria-label="Duplizieren">${IC.cp}</button>
        <button class="q ic" data-a="rm" title="Löschen" aria-label="Löschen">${IC.x}</button></div>
      ${open || st.cad || st.note ? `<div class="more${open ? '' : ' hide'}">
        <label>Kadenz-Ziel<input type="number" min="40" max="140" placeholder="frei" data-p="${p}" data-f="cad" value="${st.cad || ''}" inputmode="numeric"></label>
        <label>Hinweis während der Fahrt<input data-p="${p}" data-f="note" placeholder="z. B. Im Sitzen, ruhiger Oberkörper" value="${esc(st.note || '')}"></label></div>` : ''}
    </div>`;
  }
  function renderList() {
    const w = cur();
    if (!w.items.length) { $('items').innerHTML = `<div class="empty">Noch leer. Füge oben einen Block, eine Rampe, einen freien Abschnitt oder eine Wiederholung hinzu.<button class="p" id="emptyAdd">${IC.plus} Ersten Block hinzufügen</button></div>`; return; }
    $('items').innerHTML = w.items.map((it, i) => {
      if (it.kind !== 'repeat') return stepRow(it, String(i));
      const sum = it.items.reduce((a, s) => a + s.dur, 0);
      return `<div class="grp" data-path="${i}" data-gid="${it.id}">
        <div class="gh"><span class="grip" data-drag="${i}" title="Ziehen zum Verschieben" aria-label="Gruppe verschieben">${IC.grip}</span>
          <b>Wiederholung</b><input type="number" min="1" max="50" data-p="${i}" data-f="n" value="${it.n}" aria-label="Anzahl Wiederholungen" inputmode="numeric"><span class="mute">× ${W.fmt(sum)} = ${W.fmt(sum * it.n)}</span>
          <span style="flex:1"></span>
          <button class="q" data-a="gadd" data-p="${i}">${IC.plus} Schritt</button>
          <button class="q ic" data-a="ungroup" data-p="${i}" title="Gruppe auflösen" aria-label="Gruppe auflösen">${IC.ungroup}</button>
          <button class="q ic" data-a="gdup" data-p="${i}" title="Gruppe duplizieren" aria-label="Gruppe duplizieren">${IC.cp}</button>
          <button class="q ic" data-a="grm" data-p="${i}" title="Gruppe löschen" aria-label="Gruppe löschen">${IC.x}</button></div>
        ${it.items.map((st, j) => stepRow(st, i + '.' + j)).join('') || '<div class="help">Leere Gruppe – füge einen Schritt hinzu oder zieh einen hinein</div>'}
      </div>`;
    }).join('');
  }
  let chartGeo = null;
  function renderChart(grow) {
    const w = cur(), segs = W.flatten(w), svg = $('eProf');
    svg.classList.toggle('grow', !!grow);
    chartGeo = W.drawProfile(svg, segs, { sel: B.sel, edit: true, ins: drag?.ins });
    $('eStats').innerHTML = W.statsHtml(W.workoutStats(segs));
  }
  B.renderEditor = grow => {
    const w = cur();
    if (!w) { location.hash = 'training'; return; }
    $('eName').value = w.name;
    document.querySelectorAll('#eUnit button').forEach(b => b.classList.toggle('on', b.dataset.u === w.unit));
    $('eUnitHelp').textContent = w.unit === 'pct' ? `Werte in % deiner FTP (${W.S.ftp} W) – sie passen sich an, wenn du deine FTP änderst` : 'Werte in festen Watt';
    renderList(); renderChart(grow); updUndo();
  };
  const refresh = () => { renderList(); renderChart(); touch(); };

  /* ---------- Editor: Aktionen ---------- */
  const defP = pct => cur().unit === 'pct' ? pct : Math.round(W.S.ftp * pct / 100 / 5) * 5;
  function insertTop(item) {
    const w = cur(); let idx = w.items.length;
    if (B.sel) { const p = findPath(B.sel); if (p) idx = Number(p.split('.')[0]) + 1; }
    w.items.splice(idx, 0, item);
    B.sel = item.kind === 'repeat' ? item.items[0].id : item.id;
  }
  function add(kind) {
    pushUndo();
    if (kind === 'steady') insertTop(W.step('steady', 'Block', 300, defP(75)));
    if (kind === 'ramp') insertTop(W.step('ramp', 'Rampe', 300, defP(50), defP(85)));
    if (kind === 'free') insertTop(W.step('free', 'Frei', 60, 0, 0, { level: 50 }));
    if (kind === 'repeat') insertTop(W.group(4, [W.step('steady', 'Intervall', 180, defP(110)), W.step('steady', 'Erholung', 120, defP(55))]));
    refresh();
  }
  function convertUnit(to) {
    const w = cur(); if (w.unit === to) return;
    pushUndo();
    const f = W.S.ftp;
    const conv = st => { if (st.kind === 'free') return; for (const k of ['p0', 'p1']) st[k] = to === 'pct' ? Math.round(st[k] / f * 100) : Math.round(st[k] * f / 100 / 5) * 5; };
    w.items.forEach(it => it.items ? it.items.forEach(conv) : conv(it));
    w.unit = to; B.renderEditor(); touch();
    W.toast(to === 'pct' ? 'Umgestellt auf % FTP' : 'Umgestellt auf Watt');
  }
  function itemsClick(e) {
    if (e.target.closest('#emptyAdd')) { add('steady'); return; }
    const b = e.target.closest('button[data-a]');
    const row = e.target.closest('.it');
    if (!b) { if (row && B.sel !== row.dataset.sid) { B.sel = row.dataset.sid; document.querySelectorAll('#items .it').forEach(r => r.classList.toggle('sel', r.dataset.sid === B.sel)); renderChart(); } return; }
    const a = b.dataset.a, p = b.dataset.p || row?.dataset.path;
    if (a === 'more') { const sid = row.dataset.sid; B.open[sid] = !B.open[sid]; renderList(); if (B.open[sid]) row && document.querySelector(`.it[data-sid="${sid}"] input[data-f="cad"]`)?.focus(); return; }
    pushUndo();
    const w = cur();
    if (a === 'rm') { const [l, i] = listOf(p); l.splice(i, 1); }
    if (a === 'dup') { const [l, i] = listOf(p); const c = { ...l[i], id: W.nid() }; l.splice(i + 1, 0, c); B.sel = c.id; }
    if (a === 'gadd') { const g = w.items[+p]; const s = W.step('steady', 'Schritt', 60, defP(70)); g.items.push(s); B.sel = s.id; }
    if (a === 'ungroup') { const g = w.items[+p]; const flat = []; for (let r = 0; r < g.n; r++) g.items.forEach(s => flat.push({ ...s, id: W.nid(), name: g.n > 1 ? `${s.name} ${r + 1}/${g.n}` : s.name })); w.items.splice(+p, 1, ...flat); }
    if (a === 'gdup') { const c = JSON.parse(JSON.stringify(w.items[+p])); reid(c.items); c.id = W.nid(); w.items.splice(+p + 1, 0, c); }
    if (a === 'grm') { w.items.splice(+p, 1); }
    refresh();
  }
  let before = null;
  function itemsInput(e) {
    const t = e.target, f = t.dataset.f, p = t.dataset.p; if (!f) return;
    const w = cur(); const it = at(p); if (!it) return;
    if (f === 'name' || f === 'note') it[f] = t.value;
    else if (f === 'dur') { const d = W.parseDur(t.value); if (d > 0) it.dur = d; }
    else if (f === 'n') { const n = W.clamp(parseInt(t.value) || 1, 1, 50); it.n = n; }
    else if (f === 'cad') { const c = parseInt(t.value); if (c >= 30 && c <= 160) it.cad = c; else if (!t.value) delete it.cad; }
    else if (f === 'level') it.level = W.clamp(+t.value || 0, 0, 100);
    else { const v = W.clamp(+t.value || 0, 0, 2000); it[f] = v; if (f === 'p0' && it.kind === 'steady') it.p1 = v; }
    if (it.id) B.sel = it.id;
    renderChart(); touch();
    const row = t.closest('.it');
    if (row && it.kind !== 'free' && (f === 'p0' || f === 'p1')) {
      const avg = (W.toW(it.p0, w.unit) + W.toW(it.kind === 'ramp' ? it.p1 : it.p0, w.unit)) / 2;
      row.querySelector('.zs').style.background = W.zc(avg);
      row.querySelector('.kind').textContent = `${kindName[it.kind]} · ${W.ZN[W.zoneIdx(avg)]}`;
      const wv = row.querySelector('.wv'); if (wv) wv.textContent = w.unit === 'pct' ? Math.round(W.toW(it.p0, 'pct')) + ' W' : Math.round(it.p0 / W.S.ftp * 100) + ' %';
    }
  }
  function itemsChange(e) {
    if (before && before !== snap()) { B.undo.push(before); B.redo = []; updUndo(); }
    before = snap();
    const t = e.target;
    if (t.dataset.f === 'dur') { const it = at(t.dataset.p); if (it) t.value = W.fmt(it.dur); }
    if (t.dataset.f === 'n') renderList();
  }

  /* ---------- Ziehen in der Liste ---------- */
  let ldrag = null;
  function listDown(e) {
    const g = e.target.closest('[data-drag]'); if (!g) return;
    e.preventDefault();
    const p = g.dataset.drag, el = g.closest('.it,.grp');
    ldrag = { p, el, isGroup: el.classList.contains('grp'), target: null };
    el.classList.add('dragging');
    g.setPointerCapture?.(e.pointerId);
  }
  function clearDrop() { document.querySelectorAll('.drop-a,.drop-b,.drop-in').forEach(x => x.classList.remove('drop-a', 'drop-b', 'drop-in')); }
  function listMove(e) {
    if (!ldrag) return;
    clearDrop();
    const under = document.elementFromPoint(e.clientX, e.clientY);
    let tgt = under?.closest('#items .it,#items .grp');
    if (!tgt || tgt === ldrag.el || ldrag.el.contains(tgt)) { ldrag.target = null; return; }
    // Gruppe in Gruppe nicht möglich: dann auf die äußere Gruppe zielen
    if (ldrag.isGroup && tgt.classList.contains('it') && tgt.closest('.grp')) tgt = tgt.closest('.grp');
    const r = tgt.getBoundingClientRect();
    let pos = e.clientY < r.top + r.height / 2 ? 'b' : 'a';
    if (tgt.classList.contains('grp') && !ldrag.isGroup && e.clientY > r.top + 48 && e.clientY < r.bottom - 12) pos = 'in';
    tgt.classList.add(pos === 'in' ? 'drop-in' : 'drop-' + pos);
    ldrag.target = { p: tgt.dataset.path, pos, grp: tgt.classList.contains('grp') };
    const box = $('items').getBoundingClientRect();
    if (e.clientY > window.innerHeight - 60) window.scrollBy(0, 12); else if (e.clientY < 60 && box.top < 0) window.scrollBy(0, -12);
  }
  function listUp() {
    if (!ldrag) return;
    const d = ldrag; ldrag = null; d.el.classList.remove('dragging'); clearDrop();
    if (!d.target) return;
    pushUndo();
    const w = cur();
    const [sl, si] = listOf(d.p); const item = sl[si];
    // Ziel-Element merken, dann Quelle entfernen und Ziel neu finden
    const tgtItem = at(d.target.p);
    sl.splice(si, 1);
    let tpath = null;
    if (d.target.grp) tpath = String(w.items.indexOf(tgtItem)); else tpath = findPath(tgtItem.id);
    if (d.target.pos === 'in') { w.items[+tpath].items.push(item); }
    else {
      const [tl, ti] = listOf(tpath);
      tl.splice(d.target.pos === 'a' ? ti + 1 : ti, 0, item);
    }
    // leere Gruppen entfernen
    w.items = w.items.filter(it => it.kind !== 'repeat' || it.items.length);
    B.sel = item.kind === 'repeat' ? null : item.id;
    refresh();
  }

  /* ---------- Ziehen im Profil ---------- */
  let drag = null;
  const tip = (txt, X, Y) => { const t = $('eTip'); if (txt == null) { t.classList.add('hide'); return; } t.textContent = txt; t.style.left = X + 'px'; t.style.top = Y + 'px'; t.classList.remove('hide'); };
  function svgPt(e) { const svg = $('eProf'), r = svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  function profDown(e) {
    const tgt = e.target.closest('.hx,.hy,.blk'); if (!tgt) return;
    const segs = W.flatten(cur()), k = +tgt.dataset.k, s = segs[k]; if (!s) return;
    const st = at(findPath(s.sid)); if (!st) return;
    e.preventDefault();
    const pt = svgPt(e);
    drag = { mode: tgt.classList.contains('hx') ? 'dur' : tgt.classList.contains('hy') ? 'val' : 'move', st, k, x0: pt.x, y0: pt.y, dur0: st.dur, p00: st.p0, p10: st.p1, lvl0: st.level, snap: snap(), moved: false, segs, el: tgt };
    if (drag.mode === 'val' && st.kind === 'ramp') { const geo = chartGeo, a = segs.slice(0, k).reduce((q, x) => q + x.dur, 0); const mid = geo.x(a + s.dur / 2); drag.end = pt.x > mid ? 'p1' : 'p0'; }
    tgt.classList.add('act');
    $('eProf').setPointerCapture?.(e.pointerId);
    B.sel = st.id;
  }
  function profMove(e) {
    if (!drag) return;
    const pt = svgPt(e), geo = chartGeo, dx = pt.x - drag.x0, dy = pt.y - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    const st = drag.st, w = cur();
    if (drag.mode === 'dur') {
      const secPerPx = geo.span / geo.cw;
      st.dur = Math.max(15, Math.round((drag.dur0 + dx * secPerPx) / 15) * 15);
      renderChart(); tip(W.fmt(st.dur), pt.x, pt.y);
    } else if (drag.mode === 'val') {
      if (st.kind === 'free') { st.level = W.clamp(Math.round((drag.lvl0 - dy / 2) / 5) * 5, 0, 100); renderChart(); tip(`Widerstand ${st.level} %`, pt.x, pt.y); return; }
      const wPerPx = geo.maxW / (geo.H - geo.pb - geo.pt), dW = -dy * wPerPx;
      const d = w.unit === 'pct' ? dW / W.S.ftp * 100 : dW, sv = snapV();
      const nv = k0 => W.clamp(Math.round((k0 + d) / sv) * sv, 0, 2000);
      if (st.kind === 'ramp') { st[drag.end] = nv(drag.end === 'p0' ? drag.p00 : drag.p10); }
      else { st.p0 = st.p1 = nv(drag.p00); }
      const v = st.kind === 'ramp' ? st[drag.end] : st.p0;
      renderChart(); tip(w.unit === 'pct' ? `${v} % · ${Math.round(W.toW(v, 'pct'))} W` : `${v} W · ${Math.round(v / W.S.ftp * 100)} %`, pt.x, pt.y);
    } else {
      // Verschieben: Einfügeposition auf oberster Ebene bestimmen
      const t = geo.t0 + (pt.x - geo.pl) / geo.cw * geo.span;
      const w2 = cur(); let acc = 0, best = { idx: 0, t: 0 }, bd = Infinity;
      const bounds = [0]; w2.items.forEach(it => { acc += it.kind === 'repeat' ? it.items.reduce((a, s) => a + s.dur, 0) * it.n : it.dur; bounds.push(acc); });
      bounds.forEach((b, i) => { const dd = Math.abs(b - t); if (dd < bd) { bd = dd; best = { idx: i, t: b }; } });
      drag.insIdx = best.idx; drag.ins = best.t; renderChart();
      tip('Hier einfügen', pt.x, pt.y);
    }
  }
  function profUp() {
    if (!drag) return;
    const d = drag; drag = null; tip(null);
    if (!d.moved) { renderList(); renderChart(); return; }
    B.undo.push(d.snap); B.redo = []; updUndo();
    if (d.mode === 'move' && d.insIdx != null) {
      const w = cur(); const p = findPath(d.st.id); const top = Number(p.split('.')[0]);
      const item = w.items[top]; // ganze Gruppe wandert mit
      if (d.insIdx !== top && d.insIdx !== top + 1) { w.items.splice(top, 1); w.items.splice(d.insIdx > top ? d.insIdx - 1 : d.insIdx, 0, item); }
    }
    refresh();
  }

  /* ---------- Ereignisse ---------- */
  B.init = () => {
    $('lib').addEventListener('click', libClick);
    $('lib').addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'newW') B.newWorkout(); });
    $('presets').onclick = e => { const b = e.target.closest('button[data-p]'); if (!b) return; const w = W.fromPreset(+b.dataset.p); W.workouts.push(w); W.saveWorkouts(); W.toast(`„${w.name}“ zu deinen Trainings hinzugefügt`); openEditor(w.id); };
    $('wFtp').addEventListener('change', e => { const v = +e.target.value; if (v >= 50 && v <= 600) { W.S.ftp = v; W.saveSettings(); W.toast(`FTP auf ${v} W gesetzt`); B.renderLib(); } });
    $('wConn').onclick = () => W.connectTrainer();
    $('wDemo').onclick = () => W.toggleDemo();
    $('wDone').onclick = () => { W.S.welcomed = true; W.saveSettings(); renderWelcome(); };
    $('eBack').onclick = () => { location.hash = 'training'; };
    $('eName').addEventListener('focus', () => { before = snap(); });
    $('eName').addEventListener('input', e => { cur().name = e.target.value; touch(); });
    $('eName').addEventListener('change', () => { if (before && before !== snap()) { B.undo.push(before); B.redo = []; updUndo(); } });
    $('eUnit').onclick = e => { const b = e.target.closest('button[data-u]'); if (b) convertUnit(b.dataset.u); };
    $('eUndo').onclick = () => { const u = B.undo.pop(); if (!u) return; B.redo.push(snap()); restore(u); B.renderEditor(); touch(); };
    $('eRedo').onclick = () => { const r = B.redo.pop(); if (!r) return; B.undo.push(snap()); restore(r); B.renderEditor(); touch(); };
    $('eRide').onclick = () => { location.hash = 'fahren'; };
    document.querySelectorAll('[data-add]').forEach(b => b.onclick = () => add(b.dataset.add));
    const it = $('items');
    it.addEventListener('click', itemsClick);
    it.addEventListener('input', itemsInput);
    it.addEventListener('change', itemsChange);
    it.addEventListener('focusin', () => { before = snap(); });
    it.addEventListener('pointerdown', listDown);
    addEventListener('pointermove', listMove);
    addEventListener('pointerup', listUp);
    addEventListener('pointercancel', listUp);
    const svg = $('eProf');
    svg.addEventListener('pointerdown', profDown);
    svg.addEventListener('pointermove', profMove);
    svg.addEventListener('pointerup', profUp);
    svg.addEventListener('pointercancel', profUp);
    document.addEventListener('keydown', e => {
      if (W.view !== 'bearbeiten' || !(e.ctrlKey || e.metaKey) || /INPUT|TEXTAREA/.test(document.activeElement.tagName)) return;
      if (e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); $('eUndo').click(); }
      if ((e.key.toLowerCase() === 'z' && e.shiftKey) || e.key.toLowerCase() === 'y') { e.preventDefault(); $('eRedo').click(); }
    });
  };
  B.redrawChart = () => { if (cur()) renderChart(); };
})();
