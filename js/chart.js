/* Wattwerk – Profil-Graph mit Leistungs- und Pulsspur */
(() => {
  const W = WW;
  const smooth = (a, k) => { if (k <= 1) return a; const o = []; let s = 0, n = 0; const q = []; for (const v of a) { if (v == null) { o.push(null); continue; } q.push(v); s += v; if (q.length > k) s -= q.shift(); o.push(s / q.length); n++; } return o; };

  // o: {sel, prog, trace, hr, step, win:[t0,t1], edit, mini, ins}
  W.drawProfile = (svg, segs, o = {}) => {
    const Wd = svg.clientWidth || 600, H = svg.clientHeight || +svg.getAttribute('height') || 200;
    const mini = !!o.mini, step = o.step || 1;
    const hrOn = !mini && o.hr && o.hr.some(v => v);
    const pl = 0, pr = hrOn ? 40 : 0, pt = mini ? 2 : 20, pb = mini ? 0 : 24;
    const T = Math.max(W.total(segs), 60);
    const [t0, t1] = o.win || [0, T];
    const span = Math.max(1, t1 - t0), cw = Wd - pl - pr;
    const ftp = W.S.ftp;
    const tr = o.trace || [];
    const maxW = Math.max(ftp * 1.2, ...segs.map(s => Math.max(s.w0, s.w1) * 1.1), ...tr.map(p => (p || 0) * 1.05));
    const x = t => pl + (t - t0) / span * cw, y = w => H - pb - (w / maxW) * (H - pb - pt);
    const cid = svg.id || ('p' + Math.random().toString(36).slice(2, 6));
    let h = `<defs><clipPath id="${cid}c"><rect x="${pl}" y="0" width="${cw}" height="${H}"/></clipPath><pattern id="${cid}h" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="${W.FREE_COLOR}" fill-opacity=".18"/><line x1="0" y1="0" x2="0" y2="6" stroke="${W.FREE_COLOR}" stroke-width="2.5" stroke-opacity=".7"/></pattern></defs>`;
    if (!mini) {
      const stp = span > 5400 ? 1200 : span > 2400 ? 600 : span > 900 ? 300 : span > 300 ? 60 : 30;
      for (let t = Math.ceil(t0 / stp) * stp; t < t1; t += stp) { if (t <= t0) continue; const X = x(t); h += `<line class="grid" x1="${X}" x2="${X}" y1="${pt}" y2="${H - pb}"/>`; if (X > 24 && X < Wd - pr - 24) h += `<text x="${X}" y="${H - 6}" text-anchor="middle">${W.fmt(t)}</text>`; }
    }
    h += `<g clip-path="url(#${cid}c)">`;
    let acc = 0;
    segs.forEach((s, i) => {
      const a = acc, b = acc + s.dur; acc = b;
      if (b < t0 || a > t1) return;
      const X0 = x(a), X1 = Math.max(X0 + .5, x(b) - (i < segs.length - 1 && !mini ? .8 : 0));
      let fill = W.zc((s.w0 + s.w1) / 2, ftp), cls = 'blk';
      if (s.free) { fill = `url(#${cid}h)`; }
      else if (s.w0 !== s.w1) {
        const n = W.clamp(Math.round(s.dur / 20), 2, 24), gid = cid + 'g' + i; let st = '';
        for (let k = 0; k < n; k++) { const c = W.zc(s.w0 + (s.w1 - s.w0) * ((k + .5) / n), ftp); st += `<stop offset="${k / n}" stop-color="${c}"/><stop offset="${(k + 1) / n}" stop-color="${c}"/>`; }
        h += `<defs><linearGradient id="${gid}">${st}</linearGradient></defs>`; fill = `url(#${gid})`;
      }
      const op = o.prog != null ? ' fill-opacity=".85"' : '';
      h += `<path class="${cls}" data-k="${i}" data-sid="${s.sid}" style="animation-delay:${Math.min(i * 20, 600)}ms" fill="${fill}"${op} d="M${X0.toFixed(1)} ${H - pb} L${X0.toFixed(1)} ${y(s.w0).toFixed(1)} L${X1.toFixed(1)} ${y(s.w1).toFixed(1)} L${X1.toFixed(1)} ${H - pb}Z"/>`;
      if (s.free && !mini && X1 - X0 > 34) h += `<text class="fl" x="${(X0 + X1) / 2}" y="${y(s.w0) - 6}" text-anchor="middle">Frei</text>`;
      if (o.sel && o.sel === s.sid) h += `<rect class="sel" rx="3" x="${X0 + 1}" y="${y(Math.max(s.w0, s.w1)) - 1}" width="${Math.max(2, X1 - X0 - 2)}" height="${H - pb - y(Math.max(s.w0, s.w1)) + 1}"/>`;
      if (o.edit) {
        const top = Math.min(y(s.w0), y(s.w1));
        h += `<rect class="hy" data-k="${i}" x="${X0 + 6}" y="${top - 8}" width="${Math.max(0, X1 - X0 - 12)}" height="14" rx="3"/>`;
        h += `<rect class="hx" data-k="${i}" x="${X1 - 6}" y="${top}" width="12" height="${H - pb - top}" rx="3"/>`;
      }
    });
    if (o.prog != null) h += `<rect class="done" x="${x(t0)}" y="${pt - 4}" width="${Math.max(0, x(o.prog) - x(t0))}" height="${H - pb - pt + 4}"/>`;
    if (tr.length > 1) {
      const sm = smooth(tr, mini ? 1 : 3);
      const pts = sm.map((p, k) => [k * step, p]).filter(([t]) => t >= t0 - step && t <= t1 + step).map(([t, p]) => `${x(t).toFixed(1)},${y(p || 0).toFixed(1)}`).join(' ');
      h += `<polyline class="pw" points="${pts}"${mini ? ' stroke-width="1.5"' : ''}/>`;
    }
    let hrMin = 0, hrMaxA = 0;
    const hrArr = o.hr || [];
    if (hrArr.some(v => v)) {
      const vals = hrArr.filter(v => v);
      hrMin = Math.min(W.S.hrRest, ...vals) - 5; hrMaxA = Math.max(W.S.hrMax, ...vals) + 5;
      const yh = v => H - pb - (v - hrMin) / (hrMaxA - hrMin) * (H - pb - pt);
      let d = '', pen = false;
      hrArr.forEach((v, k) => { const t = k * step; if (t < t0 - step || t > t1 + step) { pen = false; return; } if (!v) { pen = false; return; } d += `${pen ? 'L' : 'M'}${x(t).toFixed(1)} ${yh(v).toFixed(1)}`; pen = true; });
      h += `<path class="hrl" d="${d}"${mini ? ' stroke-width="1.2"' : ''}/>`;
      if (!mini) h += `</g>` + [hrMin + 5, Math.round((hrMin + hrMaxA) / 2), hrMaxA - 5].map(v => `<text class="hrt" x="${Wd - 2}" y="${yh(v) + 4}" text-anchor="end">${Math.round(v)}</text>`).join('') + `<text class="hrt" x="${Wd - 2}" y="${pt - 6}" text-anchor="end">bpm</text><g>`;
    }
    if (o.ins != null) { const X = x(o.ins); h += `<line class="ins" x1="${X}" x2="${X}" y1="${pt - 8}" y2="${H - pb}"/>`; }
    h += `</g>`;
    if (!mini) { const fy = y(ftp); h += `<line class="ftp" x1="${pl}" x2="${Wd - pr}" y1="${fy}" y2="${fy}"/><text class="ftpl" x="${pl + 4}" y="${fy - 6}">FTP ${ftp} W</text>`; }
    if (o.prog != null && o.prog >= t0 && o.prog <= t1) { const X = x(o.prog); h += `<line class="cur" x1="${X}" x2="${X}" y1="${pt - 8}" y2="${H - pb}"/><circle cx="${X}" cy="${pt - 8}" r="4" fill="var(--acc)"/>`; }
    if (!segs.length && !mini) h += `<text x="${Wd / 2}" y="${H / 2}" text-anchor="middle">Noch keine Intervalle</text>`;
    svg.setAttribute('viewBox', `0 0 ${Wd} ${H}`);
    svg.innerHTML = h;
    return { x, y, t0, t1, span, cw, pl, maxW, H, pb, pt, T };
  };

  /* kleines Vorschau-SVG als String (Karten) */
  W.miniSvg = (segs, trace, hr, step) => {
    const T = Math.max(W.total(segs), 60) || 60, maxW = Math.max(W.S.ftp * 1.2, ...segs.map(s => Math.max(s.w0, s.w1) * 1.1), ...(trace || []).map(p => p * 1.05));
    const X = t => (t / T * 300).toFixed(1), Y = w => (64 - w / maxW * 62).toFixed(1);
    let acc = 0, h = '';
    segs.forEach(s => { const a = acc; acc += s.dur; h += `<path fill="${s.free ? W.FREE_COLOR : W.zc((s.w0 + s.w1) / 2)}" fill-opacity="${trace ? .35 : 1}" d="M${X(a)} 64 L${X(a)} ${Y(s.w0)} L${X(acc)} ${Y(s.w1)} L${X(acc)} 64Z"/>`; });
    if (trace && trace.length > 1) h += `<polyline fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${trace.map((p, k) => `${X(k * step)},${Y(p)}`).join(' ')}"/>`;
    if (hr && hr.some(v => v)) { const v = hr.filter(Boolean), lo = Math.min(...v) - 5, hi = Math.max(...v) + 5; let d = '', pen = false; hr.forEach((b, k) => { if (!b) { pen = false; return; } d += `${pen ? 'L' : 'M'}${X(k * step)} ${(64 - (b - lo) / (hi - lo) * 60).toFixed(1)}`; pen = true; }); h += `<path d="${d}" fill="none" stroke="#e5484d" stroke-opacity=".75" stroke-width="1.2" vector-effect="non-scaling-stroke"/>`; }
    return `<svg viewBox="0 0 300 64" preserveAspectRatio="none" aria-hidden="true">${h}</svg>`;
  };
})();
