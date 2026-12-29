/* Quiet backgrounds taken from economics. One figure each: a few lines, computed from the model, and the pointer,
   a mouse or a finger, is one thing in the theory. Nothing moves unless it does. A small switch under the profile
   steps through them; its name opens a fan with all of them. The choice is remembered on this computer. */
(() => {
  'use strict';
  const root = document.documentElement;
  const touchscreen = window.matchMedia('(pointer: coarse)');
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
    g.globalAlpha = W < 700 ? .6 : 1;                                     // on a phone they lie among the lines of text
    g.textAlign = align; g.fillStyle = colour; g.fillText(text, x, y); g.globalAlpha = 1;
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
      A, B, uA, uB, contract, market, source: ['Mas-Colell, Whinston and Green, ch. 15'], start: [.24, .36],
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

  // Least squares on 40 simulated points plus the pointer. The band is a 95% interval for the line, with HC1 standard errors.
  // Outlier and influence are kept apart, as in the textbooks: an outlier is far from the line the others draw (studentized
  // residual above 3), an influential point changes the slope a lot (DFBETAS above 2 over the root of n).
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
      return { a, b, se, mx, xx, s: Math.sqrt(data.reduce((t, [x, y]) => t + (y - a - b * x) ** 2, 0) / (n - 2)) };
    };
    const without = fit(sample), you = () => [m.x, 1 - m.y];
    const judge = (x, y) => {
      const n = sample.length + 1, now = fit([...sample, [x, y]]);
      return { now, off: Math.abs(y - without.a - without.b * x) / (without.s * Math.sqrt(1 + 1 / (n - 1) + (x - without.mx) ** 2 / without.xx)), pull: Math.abs(now.b - without.b) / (without.s / Math.sqrt(now.xx)), cut: 2 / Math.sqrt(n) };
    };
    return {
      sample, fit, judge, source: ['Simulated data. See Hansen, Econometrics, ch. 3'], start: [.93, .8],
      say() {
        const { now, off, pull, cut } = judge(...you()), slopes = `Slope ${signed(without.b)} without you, ${signed(now.b)} with you.`;
        if (off <= 2) return `You are one more observation. You fit right in. ${slopes}`;
        if (off <= 3) return `You look unusual, but one point in twenty does. ${slopes}`;
        return `You are an outlier, ${off.toFixed(1)} standard errors off the line, ${pull > cut ? 'and an influential one' : 'but with too little leverage to matter'}. ${slopes}`;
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
      read, density, N, source: ['Lee, McCrary, Moreira and Porter (2022)', 'American Economic Review'], start: [.46, .4],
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

  /* ---------------------------------------------------------------- 4. Solow */

  // Capital lasts one period, a generation: k' = s k^a. The pointer is today's capital and what is saved out of its output.
  function solow() {
    const a = .36, output = k => k ** a;
    const read = (x, y) => { const k = clamp(x, .015, .99), s = clamp(y / output(k), .06, .97); return { k, s, star: s ** (1 / (1 - a)) }; };
    return {
      a, output, read, source: ['Solow (1956)', 'Quarterly Journal of Economics', 'One period is one generation.'], start: [.14, .62],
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

  /* ---------------------------------------------------------------- 5. The median voter */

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
      raw, below, middle, read, source: ['Downs (1957)', 'Journal of Political Economy'], start: [.72, .5],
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

  /* ---------------------------------------------------------------- 6. A poverty trap */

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
      tomorrow, steady, read, source: ['Stylized curve, after Balboni et al. (2022)', 'Quarterly Journal of Economics'], start: [.36, .5],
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

  /* ---------------------------------------------------------------- The list: the order of the arrows, and of the fan from top to bottom */

  const FIRST = 'regression';
  const LIST = [
    { key: 'regression', name: 'Regression', make: outlier, icon: '<path d="M4 23 28 11"/><path class="k" d="M4 21 28 15"/><circle class="d" cx="9" cy="19" r="1.3"/><circle class="d" cx="14" cy="21" r="1.3"/><circle class="d" cx="19" cy="13" r="1.3"/><circle class="r" cx="25" cy="25" r="2"/><path class="r" d="M25 23V15.8"/>' },
    { key: 'edgeworth-box', name: 'Edgeworth box', make: edgeworth, icon: '<path d="M4 28C15 25 25 17 28 4"/><path class="k" d="M7 7C8 17 16 24 26 25M7 7C17 8 25 15 26 25"/><circle class="r" cx="7" cy="7" r="1.7"/>' },
    { key: 'none', name: 'No background', make: null, icon: '<path d="M7 25 25 7"/>' },
    { key: 'weak-instrument', name: 'Weak instrument', make: instrument, icon: '<path d="M3 26H29M12 5V26"/><path class="r" d="M21 5V26"/><path class="k" d="M3 25.5C9 25 10 11 14 11S19 25 29 25.5"/>' },
    { key: 'median-voter', name: 'Median voter', make: median, icon: '<path d="M3 26C9 26 10 8 16 8S23 26 29 26ZM16 4V8"/><path class="k" d="M20 11.5V26"/><path class="r" d="M17.6 8.5V26"/>' },
    { key: 'solow-model', name: 'Solow model', make: solow, icon: '<path d="M4 28 28 4"/><path class="k" d="M4 28C6 14 16 10 29 9"/><path class="r" d="M8.5 28V17.5H14.5V13.3H18.7"/>' },
    { key: 'poverty-trap', name: 'Poverty trap', make: trap, icon: '<path d="M4 28 28 4"/><path class="k" d="M4 26C16 26 15 7 29 7"/><circle class="r" cx="16" cy="16" r="1.8"/>' }
  ];

  /* ---------------------------------------------------------------- Stage */

  function stage() {
    const canvas = document.createElement('canvas'), header = document.querySelector('.site-header'), columns = [...document.querySelectorAll('.profile, main')];
    canvas.className = 'econ-field'; canvas.setAttribute('aria-hidden', 'true');
    g = canvas.getContext('2d'); document.body.prepend(canvas); root.classList.add('has-econ-field');
    const built = {}, goal = { x: .5, y: .5 }; let scene = null, top = 0, frame = 0, last = 0, seen = null, fade = 0, listener = () => {};

    // The writing comes first: the drawing is fainter behind it.
    function quiet() {
      const boxes = columns.map(node => node.getBoundingClientRect()), soft = 56, l = Math.min(...boxes.map(b => b.left)) - soft, w = Math.max(...boxes.map(b => b.right)) + soft - l;
      const shade = g.createLinearGradient(l, 0, l + w, 0);
      for (const [at, alpha] of [[0, 0], [soft / w, .5], [1 - soft / w, .5], [1, 0]]) shade.addColorStop(at, `rgba(0,0,0,${alpha})`);
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = shade; g.fillRect(l, 0, w, top + H); g.globalCompositeOperation = 'source-over';
    }
    function paint() {
      g.clearRect(0, 0, W, top + H);
      if (!scene) { listener('', ['']); return; }
      g.save(); g.translate(0, top); g.beginPath(); g.rect(0, 0, W, H); g.clip(); scene.draw(); g.restore();
      quiet(); listener(scene.say(), scene.source);
    }
    function size() {
      const r = Math.min(window.devicePixelRatio || 1, 2), w = root.clientWidth, h = Math.max(1, window.innerHeight - header.offsetHeight);
      // Phones show and hide their address bar while scrolling. The figure must not jump each time.
      const tall = touchscreen.matches && w === W ? Math.max(H, h) : h;
      if (w === W && tall === H && top === header.offsetHeight && canvas.width === Math.round(w * r)) return;
      top = header.offsetHeight; W = w; H = tall;
      canvas.width = Math.round(W * r); canvas.height = Math.round((top + H) * r); canvas.style.width = `${W}px`; canvas.style.height = `${top + H}px`;
      g.setTransform(r, 0, 0, r, 0, 0); paint();
    }
    function step(now) {
      const dt = clamp((now - last) / 1000, .001, .05), ease = 1 - Math.exp(-dt * 11); last = now;
      for (const k of ['x', 'y']) m[k] = Math.abs(goal[k] - m[k]) < 4e-4 ? goal[k] : m[k] + (goal[k] - m[k]) * ease;
      paint();
      frame = m.x !== goal.x || m.y !== goal.y ? requestAnimationFrame(step) : 0;   // nothing runs while the mouse rests
    }
    // Every figure opens in a pose that shows its point, and keeps it until the mouse is back on the page.
    function show(item) {
      const swap = () => {
        fade = 0; scene = item.make ? built[item.key] = built[item.key] || item.make() : null;
        if (scene) { [m.x, m.y] = scene.start; Object.assign(goal, m); }
        paint(); canvas.classList.remove('is-changing');
      };
      clearTimeout(fade);
      if (reducedMotion.matches || !scene) swap(); else { canvas.classList.add('is-changing'); fade = setTimeout(swap, 130); }
    }
    const asleep = target => !scene || fade || reducedMotion.matches || root.classList.contains('egg-lock') || (target.closest && target.closest('.econ-switch'));
    function follow(x, y) {
      goal.x = clamp(x / W, 0, 1); goal.y = clamp((y - top) / H, 0, 1);
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
    }
    window.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      const moved = seen && (event.clientX !== seen[0] || event.clientY !== seen[1]); seen = [event.clientX, event.clientY];
      if (moved && !asleep(event.target)) follow(event.clientX, event.clientY);              // browsers also report a mouse that has not moved
    }, { passive: true });
    // A tap, or a finger that scrolls the page, does what the mouse does.
    const finger = event => { if (event.touches.length === 1 && !asleep(event.target)) follow(event.touches[0].clientX, event.touches[0].clientY); };
    window.addEventListener('touchstart', finger, { passive: true }); window.addEventListener('touchmove', finger, { passive: true });
    window.addEventListener('resize', size, { passive: true });
    new MutationObserver(() => { colours(); paint(); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    colours(); size();
    return { show, listen(callback) { listener = callback; } };
  }

  /* ---------------------------------------------------------------- Switch and fan */

  function controls(scenery) {
    const panel = document.createElement('div');
    panel.className = 'econ-panel';
    panel.innerHTML = `<div class="econ-switch" role="group" aria-label="Page background">
        <button type="button" class="econ-step" data-step="-1" aria-label="Previous background"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5"/></svg></button>
        <button type="button" class="econ-name" aria-haspopup="menu" aria-expanded="false" title="All backgrounds"></button>
        <button type="button" class="econ-step" data-step="1" aria-label="Next background"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5"/></svg></button>
        <div class="econ-fan" role="menu" aria-label="Backgrounds" hidden></div>
      </div>
      <p class="econ-note" aria-hidden="true"><span></span><small></small></p>`;
    document.querySelector('.profile').append(panel);
    const box = panel.querySelector('.econ-switch'), title = panel.querySelector('.econ-name'), fan = panel.querySelector('.econ-fan'), words = panel.querySelector('.econ-note span'), source = panel.querySelector('.econ-note small');
    const items = LIST.map(item => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'econ-card'; button.setAttribute('role', 'menuitemradio'); button.tabIndex = -1;
      button.innerHTML = `<svg viewBox="0 0 32 32" aria-hidden="true">${item.icon}</svg><span>${item.name}</span>`;
      fan.append(button); return button;
    });
    const profile = panel.parentNode; let chosen = 0, showing = -1, open = false, closing = 0, ready = 0, leaving = 0, from = 0;

    const present = i => { if (i !== showing) { showing = i; scenery.show(LIST[i]); } };
    function choose(i, keep = true) {
      chosen = (i + LIST.length) % LIST.length; title.textContent = LIST[chosen].name; present(chosen);
      items.forEach((button, k) => button.setAttribute('aria-checked', String(k === chosen)));
      if (keep) { try { localStorage.setItem('econ-background', LIST[chosen].key); } catch (_) {} }
    }
    // Cards stand along a gentle arc, like files fanning out of the Dock: upwards if there is room, otherwise wherever there is more.
    // Either way the list reads from top to bottom.
    function unfold() {
      const b = box.getBoundingClientRect(), RADIUS = 1050, above = b.top - document.querySelector('.site-header').offsetHeight, below = window.innerHeight - b.bottom;
      const up = above > 42 * LIST.length + 14 || above > below, GAP = clamp(((up ? above : below) - 26) / LIST.length, 24, 42);     // closer together on a small screen
      items.forEach((button, i) => {
        const place = up ? LIST.length - 1 - i : i, turn = (place * GAP + 38) / RADIUS, x = RADIUS * (1 - Math.cos(turn)), y = RADIUS * Math.sin(turn) * (up ? -1 : 1);
        button.style.setProperty('--to', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${((up ? 1 : -1) * turn * 180 / Math.PI).toFixed(2)}deg)`);
        button.style.setProperty('--wait', `${place * 14}ms`);
      });
      clearTimeout(closing); open = true; from = window.scrollY; clearTimeout(ready); ready = setTimeout(() => fan.classList.add('is-ready'), reducedMotion.matches ? 0 : 340); fan.hidden = false; void fan.offsetWidth; fan.classList.add('is-open'); profile.classList.add('is-choosing'); title.setAttribute('aria-expanded', 'true');
    }
    function fold(focus) {
      if (!open) return;
      open = false; clearTimeout(leaving); clearTimeout(ready); fan.classList.remove('is-open', 'is-ready'); profile.classList.remove('is-choosing'); title.setAttribute('aria-expanded', 'false'); present(chosen);
      closing = setTimeout(() => { fan.hidden = true; }, reducedMotion.matches ? 0 : 240); if (focus) title.focus({ preventScroll: true });
    }
    panel.querySelectorAll('.econ-step').forEach(button => button.addEventListener('click', () => { fold(); choose(chosen + Number(button.dataset.step)); }));
    title.addEventListener('click', event => { if (open) { fold(); return; } unfold(); if (!event.detail) items[chosen].focus({ preventScroll: true }); });   // detail is 0 from the keyboard
    items.forEach((button, i) => {
      button.addEventListener('pointermove', () => { if (open) { clearTimeout(leaving); present(i); } });   // a preview, not a choice
      button.addEventListener('focus', () => { if (open) present(i); });
      button.addEventListener('click', event => { choose(i); fold(!event.detail); });
    });
    fan.addEventListener('pointerleave', () => { clearTimeout(leaving); leaving = setTimeout(() => { if (open) present(chosen); }, 180); });
    panel.addEventListener('keydown', event => {
      if (!open) return;
      const at = items.indexOf(document.activeElement), to = { ArrowUp: at < 0 ? LIST.length - 1 : at - 1, ArrowDown: at + 1, Home: 0, End: LIST.length - 1 }[event.key];
      if (event.key === 'Escape') { event.preventDefault(); fold(true); } else if (event.key === 'Tab') fold();
      else if (to !== undefined) { event.preventDefault(); items[(to + LIST.length) % LIST.length].focus({ preventScroll: true }); }
    });
    document.addEventListener('pointerdown', event => { if (open && !box.contains(event.target)) fold(); });
    window.addEventListener('scroll', () => { if (Math.abs(window.scrollY - from) > 20) fold(); }, { passive: true }); window.addEventListener('resize', () => { if (!touchscreen.matches) fold(); }, { passive: true });
    let cited = null;
    scenery.listen((text, origin) => {
      if (words.textContent !== text) words.textContent = text;
      if (cited === origin) return;
      const [who, journal, remark] = cited = origin, name = document.createElement('i'); name.textContent = journal || '';
      source.replaceChildren(who); if (journal) source.append(', ', name); if (remark) source.append('. ', remark);
    });

    let saved = ''; try { saved = localStorage.getItem('econ-background') || ''; } catch (_) {}
    const start = LIST.findIndex(item => item.key === saved);
    choose(start < 0 ? LIST.findIndex(item => item.key === FIRST) : start, false);
  }

  try { controls(stage()); } catch (error) {
    document.querySelectorAll('.econ-field, .econ-panel').forEach(node => node.remove()); root.classList.remove('has-econ-field');
    console.warn('Background unavailable:', error);
  }
})();
