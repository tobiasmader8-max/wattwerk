/* Wattwerk – Einstellungen */
(() => {
  const W = WW, $ = W.$, IC = W.IC;
  const ST = W.settings = {};
  const save = () => { W.saveSettings(); };

  ST.applyLook = () => {
    const S = W.S, root = document.documentElement;
    if (S.theme === 'auto') { if (root.dataset.ww) { root.removeAttribute('data-theme'); delete root.dataset.ww; } }
    else { root.dataset.theme = S.theme; root.dataset.ww = '1'; }
    root.style.setProperty('--acc', S.accent);
    // dunklere Variante für Hover
    const n = parseInt(S.accent.slice(1), 16), d = c => Math.max(0, Math.round(c * .88));
    root.style.setProperty('--accHover', '#' + [n >> 16, (n >> 8) & 255, n & 255].map(d).map(c => c.toString(16).padStart(2, '0')).join(''));
  };

  function renderZones() {
    const S = W.S, z = S.zones;
    $('zrows').innerHTML = W.ZN.map((nm, i) => {
      const lo = i === 0 ? 0 : z[i - 1], hi = i < 6 ? z[i] : null;
      return `<div class="zr"><input type="color" data-zc="${i}" value="${S.zoneColors[i]}" aria-label="Farbe ${nm}"><span>Z${i + 1} ${nm} <span class="mute small">ab ${lo} %</span></span>${hi != null ? `<label>bis %<input type="number" data-zb="${i}" min="10" max="300" value="${hi}" inputmode="numeric"></label>` : '<span></span>'}</div>`;
    }).join('');
  }
  function renderMetrics() {
    $('mlist').innerHTML = W.S.metrics.map((m, i) => `<div class="ml"><label class="ck"><input type="checkbox" data-mk="${i}"${m.on ? ' checked' : ''}> ${W.METRICS[m.k]}</label>
      <button class="q ic" data-mu="${i}" aria-label="Nach oben"${i === 0 ? ' disabled' : ''}>${IC.up}</button><button class="q ic" data-md="${i}" aria-label="Nach unten"${i === W.S.metrics.length - 1 ? ' disabled' : ''}>${IC.dn}</button></div>`).join('');
  }
  ST.render = () => {
    const S = W.S;
    $('sFtp').value = S.ftp; $('sHrMax').value = S.hrMax; $('sHrRest').value = S.hrRest; $('sWeight').value = S.weight; $('sWp').value = S.wp;
    $('sWkg').textContent = `${W.dec(S.ftp / S.weight, 2)} W/kg an der Schwelle`;
    renderZones(); renderMetrics();
    $('sGw').value = S.graphWindow;
    $('sSnd').checked = S.sound.on; $('sVol').value = Math.round(S.sound.vol * 100); $('sCd').checked = S.sound.countdown; $('sSpeak').checked = S.sound.speak;
    $('sSpeakHelp').classList.toggle('hide', !!window.speechSynthesis);
    document.querySelectorAll('#sTheme button').forEach(b => b.classList.toggle('on', b.dataset.t === S.theme));
    $('sAcc').innerHTML = W.ACCENTS.map(([c, n]) => `<button style="background:${c}" data-c="${c}" class="${S.accent === c ? 'on' : ''}" title="${n}" aria-label="${n}"></button>`).join('');
  };
  const num = (id, k, lo, hi) => $(id).addEventListener('change', e => { const v = +e.target.value; if (v >= lo && v <= hi) { W.S[k] = v; save(); ST.render(); W.onSettings?.(); } else { e.target.value = W.S[k]; W.toast(`Bitte einen Wert zwischen ${lo} und ${hi} eingeben`); } });
  let resetArm = false;
  ST.init = () => {
    num('sFtp', 'ftp', 50, 600); num('sHrMax', 'hrMax', 120, 230); num('sHrRest', 'hrRest', 30, 100); num('sWeight', 'weight', 30, 200); num('sWp', 'wp', 5, 40);
    $('zrows').addEventListener('input', e => {
      const t = e.target;
      if (t.dataset.zc != null) { W.S.zoneColors[+t.dataset.zc] = t.value; save(); W.onSettings?.(); }
    });
    $('zrows').addEventListener('change', e => {
      const t = e.target; if (t.dataset.zb == null) return;
      const i = +t.dataset.zb, z = W.S.zones.slice(); z[i] = +t.value;
      if (z.some((v, k) => k && v <= z[k - 1])) { W.toast('Die Grenzen müssen von Zone zu Zone steigen'); renderZones(); return; }
      W.S.zones = z; save(); renderZones(); W.onSettings?.();
    });
    $('zReset').onclick = () => { W.S.zones = W.DEF.zones.slice(); W.S.zoneColors = W.DEF.zoneColors.slice(); save(); renderZones(); W.onSettings?.(); W.toast('Zonen zurückgesetzt'); };
    $('mlist').addEventListener('click', e => {
      const b = e.target.closest('button'); const m = W.S.metrics;
      if (b?.dataset.mu) { const i = +b.dataset.mu; [m[i - 1], m[i]] = [m[i], m[i - 1]]; }
      else if (b?.dataset.md) { const i = +b.dataset.md; [m[i + 1], m[i]] = [m[i], m[i + 1]]; }
      else return;
      save(); renderMetrics();
    });
    $('mlist').addEventListener('change', e => { const i = e.target.dataset.mk; if (i != null) { W.S.metrics[+i].on = e.target.checked; save(); } });
    $('sGw').onchange = e => { W.S.graphWindow = e.target.value; save(); };
    $('sSnd').onchange = e => { W.S.sound.on = e.target.checked; save(); };
    $('sVol').oninput = e => { W.S.sound.vol = +e.target.value / 100; save(); };
    $('sCd').onchange = e => { W.S.sound.countdown = e.target.checked; save(); };
    $('sSpeak').onchange = e => { W.S.sound.speak = e.target.checked; save(); };
    $('sTest').onclick = () => { W.beep(740, .12); setTimeout(() => W.beep(1046, .3, .22), 250); if (W.S.sound.speak) setTimeout(() => W.say('Nächstes Intervall: VO2max, 290 Watt'), 500); if (!W.S.sound.on) W.toast('Töne sind ausgeschaltet'); };
    $('sTheme').onclick = e => { const b = e.target.closest('button[data-t]'); if (!b) return; W.S.theme = b.dataset.t; save(); ST.applyLook(); ST.render(); W.onSettings?.(); };
    $('sAcc').onclick = e => { const b = e.target.closest('button[data-c]'); if (!b) return; W.S.accent = b.dataset.c; save(); ST.applyLook(); ST.render(); };
    $('sExport').onclick = () => W.download(`wattwerk-sicherung-${new Date().toLocaleDateString('sv')}.json`, W.exportAll(), 'application/json');
    $('sCopy').onclick = async () => { try { await navigator.clipboard.writeText(W.exportAll()); W.toast('Sicherung in die Zwischenablage kopiert'); } catch { W.toast('Kopieren wurde vom Browser blockiert'); } };
    $('sImport').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      try { W.importAll(await f.text()); W.toast('Sicherung geladen'); setTimeout(() => location.reload(), 600); }
      catch (err) { W.toast('Import fehlgeschlagen: ' + err.message); }
      e.target.value = '';
    };
    $('sReset').onclick = () => {
      if (!resetArm) { resetArm = true; $('sReset').textContent = 'Wirklich alles löschen – nochmal tippen'; setTimeout(() => { resetArm = false; $('sReset').textContent = 'Alle Daten löschen'; }, 4000); return; }
      W.resetAll(); location.reload();
    };
  };
})();
