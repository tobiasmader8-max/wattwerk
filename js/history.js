/* Wattwerk – Verlauf und Detailansicht */
(() => {
  const W = WW, $ = W.$, esc = W.esc, IC = W.IC;
  const H = W.history = {};
  let shown = null;
  const dt = d => new Date(d).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  const step = r => r.step || 5;

  H.render = () => {
    const h = W.hist();
    const wk = Date.now() - 7 * 864e5, last7 = h.filter(r => r.date > wk);
    $('totals').innerHTML = [[h.length, h.length === 1 ? 'Einheit' : 'Einheiten'], [W.dec(h.reduce((a, r) => a + r.dur, 0) / 3600, 1), 'Stunden gesamt'], [last7.reduce((a, r) => a + r.tss, 0), 'TSS letzte 7 Tage'], [h.reduce((a, r) => a + r.kj, 0).toLocaleString('de-DE'), 'kJ gesamt']]
      .map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');
    $('totals').classList.toggle('hide', !h.length);
    $('hist').innerHTML = h.length ? h.map((r, i) => `<button class="hc" data-i="${i}" style="--hz:${W.zc(r.np, r.ftp)}">
        <h3>${esc(r.name)}</h3><span class="small mute">${dt(r.date)}${r.aborted ? ' · vorzeitig beendet' : ''}</span>
        ${W.miniSvg(r.segs || [], r.trace, r.hrTrace, step(r))}
        <span class="k"><span><b>${W.fmt(r.dur)}</b><span>Dauer</span></span><span><b>${r.avg}</b><span>Ø W</span></span><span><b>${r.hr ?? '–'}</b><span>Ø Puls</span></span><span><b>${r.tss}</b><span>TSS</span></span></span></button>`).join('')
      : `<div class="empty" style="grid-column:1/-1">Noch keine Fahrten. Nach deinem ersten Training findest du hier Leistung, Puls und Belastung.<button class="p" onclick="location.hash='fahren'">${IC.play} Zum Fahren</button></div>`;
  };
  H.openDetail = (r, fresh) => {
    shown = r;
    $('dTitle').textContent = fresh ? 'Einheit abgeschlossen' : r.name;
    $('dSub').textContent = `${fresh ? r.name + ' · ' : ''}${dt(r.date)}${r.aborted ? ' · vorzeitig beendet' : ''}`;
    $('dStats').innerHTML = [[W.fmt(r.dur), 'Dauer'], [r.avg + ' W', 'Ø Leistung'], [r.np + ' W', 'Normalisiert'], [r.max + ' W', 'Maximum'], [r.kj, 'kJ'], [r.tss, 'TSS'], [r.hr ? `${r.hr} / ${r.hrMax}` : '–', 'Puls Ø / max'], [r.cad ?? '–', 'Ø Kadenz']]
      .map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');
    $('dDel').classList.toggle('hide', !!fresh);
    const d = $('dlg'); try { d.showModal(); } catch { d.setAttribute('open', ''); }
    requestAnimationFrame(() => W.drawProfile($('dProf'), r.segs || [], { trace: r.trace, hr: r.hrTrace, step: step(r) }));
  };
  function tcx() {
    const r = shown; if (!r) return;
    const st = step(r), t0 = r.date;
    const pts = r.trace.map((p, i) => { const h = r.hrTrace?.[i], c = r.cadTrace?.[i]; return `<Trackpoint><Time>${new Date(t0 + i * st * 1000).toISOString()}</Time>${h ? `<HeartRateBpm><Value>${h}</Value></HeartRateBpm>` : ''}${c ? `<Cadence>${c}</Cadence>` : ''}<Extensions><ns3:TPX><ns3:Watts>${p}</ns3:Watts></ns3:TPX></Extensions></Trackpoint>`; }).join('');
    const xml = `<?xml version="1.0" encoding="UTF-8"?><TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2"><Activities><Activity Sport="Biking"><Id>${new Date(t0).toISOString()}</Id><Lap StartTime="${new Date(t0).toISOString()}"><TotalTimeSeconds>${r.dur}</TotalTimeSeconds><DistanceMeters>0</DistanceMeters><Calories>${r.kj}</Calories>${r.hr ? `<AverageHeartRateBpm><Value>${r.hr}</Value></AverageHeartRateBpm>` : ''}<Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod><Track>${pts}</Track></Lap><Notes>${esc(r.name)}</Notes></Activity></Activities></TrainingCenterDatabase>`;
    W.download(`wattwerk-${new Date(t0).toLocaleDateString('sv')}.tcx`, xml, 'application/xml');
  }
  let delArm = false;
  H.init = () => {
    $('hist').addEventListener('click', e => { const b = e.target.closest('.hc'); if (b) H.openDetail(W.hist()[+b.dataset.i]); });
    $('dOk').onclick = () => { $('dlg').close(); };
    $('dX').onclick = () => { $('dlg').close(); };
    $('dlg').addEventListener('close', () => { delArm = false; $('dDel').innerHTML = `${IC.trash} Löschen`; if (W.view === 'verlauf') H.render(); });
    $('dTcx').onclick = tcx;
    $('dDel').onclick = () => {
      if (!delArm) { delArm = true; $('dDel').textContent = 'Wirklich löschen'; return; }
      W.saveHist(W.hist().filter(r => r.id !== shown.id)); $('dlg').close(); H.render(); W.toast('Einheit gelöscht');
    };
  };
  W.download = (name, text, type) => {
    try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); W.toast(`${name} erstellt`); }
    catch { W.toast('Download nicht möglich'); }
  };
})();
