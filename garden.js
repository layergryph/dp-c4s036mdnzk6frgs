/* The garden picture (build 13). Pure drawing: takes what DPEngine.garden() worked out and returns SVG.
 * Botanical-print style in the look's own colours (classes g-*), so it follows every look and dark mode.
 * Nothing here decides growth; the engine does. Same input, same picture. */
(function (root) {
  'use strict';
  const f = n => (+n).toFixed(1);
  const rng = seed => () => ((seed = (seed * 16807) % 2147483647) % 1000) / 1000;
  const bez = (P, t) => { const u = 1 - t; return [u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0], u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1]]; };
  const leaf = (x, y, len, w, ang, cls) => `<g transform="translate(${f(x)},${f(y)}) rotate(${f(ang)})"><path class="${cls || 'g-leaf'}" d="M0,0 C${f(len * .3)},${f(-w)} ${f(len * .72)},${f(-w)} ${f(len)},0 C${f(len * .72)},${f(w)} ${f(len * .3)},${f(w)} 0,0Z"/><path class="g-vein" d="M2,0 L${f(len * .82)},0"/></g>`;
  const stemP = (x, y, h, sw) => [[x, y], [x + sw, y - h * .35], [x - sw, y - h * .7], [x + sw * .4, y - h]];
  const stem = P => `<path class="g-stem" d="M${f(P[0][0])},${f(P[0][1])} C${f(P[1][0])},${f(P[1][1])} ${f(P[2][0])},${f(P[2][1])} ${f(P[3][0])},${f(P[3][1])}"/>`;

  // one stem of a routine plant. species 0 daisy, 1 fern, 2 lavender, 3 bellflower, 4 tulip. stage from the engine.
  function oneStem(sp, x, y, h, stage, fresh, R) {
    let o = '';
    if (stage === 0) return `<path class="g-new" d="M${f(x - 11)},${y} Q${f(x)},${y - 9} ${f(x + 11)},${y}Z"/>`;
    if (stage === 1) return `<path class="g-stem" d="M${f(x)},${y} q1,-8 0,-14"/>` + leaf(x, y - 13, 8, 3, -140) + leaf(x, y - 13, 8, 3, -40);
    if (sp === 1) {   // fern: fronds from the base
      const n = stage >= 6 ? 4 : stage >= 4 ? 3 : 2;
      for (let k = 0; k < n; k++) { const a = (-1 + 2 * k / (n - 1)) * (22 + stage * 2), L = h * (k === 0 || k === n - 1 ? .8 : 1), rad = (a - 90) * Math.PI / 180;
        const ex = x + Math.cos(rad) * L, ey = y + Math.sin(rad) * L, cx = x + Math.cos(rad) * L * .5 + (a < 0 ? -1 : 1) * L * .14, cy = y + Math.sin(rad) * L * .5 - L * .08;
        o += `<path class="g-stem" d="M${f(x)},${y} Q${f(cx)},${f(cy)} ${f(ex)},${f(ey)}"/>`;
        const m = Math.max(3, Math.round(L / 17));
        for (let i = 1; i <= m; i++) { const t = i / (m + 1), px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * cx + t * t * ex, py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * cy + t * t * ey, sz = (1 - t * .7) * (6 + h / 14), c = fresh && k === n - 1 && i > m - 3 ? 'g-new' : 'g-leaf';
          o += leaf(px, py, sz, sz * .3, a - 152, c) + leaf(px, py, sz, sz * .3, a - 28, c); } }
      if (stage >= 5) o += `<path class="g-stem" d="M${f(x)},${y} q-2,${f(-h * .5)} 0,${f(-h * .92)} q4,-7 8,-2 q-1,5 -5,3"/>`;   // a fiddlehead once mature
      return o;
    }
    const sw = (sp === 2 ? 4 : 8) + h / 30, P = stemP(x, y, h, sw * (R() > .5 ? 1 : -1)), top = P[3]; o += stem(P);
    if (sp === 2) {   // lavender: narrow base leaves, buds up the top
      for (const s of [-1, 1]) o += leaf(x, y - 2, 12 + h * .2, 3.2 + h / 60, -90 + s * (36 + R() * 10));
      const k = stage < 4 ? 0 : Math.round((stage - 3) * 4.5);
      for (let i = 0; i < k; i++) { const t = 1 - i / (k + 6) * .62, q = bez(P, t), s = i % 2 ? 1 : -1; o += `<ellipse class="${fresh && i < 3 ? 'g-bloom' : 'g-bud'}" cx="${f(q[0] + s * 4)}" cy="${f(q[1])}" rx="3.4" ry="5.2" transform="rotate(${s * 28},${f(q[0])},${f(q[1])})"/>`; }
      if (stage < 4) o += leaf(top[0], top[1], 10, 3, -90);
      return o;
    }
    const n = Math.min(10, 1 + stage + (sp === 4 ? -1 : 0));
    for (let i = 0; i < n; i++) { const t = .14 + .68 * i / n, q = bez(P, t), s = i % 2 ? 1 : -1, len = (sp === 4 ? 26 : 19) + h / 9 - i * 1.2;
      o += leaf(q[0], q[1], len, len * (sp === 4 ? .2 : .3), -90 + s * (sp === 4 ? 24 + R() * 8 : 50 + R() * 16), fresh && i >= n - 2 ? 'g-new' : 'g-leaf'); }
    const [tx, ty] = top;
    if (stage < 4) return o + leaf(tx, ty, 11, 3.6, -90);
    if (sp === 0) { if (stage >= 5) { for (let i = 0; i < 9; i++) o += `<ellipse class="g-bloom" cx="${f(tx)}" cy="${f(ty - 12)}" rx="4.6" ry="10.5" transform="rotate(${i * 40},${f(tx)},${f(ty)})"/>`; o += `<circle class="g-new" cx="${f(tx)}" cy="${f(ty)}" r="6"/>`; }
      else o += `<path class="g-bloom" d="M${f(tx - 5.5)},${f(ty)} Q${f(tx)},${f(ty - 20)} ${f(tx + 5.5)},${f(ty)} Q${f(tx)},${f(ty + 5)} ${f(tx - 5.5)},${f(ty)}Z"/>`; }
    if (sp === 3) { const k = stage >= 5 ? Math.min(5, stage - 2) : 1;   // bellflowers hang along the top of the stem
      for (let i = 0; i < k; i++) { const q = bez(P, 1 - i * .11), s = i % 2 ? 1 : -1; o += `<path class="g-stem" d="M${f(q[0])},${f(q[1])} q${s * 7},-2 ${s * 10},5"/><path class="${stage >= 5 ? 'g-bloom' : 'g-bud'}" d="M${f(q[0] + s * 10 - 5)},${f(q[1] + 5)} q5,-4 10,0 l1.5,10 q-3,-2 -3.2,1 q-1.6,-3 -3.3,0 q-1.7,-3 -3.3,0 q-.2,-3 -3.2,-1Z"/>`; } }
    if (sp === 4) { o += stage >= 5 ? `<path class="g-bloom" d="M${f(tx - 8)},${f(ty - 2)} q-1,-14 3,-19 q3,4 5,9 q2,-5 5,-9 q4,5 3,19 q-8,7 -16,0Z"/><path class="g-vein" d="M${f(tx)},${f(ty - 12)} v10"/>`
      : `<path class="g-bloom" d="M${f(tx - 4.5)},${f(ty)} q0,-13 4.5,-17 q4.5,4 4.5,17 q-4.5,4 -9,0Z"/>`; }
    return o;
  }
  // a whole routine plant: the main stem plus the stems it has spread into
  function plant(p, x, y, hMax, spread) {
    const R = rng(97 + p.species * 31 + (p.id || '').length * 7), h = 14 + p.height * hMax; let o = '';
    const extra = []; for (let k = 1; k < p.stems; k++) extra.push({ dx: (k % 2 ? -1 : 1) * Math.ceil(k / 2) * spread, sc: .9 - Math.ceil(k / 2) * .09, st: Math.max(3, p.stage - Math.ceil(k / 2)) });
    if (p.stage >= 12) { const w = spread * 3.2, t = y - h - 16;   // a Landmark plant has earned a trellis
      o += `<path class="g-fence" d="M${f(x - w)},${y} V${f(t + 12)} Q${f(x)},${f(t - 16)} ${f(x + w)},${f(t + 12)} V${y} M${f(x - w)},${f(y - h * .33)} H${f(x + w)} M${f(x - w)},${f(y - h * .66)} H${f(x + w)} M${f(x)},${y} V${f(t - 2)}"/>`; }
    extra.sort((a, b) => a.sc - b.sc).forEach((e, k) => { let q = oneStem(p.species, x + e.dx, y, h * e.sc, Math.min(e.st, p.species === 1 ? 3 : 10), false, R);   // side ferns stay light: two fronds each
      if (p.stage >= 11 && k % 2 === 0) q = p.species === 2 ? q.replace(/g-bud/g, 'g-bloom') : q.replace(/g-bloom/g, 'g-bloom2');   // an Heirloom plant flowers in two colours
      o += q; });
    return o + oneStem(p.species, x, y, h, Math.min(p.stage, 10), p.grew, R);
  }
  function tree(t, x, y, sc) {   // a project: one branch per finished step; a finished project is in full leaf
    const frac = t.steps ? t.done / t.steps : 0, h = (26 + frac * 70) * sc, R = rng(11 + t.steps * 13 + t.done);
    let o = `<path class="g-trunk" d="M${f(x - 2.2 * sc)},${y} L${f(x - 1.2 * sc)},${f(y - h)} L${f(x + 1.2 * sc)},${f(y - h)} L${f(x + 2.2 * sc)},${y}Z"/>`;
    if (t.finished) { const r = 20 * sc; o += `<path class="g-crown" d="M${f(x - r * 1.2)},${f(y - h + r * .3)} a${f(r * .8)},${f(r * .8)} 0 0 1 ${f(r * .4)},${f(-r)} a${f(r)},${f(r)} 0 0 1 ${f(r * 1.6)},0 a${f(r * .8)},${f(r * .8)} 0 0 1 ${f(r * .4)},${f(r)} a${f(r * 1.2)},${f(r * .7)} 0 0 1 ${f(-r * 2.4)},0Z"/>`; return o; }
    for (let i = 0; i < t.done; i++) { const yy = y - h * (.45 + .5 * i / Math.max(1, t.steps)), s = i % 2 ? 1 : -1; o += `<path class="g-stem" d="M${f(x)},${f(yy)} q${f(s * 6 * sc)},${f(-5 * sc)} ${f(s * 11 * sc)},${f(-9 * sc)}"/>` + leaf(x + s * 11 * sc, yy - 9 * sc, 9 * sc, 3 * sc, s > 0 ? -35 - R() * 20 : -145 + R() * 20); }
    return o + leaf(x, y - h, 9 * sc, 3 * sc, -90);
  }
  const daisy = (x, y, h) => `<path class="g-stem thin" d="M${f(x)},${y} q1,${f(-h / 2)} 0,${f(-h)}"/>` + [0, 72, 144, 216, 288].map(a => `<ellipse class="g-petal" cx="${f(x)}" cy="${f(y - h - 3.4)}" rx="1.9" ry="3.3" transform="rotate(${a},${f(x)},${f(y - h)})"/>`).join('') + `<circle class="g-eye" cx="${f(x)}" cy="${f(y - h)}" r="1.7"/>`;
  const tuft = (x, y, h) => `<path class="g-grass" d="M${f(x)},${y} q-2,${f(-h)} -5,${f(-h - 2)} M${f(x)},${y} q1,${f(-h - 3)} 0,${f(-h - 5)} M${f(x)},${y} q3,${f(-h)} 6,${f(-h - 1)}"/>`;
  const VIS = {
    bird: (x, y) => `<g transform="translate(${x},${y})"><path class="g-bud" d="M-9,0 q2,-9 10,-8 q6,1 7,6 l5,1 l-5,2 q-3,6 -10,5 q-4,0 -7,-2 l-7,3 l4,-6Z"/><circle class="g-dot" cx="5" cy="-3" r="1"/><path class="g-stem thin" d="M-1,6 v5 M3,6 v5"/></g>`,
    butterfly: (x, y) => `<g transform="translate(${x},${y}) rotate(-18)"><path class="g-bloom" d="M0,0 q-9,-12 -13,-4 q-2,6 13,4Z M0,0 q9,-12 13,-4 q2,6 -13,4Z"/><path class="g-new" d="M0,0 q-7,8 -9,3 q0,-4 9,-3Z M0,0 q7,8 9,3 q0,-4 -9,-3Z"/><path class="g-stem thin" d="M0,-4 v9"/></g>`,
    bee: (x, y) => `<g transform="translate(${x},${y})"><ellipse class="g-new" cx="0" cy="0" rx="5.5" ry="3.8"/><path class="g-stem thin" d="M-1.5,-3.6 v7.2 M1.5,-3.6 v7.2"/><ellipse class="g-wing" cx="-1" cy="-5" rx="3.4" ry="2.2" transform="rotate(-25,-1,-5)"/><ellipse class="g-wing" cx="3" cy="-5" rx="3.4" ry="2.2" transform="rotate(25,3,-5)"/></g>`,
  };

  // the whole garden. W x H logical units; returns { svg, cols } where cols are the tap columns for each plant.
  function scene(g) {
    const W = 390, H = 318, GY = 250, n = g.plants.length, R = rng(4242); let o = '';
    const hill = g.trees.length > 0 || g.level >= 2, HY = 188;
    if (g.level >= 3) { let d = `M0,${HY - 8}`; for (let x = 0; x <= W; x += 26) d += ` q13,${-14 - (x % 52 ? 9 : 0)} 26,0`; o += `<path class="g-far" d="${d} L${W},${GY} L0,${GY}Z"/>`; }
    if (hill) { o += `<path class="g-hill" d="M0,${HY + 10} C100,${HY - 14} 250,${HY + 2} ${W},${HY - 6} L${W},${GY + 8} L0,${GY + 8}Z"/>`;
      if (g.level >= 2) { for (let x = 14; x < W; x += 34) o += `<path class="g-fence" d="M${x},${HY + 2} v-13"/>`; o += `<path class="g-fence" d="M0,${HY - 6} H${W} M0,${HY - 1} H${W}"/>`; }
      if (g.level >= 6) o += `<path class="g-trunk" d="M338,${HY + 4} L342,${HY - 62} L352,${HY - 62} L356,${HY + 4}Z"/><path class="g-crown" d="M296,${HY - 52} a26,26 0 0 1 14,-36 a34,34 0 0 1 62,-4 a26,26 0 0 1 22,34 a40,22 0 0 1 -98,6Z"/>`;
      g.trees.slice(0, 7).forEach((t, i, a) => { o += tree(t, W * (i + .5) / a.length + (i % 2 ? 12 : -8), HY + 3, .95); }); }
    if (g.level >= 4) o += `<path class="g-fence" d="M176,${GY} v-58 a19,19 0 0 1 38,0 v58 M182,${GY} v-56 a13,13 0 0 1 26,0 v56"/>`;
    o += `<path class="g-soil" d="M0,${GY} C90,${GY - 5} 200,${GY + 4} ${W},${GY - 2} L${W},${H} L0,${H}Z"/><path class="g-ground" d="M0,${GY} C90,${GY - 5} 200,${GY + 4} ${W},${GY - 2}"/>`;
    if (g.level >= 1) { const k = Math.min(46, 6 + g.grass * 2 + g.level * 6); for (let i = 0; i < k; i++) o += tuft(6 + (W - 12) * ((i * 0.6180339) % 1), GY + 1, 4 + R() * 6); }
    if (g.level >= 5) o += `<ellipse class="g-pond" cx="195" cy="${GY + 13}" rx="40" ry="7.5"/><ellipse class="g-leaf" cx="180" cy="${GY + 13}" rx="6" ry="2.2"/><ellipse class="g-leaf" cx="207" cy="${GY + 15}" rx="5" ry="1.9"/><circle class="g-petal" cx="207" cy="${GY + 13.4}" r="1.8"/>`;
    else if (g.level >= 2) for (let i = 0; i < 4; i++) o += `<ellipse class="g-stone" cx="${f(150 + i * 30 + (i % 2) * 6)}" cy="${f(GY + 9 + i * 2.4)}" rx="${f(8 + i * 1.5)}" ry="${f(2.6 + i * .5)}"/>`;
    const hMax = n > 4 ? 150 : 185, spread = Math.max(8, Math.min(24, (W / n - 30) / 6)), cols = [];
    g.plants.forEach((p, i) => { const x = W * (i + .5) / n; o += plant(p, x, GY, hMax, spread); cols.push({ id: p.id, left: 100 * i / n, width: 100 / n }); });
    // habits: small flowers along the front, a patch for each habit
    const fl = g.flowers.filter(x => x.blooms > 0);
    fl.forEach((h, j) => { const cx = W * (j + .5) / fl.length + (n % 2 ? W / (2 * Math.max(1, n)) : 0); for (let k = 0; k < h.blooms; k++) o += daisy(((cx + (k - (h.blooms - 1) / 2) * 9.5) % W + W) % W, GY + 2 + (k % 2) * 3, 9 + ((k * 7) % 5) * 1.6); });
    g.visitors.slice(0, 3).forEach((v, i) => { const at = v.kind === 'bird' ? [356, 30] : v.kind === 'butterfly' ? [34, 40] : [W / 2 + 6, GY - 20]; o += VIS[v.kind](at[0], at[1]); });
    return { svg: `<svg class="gsvg" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false">${o}</svg>`, cols };
  }
  // one plant on its own (the plant sheet)
  function single(p) {
    const W = 390, H = 200, GY = 176;
    return `<svg class="gsvg one" viewBox="0 0 ${W} ${H}" aria-hidden="true" focusable="false"><path class="g-soil" d="M0,${GY} C90,${GY - 4} 200,${GY + 3} ${W},${GY - 2} L${W},${H} L0,${H}Z"/><path class="g-ground" d="M0,${GY} C90,${GY - 4} 200,${GY + 3} ${W},${GY - 2}"/>${plant(p, W / 2, GY, 150, 22)}</svg>`;
  }
  root.DPGarden = { scene, single };
})(this);
