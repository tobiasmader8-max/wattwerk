/* Wattwerk – Bluetooth: Smarttrainer (FTMS + Wahoo), Pulsgurt, Demo */
(() => {
  const W = WW, $ = W.$;
  const UUID = { ftms: 0x1826, ibd: 0x2ad2, fcp: 0x2ad9, prange: 0x2ad8, rrange: 0x2ad6, cps: 0x1818, cpm: 0x2a63, hrs: 0x180d, hrm: 0x2a37, wahoo: 'a026e005-0a7d-4ab3-97fa-f1500f9feb8b' };
  const live = W.live = { power: null, cad: null, spd: null, hr: null, tP: -1e9, tC: -1e9, tH: -1e9 };
  W.fresh = k => performance.now() - live['t' + k] < (k === 'H' ? 5000 : 3000);

  // Ziel: {erg:Watt} | {free:Stufe 0–100} | null
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  class Trainer {
    constructor() { this.q = Promise.resolve(); this.cp = null; this.kind = null; this.target = null; this.crank = null; this.retries = 0; }
    async connect() {
      if (!navigator.bluetooth) throw new Error('nobt');
      this.dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [UUID.ftms] }, { services: [UUID.cps] }, { namePrefix: 'KICKR' }, { namePrefix: 'Wahoo' }], optionalServices: [UUID.ftms, UUID.cps, UUID.hrs, 'device_information'] });
      this.dev.addEventListener('gattserverdisconnected', () => this.lost());
      await this.setup();
    }
    async setup() {
      W.setDev('T', 'busy', 'Verbinde mit ' + (this.dev.name || 'Trainer') + ' …');
      const srv = await this.dev.gatt.connect();
      let ftms = null, cps = null;
      try { ftms = await srv.getPrimaryService(UUID.ftms); } catch {}
      try { cps = await srv.getPrimaryService(UUID.cps); } catch {}
      if (ftms) {
        this.cp = await ftms.getCharacteristic(UUID.fcp);
        this.cp.addEventListener('characteristicvaluechanged', e => this.onCP(e.target.value));
        await this.cp.startNotifications();
        const ibd = await ftms.getCharacteristic(UUID.ibd);
        ibd.addEventListener('characteristicvaluechanged', e => this.onIBD(e.target.value));
        await ibd.startNotifications();
        try { const r = await (await ftms.getCharacteristic(UUID.prange)).readValue(); this.range = [r.getInt16(0, true), r.getInt16(2, true)]; } catch {}
        try { const r = await (await ftms.getCharacteristic(UUID.rrange)).readValue(); this.rrange = [r.getInt16(0, true), r.getInt16(2, true)]; } catch {}
        this.kind = 'FTMS';
        await this.write([0x00]); await this.write([0x07]);
      }
      if (cps) {
        try { const m = await cps.getCharacteristic(UUID.cpm); m.addEventListener('characteristicvaluechanged', e => this.onCPM(e.target.value)); await m.startNotifications(); } catch {}
        if (!ftms) {
          try { this.cp = await cps.getCharacteristic(UUID.wahoo); this.cp.addEventListener('characteristicvaluechanged', () => {}); await this.cp.startNotifications(); await this.write([0x20, 0xee, 0xfc]); this.kind = 'Wahoo'; }
          catch { this.kind = 'Nur Leistung'; }
        }
      }
      if (!ftms && !cps) throw new Error('nosvc');
      this.retries = 0;
      W.setDev('T', 'on', `${this.dev.name || 'Trainer'} · ${this.kind === 'Nur Leistung' ? 'ohne Steuerung' : this.kind}`);
      if (this.target) { const t = this.target; this.target = null; this.setTarget(t); }
    }
    write(bytes) {
      if (!this.cp) return Promise.resolve();
      const buf = new Uint8Array(bytes);
      this.q = this.q.then(() => (this.cp.writeValueWithResponse ? this.cp.writeValueWithResponse(buf) : this.cp.writeValue(buf))).catch(err => console.warn('BLE', err));
      return this.q;
    }
    setTarget(t, force) {
      if (t && t.erg != null) { let w = Math.round(t.erg); if (this.range) w = W.clamp(w, this.range[0], this.range[1]); t = { erg: w }; }
      if (!force && same(t, this.target)) return;
      this.target = t;
      if (!t) { // freigeben: Simulation mit 0 % Steigung
        if (this.kind === 'FTMS') this.write([0x11, 0, 0, 0, 0, 40, 51]);
        else if (this.kind === 'Wahoo') this.write([0x41, 0]);
        return;
      }
      if (t.erg != null) {
        const w = t.erg;
        if (this.kind === 'FTMS') this.write([0x05, w & 255, (w >> 8) & 255]);
        else if (this.kind === 'Wahoo') this.write([0x42, w & 255, (w >> 8) & 255]);
      } else if (t.free != null) {
        if (this.kind === 'FTMS') { const [a, b] = this.rrange || [0, 100]; const v = W.clamp(Math.round(a + (b - a) * t.free / 100), 0, 255); this.write([0x04, v]); }
        else if (this.kind === 'Wahoo') this.write([0x41, Math.round(t.free / 100 * 9)]);
      }
    }
    onCP(dv) { if (dv.getUint8(0) === 0x80 && dv.byteLength >= 3 && dv.getUint8(2) !== 1) { const op = dv.getUint8(1); if ([0x04, 0x05, 0x07, 0x11].includes(op)) { this.write([0x00]); this.write([0x07]); if (this.target) this.setTarget(this.target, true); } } }
    onIBD(dv) {
      try {
        const f = dv.getUint16(0, true); let o = 2;
        if (!(f & 1)) { live.spd = dv.getUint16(o, true) / 100; o += 2; }
        if (f & 2) o += 2;
        if (f & 4) { live.cad = dv.getUint16(o, true) / 2; live.tC = performance.now(); o += 2; }
        if (f & 8) o += 2; if (f & 16) o += 3; if (f & 32) o += 2;
        if (f & 64) { live.power = dv.getInt16(o, true); live.tP = performance.now(); o += 2; }
        if (f & 128) o += 2; if (f & 256) o += 5;
        if (f & 512 && !hrm.on) { const h = dv.getUint8(o); if (h) { live.hr = h; live.tH = performance.now(); } }
      } catch {}
    }
    onCPM(dv) {
      try {
        const f = dv.getUint16(0, true), p = dv.getInt16(2, true);
        if (this.kind !== 'FTMS') { live.power = p; live.tP = performance.now(); }
        let o = 4; if (f & 1) o += 1; if (f & 4) o += 2;
        if (f & 16) {
          if (this.kind !== 'FTMS') { const rev = dv.getUint32(o, true), tm = dv.getUint16(o + 4, true); if (this.wheel) { const dr = rev - this.wheel[0], dt = ((tm - this.wheel[1] + 65536) % 65536) / 2048; if (dt > 0 && dr >= 0 && dr < 100) live.spd = dr * 2.105 / dt * 3.6; } this.wheel = [rev, tm]; }
          o += 6;
        }
        if (f & 32) {
          const rev = dv.getUint16(o, true), tm = dv.getUint16(o + 2, true);
          if (this.crank) { const dr = (rev - this.crank[0] + 65536) % 65536, dt = ((tm - this.crank[1] + 65536) % 65536) / 1024; if (dt > 0 && dr < 10 && (performance.now() - live.tC > 2500 || this.kind !== 'FTMS')) { live.cad = dr / dt * 60; live.tC = performance.now(); } }
          this.crank = [rev, tm];
        }
      } catch {}
    }
    async lost() {
      if (this.manual) return;
      W.setDev('T', 'busy', 'Verbindung verloren – verbinde neu …');
      while (this.retries < 5) { this.retries++; await new Promise(r => setTimeout(r, 1500 * this.retries)); try { await this.setup(); W.toast('Trainer wieder verbunden'); return; } catch {} }
      W.setDev('T', '', 'Getrennt'); W.trainer = null; W.toast('Trainer getrennt');
    }
    disconnect() { this.manual = true; try { this.setTarget(null); } catch {} setTimeout(() => { try { this.dev.gatt.disconnect(); } catch {} }, 300); }
  }

  class Demo {
    constructor() {
      this.kind = 'Demo'; this.target = null; this.p = 0; this.hr = W.S.hrRest + 15; this.c = 0;
      this.iv = setInterval(() => this.tick(), 1000);
    }
    tick() {
      const S = W.S, t = this.target, riding = W.ride && W.ride.mode === 'running';
      let want = 0;
      if (t && t.erg != null) want = t.erg;
      else if (t && t.free != null) want = S.ftp * (0.5 + t.free / 100 * 1.3) * (0.85 + Math.random() * .3);
      else if (riding) want = S.ftp * .55;
      this.p += (want - this.p) * (t && t.free != null ? .6 : .35);
      const pw = Math.max(0, Math.round(this.p + (Math.random() - .5) * Math.max(6, want * .05)));
      const tc = W.ride?.cadTarget;
      const cad = want > 0 ? Math.round((tc || 88) + (Math.random() - .5) * 6 + (t && t.free != null ? 15 : 0)) : 0;
      this.c += (cad - this.c) * .5;
      const hrT = want > 0 ? S.hrRest + (S.hrMax - S.hrRest) * W.clamp(.3 + .62 * want / S.ftp, 0, 1) : S.hrRest + 15;
      this.hr += (hrT - this.hr) * .05;
      const now = performance.now();
      live.power = pw; live.cad = Math.round(this.c); live.spd = pw > 0 ? Math.cbrt(pw / .3) * 3.6 : 0; live.tP = live.tC = now;
      if (!hrm.on) { live.hr = Math.round(this.hr + (Math.random() - .5) * 2); live.tH = now; }
    }
    setTarget(t) { this.target = t ? { ...t } : null; }
    disconnect() { clearInterval(this.iv); this.target = null; }
  }

  W.trainer = null;
  const hrm = W.hrm = { on: false };

  W.setDev = (k, st, txt) => {
    const el = $('dev' + k); if (!el) return;
    el.classList.toggle('on', st === 'on'); el.classList.toggle('busy', st === 'busy');
    if (txt != null && $('dev' + k + 's')) $('dev' + k + 's').textContent = txt;
    if (k === 'T') $('btnT').textContent = st === 'on' && W.trainer && W.trainer.kind !== 'Demo' ? 'Trennen' : 'Verbinden';
    if (k === 'H') $('btnH').textContent = st === 'on' ? 'Trennen' : 'Verbinden';
    if (k === 'D') $('btnD').textContent = st === 'on' ? 'Beenden' : 'Starten';
    W.onDevices?.();
  };
  const btErr = e => {
    if (e?.name === 'NotFoundError') return;
    console.warn(e);
    if (e?.message === 'nobt') W.toast('Dieser Browser kann kein Bluetooth. Nimm Chrome oder Edge, auf dem iPhone die App Bluefy');
    else if (e?.name === 'SecurityError' || /permission|allowed|policy/i.test(e?.message || '')) W.toast('Bluetooth ist hier gesperrt. Öffne die Seite direkt in Chrome oder Edge');
    else if (e?.message === 'nosvc') W.toast('Das Gerät bietet keinen Trainer-Dienst (FTMS oder Cycling Power)');
    else W.toast('Verbindung fehlgeschlagen: ' + (e?.message || e));
  };
  W.connectTrainer = async () => {
    if (W.trainer && W.trainer.kind !== 'Demo') { W.trainer.disconnect(); W.trainer = null; W.setDev('T', '', 'Nicht verbunden'); return; }
    try {
      if (W.trainer && W.trainer.kind === 'Demo') { W.trainer.disconnect(); W.trainer = null; W.setDev('D', ''); }
      const t = new Trainer(); W.setDev('T', 'busy', 'Gerät auswählen …'); await t.connect(); W.trainer = t; W.applyTarget?.(true); W.toast('Trainer verbunden');
    } catch (e) { W.setDev('T', '', W.trainer ? null : 'Nicht verbunden'); btErr(e); }
  };
  W.connectHr = async () => {
    if (hrm.on) { try { hrm.dev.gatt.disconnect(); } catch {} hrm.on = false; W.setDev('H', '', 'Optional'); return; }
    try {
      if (!navigator.bluetooth) throw new Error('nobt');
      W.setDev('H', 'busy', 'Gerät auswählen …');
      const d = await navigator.bluetooth.requestDevice({ filters: [{ services: [UUID.hrs] }] }); hrm.dev = d;
      const c = await (await (await d.gatt.connect()).getPrimaryService(UUID.hrs)).getCharacteristic(UUID.hrm);
      c.addEventListener('characteristicvaluechanged', e => { const v = e.target.value, f = v.getUint8(0); live.hr = f & 1 ? v.getUint16(1, true) : v.getUint8(1); live.tH = performance.now(); });
      await c.startNotifications(); hrm.on = true; W.setDev('H', 'on', d.name || 'Pulsgurt');
      d.addEventListener('gattserverdisconnected', () => { hrm.on = false; W.setDev('H', '', 'Getrennt'); });
      W.toast('Pulsgurt verbunden');
    } catch (e) { W.setDev('H', '', 'Optional'); btErr(e); }
  };
  W.toggleDemo = () => {
    if (W.trainer && W.trainer.kind === 'Demo') { W.trainer.disconnect(); W.trainer = null; W.setDev('D', ''); W.toast('Demo beendet'); return; }
    if (W.trainer) { W.toast('Trenne zuerst den echten Trainer'); return; }
    W.trainer = new Demo(); W.setDev('D', 'on'); W.applyTarget?.(true);
    W.toast('Demo aktiv: Leistung, Kadenz und Puls werden simuliert');
  };
  W.connected = () => !!W.trainer;
  W.hrConnected = () => hrm.on || (W.trainer && W.trainer.kind === 'Demo') || W.fresh('H');
})();
