/* Wattwerk – Seite „Auswertung“ und Fitness-Kurve im Verlauf */
(() => {
  const W = WW, $ = W.$, esc = W.esc, IC = W.IC;
  const RP = W.report = {};
  let rec = null, A = null, delArm = false;
  const pc = x => Math.round(x * 100) + ' %';
  const kv = (b, s, t) => `<div${t ? ` title="${t}"` : ''}><b>${b}</b><span>${s}</span></div>`;
  const card = (title, body, cls = '') => `<section class="card asec ${cls}"><h3>${title}</h3>${body}</section>`;
  const help = t => `<p class="help">${t}</p>`;
  const bars = rows => `<div class="bars">${rows.map(r => `<div class="br"><span class="bl">${r.l}</span><span class="bt"><i style="width:${(r.f * 100).toFixed(1)}%;background:${r.c}"></i></span><span class="bv">${r.v}</span></div>`).join('')}</div>`;
  const stack = parts => `<div class="stack">${parts.filter(p => p.f > 0).map(p => `<i style="flex:${p.f};background:${p.c}"></i>`).join('')}</div><div class="slg">${parts.map(p => `<span><i style="background:${p.c}"></i>${p.l}<b>${p.v ?? pc(p.f)}</b></span>`).join('')}</div>`;
  const HRC = ['#f6b4b6', '#ef8d90', '#e8636a', '#d63c44', '#a81d26'];
  const HRN = ['Z1 Erholung', 'Z2 Grundlage', 'Z3 Aerob', 'Z4 Schwelle', 'Z5 Maximal'], HRR = ['unter 60 %', '60–70 %', '70–80 %', '80–90 %', 'ab 90 %'];
  const formText = t => t > 5 ? 'erholt und bereit für harte Einheiten' : t >= -10 ? 'ausgewogen, du baust Fitness auf' : t >= -30 ? 'du trainierst gerade hart, plane Erholung ein' : 'sehr hohe Ermüdung, gönn dir Ruhe';
  const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(Math.round(v));

  RP.render = id => {
    rec = W.hist().find(r => String(r.id) === String(id)); if (!rec) return;
    A = W.analyze(rec); delArm = false;
    const S = W.S, L = A.load, kg = A.kg, n = A.n || 1, zc = S.zoneColors;
    $('aTitle').textContent = rec.name;
    $('aSub').textContent = W.history.dt(rec.date) + (rec.aborted ? ' · vorzeitig beendet' : '');
    $('aDel').innerHTML = `${IC.trash} Löschen`;
    const out = [];

    /* Fazit */
    out.push(card('Kurzfazit', `<div class="sum">${A.summary.map(t => `<p>${esc(t)}</p>`).join('')}</div>
      <div class="stats">${kv(W.fmt(A.n), 'Dauer')}${kv(Math.round(L.np) + ' W', 'Normalisierte Leistung')}${kv(Math.round(L.tss), 'TSS')}${kv(W.dec(L.IF, 2), 'Intensität (IF)')}${kv(A.hasHr ? Math.round(A.hr.avg) : '–', 'Ø Puls')}${kv(Math.round(A.energy.kcal), 'kcal')}</div>`, 'full'));

    /* Graph */
    out.push(card('Leistung und Puls', `<div class="gbar"><span class="lg"><i class="z"></i>Ziel</span><span class="lg"><i></i>Leistung</span>${A.hasHr ? '<span class="lg"><i class="h"></i>Puls</span>' : ''}<span class="lg"><i class="wb"></i>W′-Balance</span></div>
      <svg class="prof" id="aProf" role="img" aria-label="Verlauf von Leistung und Puls"></svg>
      <svg class="wbal" id="aWb" role="img" aria-label="W′-Balance über die Zeit"></svg>`, 'full'));

    /* Belastung */
    out.push(card('Belastung', `<div class="stats">${kv(Math.round(L.avg) + ' W', 'Ø Leistung')}${kv(Math.round(L.max) + ' W', 'Maximum')}${kv(Math.round(L.kj), 'Arbeit kJ')}${kv(W.dec(L.vi, 2), 'Variabilität (VI)')}${kv(W.dec(L.avg / kg, 2), 'Ø W/kg')}${kv(W.dec(L.np / kg, 2), 'NP W/kg')}</div>
      ${help(`IF ist NP geteilt durch deine FTP von ${A.ftp} W. VI nahe 1,0 heißt gleichmäßig gefahren, über 1,1 sehr wechselhaft.`)}`));

    /* Aerob und anaerob */
    const F = A.aer.focus;
    out.push(card('Aerob und anaerob', `${stack([{ l: 'Grundlage', f: F[0], c: zc[1] }, { l: 'Hoch aerob', f: F[1], c: zc[3] }, { l: 'Anaerob', f: F[2], c: zc[5] }])}
      <div class="stats">${kv(W.fmt(A.aer.aerT), 'unter FTP (aerob)')}${kv(W.fmt(A.aer.anT), 'über FTP (anaerob)')}${kv(W.dec(A.aer.anKj, 1), 'kJ über FTP')}</div>
      ${help('Der Balken zeigt, wo die Trainingsbelastung entstanden ist, gewichtet nach Intensität. Über der FTP arbeitet der Körper zunehmend anaerob und leert den W′-Speicher.')}`));

    /* Leistungszonen */
    out.push(card('Leistungszonen', bars(A.pz.map((t, i) => ({ l: `Z${i + 1} ${W.ZN[i]}`, f: t / n, c: zc[i], v: `${W.fmt(t)} · ${pc(t / n)}` })))
      + help(`Grenzen in % deiner FTP: ${S.zones.join(' · ')}. Anpassen in den Einstellungen.`)));

    /* Pulsbereiche */
    if (A.hasHr) {
      const H = A.hr, hn = H.zones.reduce((a, b) => a + b, 0) || 1;
      out.push(card('Pulsbereiche', bars(H.zones.map((t, i) => ({ l: `${HRN[i]} <small>${HRR[i]}</small>`, f: t / hn, c: HRC[i], v: `${W.fmt(t)} · ${pc(t / hn)}` })))
        + `<div class="stats">${kv(`${Math.round(H.avg)}`, `Ø Puls · ${Math.round(H.pctAvg)} % max`)}${kv(`${Math.round(H.max)}`, `Max Puls · ${Math.round(H.pctMax)} % max`)}${kv(Math.round(H.trimp), 'TRIMP (Edwards)')}</div>`
        + help(`Bereiche nach Karvonen in % deiner Herzfrequenzreserve (Ruhepuls ${A.hrRest}, Max ${A.hrMax}). TRIMP misst die Herz-Kreislauf-Belastung.`)));
      const dec = H.decoupling, dv = dec == null ? null : dec < 5 ? ['gut', 'ok'] : dec < 8 ? ['mittel', 'mid'] : ['hoch', 'bad'];
      out.push(card('Ausdauer', `<div class="stats">${kv(W.dec(H.ef, 2), 'Efficiency Factor (NP/Puls)')}
        ${kv(dec == null ? '–' : `${W.dec(dec, 1)} % <em class="tag ${dv[1]}">${dv[0]}</em>`, 'Aerobe Entkopplung')}
        ${kv(H.drift ? `${sgn(H.drift.bpm)} bpm` : '–', H.drift ? `Pulsdrift bei ${sgn(H.drift.pw)} % Leistung` : 'Pulsdrift')}
        ${kv(H.recovery ? `−${Math.round(H.recovery.avg)} bpm` : '–', H.recovery ? `Puls-Erholung in 60 s · ${H.recovery.n} Intervalle` : 'Puls-Erholung in 60 s')}</div>
        ${help('Entkopplung vergleicht Leistung pro Herzschlag in der ersten und zweiten Hälfte, unter 5 % gilt als stabile Grundlagenausdauer. Ein höherer Efficiency Factor über Wochen bei ähnlichen Einheiten zeigt aerobe Fortschritte. Puls-Erholung: wie stark der Puls 60 s nach harten Intervallen fällt, mehr ist besser.')}
        ${dec == null ? help('Entkopplung und Drift gibt es ab 20 Minuten Fahrt mit Puls.') : ''}`));
    } else out.push(card('Pulsbereiche und Ausdauer', help('Mit Pulsgurt siehst du hier Pulsbereiche nach Karvonen, TRIMP, Efficiency Factor, aerobe Entkopplung, Pulsdrift und Puls-Erholung.')));

    /* Spitzenleistungen und Schätzungen */
    out.push(card('Spitzenleistungen', `<table class="tbl"><thead><tr><th>Dauer</th><th>Watt</th><th>W/kg</th><th>% FTP</th></tr></thead><tbody>${A.peaks.map(p => `<tr><td>${p.l}</td>${p.w ? `<td>${Math.round(p.w)}</td><td>${W.dec(p.w / kg, 2)}</td><td>${Math.round(p.w / A.ftp * 100)}</td>` : '<td colspan="3" class="mute">Fahrt zu kurz</td>'}</tr>`).join('')}</tbody></table>`));
    const E = A.est;
    out.push(card('Schätzungen', `<div class="stats">${kv(E.ftp ? Math.round(E.ftp) + ' W' : '–', 'FTP aus 20 min')}${kv(E.vo2 ? W.dec(E.vo2, 1) : '–', 'VO2max ml/kg/min')}</div>
      ${help(`FTP: 95 % deiner besten 20 Minuten${E.ftp ? `, eingestellt sind ${A.ftp} W` : ', ab 20 Minuten Fahrt'}. VO2max nach ACSM aus der besten 5-Minuten-Leistung (${kg} kg). In Intervall-Einheiten ohne Ausbelastung sind beide eher eine Untergrenze.`)}`));

    /* W′-Balance */
    const WB = A.wbal;
    out.push(card('W′-Balance', `<div class="stats">${kv(Math.round(WB.min) + ' %', 'tiefster Stand')}${kv(WB.dips, 'mal unter 50 %')}${kv(W.dec(A.wpJ / 1000, 0) + ' kJ', 'W′ angenommen')}</div>
      ${help(`Modell nach Skiba mit CP = FTP. W′ ist der Energiespeicher über der Schwelle, er leert sich über ${A.ftp} W und füllt sich darunter wieder.${WB.empty ? ' Der Speicher lief rechnerisch leer: dein W′ oder deine FTP sind vermutlich höher als eingestellt.' : ''}`)}`));

    /* Energie */
    const EN = A.energy;
    out.push(card('Energie', `<div class="stats">${kv(Math.round(EN.kcal), 'kcal verbraucht')}${kv(Math.round(EN.carbG) + ' g', 'Kohlenhydrate')}${kv(Math.round(EN.fatG) + ' g', 'Fett')}</div>
      ${stack([{ l: 'Kohlenhydrate', f: EN.carbShare, c: zc[3] }, { l: 'Fett', f: 1 - EN.carbShare, c: zc[1] }])}
      ${help('Schätzung bei 24 % Wirkungsgrad. Je höher die Intensität, desto größer der Kohlenhydratanteil. Ab etwa 60 bis 90 Minuten lohnt Nachschub während der Fahrt.')}`));

    /* Kadenz */
    if (A.cad) { const C = A.cad;
      out.push(card('Kadenz', `<div class="stats">${kv(Math.round(C.avg), 'Ø U/min')}${kv(C.hit != null ? pc(C.hit) : '–', 'Kadenz-Ziel getroffen (±5)')}</div>
        ${stack([{ l: 'unter 70', f: C.low, c: zc[0] }, { l: '70–90', f: C.mid, c: zc[2] }, { l: 'über 90', f: C.high, c: zc[4] }])}`)); }

    /* Fitness und Form am Tag der Fahrt */
    const fs = W.fitness(W.hist(), rec.date), f = fs[fs.length - 1];
    if (f) out.push(card('Fitness und Form', `<div class="stats">${kv(Math.round(f.ctl), 'Fitness (CTL)')}${kv(Math.round(f.atl), 'Ermüdung (ATL)')}${kv(sgn(f.tsb), 'Form (TSB)')}</div>
      ${help(`Stand nach dieser Fahrt: ${formText(f.tsb)}. Fitness ist dein TSS im Schnitt der letzten 6 Wochen, Ermüdung der letzten 7 Tage. Die Kurve dazu findest du im Verlauf.`)}`));

    /* Intervalle */
    out.push(card('Intervalle', `<div class="tscroll"><table class="tbl"><thead><tr><th>Abschnitt</th><th>Dauer</th><th>Ziel</th><th>Ø W</th><th>Treffer</th><th>Ø Puls</th><th>Max</th><th>Kadenz</th></tr></thead><tbody>${A.ints.map(it => `<tr${it.skipped ? ' class="mute"' : ''}><td><i class="zd" style="background:${it.free ? W.FREE_COLOR : W.zc(it.target, A.ftp)}"></i>${esc(it.name || '–')}</td><td>${W.fmt(it.dur)}</td><td>${it.free ? 'frei' : Math.round(it.target) + ' W'}</td>${it.skipped ? '<td colspan="5">übersprungen</td>' : `<td>${Math.round(it.avg)} W</td><td>${it.acc != null ? `<span class="${Math.abs(it.acc - 100) <= 5 ? 'okc' : 'midc'}">${Math.round(it.acc)} %</span>` : '–'}</td><td>${it.hr ? Math.round(it.hr) : '–'}</td><td>${it.hrMax ?? '–'}</td><td>${it.cad ? Math.round(it.cad) + (it.cadTarget ? ` / ${it.cadTarget}` : '') : '–'}</td>`}</tr>`).join('')}</tbody></table></div>`, 'full'));

    out.push(`<p class="help disc">Schätzwerte aus Standardformeln (Coggan, Karvonen, Edwards, Skiba, ACSM, Banister), keine medizinische Diagnose.</p>`);
    $('aBody').innerHTML = `<div class="agrid">${out.join('')}</div>`;
    requestAnimationFrame(RP.redraw);
  };

  RP.redraw = () => {
    if (!rec || !A || W.view !== 'auswertung') return;
    const st = rec.step || 5;
    const g = W.drawProfile($('aProf'), rec.segs || [], { trace: rec.trace, hr: rec.hrTrace, step: st });
    const svg = $('aWb'), Wd = svg.clientWidth || 600, H = 64, tr = A.wbal.trace;
    const y = v => 4 + (100 - v) / 100 * (H - 8);
    const pts = tr.map((v, i) => `${g.x(i * st).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    svg.setAttribute('viewBox', `0 0 ${Wd} ${H}`);
    svg.innerHTML = `<line class="grid" x1="${g.pl}" x2="${g.pl + g.cw}" y1="${y(50)}" y2="${y(50)}" stroke-dasharray="4 4"/><text x="${g.pl + g.cw + 6}" y="${y(100) + 8}">100 %</text><text x="${g.pl + g.cw + 6}" y="${y(50) + 4}">50 %</text>`
      + (tr.length > 1 ? `<polygon class="wbf" points="${g.x(0)},${y(0)} ${pts} ${g.x((tr.length - 1) * st)},${y(0)}"/><polyline class="wbl" points="${pts}"/>` : '');
  };

  /* Fitness-Kurve im Verlauf: letzte 90 Tage */
  RP.fitness = () => {
    const el = $('fit'), h = W.hist();
    if (!h.length) { el.classList.add('hide'); return; }
    el.classList.remove('hide');
    const all = W.fitness(h), s = all.slice(-90), last = all[all.length - 1];
    el.innerHTML = `<div class="fhead"><div><h3>Fitness und Form</h3><p class="sec small">Form ${sgn(last.tsb)}: ${formText(last.tsb)}</p></div>
      <div class="fk"><span><i style="background:var(--acc)"></i>Fitness <b>${Math.round(last.ctl)}</b></span><span><i style="background:var(--mute)"></i>Ermüdung <b>${Math.round(last.atl)}</b></span><span><i class="fb"></i>Form <b>${sgn(last.tsb)}</b></span></div></div>
      <svg class="fsvg" id="fSvg" role="img" aria-label="Fitness, Ermüdung und Form der letzten 90 Tage"></svg>`;
    const svg = $('fSvg'), Wd = svg.clientWidth || 600, H = 160, pb = 20, pt = 8;
    const hi = Math.max(10, ...s.map(d => Math.max(d.ctl, d.atl))), lo = Math.min(0, ...s.map(d => d.tsb));
    const x = i => s.length > 1 ? i / (s.length - 1) * (Wd - 36) : 0, y = v => pt + (hi - v) / (hi - lo) * (H - pb - pt);
    const line = k => s.map((d, i) => `${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join(' ');
    const bw = Math.max(1, (Wd - 36) / Math.max(1, s.length) - 1);
    let g = `<line class="grid" x1="0" x2="${Wd - 36}" y1="${y(0)}" y2="${y(0)}"/><text x="${Wd - 30}" y="${y(0) + 4}">0</text><text x="${Wd - 30}" y="${y(hi) + 8}">${Math.round(hi)}</text>`;
    s.forEach((d, i) => { if (d.tsb) g += `<rect class="${d.tsb > 0 ? 'fpos' : 'fneg'}" x="${(x(i) - bw / 2).toFixed(1)}" width="${bw.toFixed(1)}" y="${Math.min(y(0), y(d.tsb)).toFixed(1)}" height="${Math.abs(y(d.tsb) - y(0)).toFixed(1)}"/>`; });
    g += `<polyline class="fatl" points="${line('atl')}"/><polyline class="fctl" points="${line('ctl')}"/>`;
    const lab = i => new Date(s[i].d).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
    g += `<text x="0" y="${H - 4}">${lab(0)}</text><text x="${Wd - 36}" y="${H - 4}" text-anchor="end">${lab(s.length - 1)}</text>`;
    svg.setAttribute('viewBox', `0 0 ${Wd} ${H}`); svg.innerHTML = g;
  };

  RP.init = () => {
    $('aBack').onclick = () => { location.hash = 'verlauf'; };
    $('aTcx').onclick = () => W.history.tcx(rec);
    $('aDel').onclick = () => {
      if (!delArm) { delArm = true; $('aDel').textContent = 'Wirklich löschen'; return; }
      W.history.del(rec.id); location.hash = 'verlauf';
    };
  };
})();
