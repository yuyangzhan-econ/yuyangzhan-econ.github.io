/* Easter egg game: 2048 on the academic ladder. Two of a kind make the next step up; reach Tenure to win.
   Registered here and started by easter-egg.js, which passes in the shared pieces as `kit`. */
(() => {
  'use strict';

  const SIZE = 4;
  const LADDER = ['', 'Undergrad', 'RA', 'Predoc', 'PhD', 'Postdoc', 'AP', 'Tenure'];
  const TOP = LADDER.length - 1;
  const RA_SHARE = 0.1;       // how often a new tile is already an RA
  const RESUBMIT_CLEARS = 6;  // lowest tiles removed by the one Revise & Resubmit
  const MOVES_PER_YEAR = 5;
  const SLIDE_MS = 110;       // keep in step with .egg-tile in easter-egg.css

  const b = (text) => `<strong>${text}</strong>`;
  // Lines come in beats: the first pops in, then after a pause the punchline arrives word by word.
  // An aside waits a little longer still, as if muttered.
  const line = (first, punch = '', aside = '') => ({ first, punch, aside });
  const SAID = {
    2: line(`Two undergrads make one ${b('RA')}.`, 'That is also the budget.'),
    3: line(`${b('Predoc')}.`, 'Like an RA, but with hope.'),
    4: line(`${b('PhD')}.`, 'See you in six years', '(hopefully).'),
    5: line(`${b('Postdoc')}.`, 'The job market was thin this year.'),
    6: line(`${b('AP')}.`, 'The clock starts now.')
  };
  const STUCK = line('The referees have some comments.');
  const TWO_APS = line(`Two ${b('APs')},`, 'one tenured line.');
  const REJECTED = line('Rejected.', 'We wish you the best elsewhere.');
  const REJECTED_AGAIN = line('Rejected.', 'Have you considered industry?');
  const tell = ({ first, punch, aside }, lively) => {
    if (!lively) return [first, punch, aside].filter(Boolean).join(' ');
    const words = punch.split(' ').filter(Boolean);
    const late = words.map((word, i) => `<span class="egg-word" style="--i:${i}">${word}</span>`);
    if (aside) late.push(`<span class="egg-word" style="--i:${words.length + 9}">${aside}</span>`);
    return [`<span class="egg-beat">${first}</span>`, ...late].join(' ');
  };
  const HELP = '<span class="egg-help egg-help--mouse">Arrow keys to move.<br>Two of a kind make the next step up.</span><span class="egg-help egg-help--touch">Swipe to move.<br>Two of a kind make the next step up.</span>';

  // For each direction, the cells of every line, starting from the side the tiles move toward.
  const LINES = { left: [], right: [], up: [], down: [] };
  for (let i = 0; i < SIZE; i++) {
    const row = Array.from({ length: SIZE }, (_, k) => i * SIZE + k);
    const column = Array.from({ length: SIZE }, (_, k) => k * SIZE + i);
    LINES.left.push(row); LINES.right.push([...row].reverse());
    LINES.up.push(column); LINES.down.push([...column].reverse());
  }

  function createTenure(host, kit) {
    const game = kit.el(`
      <div class="egg-game egg-tenure" data-egg-swipe>
        <div class="egg-bar">
          <span class="egg-year"></span>
          <button class="egg-face" type="button" aria-label="Restart" title="Restart"></button>
          <span class="egg-time egg-rr"></span>
        </div>
        <div class="egg-ladder" role="img">
          ${'<i></i>'.repeat(SIZE * SIZE)}
          <div class="egg-verdict" hidden><p>Revise &amp; Resubmit</p><button type="button">Resubmit</button></div>
        </div>
        <p class="egg-note" role="status"></p>
      </div>`);
    const dialog = kit.el(`
      <dialog class="egg-dialog" aria-labelledby="egg-tenure-title">
        <h2 id="egg-tenure-title">You got tenure!</h2>
        <p class="egg-result"></p>
        <p>${kit.secretLink}</p>
        <button class="egg-again" type="button">Play again</button>
      </dialog>`);
    const board = game.querySelector('.egg-ladder');
    const face = game.querySelector('.egg-face');
    const yearBox = game.querySelector('.egg-year');
    const chanceBox = game.querySelector('.egg-rr');
    const verdict = game.querySelector('.egg-verdict');
    const note = game.querySelector('.egg-note');
    host.append(game, dialog);

    // status: playing → stuck (one Revise & Resubmit) → playing → won | lost
    let status, grid, moves, chances, best, said, settle = null, winTimer = 0, announced = false, rejections = 0;
    let shownLine = null, told = new Set();

    const free = () => grid.flatMap((tile, i) => (tile ? [] : [i]));
    const canMove = () => free().length > 0 || grid.some((tile, i) => {
      const right = i % SIZE < SIZE - 1 && grid[i + 1], below = i + SIZE < SIZE * SIZE && grid[i + SIZE];
      return (right && right.level === tile.level) || (below && below.level === tile.level);
    });

    const place = (tile, i) => {
      tile.node.style.setProperty('--r', Math.floor(i / SIZE));
      tile.node.style.setProperty('--c', i % SIZE);
    };
    function addTile(i, level, look) {
      const node = kit.el(`<div class="egg-tile ${look}" data-level="${level}"><span>${LADDER[level]}</span></div>`);
      grid[i] = { level, node };
      place(grid[i], i);
      board.append(node);
    }
    function addRandom() {
      const open = free();
      addTile(open[Math.floor(Math.random() * open.length)], Math.random() < RA_SHARE ? 2 : 1, 'is-new');
    }

    function paint() {
      const years = Math.floor(moves / MOVES_PER_YEAR);
      yearBox.textContent = `Year ${years}`;
      chanceBox.textContent = `R&R ${chances}`;
      kit.setFace(face, status === 'won' ? 'won' : status === 'lost' ? 'lost' : status === 'stuck' ? 'ooh' : 'smile');
      game.dataset.status = status;
      verdict.hidden = status !== 'stuck';
      board.setAttribute('aria-label', Array.from({ length: SIZE }, (_, r) =>
        grid.slice(r * SIZE, r * SIZE + SIZE).map(tile => (tile ? LADDER[tile.level] : 'empty')).join(', ')).join('; '));
      paintNote();
    }

    // One message at a time, first match wins. A line is acted out when it is new, not when it merely comes back.
    function paintNote() {
      if (status === 'won') { shownLine = null; note.innerHTML = kit.secretLink; return; }
      const now = status === 'lost' ? (rejections >= 3 ? REJECTED_AGAIN : REJECTED)
        : status === 'stuck' ? STUCK
        : grid.filter(tile => tile && tile.level === TOP - 1).length > 1 ? TWO_APS
        : SAID[said] || HELP;
      if (now === shownLine) return;
      shownLine = now;
      if (now === HELP) { note.innerHTML = HELP; return; }
      note.innerHTML = tell(now, !told.has(now)) + (status === 'lost' ? '<br>Press the face to reapply.' : '');
      told.add(now);
    }

    function announceWin() {
      clearTimeout(winTimer);
      winTimer = setTimeout(() => {
        if (status !== 'won' || !dialog.showModal || dialog.open) return;
        announced = true;
        dialog.showModal();
      }, 700);
    }

    function check() {
      if (best === TOP) {
        status = 'won';
        rejections = 0;
        const years = Math.max(1, Math.floor(moves / MOVES_PER_YEAR));
        dialog.querySelector('.egg-result').textContent = `It only took ${years} ${years === 1 ? 'year' : 'years'}.\nResults may not replicate in real life.`;
        announceWin();
      } else if (!canMove()) {
        if (chances) status = 'stuck';
        else { status = 'lost'; rejections++; }
      }
    }

    // Ends the running slide at once, so quick key presses never act on a half-moved board.
    function finishSlide() {
      if (!settle) return;
      clearTimeout(settle.timer);
      const { merged } = settle;
      settle = null;
      merged.forEach(({ gone, i, level, first }) => { gone.forEach(node => node.remove()); grid[i].node.remove(); addTile(i, level, first ? 'is-merged is-first' : 'is-merged'); });
    }

    function move(direction) {
      if (status !== 'playing') return;
      finishSlide();
      const before = grid.slice(), merged = [];
      let changed = false;
      LINES[direction].forEach(line => {
        const tiles = line.map(i => before[i]).filter(Boolean), result = [];
        tiles.forEach(tile => {
          const last = result[result.length - 1];
          if (last && !last.gone && last.level === tile.level) { last.gone = [tile.node]; last.level++; }
          else result.push({ tile, level: tile.level });
        });
        line.forEach((i, k) => {
          const entry = result[k];
          grid[i] = entry ? { level: entry.level, node: entry.tile.node } : null;
          if (!entry) return;
          place(entry.tile, i);
          if (entry.gone) {
            entry.gone.forEach(node => place({ node }, i));
            merged.push({ gone: entry.gone, i, level: entry.level });
          }
          if (before[i] !== entry.tile || entry.gone) changed = true;
        });
      });
      if (!changed) return;
      moves++;
      const top = Math.max(best, ...merged.map(entry => entry.level));
      if (top > best) {
        best = top;
        if (SAID[best]) said = best;
        merged.find(entry => entry.level === top).first = true;
      }
      if (best < TOP) addRandom();
      check();
      paint();
      settle = { merged, timer: setTimeout(finishSlide, SLIDE_MS) };
    }

    function resubmit() {
      if (status !== 'stuck') return;
      finishSlide();
      chances--;
      const lowest = grid.map((tile, i) => ({ i, level: tile ? tile.level : Infinity, tie: Math.random() }))
        .filter(entry => entry.level !== Infinity)
        .sort((x, y) => x.level - y.level || x.tie - y.tie).slice(0, RESUBMIT_CLEARS);
      lowest.forEach(({ i }) => {
        const { node } = grid[i];
        grid[i] = null;
        node.classList.add('is-cut');
        setTimeout(() => node.remove(), 260);
      });
      status = 'playing';
      paint();
      kit.focusPanel();
    }

    function reset() {
      finishSlide();
      clearTimeout(winTimer);
      if (dialog.open) dialog.close();
      board.querySelectorAll('.egg-tile').forEach(node => node.remove());
      grid = Array(SIZE * SIZE).fill(null);
      status = 'playing';
      moves = 0; chances = 1; best = 1; said = 0; announced = false;
      told = new Set();
      addRandom();
      addRandom();
      best = Math.max(...grid.map(tile => (tile ? tile.level : 0)));
      paint();
    }

    /* Input: arrow keys or WASD; a swipe or drag anywhere on the game. */
    const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down' };
    window.addEventListener('keydown', event => {
      const direction = KEYS[event.key];
      if (!direction || !kit.isActive() || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      move(direction);
    });
    let swipe = null;
    game.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
      swipe = { id: event.pointerId, x: event.clientX, y: event.clientY };
      try { game.setPointerCapture(event.pointerId); } catch (_) {}
    });
    game.addEventListener('pointermove', event => {
      if (!swipe || event.pointerId !== swipe.id) return;
      const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
      swipe = null; // one move per swipe
      move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    });
    ['pointerup', 'pointercancel'].forEach(type => game.addEventListener(type, () => { swipe = null; }));

    face.addEventListener('click', () => { reset(); kit.focusPanel(); });
    verdict.querySelector('button').addEventListener('click', resubmit);
    dialog.querySelector('.egg-again').addEventListener('click', () => { reset(); kit.focusPanel(); });
    kit.closeOnBackdrop(dialog);
    [game, dialog].forEach(kit.openSecretFrom);
    reset();

    return {
      pause() { clearTimeout(winTimer); if (dialog.open) dialog.close(); },
      resume() { if (status === 'won' && !announced) announceWin(); },
      restart: reset,
      get idle() { return moves === 0 || status === 'lost'; },
      get dialogOpen() { return dialog.open; }
    };
  }

  window.eggGames = Object.assign(window.eggGames || {}, { tenure: createTenure });
})();
