/* Easter egg: keep pulling past the bottom of the homepage to reach a small Minesweeper board.
   Loaded only on pages with `easter_egg: true` in their front matter. No dependencies. */
(() => {
  'use strict';

  // Address of the page unlocked by winning. Encoded only so it is not readable at a glance;
  // to change it, rename the permalink in _pages and paste the output of btoa('/new-address/').
  const SECRET_URL = atob('L3RoZS10ZW50aC1taW5lLw==');
  const SIZE = 9;
  const MINES = 10;

  const PULL_WHEEL = 1500;   // wheel distance (px) that closes the ring
  const PULL_TOUCH = 300;    // finger travel (px) that closes the ring
  const MOVE_MS = 750;       // keep in step with --egg-move in easter-egg.css
  const LONG_PRESS_MS = 380;

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const el = (html) => {
    const holder = document.createElement('template');
    holder.innerHTML = html.trim();
    return holder.content.firstElementChild;
  };

  /* ---------------------------------------------------------------- Minesweeper */

  const ICONS = {
    flag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="egg-flag" d="M8 4.5 17.5 9 8 13.5Z"/><path d="M8 4v15M5.5 19.5h6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
    mine: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M4 12h16M6.4 6.4l11.2 11.2M17.6 6.4 6.4 17.6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="12" cy="12" r="5" fill="currentColor"/></svg>',
    cross: '<svg class="egg-cross" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>'
  };
  const eyes = '<circle cx="8.8" cy="9.9" r="1.15" fill="currentColor" stroke="none"/><circle cx="15.2" cy="9.9" r="1.15" fill="currentColor" stroke="none"/>';
  const FACES = {
    smile: `${eyes}<path d="M7.8 14.2c1 1.8 2.4 2.7 4.2 2.7s3.2-.9 4.2-2.7"/>`,
    ooh: `${eyes}<circle cx="12" cy="15.5" r="1.9"/>`,
    lost: '<path d="m7.4 8.5 2.8 2.8m0-2.8-2.8 2.8m6.4-2.8 2.8 2.8m0-2.8-2.8 2.8M8.2 17c.9-1.5 2.2-2.2 3.8-2.2s2.9.7 3.8 2.2"/>',
    won: '<path d="M5 8.5h14"/><path d="M6 8.5h5v1.3a2.5 2.5 0 0 1-5 0ZM13 8.5h5v1.3a2.5 2.5 0 0 1-5 0Z" fill="currentColor"/><path d="M8 14.6c.9 1.5 2.3 2.3 4 2.3s3.1-.8 4-2.3"/>'
  };

  function createGame(host) {
    const total = SIZE * SIZE;
    const neighbours = Array.from({ length: total }, (_, i) => {
      const row = Math.floor(i / SIZE), col = i % SIZE, list = [];
      for (let r = row - 1; r <= row + 1; r++) {
        for (let c = col - 1; c <= col + 1; c++) {
          if ((r !== row || c !== col) && r >= 0 && c >= 0 && r < SIZE && c < SIZE) list.push(r * SIZE + c);
        }
      }
      return list;
    });

    const game = el(`
      <div class="egg-game">
        <div class="egg-bar">
          <span class="egg-count" role="img"></span>
          <button class="egg-face" type="button" aria-label="Restart" title="Restart"></button>
          <span class="egg-time" role="img"></span>
        </div>
        <div class="egg-board" role="group" aria-label="Minesweeper, ${SIZE} by ${SIZE}, ${MINES} mines"></div>
        <p class="egg-note" role="status"></p>
      </div>`);
    const dialog = el(`
      <dialog class="egg-dialog" aria-labelledby="egg-win-title">
        <h2 id="egg-win-title">You did it!</h2>
        <p class="egg-result"></p>
        <p><a class="egg-secret">Enter the hidden page →</a></p>
        <button class="egg-again" type="button">Play again</button>
      </dialog>`);
    const board = game.querySelector('.egg-board');
    const face = game.querySelector('.egg-face');
    const countBox = game.querySelector('.egg-count');
    const timeBox = game.querySelector('.egg-time');
    const note = game.querySelector('.egg-note');
    dialog.querySelector('.egg-secret').href = SECRET_URL;
    const cells = Array.from({ length: total }, () => el('<button class="egg-cell" type="button" tabindex="-1"></button>'));
    board.append(...cells);
    host.append(game, dialog);

    // status: ready → playing → won | lost
    let status, mine, near, open, flag, hits, openCount, flagCount, seconds;
    let clock = 0, winTimer = 0, current = 0;

    const digits = (n) => (n < 0 ? `-${String(-n).padStart(2, '0')}` : String(n).padStart(3, '0'));
    const over = () => status === 'won' || status === 'lost';
    const setFace = (name) => {
      if (face.dataset.face === name) return;
      face.dataset.face = name;
      face.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.7"/>${FACES[name]}</svg>`;
    };
    const restFace = () => setFace(status === 'won' ? 'won' : status === 'lost' ? 'lost' : 'smile');

    const stopClock = () => { clearInterval(clock); clock = 0; };
    const startClock = () => {
      stopClock();
      clock = setInterval(() => { seconds = Math.min(999, seconds + 1); paintBar(); }, 1000);
    };

    function paintBar() {
      countBox.textContent = digits(MINES - flagCount);
      countBox.setAttribute('aria-label', `${MINES - flagCount} mines left`);
      timeBox.textContent = digits(seconds);
      timeBox.setAttribute('aria-label', `${seconds} seconds`);
    }

    function paintCell(i) {
      let look = '', content = '', label = 'hidden';
      if (open[i]) {
        look = near[i] ? `is-open n${near[i]}` : 'is-open';
        content = near[i] ? String(near[i]) : '';
        label = near[i] ? `${near[i]} nearby` : 'empty';
      } else if (status === 'lost' && mine[i] && !flag[i]) {
        look = hits.includes(i) ? 'is-open is-hit' : 'is-open';
        content = ICONS.mine; label = 'mine';
      } else if (status === 'lost' && flag[i] && !mine[i]) {
        look = 'is-open is-wrong';
        content = ICONS.mine + ICONS.cross; label = 'wrong flag';
      } else if (flag[i]) {
        look = 'is-flag'; content = ICONS.flag; label = 'flagged';
      }
      cells[i].className = `egg-cell ${look}`.trim();
      cells[i].innerHTML = content;
      cells[i].setAttribute('aria-label', `Row ${Math.floor(i / SIZE) + 1}, column ${(i % SIZE) + 1}, ${label}`);
    }

    function paint() {
      for (let i = 0; i < total; i++) paintCell(i);
      paintBar();
      restFace();
      game.dataset.status = status;
      if (status === 'won') note.innerHTML = `<a class="egg-secret" href="${SECRET_URL}">Enter the hidden page →</a>`;
      else if (status === 'lost') note.textContent = 'Boom. Press the face to try again.';
      else if (!note.querySelector('.egg-help')) {
        note.innerHTML = '<span class="egg-help egg-help--mouse">Click to open, right-click to flag.</span><span class="egg-help egg-help--touch">Tap to open, hold to flag.</span>';
      }
    }

    function reset() {
      stopClock();
      clearTimeout(winTimer);
      if (dialog.open) dialog.close();
      status = 'ready';
      mine = Array(total).fill(false);
      near = Array(total).fill(0);
      open = Array(total).fill(false);
      flag = Array(total).fill(false);
      hits = [];
      openCount = flagCount = seconds = 0;
      paint();
    }

    // Mines are laid after the first move, never on it or next to it, so the first move always opens an area.
    function layMines(first) {
      const pool = [];
      for (let i = 0; i < total; i++) if (i !== first && !neighbours[first].includes(i)) pool.push(i);
      for (let k = 0; k < MINES; k++) {
        const pick = k + Math.floor(Math.random() * (pool.length - k));
        [pool[k], pool[pick]] = [pool[pick], pool[k]];
        mine[pool[k]] = true;
      }
      for (let i = 0; i < total; i++) near[i] = neighbours[i].filter(n => mine[n]).length;
    }

    function openArea(start) {
      const queue = [start];
      while (queue.length) {
        const i = queue.pop();
        if (open[i] || flag[i] || mine[i]) continue;
        open[i] = true;
        openCount++;
        if (!near[i]) queue.push(...neighbours[i]);
      }
    }

    function finishMove(struck) {
      if (struck.length) {
        status = 'lost';
        hits = struck;
        stopClock();
      } else if (openCount === total - MINES) {
        status = 'won';
        stopClock();
        flag = mine.slice();
        flagCount = MINES;
        dialog.querySelector('.egg-result').textContent = `Board cleared in ${seconds} ${seconds === 1 ? 'second' : 'seconds'}.`;
        winTimer = setTimeout(() => { if (status === 'won' && dialog.showModal && !dialog.open) dialog.showModal(); }, 500);
      }
      paint();
    }

    function play(i) {
      if (over() || flag[i]) return;
      if (open[i]) {
        // Pressing a number whose flags are all placed opens the cells around it.
        if (!near[i] || neighbours[i].filter(n => flag[n]).length !== near[i]) return;
        const targets = neighbours[i].filter(n => !flag[n] && !open[n]);
        if (!targets.length) return;
        targets.forEach(openArea);
        finishMove(targets.filter(n => mine[n]));
        return;
      }
      if (status === 'ready') {
        layMines(i);
        status = 'playing';
        startClock();
      }
      openArea(i);
      finishMove(mine[i] ? [i] : []);
    }

    function toggleFlag(i) {
      if (over() || open[i]) return;
      flag[i] = !flag[i];
      flagCount += flag[i] ? 1 : -1;
      paintCell(i);
      paintBar();
    }

    /* Input. Mouse: click / right-click (or ctrl-click). Touch: tap / hold. Keyboard: arrows, Enter, F. */
    const indexOf = (event) => cells.indexOf(event.target.closest?.('.egg-cell'));
    let pointer = 'mouse', skipClick = false, hold = 0, holdX = 0, holdY = 0;
    const dropHold = () => { clearTimeout(hold); hold = 0; };

    board.addEventListener('pointerdown', event => {
      pointer = event.pointerType || 'mouse';
      skipClick = false;
      dropHold();
      const i = indexOf(event);
      if (i < 0 || over()) return;
      if (event.button === 0 && !event.ctrlKey && !flag[i]) setFace('ooh');
      if (pointer !== 'mouse' && event.isPrimary) {
        holdX = event.clientX; holdY = event.clientY;
        hold = setTimeout(() => {
          hold = 0;
          skipClick = true;
          toggleFlag(i);
          restFace();
          try { navigator.vibrate?.(15); } catch (_) {}
        }, LONG_PRESS_MS);
      }
    });
    board.addEventListener('pointermove', event => {
      if (hold && Math.hypot(event.clientX - holdX, event.clientY - holdY) > 10) dropHold();
    });
    ['pointerup', 'pointercancel'].forEach(type => window.addEventListener(type, () => { dropHold(); restFace(); }));
    game.addEventListener('contextmenu', event => {
      event.preventDefault();
      if (pointer !== 'mouse') return; // touch already flags through the hold timer
      const i = indexOf(event);
      if (i < 0) return;
      skipClick = true;
      toggleFlag(i);
      restFace();
    });
    board.addEventListener('click', event => {
      const i = indexOf(event);
      if (skipClick) { skipClick = false; return; }
      if (i >= 0) play(i);
    });
    board.addEventListener('focusin', event => {
      const i = indexOf(event);
      if (i < 0) return;
      cells[current].tabIndex = -1;
      current = i;
      cells[i].tabIndex = 0;
    });
    board.addEventListener('keydown', event => {
      skipClick = false;
      const i = indexOf(event);
      if (i < 0 || event.ctrlKey || event.metaKey || event.altKey) return;
      const row = Math.floor(i / SIZE), col = i % SIZE;
      const next = { ArrowUp: row > 0 && i - SIZE, ArrowDown: row < SIZE - 1 && i + SIZE, ArrowLeft: col > 0 && i - 1, ArrowRight: col < SIZE - 1 && i + 1 }[event.key];
      if (next !== undefined) { event.preventDefault(); if (next !== false) cells[next].focus(); }
      else if (event.key === 'f' || event.key === 'F') { event.preventDefault(); toggleFlag(i); }
    });
    cells[current].tabIndex = 0;

    face.addEventListener('click', reset);
    dialog.querySelector('.egg-again').addEventListener('click', reset);
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    reset();

    return {
      pause: stopClock,
      resume() { if (status === 'playing') startClock(); },
      get dialogOpen() { return dialog.open; }
    };
  }

  /* ---------------------------------------------------------------- Pull past the edge */

  const RING = 2 * Math.PI * 17;
  const ring = el('<div class="egg-ring" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" transform="rotate(-90 20 20)"/></svg></div>');
  const arc = ring.querySelector('circle');
  arc.style.strokeDasharray = String(RING);
  document.body.append(ring);

  let panel = null, game = null;
  let place = 'page';              // 'page' | 'moving' | 'game'
  let locked = false;              // page scroll is held while the board is showing
  let goal = 0, shown = 0, closing = false, frame = 0, lastFrame = 0, lastInput = 0, touching = false;
  const outside = () => document.querySelectorAll('.skip-link, .site-header, .site-shell, .site-footer');

  function build() {
    if (panel) return;
    panel = el('<div class="egg-panel" role="region" aria-label="Minesweeper" tabindex="-1" inert><button class="egg-back" type="button"><span aria-hidden="true">↑</span> Back</button><div class="egg-stage"></div></div>');
    document.body.append(panel);
    game = createGame(panel.querySelector('.egg-stage'));
    panel.querySelector('.egg-back').addEventListener('click', leave);
  }

  const atBottom = () => window.innerHeight + window.scrollY >= root.scrollHeight - 3;
  const atEdge = () => (place === 'page' ? !locked && atBottom() : place === 'game' && !game.dialogOpen && panel.scrollTop <= 0);
  const direction = () => (place === 'game' ? -1 : 1);

  function drawPull() {
    const lift = reducedMotion.matches ? 0 : 86 * (1 - (1 - shown) ** 2);
    root.classList.toggle('egg-pulling', shown > 0 && place === 'page');
    root.classList.toggle('egg-pulling-back', shown > 0 && place === 'game');
    root.style.setProperty('--egg-lift', `${lift.toFixed(2)}px`);
    arc.style.strokeDashoffset = String(RING * (1 - shown));
    ring.style.opacity = String(Math.min(1, shown * 5));
  }

  function step(now) {
    const dt = Math.min(64, now - lastFrame);
    lastFrame = now;
    if (!closing && !touching && now - lastInput > 240) goal = Math.max(0, goal - dt / 900);
    shown = reducedMotion.matches ? goal : shown + (goal - shown) * (1 - Math.exp(-dt / 70));
    if (Math.abs(goal - shown) < 0.004) shown = goal;
    drawPull();
    if (closing && shown === 1) { frame = 0; setTimeout(arrive, 130); return; }
    frame = shown > 0 || goal > 0 ? requestAnimationFrame(step) : 0;
  }

  function pull(amount) {
    if (closing || place === 'moving') return;
    goal = Math.min(1, Math.max(0, goal + amount));
    lastInput = performance.now();
    if (goal === 1) closing = true;
    if (goal > 0) build();
    if (!frame && goal > 0) { lastFrame = lastInput; frame = requestAnimationFrame(step); }
  }

  function arrive() {
    if (place === 'page') show(true); else leave();
  }

  function clearPull() {
    cancelAnimationFrame(frame);
    frame = 0;
    goal = shown = 0;
    closing = false;
    drawPull();
  }

  /* ---------------------------------------------------------------- Moving between page and board */

  function move(opening, done) {
    place = 'moving';
    root.classList.add('egg-moving');
    void panel.offsetHeight; // start the slide from the pulled position
    root.classList.toggle('egg-open', opening);
    setTimeout(() => {
      place = opening ? 'game' : 'page';
      root.classList.remove('egg-moving');
      clearPull();
      done();
      sync();
    }, reducedMotion.matches ? 30 : MOVE_MS + 30);
  }

  function show(push) {
    if (place !== 'page') return;
    build();
    const gutter = window.innerWidth - root.clientWidth;
    locked = true;
    root.classList.add('egg-lock');
    if (gutter > 0 && gutter <= 20) document.body.style.paddingRight = `${gutter}px`;
    if (push) { try { history.pushState({ egg: true }, ''); } catch (_) { useHistory = false; } }
    outside().forEach(node => { node.inert = true; });
    panel.inert = false;
    panel.scrollTop = 0;
    move(true, () => { panel.focus({ preventScroll: true }); game.resume(); });
  }

  function hide() {
    if (place !== 'game') return;
    game.pause();
    panel.inert = true;
    outside().forEach(node => { node.inert = false; });
    move(false, () => release(performance.now()));
  }

  // Leftover trackpad momentum must not carry the page away from the bottom, so wait for the wheel to rest.
  function release(since) {
    const now = performance.now();
    if (now - lastWheel < 160 && now - since < 1500) { setTimeout(release, 60, since); return; }
    root.classList.remove('egg-lock');
    document.body.style.paddingRight = '';
    locked = false;
  }

  function leave() {
    if (useHistory && history.state?.egg) history.back(); // popstate → sync() → hide()
    else hide();
  }

  // Browser Back and Forward move between the page and the board too.
  let useHistory = true;
  function sync() {
    if (!useHistory) return;
    const wanted = Boolean(history.state?.egg);
    if (wanted && place === 'page') show(false);
    else if (!wanted && place === 'game') hide();
  }

  /* ---------------------------------------------------------------- Input for the pull */

  let lastWheel = 0, lastSize = 0, edgeSince = 0, armed = false;
  window.addEventListener('wheel', event => {
    const now = performance.now();
    const rested = now - lastWheel > 140;
    lastWheel = now;
    if (event.ctrlKey) return; // zooming
    const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? window.innerHeight : 1;
    const delta = event.deltaY * unit * direction();
    const size = Math.abs(delta);
    const stronger = size > lastSize * 1.6 + 8;
    lastSize = size;
    if (!atEdge() || delta <= 0) {
      armed = false;
      edgeSince = 0;
      if (delta < 0 && goal > 0) pull(delta / PULL_WHEEL);
      return;
    }
    // The scroll that merely arrives at the edge (and its momentum) does not count; a new push does.
    if (!edgeSince) edgeSince = now;
    if (rested || stronger && now - edgeSince > 60 || now - edgeSince > 900) armed = true;
    if (armed) pull(Math.min(size, 100) / PULL_WHEEL);
  }, { passive: true });

  let touchY = null;
  window.addEventListener('touchstart', event => {
    touchY = event.touches.length === 1 ? event.touches[0].clientY : null;
    touching = touchY !== null;
  }, { passive: true });
  window.addEventListener('touchmove', event => {
    if (touchY === null || event.touches.length !== 1) return;
    const y = event.touches[0].clientY;
    const delta = (touchY - y) * direction();
    touchY = y;
    if (delta < 0 ? goal > 0 : atEdge()) pull(delta / PULL_TOUCH);
  }, { passive: true });
  ['touchend', 'touchcancel'].forEach(type => window.addEventListener(type, event => {
    if (event.touches.length) return;
    touchY = null;
    touching = false;
  }, { passive: true }));

  let keyArmed = false;
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && place === 'game' && !game.dialogOpen) { leave(); return; }
    if (place !== 'page' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const amount = { ArrowDown: 0.05, PageDown: 0.15, ' ': 0.15 }[event.key];
    if (!amount || event.target.closest?.('a, button, summary, input, textarea, select')) return;
    if (!event.repeat) keyArmed = atEdge();
    if (keyArmed && atEdge()) pull(amount);
  });

  // While the page rests on its bottom edge the ring replaces the browser's own bounce.
  const markEdge = () => root.classList.toggle('egg-edge', atBottom());
  window.addEventListener('scroll', markEdge, { passive: true });
  window.addEventListener('resize', markEdge, { passive: true });
  window.addEventListener('popstate', sync);
  if (history.state?.egg) history.replaceState(null, ''); // a reload always starts on the page itself
  markEdge();
  drawPull();
})();
