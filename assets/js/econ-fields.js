/* Quiet backgrounds taken from economics, desktop only. One figure each: a few lines, computed from the model,
   and the pointer is one thing in the theory. A visit draws one of them; nothing moves unless the mouse does. */
(() => {
  'use strict';
  const root = document.documentElement;
  const desktop = window.matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let g = null, W = 0, H = 0, C = {};
  const m = { x: .5, y: .5 };             // the pointer, 0..1 from the top left, smoothed

  /* ---------------------------------------------------------------- Small tools */

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const percent = v => `${Math.round(v * 100)}%`;
  const signed = v => (v < -.005 ? '−' : '') + Math.abs(v).toFixed(2);
  // Seeded, so the made-up samples are the same for everyone.
  const seeded = seed => () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const normal = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
  const erf = x => {
    const t = 1 / (1 + .3275911 * Math.abs(x));
    const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-x * x);
    return x < 0 ? -y : y;
  };

  function colours() {
    C = root.dataset.theme === 'dark'
      ? { line: '#424347', mid: '#5b5d63', key: '#8b6a99', red: '#8a5552', bg: '#272727', blue: 'rgba(198,120,221,.10)', warm: 'rgba(220,130,120,.10)', text: '#8f9196', keyText: '#b98bc9', redText: '#c08983' }
      : { line: '#dedede', mid: '#bfbfbf', key: '#86a2d6', red: '#dc9d95', bg: '#fff', blue: 'rgba(62,103,177,.09)', warm: 'rgba(214,120,108,.11)', text: '#8b8b8b', keyText: '#5f7fbd', redText: '#c0736a' };
  }
  function path(points, colour, width = 1, dash = []) {
    g.beginPath();
    points.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash); g.stroke(); g.setLineDash([]);
  }
  function fill(points, colour) {
    if (points.length < 3) return;
    g.beginPath();
    points.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])));
    g.closePath(); g.fillStyle = colour; g.fill();
  }
  const under = (points, base, colour) => fill([[points[0][0], base], ...points, [points[points.length - 1][0], base]], colour);
  function dot([x, y], r, inside, edge) {
    g.beginPath(); g.arc(x, y, r, 0, 7);
    if (inside) { g.fillStyle = inside; g.fill(); }
    if (edge) { g.strokeStyle = edge; g.lineWidth = 1.3; g.stroke(); }
  }
  function label(text, x, y, colour = C.text, align = 'left') {
    g.font = 'italic 15px Georgia, "Times New Roman", serif';
    g.textAlign = align; g.fillStyle = colour; g.fillText(text, x, y);
  }

  /* ---------------------------------------------------------------- 1. Edgeworth box */

  // Two people, two goods, Cobb-Douglas. The pointer is the endowment, measured from A's corner (bottom left).
  function edgeworth() {
    const A = .62, B = .36;
    const uA = (x, y) => x ** A * y ** (1 - A), uB = (x, y) => (1 - x) ** B * (1 - y) ** (1 - B);
    const yA = (u, x) => (u / x ** A) ** (1 / (1 - A));                  // A's indifference curve
    const yB = (u, x) => 1 - (u / (1 - x) ** B) ** (1 / (1 - B));        // B's, seen from A's corner
    const contract = x => { const a = A / (1 - A), b = B / (1 - B); return b * x / (a * (1 - x) + b * x); };
    // The price of x in units of y that clears the market, and what A ends up with.
    const market = (x, y) => {
      const p = (A * y + B * (1 - y)) / (1 - A * x - B * (1 - x)), wealth = p * x + y;
      return { p, x: A * wealth / p, y: (1 - A) * wealth };
    };
    // Each curve runs exactly from one side of the box to another.
    const curve = (u, who) => {
      const share = who === 'A' ? A : B, from = u ** (1 / share), points = [];
      for (let i = 0; i <= 90; i++) {
        const own = from ** (1 - i / 90), other = (u / own ** share) ** (1 / (1 - share));
        points.push(who === 'A' ? [own * W, (1 - other) * H] : [(1 - own) * W, other * H]);
      }
      return points;
    };
    const endowment = () => [clamp(m.x, .03, .97), clamp(1 - m.y, .03, .97)];
    return {
      A, B, uA, uB, contract, market, source: 'Mas-Colell, Whinston and Green, ch. 15', start: [.24, .36],
      say() {
        const [x, y] = endowment();
        return Math.abs(contract(x) - y) < .012 ? 'You are the endowment, and already efficient. Nobody wants to trade.' : 'You are the endowment. Both of you would trade anywhere in the blue.';
      },
      draw() {
        for (let i = 1; i < 13; i++) { path(curve(i / 13, 'A'), C.line); path(curve(i / 13, 'B'), C.line); }
        const [ex, ey] = endowment(), a = uA(ex, ey), b = uB(ex, ey), e = market(ex, ey), low = [], high = [], whole = [], core = [];
        for (let i = 1; i < 1200; i++) {
          const x = i / 1200, bottom = yA(a, x), top = yB(b, x), c = contract(x);
          if (bottom <= top) { low.push([x * W, (1 - bottom) * H]); high.unshift([x * W, (1 - top) * H]); }
          whole.push([x * W, (1 - c) * H]);
          if (uA(x, c) >= a && uB(x, c) >= b) core.push([x * W, (1 - c) * H]);
        }
        fill([...low, ...high], C.blue);
        path(whole, C.mid, 1.2); if (core.length > 1) path(core, C.key, 2.2);
        path(curve(a, 'A'), C.key, 1.4); path(curve(b, 'B'), C.key, 1.4);
        path([[-W, (1 - ey - e.p * (ex + 1)) * H], [2 * W, (1 - ey + e.p * (2 - ex)) * H]], C.mid, 1, [5, 6]);
        dot([e.x * W, (1 - e.y) * H], 5, C.key); dot([ex * W, (1 - ey) * H], 5.5, C.bg, C.red);
        label('Person A', 14, H - 14); label('Person B', W - 14, 24, C.text, 'right');
        label('contract curve', W - 14, (1 - contract(.9)) * H + 6, C.text, 'right');
      }
    };
  }

  /* ---------------------------------------------------------------- 2. One outlier in a regression */

  // Least squares on 40 points plus the pointer. The band is a 95% interval for the line, with HC1 standard errors.
  function outlier() {
    const random = seeded(21);
    const sample = Array.from({ length: 40 }, () => { const x = .1 + .8 * random(); return [x, .3 + .38 * x + normal(random) * (.045 + .09 * x)]; });
    const fit = data => {
      const n = data.length, mx = data.reduce((s, d) => s + d[0], 0) / n, my = data.reduce((s, d) => s + d[1], 0) / n;
      let xx = 0, xy = 0;
      for (const [x, y] of data) { xx += (x - mx) ** 2; xy += (x - mx) * (y - my); }
      const b = xy / xx, a = my - b * mx;
      const se = at => {
        let v = 0;
        for (const [x, y] of data) v += ((1 / n + (at - mx) * (x - mx) / xx) * (y - a - b * x)) ** 2;
        return Math.sqrt(v * n / (n - 2));
      };
      return { a, b, se };
    };
    const without = fit(sample), you = () => [m.x, 1 - m.y];
    return {
      sample, fit, source: 'Hansen, Econometrics, ch. 3', start: [.93, .8],
      say() {
        const [x, y] = you(), now = fit([...sample, [x, y]]), slopes = `Slope ${signed(without.b)} without you, ${signed(now.b)} with you.`;
        if (Math.abs(y - without.a - without.b * x) < .07) return `You are one more observation. You fit right in. ${slopes}`;
        return Math.abs(now.b - without.b) < .015 ? `You are an outlier in the middle, so almost no leverage. ${slopes}` : `You are the outlier. ${slopes}`;
      },
      draw() {
        const P = (x, y) => [x * W, (1 - y) * H], [x, y] = you(), now = fit([...sample, [x, y]]), line = at => now.a + now.b * at, up = [], down = [];
        for (let i = 0; i <= 40; i++) { const at = i / 40, s = 1.96 * now.se(at); up.push(P(at, line(at) + s)); down.unshift(P(at, line(at) - s)); }
        fill([...up, ...down], C.blue);
        for (const [a, b] of sample) { path([P(a, b), P(a, line(a))], C.line); dot(P(a, b), 3.4, C.mid); }
        path([P(0, without.a), P(1, without.a + without.b)], C.mid, 1.2, [4, 6]);
        path([P(0, line(0)), P(1, line(1))], C.key, 2);
        path([P(x, y), P(x, line(x))], C.red, 1.4); dot(P(x, y), 5.5, C.bg, C.red);
      }
    };
  }

  /* ---------------------------------------------------------------- 3. A weak instrument */

  // One instrument, one endogenous regressor, normal errors. The 2SLS error is then a ratio of two correlated normals and
  // its density is exact. Right: a stronger first stage. Up: more endogeneity. The area under the curve is always one.
  function instrument() {
    const N = 400, TOP = 10.75, LO = -1.5, HI = 2.3;
    const read = (x, y) => { const mu = .15 + (TOP - .15) * x ** 1.5, rho = .02 + .92 * y; return { mu, rho, F: mu * mu + 1, ols: rho / (1 + mu * mu / N) }; };
    const density = (r, mu, rho) => {
      const s = 1 - rho * rho, a = (r * r - 2 * rho * r + 1) / s, b = mu * (1 - rho * r) / s;
      return (2 / a * Math.exp(-mu * mu / (2 * s)) + b / a * Math.sqrt(2 * Math.PI / a) * Math.exp((b * b / a - mu * mu / s) / 2) * erf(b / Math.sqrt(2 * a))) / (2 * Math.PI * Math.sqrt(s));
    };
    return {
      read, density, N, source: 'Lee, McCrary, Moreira and Porter (2022)', start: [.46, .4],
      say() {
        const { F } = read(m.x, 1 - m.y);
        return `You are the instrument. F = ${F.toFixed(F < 10 ? 1 : 0)}. ` + (F < 3 ? 'You are OLS with extra steps.' : F < 10 ? 'You are weak.' : F <= 104.7 ? 'Ten used to be enough.' : 'Even Lee et al. are happy.');
      },
      draw() {
        const q = read(m.x, 1 - m.y), X = r => (r - LO) / (HI - LO) * W, base = H * .93, k = H * .8 / 4.35, points = [];
        for (let i = 0; i <= 420; i++) { const r = LO + (HI - LO) * i / 420; points.push([X(r), base - density(r, q.mu, q.rho) * k]); }
        under(points, base, C.blue); path([[0, base], [W, base]], C.mid);
        path([[X(0), base], [X(0), H * .06]], C.mid, 1.4, [4, 6]); label('truth', X(0) - 8, H * .06 + 12, C.text, 'right');
        path([[X(q.ols), base], [X(q.ols), H * .06]], C.red, 1.8); label('OLS', X(q.ols) + 8, H * .06 + 12, C.redText);
        path(points, C.key, 2.2); const peak = points.reduce((a, p) => (p[1] < a[1] ? p : a)); label('2SLS', peak[0], peak[1] - 11, C.keyText, 'center');
        label('stronger instrument →', W - 14, base + 22, C.text, 'right'); label('more endogeneity ↑', 14, 24); dot([m.x * W, base], 5.5, C.bg, C.key);
      }
    };
  }

  /* ---------------------------------------------------------------- 4. Regression discontinuity */

  // The window reaches exactly to the pointer. Local polynomial on each side, triangular kernel, robust standard errors.
  // The lower half of the page is a linear fit; further up the order rises to 2, 3 and 4.
  function discontinuity() {
    const CUT = .5, JUMP = .1, random = seeded(176);
    const mean = r => (r < 0 ? .3 + .16 * Math.exp(6 * r) : .46 + JUMP + .16 * (1 - Math.exp(-6 * r)));
    const sample = Array.from({ length: 560 }, () => { const r = random() - CUT; return [r, mean(r) + normal(random) * .1]; }), bins = [];
    for (let i = 0; i < 48; i++) {
      const inside = sample.filter(d => Math.floor((d[0] + CUT) * 48) === i);
      if (inside.length) bins.push([0, 1].map(k => inside.reduce((s, d) => s + d[k], 0) / inside.length));
    }
    const solve = (M, v) => {
      const n = M.length, a = M.map((row, i) => [...row, v[i]]);
      for (let c = 0; c < n; c++) {
        let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
        [a[c], a[p]] = [a[p], a[c]];
        for (let r = 0; r < n; r++) if (r !== c) { const f = a[r][c] / a[c][c]; for (let k = c; k <= n; k++) a[r][k] -= f * a[c][k]; }
      }
      return a.map((row, i) => row[n] / row[i]);
    };
    const side = (right, h, order, data) => {
      const K = order + 1, M = Array.from({ length: K }, () => Array(K).fill(0)), v = Array(K).fill(0), used = [];
      for (const [r, y] of data) {
        if ((r >= 0) !== right || Math.abs(r) >= h) continue;
        const w = 1 - Math.abs(r) / h, x = Array.from({ length: K }, (_, k) => (r / h) ** k); used.push([x, w, y]);
        for (let i = 0; i < K; i++) { v[i] += w * x[i] * y; for (let j = 0; j < K; j++) M[i][j] += w * x[i] * x[j]; }
      }
      const c = solve(M, v), e = solve(M, v.map((_, i) => (i ? 0 : 1))), at = x => x.reduce((s, q, k) => s + q * c[k], 0);
      const variance = used.reduce((s, [x, w, y]) => s + (x.reduce((t, q, k) => t + q * e[k], 0) * w * (y - at(x))) ** 2, 0) * used.length / (used.length - K);
      return { edge: c[0], variance, at: r => at(c.map((_, k) => (r / h) ** k)) };
    };
    const noiseless = Array.from({ length: 1000 }, (_, i) => { const r = (i + .5) / 1000 - CUT; return [r, mean(r)]; }), known = {};
    const fit = (h, order) => {
      const key = `${h.toFixed(3)}/${order}`; h = +h.toFixed(3);
      if (!known[key]) {
        const l = side(false, h, order, sample), r = side(true, h, order, sample);
        known[key] = { l, r, jump: r.edge - l.edge, se: Math.sqrt(l.variance + r.variance), bias: side(true, h, order, noiseless).edge - side(false, h, order, noiseless).edge - JUMP };
      }
      return known[key];
    };
    const read = () => ({ h: clamp(Math.abs(m.x - CUT), .05, .5), order: 1 + (m.y < .5) + (m.y < .3) + (m.y < .14) });
    let shown = null;
    return {
      sample, mean, fit, JUMP, source: 'Imbens and Kalyanaraman (2012)', start: [.67, .72],
      say() {
        const { h, order } = read(), f = fit(h, order);
        return `You are the bandwidth. Jump ${signed(f.jump)} (${f.se.toFixed(2)}), truth ${JUMP.toFixed(2)}. ` + (order > 2 ? `Order ${order}? Gelman and Imbens would like a word.` : f.se > .05 ? 'Too narrow: all noise.' : Math.abs(f.bias) > .035 ? 'Too wide: all bias.' : 'About right.');
      },
      draw(dt) {
        const P = (r, y) => [(r + CUT) * W, H * (1.06 - 1.16 * y)], { h, order } = read(), f = fit(h, order), n = 36, goal = [];
        for (let i = 0; i <= n; i++) goal.push(f.l.at(-h * (1 - i / n)));
        for (let i = 0; i <= n; i++) goal.push(f.r.at(h * i / n));
        shown = shown && dt ? shown.map((v, i) => (Math.abs(goal[i] - v) < 5e-4 ? goal[i] : v + (goal[i] - v) * Math.min(1, dt * 14))) : goal; // glide between orders
        const [l] = P(-h, 0), [r] = P(h, 0), [c] = P(0, 0);
        g.fillStyle = C.blue; g.fillRect(l, 0, r - l, H);
        path([[l, 0], [l, H]], C.key, 1.2); path([[r, 0], [r, H]], C.key, 1.2); path([[c, 0], [c, H]], C.mid, 1.2, [4, 6]);
        for (const [x, y] of bins) dot(P(x, y), 3, Math.abs(x) < h ? C.mid : C.line);
        const left = [], right = [];
        for (let i = 0; i <= n; i++) { left.push(P(-h * (1 - i / n), shown[i])); right.push(P(h * i / n, shown[n + 1 + i])); }
        path(left, C.key, 2.4); path(right, C.key, 2.4); path([left[n], right[0]], C.red, 3); dot(left[n], 4, C.red); dot(right[0], 4, C.red);
        label('cutoff', c + 9, H - 14); label('bandwidth', r - 9, 24, C.keyText, 'right'); dot([m.x < CUT ? l : r, clamp(m.y, .01, .99) * H], 5.5, C.bg, C.key);
        return shown.some((v, i) => v !== goal[i]);
      }
    };
  }

  /* ---------------------------------------------------------------- 5. Solow */

  // Capital lasts one period, a generation: k' = s k^a. The pointer is today's capital and what is saved out of its output.
  function solow() {
    const a = .36, output = k => k ** a;
    const read = (x, y) => { const k = clamp(x, .015, .99), s = clamp(y / output(k), .06, .97); return { k, s, star: s ** (1 / (1 - a)) }; };
    return {
      a, output, read, source: 'Solow (1956), one period per generation', start: [.14, .62],
      say() {
        const q = read(m.x, 1 - m.y);
        return `You are today’s capital stock, saving ${percent(q.s)}. ` + (Math.abs(q.k - q.star) < .02 ? 'You are at k*, and there you stay.' : q.k < q.star ? 'You grow until k*.' : 'You shrink back to k*.');
      },
      draw() {
        const P = (k, v) => [k * W, (1 - v) * H], q = read(m.x, 1 - m.y), next = k => q.s * output(k), all = [], saved = [], steps = [P(q.k, 0), P(q.k, next(q.k))];
        for (let i = 0; i <= 140; i++) { const k = (i / 140) ** 2; all.push(P(k, output(k))); saved.push(P(k, next(k))); }
        for (let i = 0, k = q.k; i < 12; i++) { k = next(k); steps.push(P(k, k), P(k, next(k))); }
        path(all, C.mid, 1.2, [3, 6]); path([P(0, 0), P(1, 1)], C.mid, 1.6); path(saved, C.key, 2.2); path(steps, C.red, 1.6);
        path([P(q.star, q.star), P(q.star, 0)], C.key, 1, [4, 5]); dot(P(q.star, q.star), 5, C.key); dot(P(q.k, next(q.k)), 5.5, C.bg, C.red);
        label('k*', q.star * W + 9, H - 14, C.keyText); label('45°', 46, H - 14); label('output', W - 14, 24, C.text, 'right'); label('saved', W - 14, (1 - next(1)) * H - 11, C.keyText, 'right');
      }
    };
  }

  /* ---------------------------------------------------------------- 6. The median voter */

  // Voters on a line back the nearer candidate. The pointer is one candidate. The other best-responds: right beside you, on the
  // side of the median, where more voters are. At the median the best reply is the same spot, so the two stand on top of each other.
  function median() {
    const N = 2000, raw = x => .62 / .13 * Math.exp(-((x - .4) ** 2) / (2 * .13 ** 2)) + .38 / .11 * Math.exp(-((x - .7) ** 2) / (2 * .11 ** 2)), sum = [0];
    let peak = 0;
    for (let i = 1; i <= N; i++) { sum.push(sum[i - 1] + raw((i - .5) / N)); peak = Math.max(peak, raw(i / N)); }
    const below = x => { const t = clamp(x, 0, 1) * N, i = Math.min(N - 1, Math.floor(t)); return (sum[i] + (sum[i + 1] - sum[i]) * (t - i)) / sum[N]; };
    let lo = 0, hi = 1; for (let i = 0; i < 50; i++) { const z = (lo + hi) / 2; if (below(z) < .5) lo = z; else hi = z; }
    const middle = lo;
    const read = x => {
      const off = (middle - x) * W;                                       // pixels to the median
      if (Math.abs(off) < 9) return { together: true, you: middle, them: middle, split: middle, mine: .5 };
      const you = clamp(x, .015, .985), them = you + Math.sign(off) * Math.min(13, Math.abs(off) * .6) / W, split = (you + them) / 2;
      return { together: false, you, them, split, mine: them > you ? below(split) : 1 - below(split) };
    };
    return {
      raw, below, middle, read, source: 'Downs (1957)', start: [.72, .5],
      say() {
        const q = read(m.x);
        return q.together ? 'You both stand on the median voter now. 50% each, and nobody wants to move.' : `You are the candidate. You get ${Math.min(49, Math.round(q.mine * 100))}%. The other one stands right next to you, where the voters are.`;
      },
      draw() {
        const q = read(m.x), base = H * .92, P = x => [x * W, base - raw(x) / peak * H * .72], left = [], right = [], line = [];
        for (let i = 0; i <= 240; i++) { const x = i / 240; line.push(P(x)); if (x < q.split) left.push(P(x)); if (x > q.split) right.push(P(x)); }
        left.push(P(q.split)); right.unshift(P(q.split));
        if (q.together) { under(line, base, C.blue); under(line, base, C.warm); }        // the same offer: every voter is indifferent
        else { under(left, base, q.them > q.you ? C.blue : C.warm); under(right, base, q.them > q.you ? C.warm : C.blue); }
        path(line, C.mid, 1.5); path([[0, base], [W, base]], C.mid);
        const top = P(middle)[1]; path([[middle * W, base], [middle * W, top - 24]], C.mid, 1, [4, 5]); label('median voter', middle * W, top - 32, C.text, 'center');
        if (q.together) {
          path([[middle * W, base], P(middle)], C.key, 5); path([[middle * W, base], P(middle)], C.red, 2);
          dot([middle * W, base], 8, C.key); dot([middle * W, base], 4.5, C.red); label('you and them', middle * W, base + 26, C.keyText, 'center');
        } else {
          const s = Math.sign(q.them - q.you);
          path([[q.you * W, base], P(q.you)], C.key, 2); path([[q.them * W, base], P(q.them)], C.red, 2); dot([q.you * W, base], 5.5, C.key); dot([q.them * W, base], 5.5, C.red);
          label('you', q.you * W - s * 7, base + 25, C.keyText, s > 0 ? 'right' : 'left'); label('them', q.them * W + s * 5, base + 25, C.redText, s > 0 ? 'left' : 'right');
        }
      }
    };
  }

  /* ---------------------------------------------------------------- 7. A poverty trap */

  // Wealth tomorrow is an S-shaped function of wealth today. Left and right is the wealth you start with; higher lifts the curve.
  function trap() {
    const tomorrow = (w, u) => Math.max(0, .04 + .72 / (1 + Math.exp(-11 * (w - .42))) + (u - .5) * .4);
    const steady = u => {
      const at = tomorrow(0, u) <= 0 ? [0] : [], gap = w => tomorrow(w, u) - w;
      for (let i = 0; i < 1000; i++) {
        let a = Math.max(i / 1000, 1e-9), b = (i + 1) / 1000; if (gap(a) > 0 === gap(b) > 0) continue;
        for (let k = 0; k < 40; k++) { const z = (a + b) / 2; if (gap(z) > 0 === gap(a) > 0) a = z; else b = z; }
        at.push((a + b) / 2);
      }
      return at;
    };
    const read = (x, u) => { const at = steady(u), w = clamp(x, .01, .99), trapped = at.length === 3; return { at, w, u, trapped, out: trapped ? w > at[1] : at[0] > .5 }; };
    return {
      tomorrow, steady, read, source: 'Balboni et al. (2022)', start: [.36, .5],
      say() {
        const q = read(m.x, 1 - m.y), close = q.trapped && Math.abs(q.w - q.at[1]) < .07;
        if (!q.trapped) return q.out ? 'You are born here. It no longer matters: the trap is gone.' : 'You are born here. It does not matter: nobody gets out.';
        return 'You are born here. ' + (q.out ? (close ? 'Just over the threshold, so you climb out.' : 'Over the threshold, so you climb out.') : close ? 'So close. You slide back anyway.' : 'Below the threshold, so here you stay.');
      },
      draw() {
        const P = (w, v) => [w * W, (1 - v) * H], q = read(m.x, 1 - m.y), next = w => tomorrow(w, q.u), curve = [], steps = [P(q.w, 0), P(q.w, next(q.w))];
        for (let i = 0; i <= 160; i++) curve.push(P(i / 160, next(i / 160)));
        for (let i = 0, w = q.w; i < 24; i++) { w = next(w); steps.push(P(w, w), P(w, next(w))); }
        path([P(0, 0), P(1, 1)], C.mid, 1.6); path(curve, C.key, 2.2); path(steps, C.red, 1.6);
        if (q.trapped) { path([P(q.at[1], 0), P(q.at[1], 1)], C.red, 1, [4, 6]); label('threshold', q.at[1] * W + 9, H - 14, C.redText); }
        q.at.forEach((w, i) => (q.trapped && i === 1 ? dot(P(w, w), 5, C.bg, C.red) : dot(P(w, w), 5, C.key)));
        dot(P(q.w, next(q.w)), 5.5, C.bg, C.red); label('45°', 46, H - 14); label('wealth tomorrow', W - 14, (1 - next(1)) * H + 24, C.keyText, 'right');
      }
    };
  }

  const SCENES = { edgeworth, outlier, instrument, discontinuity, solow, median, trap };

  /* ---------------------------------------------------------------- Stage */

  function start(name) {
    const canvas = document.createElement('canvas'), note = document.createElement('p'), scene = SCENES[name]();
    const words = document.createElement('span'), source = document.createElement('small');
    canvas.className = 'econ-field'; note.className = 'econ-note';
    canvas.setAttribute('aria-hidden', 'true'); note.setAttribute('aria-hidden', 'true');
    source.textContent = scene.source; note.append(words, source); document.body.prepend(canvas); document.body.append(note);
    g = canvas.getContext('2d'); [m.x, m.y] = scene.start;
    const header = document.querySelector('.site-header'), profile = document.querySelector('.profile'), main = document.querySelector('main'), footer = document.querySelector('.site-footer');
    const goal = { ...m }; let top = 0, frame = 0, last = 0, noteOn = false, seen = null;

    // The writing comes first: the drawing is fainter behind it, and gone behind the note.
    function quiet() {
      const soft = 56, l = Math.min(profile.getBoundingClientRect().left, main.getBoundingClientRect().left) - soft, w = main.getBoundingClientRect().right + soft - l;
      const shade = g.createLinearGradient(l, 0, l + w, 0);
      for (const [at, alpha] of [[0, 0], [soft / w, .5], [1 - soft / w, .5], [1, 0]]) shade.addColorStop(at, `rgba(0,0,0,${alpha})`);
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = shade; g.fillRect(l, 0, w, top + H);
      if (noteOn) {
        const b = note.getBoundingClientRect();
        for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(0,0,0,.38)'; g.fillRect(b.left - 14 + i * 2, b.top - 12 + i * 2, b.width + 20 - i * 4, b.height + 24 - i * 4); }
      }
      g.globalCompositeOperation = 'source-over';
    }
    function paint(dt = 0) {
      g.clearRect(0, 0, W, top + H);
      g.save(); g.translate(0, top); g.beginPath(); g.rect(0, 0, W, H); g.clip(); const busy = scene.draw(dt); g.restore();
      const line = scene.say(); if (words.textContent !== line) words.textContent = line;
      quiet(); return busy;
    }
    // The note sits in the empty lower left corner, and only while nothing else is there.
    function placeNote() {
      const b = note.getBoundingClientRect(), on = profile.getBoundingClientRect().bottom + 24 < b.top && footer.getBoundingClientRect().top > b.bottom + 10;
      if (on === noteOn) return false;
      noteOn = on; note.classList.toggle('is-on', on); return true;
    }
    function size() {
      const r = Math.min(window.devicePixelRatio || 1, 2); top = header.offsetHeight; W = root.clientWidth; H = Math.max(1, window.innerHeight - top);
      canvas.width = Math.round(W * r); canvas.height = Math.round((top + H) * r); canvas.style.width = `${W}px`; canvas.style.height = `${top + H}px`;
      g.setTransform(r, 0, 0, r, 0, 0); placeNote(); paint();
    }
    function step(now) {
      const dt = clamp((now - last) / 1000, .001, .05), ease = 1 - Math.exp(-dt * 11); last = now;
      for (const k of ['x', 'y']) m[k] = Math.abs(goal[k] - m[k]) < 4e-4 ? goal[k] : m[k] + (goal[k] - m[k]) * ease;
      const busy = paint(dt);
      frame = busy || m.x !== goal.x || m.y !== goal.y ? requestAnimationFrame(step) : 0;   // nothing runs while the mouse rests
    }
    const locked = () => root.classList.contains('egg-lock');                                // a hidden game covers the page
    window.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch' || reducedMotion.matches || !desktop.matches || locked()) return;
      const moved = seen && (event.clientX !== seen[0] || event.clientY !== seen[1]); seen = [event.clientX, event.clientY];
      if (!moved) return;                                                                    // browsers also report a mouse that has not moved
      goal.x = clamp(event.clientX / W, 0, 1); goal.y = clamp((event.clientY - top) / H, 0, 1);
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
    }, { passive: true });
    window.addEventListener('scroll', () => { if (!locked() && placeNote() && !frame) paint(); }, { passive: true });
    window.addEventListener('resize', size, { passive: true });
    new MutationObserver(() => { colours(); paint(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    colours(); size();
  }

  // A different one on every visit.
  function pick() {
    let last = ''; try { last = localStorage.getItem('econ-field') || ''; } catch (_) {}
    const names = Object.keys(SCENES).filter(name => name !== last), name = names[Math.floor(Math.random() * names.length)];
    try { localStorage.setItem('econ-field', name); } catch (_) {}
    return name;
  }

  let begun = false;
  const begin = () => {
    if (begun || !desktop.matches) return;
    begun = true;
    try { start(pick()); } catch (error) { document.querySelectorAll('.econ-field, .econ-note').forEach(node => node.remove()); console.warn('Background unavailable:', error); }
  };
  begin();
  desktop.addEventListener('change', begin);
})();
