/* Wattwerk – Start und Navigation */
(() => {
  const W = WW, $ = W.$;
  const VIEWS = ['training', 'bearbeiten', 'fahren', 'verlauf', 'einstellungen'];
  W.view = 'training';
  function route() {
    let v = (location.hash || '#training').slice(1);
    if (!VIEWS.includes(v)) v = 'training';
    if (v === 'bearbeiten' && !W.active()) v = 'training';
    const prev = W.view; W.view = v;
    document.querySelectorAll('.view').forEach(s => s.classList.toggle('on', s.id === 'v-' + v));
    const tab = v === 'bearbeiten' ? 'training' : v;
    document.querySelectorAll('nav.tabs a').forEach(a => { const on = a.dataset.v === tab; a.classList.toggle('on', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    if (prev !== v) window.scrollTo(0, 0);
    requestAnimationFrame(() => {
      if (v === 'training') W.builder.renderLib();
      if (v === 'bearbeiten') W.builder.renderEditor(prev !== v);
      if (v === 'fahren') W.renderRide();
      if (v === 'verlauf') W.history.render();
      if (v === 'einstellungen') W.settings.render();
    });
  }
  W.onSettings = () => { if (W.view === 'bearbeiten') W.builder.renderEditor(); if (W.view === 'fahren') W.renderRide(); };
  W.onDevices = () => { if (W.view === 'fahren') W.renderRide(); };

  W.settings.applyLook();
  W.builder.init(); W.ride.init(); W.history.init(); W.settings.init();
  $('btnT').onclick = W.connectTrainer; $('btnH').onclick = W.connectHr; $('btnD').onclick = W.toggleDemo;
  W.setDev('T', '', navigator.bluetooth ? 'Nicht verbunden' : 'Browser ohne Bluetooth');
  addEventListener('hashchange', route);
  const ro = new ResizeObserver(() => { if (W.view === 'bearbeiten') W.builder.redrawChart(); if (W.view === 'fahren') W.renderRide(); });
  ro.observe($('main'));
  route();
})();
