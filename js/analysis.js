/* Wattwerk – Auswertung einer Fahrt (reine Rechnungen, kein DOM)
   Formeln: Coggan (NP, IF, TSS), Karvonen (Pulsbereiche), Edwards (TRIMP),
   Friel (Entkopplung), Skiba 2015 (W′-Balance), ACSM (VO2max), Banister (Fitness/Form). */
(() => {
  const W = WW;
  const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const expand = (arr, k) => { const o = []; (arr || []).forEach(v => { for (let i = 0; i < k; i++) o.push(v || 0); }); return o; };
  const bestAvg = (p, n) => {
    if (p.length < n) return null;
    let s = 0, best = 0;
    for (let i = 0; i < p.length; i++) { s += p[i]; if (i >= n) s -= p[i - n]; if (i >= n - 1) best = Math.max(best, s / n); }
    return best;
  };

  W.analyze = rec => {
    const S = W.S, k = rec.step || 5;
    const p = expand(rec.trace, k), h = expand(rec.hrTrace, k), c = expand(rec.cadTrace, k);
    const n = p.length, ftp = rec.ftp || S.ftp;
    const kg = rec.weight || S.weight, hrMax = rec.hrMaxSet || S.hrMax, hrRest = rec.hrRest || S.hrRest, wp = (rec.wp || S.wp || 20) * 1000;
    const A = { n, ftp, kg, hrMax, hrRest, wpJ: wp };

    /* 1 Belastung */
    const avg = mean(p), np = W.np(p), IF = ftp ? np / ftp : 0;
    A.load = { avg, np, max: n ? Math.max(...p) : 0, IF, tss: n / 3600 * IF * IF * 100, kj: avg * n / 1000, vi: avg ? np / avg : 0 };

    /* 2 Leistungszonen */
    const zt = Array(7).fill(0), focus = [0, 0, 0];
    let aerT = 0, anT = 0, anJ = 0;
    p.forEach(v => {
      const z = W.zoneIdx(v, ftp); zt[z]++;
      const l = (v / ftp) ** 2; focus[z <= 1 ? 0 : z <= 3 ? 1 : 2] += l;
      if (v > ftp) { anT++; anJ += v - ftp; } else aerT++;
    });
    A.pz = zt;
    /* 3 Aerob und anaerob */
    const fs = focus.reduce((a, b) => a + b, 0) || 1;
    A.aer = { aerT, anT, anKj: anJ / 1000, focus: focus.map(f => f / fs) };

    /* 4 Pulsbereiche (Karvonen, % der Herzfrequenzreserve) */
    const hv = h.filter(v => v > 0);
    A.hasHr = hv.length > Math.min(60, n * .3);
    if (A.hasHr) {
      const hz = Array(5).fill(0), res = hrMax - hrRest || 1;
      let trimp = 0;
      hv.forEach(v => {
        const r = (v - hrRest) / res; hz[r < .6 ? 0 : r < .7 ? 1 : r < .8 ? 2 : r < .9 ? 3 : 4]++;
        const m = v / hrMax; if (m >= .5) trimp += (m < .6 ? 1 : m < .7 ? 2 : m < .8 ? 3 : m < .9 ? 4 : 5) / 60;
      });
      const hAvg = mean(hv), hMx = Math.max(...hv);
      A.hr = { zones: hz, avg: hAvg, max: hMx, pctAvg: hAvg / hrMax * 100, pctMax: hMx / hrMax * 100, trimp, ef: np / hAvg };
      /* 5 Ausdauer: Entkopplung, Drift, Erholung */
      const w0 = Math.floor(n * .1), body = [];
      for (let i = w0; i < n; i++) if (h[i] > 0) body.push(i);
      if (n >= 1200 && body.length > n * .6) {
        const half = Math.floor(body.length / 2), a = body.slice(0, half), b = body.slice(half);
        const r1 = mean(a.map(i => p[i])) / mean(a.map(i => h[i])), r2 = mean(b.map(i => p[i])) / mean(b.map(i => h[i]));
        A.hr.decoupling = r1 ? (r1 - r2) / r1 * 100 : null;
        const t = Math.floor(body.length / 3), f = body.slice(0, t), l = body.slice(-t);
        A.hr.drift = { bpm: mean(l.map(i => h[i])) - mean(f.map(i => h[i])), pw: (mean(l.map(i => p[i])) / (mean(f.map(i => p[i])) || 1) - 1) * 100 };
      }
    }

    /* Abschnitte: Grenzen aus den Markierungen, sonst aus den Dauern */
    const segs = rec.segs || [];
    let bounds;
    if (rec.marks && rec.marks.length) {
      bounds = segs.map(() => null);
      rec.marks.forEach((m, j) => { const e = j + 1 < rec.marks.length ? rec.marks[j + 1].at : n; if (segs[m.i]) bounds[m.i] = [m.at, e]; });
    } else { let acc = 0; bounds = segs.map(s => { const r = [acc, Math.min(n, acc + s.dur)]; acc += s.dur; return r[0] < n ? r : null; }); }
    A.ints = segs.map((s, i) => {
      const b = bounds[i]; if (!b || b[1] - b[0] < 3) return { name: s.name, dur: s.dur, free: s.free, target: s.free ? null : (s.w0 + s.w1) / 2, skipped: true };
      const ps = p.slice(b[0], b[1]), hs = h.slice(b[0], b[1]).filter(v => v > 0), cs = c.slice(b[0], b[1]).filter(v => v > 0);
      const target = s.free ? null : (s.w0 + s.w1) / 2, ap = mean(ps);
      let cadHit = null;
      if (s.cad && cs.length) cadHit = cs.filter(v => Math.abs(v - s.cad) <= 5).length / cs.length;
      return { name: s.name, dur: b[1] - b[0], free: s.free, target, avg: ap, acc: target ? ap / target * 100 : null, hr: hs.length ? mean(hs) : null, hrMax: hs.length ? Math.max(...hs) : null, cad: cs.length ? mean(cs) : null, cadTarget: s.cad || null, cadHit, start: b[0], end: b[1] };
    });
    if (A.hasHr) {
      const drops = [];
      A.ints.forEach((it, i) => {
        const nx = A.ints[i + 1];
        if (it.skipped || !it.target || it.target < ftp * 1.05 || !nx || nx.skipped || (nx.target ?? 0) >= it.target) return;
        const a = h[it.end - 1], b = h[it.end - 1 + 60];
        if (a > 0 && b > 0) drops.push(a - b);
      });
      if (drops.length) A.hr.recovery = { avg: mean(drops), n: drops.length };
    }

    /* 6 Spitzenleistungen, 7 Schätzungen */
    A.peaks = [[5, '5 s'], [60, '1 min'], [300, '5 min'], [1200, '20 min']].map(([s, l]) => ({ s, l, w: bestAvg(p, s) }));
    const p5 = A.peaks[2].w, p20 = A.peaks[3].w;
    A.est = { ftp: p20 ? p20 * .95 : null, vo2: p5 ? 10.8 * p5 / kg + 7 : null };

    /* 8 W′-Balance (Skiba, Differential-Modell) */
    let bal = wp, minB = wp, dips = 0, below = false; const wb = [];
    p.forEach((v, i) => {
      if (v > ftp) bal -= v - ftp; else bal += (wp - bal) * (ftp - v) / wp;
      bal = Math.min(wp, bal); minB = Math.min(minB, bal);
      if (bal < wp / 2 && !below) { dips++; below = true; } else if (bal >= wp / 2) below = false;
      if (i % k === 0) wb.push(Math.max(0, bal / wp * 100));
    });
    A.wbal = { min: Math.max(0, minB / wp * 100), dips, trace: wb, empty: minB < 0 };

    /* 9 Energie (24 % Wirkungsgrad, Kohlenhydratanteil nach %FTP) */
    let carb = 0, fat = 0;
    p.forEach(v => {
      const kcal = v / (0.24 * 4184), x = v / ftp, f = W.clamp(.35 + (x - .5) / .55 * .65, .35, 1);
      carb += kcal * f; fat += kcal * (1 - f);
    });
    A.energy = { kcal: carb + fat, carbG: carb / 4, fatG: fat / 9, carbShare: (carb / ((carb + fat) || 1)) };

    /* 10 Kadenz */
    const cv = c.filter(v => v > 0);
    if (cv.length > 30) {
      const hits = A.ints.filter(i => i.cadHit != null);
      A.cad = { avg: mean(cv), low: cv.filter(v => v < 70).length / cv.length, mid: cv.filter(v => v >= 70 && v <= 90).length / cv.length, high: cv.filter(v => v > 90).length / cv.length, hit: hits.length ? mean(hits.map(i => i.cadHit)) : null };
    }

    /* 12 Kurzfazit */
    const T = [], pct = x => Math.round(x * 100);
    const aerShare = n ? aerT / n : 1;
    if (aerShare >= .85) T.push(`Überwiegend aerob: ${pct(aerShare)} % der Zeit lagst du unter deiner Schwelle.`);
    else T.push(`Deutlicher anaerober Anteil: ${W.fmt(anT)} über der Schwelle, ${W.dec(A.aer.anKj, 1)} kJ darüber geleistet.`);
    const fi = A.aer.focus.indexOf(Math.max(...A.aer.focus));
    T.push(['Der Schwerpunkt der Belastung lag in der Grundlage – gut für den aeroben Motor und die Fettverbrennung.', 'Der Schwerpunkt lag im hohen aeroben Bereich (Tempo und Schwelle) – das hebt deine FTP.', 'Der Schwerpunkt lag im anaeroben Bereich – das trainiert VO2max und Sprintfähigkeit.'][fi]);
    if (A.hr?.decoupling != null) { const d = A.hr.decoupling; T.push(`Entkopplung ${W.dec(d, 1)} %: ${d < 5 ? 'Puls und Leistung blieben stabil, deine Grundlagenausdauer trägt.' : d < 8 ? 'leichter Pulsanstieg gegen Ende – die Ausdauer ist ordentlich, aber ausbaufähig.' : 'der Puls stieg deutlich bei gleicher Leistung – mehr lange, ruhige Einheiten helfen.'}`); }
    if (A.wbal.min < 50) T.push(`Tiefster W′-Stand ${Math.round(A.wbal.min)} %: ${A.wbal.empty ? 'rechnerisch hast du den anaeroben Speicher komplett geleert, dein W′ ist wohl größer als eingestellt.' : A.wbal.min < 15 ? 'du hast deinen anaeroben Speicher fast ganz geleert.' : 'eine harte anaerobe Belastung.'}`);
    if (A.est.ftp && A.est.ftp > ftp * 1.02) T.push(`Deine besten 20 Minuten deuten auf eine FTP um ${Math.round(A.est.ftp)} W – ein FTP-Test könnte sich lohnen.`);
    A.summary = T;
    return A;
  };

  /* Fitness (CTL), Ermüdung (ATL), Form (TSB) nach Banister aus dem TSS pro Tag */
  W.fitness = (hist, until = Date.now()) => {
    if (!hist.length) return [];
    const day = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
    const tss = {};
    hist.forEach(r => { const d = day(r.date); tss[d] = (tss[d] || 0) + (r.tss || 0); });
    const start = Math.min(...Object.keys(tss).map(Number)), end = day(until), out = [];
    let ctl = 0, atl = 0;
    for (let d = start; d <= end; d = day(d + 36 * 3600e3)) {
      const t = tss[d] || 0; ctl += (t - ctl) / 42; atl += (t - atl) / 7;
      out.push({ d, tss: t, ctl, atl, tsb: ctl - atl });
    }
    return out;
  };
})();
