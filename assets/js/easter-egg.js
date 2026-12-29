/* Easter egg: keep pulling past the bottom of the homepage to reach a small hidden game.
   Loaded only on pages with `easter_egg: true` in their front matter. No dependencies. */
(() => {
  'use strict';

  // Address of the page unlocked by winning. Encoded only so it is not readable at a glance;
  // to change it, rename the permalink in _pages and paste the output of btoa('/new-address/').
  const SECRET_URL = atob('L3RoZS10ZW50aC1taW5lLw==');
  const SIZE = 9;
  const MINES = 10;
  const MAX_SECONDS = 999;
  // One name for each mine: the usual ways an empirical paper blows up.
  const MINE_NAMES = ['Endogeneity', 'Omitted Variable', 'Weak IV', 'Small N', 'Parallel Trends',
    'Reverse Causality', 'Selection Bias', 'Bad Controls', 'Data Not Available', 'Referee 2'];
  const STARS = [[30, '***'], [60, '**'], [120, '*']]; // seconds needed for each significance level
  // A button, not a link, so hovering does not show the address in the browser's status bar.
  const SECRET_LINK = '<button class="egg-secret" type="button">Hidden page</button>';

  // How hard the pull is. An ordinary scroll at the edge only bounces; raise these to ask for more force.
  const WHEEL_EFFORT = 1700; // px of forceful wheel or trackpad scrolling that fills the ring
  const TOUCH_EFFORT = 0.52; // share of the screen height a finger must drag in one go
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

  const setFace = (button, name) => {
    if (button.dataset.face === name) return;
    button.dataset.face = name;
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.7"/>${FACES[name]}</svg>`;
  };
  const openSecretFrom = (box) => box.addEventListener('click', event => {
    if (event.target.closest('.egg-secret')) location.assign(SECRET_URL);
  });
  const closeOnBackdrop = (dialog) => dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect(); // the dialog's own padding is not "outside"
    if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });

  function createMinesweeper(host) {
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
        <p class="egg-legend">*** 30s &nbsp; ** 60s &nbsp; * 120s</p>
        <p>${SECRET_LINK}</p>
        <button class="egg-again" type="button">Play again</button>
      </dialog>`);
    const board = game.querySelector('.egg-board');
    const face = game.querySelector('.egg-face');
    const countBox = game.querySelector('.egg-count');
    const timeBox = game.querySelector('.egg-time');
    const note = game.querySelector('.egg-note');
    [game, dialog].forEach(openSecretFrom);
    const cells = Array.from({ length: total }, () => el('<button class="egg-cell" type="button" tabindex="-1"></button>'));
    board.append(...cells);
    host.append(game, dialog);

    // status: ready → playing → won | lost
    let status, mine, near, open, flag, hits, names, openCount, flagCount, seconds;
    let clock = 0, clockStart = 0, elapsed = 0, winTimer = 0, announced = false, current = 0;

    const digits = (n) => (n < 0 ? `-${String(-n).padStart(2, '0')}` : String(n).padStart(3, '0'));
    const over = () => status === 'won' || status === 'lost';
    const setMood = (name) => setFace(face, name);
    const restFace = () => setMood(status === 'won' ? 'won' : status === 'lost' ? 'lost' : 'smile');

    // Measured against real time, so a busy or background tab does not slow the clock down.
    const readClock = () => {
      if (clock) seconds = Math.min(MAX_SECONDS, Math.floor((elapsed + performance.now() - clockStart) / 1000));
    };
    const stopClock = () => {
      if (!clock) return;
      readClock();
      elapsed += performance.now() - clockStart;
      clearInterval(clock);
      clock = 0;
    };
    const startClock = () => {
      if (clock || seconds >= MAX_SECONDS) return;
      clockStart = performance.now();
      clock = setInterval(() => {
        readClock();
        paintBar();
        if (seconds >= MAX_SECONDS) { stopClock(); paintNote(); } // the clock ends here; the game itself can go on
      }, 200);
    };
    const announceWin = () => {
      clearTimeout(winTimer);
      winTimer = setTimeout(() => {
        if (status !== 'won' || !dialog.showModal || dialog.open) return;
        announced = true;
        dialog.showModal();
      }, 500);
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
        content = ICONS.mine; label = `mine, ${names[i]}`;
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

    // Losses in a row, kept for this tab so that reloading does not clear the record.
    const losses = {
      get count() { try { return Number(sessionStorage.getItem('egg-losses')) || 0; } catch (_) { return losses.spare; } },
      set count(n) { losses.spare = n; try { sessionStorage.setItem('egg-losses', String(n)); } catch (_) {} },
      spare: 0
    };

    // One message at a time, first match wins: won, lost, flags all used, too many flags, clock at its limit, help.
    // On a lost board, `peek` is the cell being pointed at: every mine has a name to read.
    function paintNote(peek = -1) {
      const name = (i) => `<strong>${names[i]}</strong>`;
      let text = '';
      if (status === 'lost') {
        let first = `You hit ${name(hits[0])}${hits.length > 1 ? `, plus ${hits.length - 1} more` : ''}.`;
        if (peek >= 0 && hits.includes(peek)) first = `You hit ${name(peek)}.`;
        else if (peek >= 0 && mine[peek]) first = `${flag[peek] ? 'You caught' : 'This one was'} ${name(peek)}.`;
        else if (peek >= 0 && flag[peek]) first = 'False positive. No mine here.';
        text = `${first}\n${losses.count >= 5 ? 'You should retake econometrics… or Minesweeper.' : 'Press the face to try again.'}`;
      } else if (status === 'playing' && flagCount === MINES) text = `${MINES} flags placed. At least one is spurious.`;
      else if (status === 'playing' && flagCount > MINES) text = `${flagCount} flags for ${MINES} mines. You are overfitting.`;
      else if (status === 'playing' && seconds >= MAX_SECONDS) text = 'Still under review.';
      if (status === 'won') note.innerHTML = SECRET_LINK;
      else if (text) { if (note.innerHTML !== text) note.innerHTML = text; }
      else if (!note.querySelector('.egg-help')) {
        note.innerHTML = '<span class="egg-help egg-help--mouse">Click to open, right-click to flag.<br>Double-click a number to open around it.</span><span class="egg-help egg-help--touch">Tap to open, hold to flag.<br>Double-tap a number to open around it.</span>';
      }
    }

    function paint() {
      for (let i = 0; i < total; i++) paintCell(i);
      paintBar();
      restFace();
      game.dataset.status = status;
      paintNote();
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
      names = {};
      openCount = flagCount = seconds = elapsed = 0;
      announced = false;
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
      const spare = MINE_NAMES.slice();
      for (let i = 0; i < total; i++) if (mine[i]) names[i] = spare.splice(Math.floor(Math.random() * spare.length), 1)[0];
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

    // Won by opening every safe cell, or by flagging exactly the ten mines.
    const cleared = () => openCount === total - MINES || (flagCount === MINES && mine.every((isMine, i) => !isMine || flag[i]));

    function finishMove(struck) {
      if (struck.length) {
        status = 'lost';
        hits = struck;
        losses.count += 1;
        stopClock();
      } else if (cleared()) {
        status = 'won';
        stopClock();
        flag = mine.slice();
        flagCount = MINES;
        open = mine.map(isMine => !isMine);
        openCount = total - MINES;
        losses.count = 0;
        const stars = (STARS.find(([limit]) => seconds <= limit) || [0, ''])[1];
        dialog.querySelector('.egg-result').textContent = `Board cleared in ${seconds}${seconds >= MAX_SECONDS ? '+' : ''}${stars} ${seconds === 1 ? 'second' : 'seconds'}.${stars ? '' : '\nNot significant, but the sign is right.'}`;
        announceWin();
      }
      paint();
    }

    function openCell(i) {
      if (over() || flag[i] || open[i]) return;
      if (status === 'ready') {
        layMines(i);
        status = 'playing';
        startClock();
      }
      openArea(i);
      finishMove(mine[i] ? [i] : []);
    }

    // Opens everything around a number once it has that many flags. It trusts the flags: a wrong one sets off the mine.
    // With too few or too many flags nothing opens, as in the classic game.
    function openAround(i) {
      if (over() || !open[i] || !near[i]) return;
      if (neighbours[i].filter(n => flag[n]).length !== near[i]) return;
      const targets = neighbours[i].filter(n => !flag[n] && !open[n]);
      if (!targets.length) return;
      targets.forEach(openArea);
      finishMove(targets.filter(n => mine[n]));
    }

    function toggleFlag(i) {
      if (over() || open[i]) return false;
      flag[i] = !flag[i];
      flagCount += flag[i] ? 1 : -1;
      if (status === 'playing' && cleared()) { finishMove([]); return true; }
      paintCell(i);
      paintBar();
      paintNote();
      return true;
    }

    /* Input. Mouse: click, right-click (or ctrl-click), and double-click or both buttons on a number.
       Touch: tap, hold, double-tap. Keyboard: arrows, Enter, F. */
    const indexOf = (event) => cells.indexOf(event.target.closest?.('.egg-cell'));
    let pointer = 'mouse', skipClick = false, hold = 0, holdX = 0, holdY = 0;
    const dropHold = () => { clearTimeout(hold); hold = 0; };
    let both = false, skipMenu = false, lastNumber = -1, lastNumberAt = 0;

    // While a number is held down, the covered cells around it look pressed.
    const showPressed = (i) => {
      if (over() || !open[i] || !near[i]) return;
      neighbours[i].forEach(n => { if (!open[n] && !flag[n]) cells[n].classList.add('is-pressed'); });
    };
    const clearPressed = () => setTimeout(() => cells.forEach(cell => cell.classList.remove('is-pressed')), 110);

    board.addEventListener('pointerdown', event => {
      pointer = event.pointerType || 'mouse';
      skipClick = false;
      dropHold();
      const i = indexOf(event);
      if (i < 0 || over()) return;
      if (event.button === 0 && !event.ctrlKey && !flag[i]) { setMood('ooh'); showPressed(i); }
      if (pointer !== 'mouse' && event.isPrimary) {
        holdX = event.clientX; holdY = event.clientY;
        hold = setTimeout(() => {
          hold = 0;
          skipClick = true;
          const changed = toggleFlag(i);
          restFace();
          try { if (changed) navigator.vibrate?.(15); } catch (_) {}
        }, LONG_PRESS_MS);
      }
    });
    board.addEventListener('pointermove', event => {
      if (hold && Math.hypot(event.clientX - holdX, event.clientY - holdY) > 10) dropHold();
    });
    ['pointerup', 'pointercancel'].forEach(type => window.addEventListener(type, () => { dropHold(); restFace(); clearPressed(); }));
    board.addEventListener('mousedown', event => {
      both = (event.buttons & 3) === 3;
      skipMenu = both;
      if (!both) return;
      skipClick = true;
      const i = indexOf(event);
      if (i >= 0) showPressed(i);
    });
    window.addEventListener('mouseup', event => {
      if (!both) return;
      both = false;
      const i = indexOf(event);
      if (i >= 0) openAround(i);
    });
    game.addEventListener('contextmenu', event => {
      event.preventDefault();
      if (pointer !== 'mouse' || skipMenu) return; // touch flags through the hold timer; both buttons never flag
      const i = indexOf(event);
      if (i < 0) return;
      skipClick = true;
      toggleFlag(i);
      restFace();
    });
    board.addEventListener('click', event => {
      const i = indexOf(event);
      if (skipClick) { skipClick = false; return; }
      if (i < 0) return;
      if (!open[i]) { lastNumber = -1; openCell(i); return; }
      const now = performance.now();
      const twice = lastNumber === i && now - lastNumberAt < 450;
      lastNumber = twice ? -1 : i;
      lastNumberAt = now;
      if (twice || event.detail === 0) openAround(i); // detail 0: Enter or Space on the keyboard
    });
    // Reading the names on a lost board: point at a mine, tap it, or move to it with the arrow keys.
    const peekAt = (event) => { if (status === 'lost') paintNote(indexOf(event)); };
    board.addEventListener('pointerover', peekAt);
    board.addEventListener('pointerleave', event => { if (status === 'lost' && event.pointerType === 'mouse') paintNote(); });
    board.addEventListener('focusin', event => {
      const i = indexOf(event);
      if (i < 0) return;
      peekAt(event);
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
    closeOnBackdrop(dialog);
    reset();

    return {
      // An open or pending win message would otherwise block the page after the board has slid away.
      pause() {
        stopClock();
        clearTimeout(winTimer);
        if (dialog.open) dialog.close();
      },
      resume() {
        if (status === 'playing') startClock();
        else if (status === 'won' && !announced) announceWin();
      },
      restart: reset,
      get idle() { return status === 'ready' || status === 'lost'; },
      get dialogOpen() { return dialog.open; }
    };
  }

  /* ---------------------------------------------------------------- Pull past the edge */

  const RING = 2 * Math.PI * 17;
  const ring = el('<div class="egg-ring" aria-hidden="true"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" transform="rotate(-90 20 20)"/></svg></div>');
  const arc = ring.querySelector('circle');
  arc.style.strokeDasharray = String(RING);
  document.body.append(ring);

  // Every game takes (host, kit) and returns { pause, resume, restart, idle, dialogOpen }.
  // Others register themselves in window.eggGames before this file runs.
  const GAMES = { minesweeper: createMinesweeper, ...window.eggGames };
  const made = {};           // each game is built once, then restarted whenever it is drawn again
  let current = '';
  const FIRST = 'tenure';    // what everyone sees the very first time they open this
  const SEEN = 'egg-last-game';
  const firstTime = () => {
    if (current) return false;
    try { return !localStorage.getItem(SEEN); } catch (_) { return true; }
  };

  // The last two openings, oldest first. Games reached with Switch do not count.
  const opened = () => { try { return (localStorage.getItem(SEEN) || '').split(',').filter(name => GAMES[name]); } catch (_) { return []; } };

  // After that first time, every opening is a fair draw, except that no game comes up three times running.
  // Switch always brings up a different game.
  function pickGame(switching) {
    if (firstTime() && GAMES[FIRST]) return FIRST;
    const [before, last] = opened(), tired = before === last ? last : '';
    const names = Object.keys(GAMES).filter(name => name !== (switching ? current : tired));
    return names[Math.floor(Math.random() * names.length)];
  }

  function deal(switching = false) {
    const name = pickGame(switching);
    if (game) game.pause();
    current = name;
    if (!switching) { try { localStorage.setItem(SEEN, [...opened(), name].slice(-2).join(',')); } catch (_) {} }
    if (!made[name]) {
      const host = document.createElement('div');
      const kit = {
        el, setFace, openSecretFrom, closeOnBackdrop, secretLink: SECRET_LINK,
        isActive: () => place === 'game' && current === name && !game.dialogOpen,
        focusPanel: () => panel.focus({ preventScroll: true })
      };
      made[name] = { host, game: GAMES[name](host, kit) };
    }
    game = made[name].game;
    panel.querySelector('.egg-stage').replaceChildren(made[name].host);
    game.restart();
  }

  let panel = null, game = null;
  let place = 'page';              // 'page' | 'moving' | 'game'
  let locked = false;              // page scroll is held while the board is showing
  // `stretch` lifts the page a little on every scroll at the edge and springs straight back.
  // `effort` fills the ring. It drains all the time, so only a hard, sustained pull gets it to 1.
  let stretch = 0, effort = 0, lift = 0, arcShown = 0;
  let closing = false, frame = 0, lastFrame = 0, lastPush = 0, touching = false, dragged = 0;
  const outside = () => document.querySelectorAll('.skip-link, .site-header, .site-shell, .site-footer');

  function build() {
    if (panel) return;
    panel = el('<div class="egg-panel" role="region" aria-label="Hidden game" tabindex="-1" inert><button class="egg-back" type="button"><span aria-hidden="true">↑</span> Back</button><button class="egg-switch" type="button" aria-label="Switch to another game"><span aria-hidden="true">↻</span> Switch</button><div class="egg-stage"></div></div>');
    document.body.append(panel);
    panel.querySelector('.egg-back').addEventListener('click', leave);
    panel.querySelector('.egg-switch').addEventListener('click', () => { deal(true); panel.focus({ preventScroll: true }); });
  }

  const atBottom = () => window.innerHeight + window.scrollY >= root.scrollHeight - 3;
  const atEdge = () => (place === 'page' ? !locked && atBottom() : place === 'game' && !game.dialogOpen && panel.scrollTop <= 0);
  const direction = () => (place === 'game' ? -1 : 1);

  const LIFT = 110;       // px the page rises at full stretch
  const RING_FROM = 0.2;  // effort below this shows no ring at all
  const ringGoal = () => Math.max(0, (effort - RING_FROM) / (1 - RING_FROM));

  function drawPull() {
    const moving = lift > 0 || arcShown > 0;
    const shift = reducedMotion.matches ? 0 : lift;
    root.classList.toggle('egg-pulling', moving && place === 'page');
    root.classList.toggle('egg-pulling-back', moving && place === 'game');
    root.style.setProperty('--egg-lift', `${shift.toFixed(2)}px`);
    root.style.setProperty('--egg-ring', `${(reducedMotion.matches ? 66 : 24 + shift / 2).toFixed(2)}px`);
    arc.style.strokeDashoffset = String(RING * (1 - arcShown));
    ring.style.opacity = String(Math.min(1, arcShown * 8));
  }

  function step(now) {
    const dt = Math.max(0, Math.min(64, now - lastFrame));
    lastFrame = now;
    if (closing) { stretch = Math.max(stretch, 0.85); effort = 1; }
    else if (!touching) {
      const idle = now - lastPush;
      stretch *= Math.exp(-dt / (idle < 60 ? 260 : 110));
      effort = Math.max(0, effort - (dt / 1000) * (idle < 320 ? 0.3 : 2));
    }
    // The page stays slightly raised while the ring is filling, so the ring keeps its place between pushes.
    const liftGoal = LIFT * Math.max(stretch, 0.75 * Math.sqrt(ringGoal()));
    lift += (liftGoal - lift) * (1 - Math.exp(-dt / 50));
    arcShown += (ringGoal() - arcShown) * (1 - Math.exp(-dt / 60));
    if (liftGoal < 0.5 && lift < 0.5) lift = 0;
    if (Math.abs(ringGoal() - arcShown) < 0.006) arcShown = ringGoal();
    drawPull();
    if (closing && arcShown === 1) { frame = 0; setTimeout(arrive, 130); return; }
    frame = touching || lift > 0 || arcShown > 0 || effort > 0 ? requestAnimationFrame(step) : 0;
  }

  function wake() {
    if (effort >= 1) closing = true;
    build();
    if (!frame) { lastFrame = performance.now(); frame = requestAnimationFrame(step); }
  }

  const canPull = () => !closing && place !== 'moving';

  function push(distance, counts) {
    if (!canPull()) return;
    stretch += (1 - stretch) * Math.min(1, distance * (counts ? 1 : 0.3) / 420);
    if (counts) {
      effort = Math.min(1, effort + distance / WHEEL_EFFORT);
      lastPush = performance.now();
    }
    wake();
  }

  function letGo(distance) {
    if (!canPull()) return;
    effort = Math.max(0, effort - distance / 500);
    stretch = Math.max(0, stretch - distance / 300);
  }

  function drag(delta) {
    if (!canPull()) return;
    dragged = Math.max(0, dragged + delta);
    const need = Math.min(460, Math.max(240, window.innerHeight * TOUCH_EFFORT));
    stretch = (1 - 1 / (dragged * 0.5 / 260 + 1)) * 260 / LIFT;
    effort = Math.min(1, dragged / need);
    wake();
  }

  function arrive() {
    if (place === 'page') show(true); else leave();
  }

  function clearPull() {
    cancelAnimationFrame(frame);
    frame = 0;
    stretch = effort = lift = arcShown = dragged = 0;
    closing = false;
    drawPull();
  }

  /* ---------------------------------------------------------------- Moving between page and board */

  function move(opening, done, instant) {
    place = 'moving';
    if (!instant) root.classList.add('egg-moving');
    void panel.offsetHeight; // start the slide from the pulled position
    root.classList.toggle('egg-open', opening);
    const settle = () => {
      place = opening ? 'game' : 'page';
      root.classList.remove('egg-moving');
      clearPull();
      done();
      sync();
    };
    if (instant) settle();
    else setTimeout(settle, reducedMotion.matches ? 30 : MOVE_MS + 30);
  }

  function show(addToHistory, instant) {
    if (place !== 'page') return;
    build();
    if (!game || game.idle) deal(); // an unfinished or won game is still there on return
    const gutter = window.innerWidth - root.clientWidth;
    locked = true;
    root.classList.add('egg-lock');
    if (gutter > 0 && gutter <= 20) document.body.style.paddingRight = `${gutter}px`;
    if (addToHistory) { try { history.pushState({ egg: true }, ''); } catch (_) { useHistory = false; } }
    outside().forEach(node => { node.inert = true; });
    panel.inert = false;
    panel.scrollTop = 0;
    move(true, () => { panel.focus({ preventScroll: true }); game.resume(); }, instant);
  }

  function hide() {
    if (place !== 'game') return;
    game.pause();
    panel.inert = true;
    outside().forEach(node => { node.inert = false; });
    move(false, () => {
      // Hand the keyboard back, or the arrow keys keep aiming at the closed panel.
      const main = document.querySelector('main');
      main.tabIndex = -1;
      main.focus({ preventScroll: true });
      release(performance.now());
    });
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
  let speed = 0, peak = 0, valley = 0;

  // Trackpads keep sending events after the fingers lift. That glide fades steadily, so once the speed has
  // clearly dropped from its peak it no longer counts as pushing, until a new stroke picks the speed up again.
  function isPushing(size, gap, rested) {
    const now = size * 16.7 / Math.max(gap, 8);
    if (rested) { speed = peak = valley = Math.min(size, 40); return true; }
    if (size >= 80 && size === lastSize) return true; // a notched mouse wheel has no glide
    speed += (now - speed) * 0.35;
    valley = Math.min(valley, speed);
    if (speed > valley * 1.5 + 6) peak = valley = speed;
    else peak = Math.max(peak, speed);
    return speed >= peak * 0.8;
  }

  window.addEventListener('wheel', event => {
    const now = performance.now();
    const gap = now - lastWheel;
    const rested = gap > 140;
    lastWheel = now;
    if (event.ctrlKey) return; // zooming
    const unit = event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? window.innerHeight : 1;
    const delta = event.deltaY * unit * direction();
    const size = Math.abs(delta);
    const pushing = isPushing(size, gap, rested);
    const notch = size >= 80 && (rested || size === lastSize);
    lastSize = size;
    if (!atEdge() || delta <= 0) {
      armed = false;
      edgeSince = 0;
      if (delta < 0) letGo(size);
      return;
    }
    // The scroll that merely arrives at the edge gives a small bounce; only a new push after it counts.
    if (!edgeSince) edgeSince = now;
    if (rested || now - edgeSince > 900) armed = true;
    push(Math.min(size, notch ? 100 : Math.min(70, Math.max(14, gap * 4.2))), armed && pushing);
  }, { passive: true });

  let touchY = null;
  window.addEventListener('touchstart', event => {
    // Games that are played by swiping keep their touches to themselves.
    touchY = event.touches.length === 1 && !event.target.closest?.('[data-egg-swipe]') ? event.touches[0].clientY : null;
    dragged = 0;
  }, { passive: true });
  window.addEventListener('touchmove', event => {
    if (touchY === null || event.touches.length !== 1) return;
    const y = event.touches[0].clientY;
    const delta = (touchY - y) * direction();
    touchY = y;
    if (delta < 0 ? dragged > 0 : atEdge()) { touching = true; drag(delta); }
  }, { passive: true });
  ['touchend', 'touchcancel'].forEach(type => window.addEventListener(type, event => {
    if (event.touches.length) return;
    touchY = null;
    touching = false;
    dragged = lastPush = 0; // springs back at once
  }, { passive: true }));

  let keyArmed = false;
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && place === 'game' && !game.dialogOpen) { leave(); return; }
    if (place !== 'page' || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const distance = { ArrowDown: 60, PageDown: 170, ' ': 170 }[event.key];
    if (!distance || event.target.closest?.('a, button, summary, input, textarea, select')) return;
    if (!event.repeat) keyArmed = atEdge();
    if (keyArmed && atEdge()) push(distance, true);
  });

  // While the page rests on its bottom edge the ring replaces the browser's own bounce.
  const markEdge = () => root.classList.toggle('egg-edge', atBottom());
  window.addEventListener('scroll', markEdge, { passive: true });
  window.addEventListener('resize', markEdge, { passive: true });
  window.addEventListener('popstate', sync);
  markEdge();
  drawPull();
  if (history.state?.egg) show(false, true); // reloading the board, or coming back to it, stays on the board
})();
