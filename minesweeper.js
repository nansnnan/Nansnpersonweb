(() => {
  'use strict';

  const LEVELS = {
    beginner: { size: 9, mines: 10, label: '初级' },
    intermediate: { size: 12, mines: 24, label: '中级' },
    expert: { size: 16, mines: 40, label: '高级' }
  };
  const BEST_PREFIX = 'nansn-minesweeper-best-';
  const boardEl = document.getElementById('mine-board');
  const countEl = document.getElementById('mine-count');
  const timerEl = document.getElementById('mine-timer');
  const bestEl = document.getElementById('mine-best');
  const statusEl = document.getElementById('mine-status');
  const resetBtn = document.getElementById('mine-reset');
  const modeRevealBtn = document.getElementById('mine-mode-reveal');
  const modeFlagBtn = document.getElementById('mine-mode-flag');

  if (!boardEl) return;

  let levelKey = 'beginner';
  let mode = 'reveal';
  let size = LEVELS[levelKey].size;
  let mineTotal = LEVELS[levelKey].mines;
  let grid = [];
  let cellEls = [];
  let started = false;
  let over = false;
  let win = false;
  let flags = 0;
  let elapsed = 0;
  let timerId = null;
  let startedAt = 0;
  let explodedIndex = -1;
  let suppressClickUntil = 0;
  let pressTimer = null;
  let pressStart = null;

  function level() {
    return LEVELS[levelKey];
  }

  function indexOf(row, col) {
    return row * size + col;
  }

  function coordinates(index) {
    return [Math.floor(index / size), index % size];
  }

  function neighbors(row, col) {
    const result = [];
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (nr >= 0 && nr < size && nc >= 0 && nc < size) result.push([nr, nc]);
      }
    }
    return result;
  }

  function shuffle(items) {
    for (let i = items.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }

  function readBest() {
    try {
      const value = Number(localStorage.getItem(`${BEST_PREFIX}${levelKey}`));
      return Number.isFinite(value) && value > 0 ? value : null;
    } catch {
      return null;
    }
  }

  function writeBest(seconds) {
    try {
      localStorage.setItem(`${BEST_PREFIX}${levelKey}`, String(Math.max(1, seconds)));
    } catch {
      // 本地存储不可用时仍可正常游戏。
    }
  }

  function formatTime(seconds) {
    return String(Math.min(999, Math.max(0, seconds))).padStart(3, '0');
  }

  function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function stopTimer() {
    if (timerId) clearInterval(timerId);
    timerId = null;
  }

  function startTimer() {
    stopTimer();
    startedAt = Date.now();
    timerId = setInterval(() => {
      elapsed = Math.floor((Date.now() - startedAt) / 1000);
      updateStats();
    }, 250);
  }

  function updateStats() {
    if (countEl) countEl.textContent = String(mineTotal - flags);
    if (timerEl) timerEl.textContent = formatTime(elapsed);
    if (bestEl) {
      const best = readBest();
      bestEl.textContent = best ? `${best}s` : '--';
    }
  }

  function createGrid() {
    grid = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => ({
        mine: false,
        adj: 0,
        revealed: false,
        flagged: false
      }))
    );
  }

  function buildBoard() {
    boardEl.textContent = '';
    boardEl.style.setProperty('--size', String(size));
    boardEl.setAttribute('aria-label', `扫雷棋盘，${size} 乘 ${size}，${mineTotal} 颗雷`);
    cellEls = [];

    for (let index = 0; index < size * size; index++) {
      const [row, col] = coordinates(index);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'mine-cell';
      cell.dataset.index = String(index);
      cell.dataset.row = String(row);
      cell.dataset.col = String(col);
      cell.tabIndex = -1;
      boardEl.append(cell);
      cellEls.push(cell);
    }
  }

  function placeMines(safeRow, safeCol) {
    const safe = new Set();
    safe.add(indexOf(safeRow, safeCol));
    neighbors(safeRow, safeCol).forEach(([row, col]) => safe.add(indexOf(row, col)));

    const candidates = [];
    for (let index = 0; index < size * size; index++) {
      if (!safe.has(index)) candidates.push(index);
    }
    shuffle(candidates);
    candidates.slice(0, mineTotal).forEach((index) => {
      const [row, col] = coordinates(index);
      grid[row][col].mine = true;
    });

    for (let row = 0; row < size; row++) {
      for (let col = 0; col < size; col++) {
        grid[row][col].adj = neighbors(row, col)
          .filter(([nr, nc]) => grid[nr][nc].mine).length;
      }
    }
  }

  function floodReveal(row, col) {
    const stack = [[row, col]];
    while (stack.length > 0) {
      const [currentRow, currentCol] = stack.pop();
      const cell = grid[currentRow][currentCol];
      if (cell.revealed || cell.flagged || cell.mine) continue;
      cell.revealed = true;
      if (cell.adj === 0) {
        neighbors(currentRow, currentCol).forEach(([nr, nc]) => {
          if (!grid[nr][nc].revealed && !grid[nr][nc].flagged) stack.push([nr, nc]);
        });
      }
    }
  }

  function revealAllMines() {
    grid.forEach((row) => {
      row.forEach((cell) => {
        if (cell.mine) cell.revealed = true;
      });
    });
  }

  function checkWin() {
    const totalSafe = size * size - mineTotal;
    let revealedSafe = 0;
    grid.forEach((row) => {
      row.forEach((cell) => {
        if (!cell.mine && cell.revealed) revealedSafe++;
      });
    });
    if (revealedSafe !== totalSafe) return false;

    over = true;
    win = true;
    stopTimer();
    flags = mineTotal;
    grid.forEach((row) => {
      row.forEach((cell) => {
        if (cell.mine) cell.flagged = true;
      });
    });
    const best = readBest();
    if (best === null || elapsed < best) writeBest(elapsed);
    setStatus(`扫雷成功，用时 ${elapsed} 秒。`);
    render();
    return true;
  }

  function loseGame() {
    over = true;
    win = false;
    stopTimer();
    revealAllMines();
    setStatus(`踩到地雷，用时 ${elapsed} 秒。点击“重新开始”再试一次。`);
    render();
  }

  function revealCell(row, col) {
    if (over) return;
    const cell = grid[row][col];
    if (cell.revealed || cell.flagged) return;

    if (!started) {
      started = true;
      placeMines(row, col);
      startTimer();
    }

    if (cell.mine) {
      explodedIndex = indexOf(row, col);
      cell.revealed = true;
      loseGame();
      return;
    }

    floodReveal(row, col);
    if (checkWin()) return;
    setStatus(`继续排查，剩余 ${Math.max(0, mineTotal - flags)} 颗雷。`);
    render();
  }

  function toggleFlag(row, col) {
    if (over) return;
    const cell = grid[row][col];
    if (cell.revealed) return;
    cell.flagged = !cell.flagged;
    flags += cell.flagged ? 1 : -1;
    setStatus(cell.flagged ? '已插旗，切换“挖开”可继续排查。' : '已取消插旗。');
    render();
  }

  function chord(row, col) {
    if (over || !started) return;
    const cell = grid[row][col];
    if (!cell.revealed || cell.adj === 0) return;

    const around = neighbors(row, col);
    const flaggedCount = around.filter(([nr, nc]) => grid[nr][nc].flagged).length;
    if (flaggedCount !== cell.adj) return;

    for (const [nr, nc] of around) {
      const next = grid[nr][nc];
      if (next.flagged || next.revealed) continue;
      if (next.mine) {
        explodedIndex = indexOf(nr, nc);
        next.revealed = true;
        loseGame();
        return;
      }
      floodReveal(nr, nc);
    }
    if (!checkWin()) render();
  }

  function render() {
    grid.forEach((row, rowIndex) => {
      row.forEach((cell, colIndex) => {
        const index = indexOf(rowIndex, colIndex);
        const el = cellEls[index];
        if (!el) return;

        el.className = 'mine-cell';
        el.textContent = '';
        el.removeAttribute('data-number');

        if (cell.revealed && cell.mine) {
          el.classList.add('is-revealed', 'is-mine');
          if (index === explodedIndex) el.classList.add('is-exploded');
          el.textContent = '✹';
        } else if (cell.revealed) {
          el.classList.add('is-revealed');
          if (cell.adj > 0) {
            el.textContent = String(cell.adj);
            el.dataset.number = String(cell.adj);
          }
        } else if (cell.flagged) {
          el.classList.add('is-flagged');
          el.textContent = '⚑';
        }

        if (over && !cell.mine && cell.flagged) {
          el.classList.add('is-wrong');
          el.textContent = '×';
        }

        let label = `第 ${rowIndex + 1} 行第 ${colIndex + 1} 列，`;
        if (cell.revealed && cell.mine) label += '地雷';
        else if (cell.revealed && cell.adj > 0) label += `周围 ${cell.adj} 颗雷`;
        else if (cell.revealed) label += '空白';
        else if (cell.flagged) label += '插旗';
        else label += '未挖开';
        el.setAttribute('aria-label', label);
      });
    });
    updateStats();
  }

  function resetGame() {
    stopTimer();
    const current = level();
    size = current.size;
    mineTotal = current.mines;
    started = false;
    over = false;
    win = false;
    flags = 0;
    elapsed = 0;
    explodedIndex = -1;
    suppressClickUntil = 0;
    createGrid();
    buildBoard();
    setStatus('点击任意格子开始，第一次点击不会踩雷。');
    render();
  }

  function updateMode(nextMode) {
    mode = nextMode;
    modeRevealBtn?.classList.toggle('is-active', mode === 'reveal');
    modeFlagBtn?.classList.toggle('is-active', mode === 'flag');
    setStatus(mode === 'flag' ? '插旗模式：点击格子插旗或取消插旗。' : '挖开模式：点击格子排查。');
  }

  function cellAtEvent(event) {
    const el = event.target.closest('.mine-cell');
    if (!el) return null;
    const [row, col] = coordinates(Number(el.dataset.index));
    return { row, col };
  }

  boardEl.addEventListener('click', (event) => {
    if (Date.now() < suppressClickUntil) return;
    const target = cellAtEvent(event);
    if (!target) return;
    if (mode === 'flag') toggleFlag(target.row, target.col);
    else revealCell(target.row, target.col);
  });

  boardEl.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    const target = cellAtEvent(event);
    if (target) toggleFlag(target.row, target.col);
  });

  boardEl.addEventListener('dblclick', (event) => {
    const target = cellAtEvent(event);
    if (target) chord(target.row, target.col);
  });

  boardEl.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    if (event.button !== undefined && event.button !== 0) return;
    const target = cellAtEvent(event);
    if (!target) return;
    pressStart = { x: event.clientX, y: event.clientY, ...target };
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      pressTimer = null;
      suppressClickUntil = Date.now() + 700;
      toggleFlag(target.row, target.col);
    }, 500);
  });

  boardEl.addEventListener('pointermove', (event) => {
    if (!pressStart) return;
    if (Math.hypot(event.clientX - pressStart.x, event.clientY - pressStart.y) > 12) {
      clearTimeout(pressTimer);
      pressTimer = null;
      pressStart = null;
    }
  });

  ['pointerup', 'pointercancel', 'pointerleave'].forEach((name) => {
    boardEl.addEventListener(name, () => {
      clearTimeout(pressTimer);
      pressTimer = null;
      pressStart = null;
    });
  });

  document.querySelectorAll('[data-level]').forEach((button) => {
    button.addEventListener('click', () => {
      levelKey = button.dataset.level;
      document.querySelectorAll('[data-level]').forEach((item) => {
        item.classList.toggle('is-active', item === button);
      });
      resetGame();
    });
  });

  modeRevealBtn?.addEventListener('click', () => updateMode('reveal'));
  modeFlagBtn?.addEventListener('click', () => updateMode('flag'));
  resetBtn?.addEventListener('click', resetGame);

  resetGame();
})();
