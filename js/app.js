/* Wattwerk – Start und Navigation */
(() => {
  const W = WW, $ = W.$;
  const VIEWS = ['training', 'bearbeiten', 'fahren', 'verlauf', 'auswertung', 'einstellungen'];
  W.view = 'training';
  function route() {
    let [v, arg] = (location.hash || '#training').slice(1).split('/');
    if (!VIEWS.includes(v)) v = 'training';
    if (v === 'auswertung' && !W.hist().some(r => String(r.id) === arg)) { location.replace('#verlauf'); return; }
    if (v === 'bearbeiten' && !W.active()) v = 'training';
    const prev = W.view, prevArg = W.viewArg; W.view = v; W.viewArg = arg;
    document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
    const tab = v === 'bearbeiten' ? 'training' : v === 'auswertung' ? 'verlauf' : v;
    document.querySelectorAll('nav.tabs a').forEach(a => { const on = a.dataset.v === tab; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    if (prev !== v || prevArg !== arg) window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      if (v === 'training') W.builder.renderLib();
      if (v === 'bearbeiten') W.builder.renderEditor(prev !== v);
      if (v === 'fahren') W.renderRide();
      if (v === 'verlauf') W.history.render();
      if (v === 'auswertung') W.report.render(arg);
      if (v === 'einstellungen') W.settings.render();
    });
  }
  W.onSettings = () => { if (W.view === 'bearbeiten') W.builder.renderEditor(); if (W.view === 'fahren') W.renderRide(); };
  const sideDots = () => ['T', 'H'].forEach(k => { const d = $('dev' + k), o = $('so' + k); o.classList.toggle('on', d.classList.contains('on') || $('devD').classList.contains('on')); o.classList.toggle('busy', d.classList.contains('busy')); });
  W.onDevices = () => { sideDots(); if (W.view === 'fahren') W.renderRide(); };
  // Seitenleiste ein- und ausblenden
  const setSide = (off, save = true) => {
    document.body.classList.toggle('side-off', off);
    $('sideT').setAttribute('aria-expanded', String(!off));
    if (save) W.ls.set('side', off ? 'off' : 'on');
  };
  setSide(W.ls.get('side', 'on') === 'off', false);
  $('sideT').onclick = () => { setSide(true); $('sideO').focus(); };
  $('sideO').onclick = () => { setSide(false); $('sideT').focus(); };
  addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'b' && !e.target.closest('input,textarea,select,[contenteditable]')) { e.preventDefault(); setSide(!document.body.classList.contains('side-off')); }
  });

  W.settings.applyLook();
  W.builder.init(); W.ride.init(); W.history.init(); W.report.init(); W.settings.init();
  $('btnT').onclick = W.connectTrainer; $('btnH').onclick = W.connectHr; $('btnD').onclick = W.toggleDemo;
  W.setDev('T', '', navigator.bluetooth ? 'Nicht verbunden' : 'Browser ohne Bluetooth');
  addEventListener('hashchange', route);
  const ro = new ResizeObserver(() => { if (W.view === 'bearbeiten') W.builder.redrawChart(); if (W.view === 'fahren') W.renderRide(); if (W.view === 'auswertung') W.report.redraw(); if (W.view === 'verlauf') W.report.fitness(); });
  ro.observe($('main'));
  route();
})();
