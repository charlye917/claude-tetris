'use strict';

const COLS = 10;
const ROWS = 20;
const BLOCK = 30;

const COLORS = [
  null,
  '#4dd0e1', // I - cyan
  '#ffd54f', // O - yellow
  '#ba68c8', // T - purple
  '#81c784', // S - green
  '#e57373', // Z - red
  '#7986cb', // J - indigo
  '#ffb74d', // L - orange
];

// Paleta más saturada para que las piezas contrasten sobre fondo claro
const COLORS_LIGHT = [
  null,
  '#00a5b8', // I
  '#e0a800', // O
  '#8e24aa', // T
  '#2e9e44', // S
  '#d32f2f', // Z
  '#3949ab', // J
  '#ef6c00', // L
];

const PIECES = [
  null,
  [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], // I
  [[2,2],[2,2]],                               // O
  [[0,3,0],[3,3,3],[0,0,0]],                  // T
  [[0,4,4],[4,4,0],[0,0,0]],                  // S
  [[5,5,0],[0,5,5],[0,0,0]],                  // Z
  [[6,0,0],[6,6,6],[0,0,0]],                  // J
  [[0,0,7],[7,7,7],[0,0,0]],                  // L
];

const LINE_SCORES = [0, 100, 300, 500, 800];

const canvas = document.getElementById('board');
const ctx = canvas.getContext('2d');
const nextCanvas = document.getElementById('next-canvas');
const nextCtx = nextCanvas.getContext('2d');
const scoreEl = document.getElementById('score');
const linesEl = document.getElementById('lines');
const levelEl = document.getElementById('level');
const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayScore = document.getElementById('overlay-score');
const restartBtn = document.getElementById('restart-btn');
const themeBtn = document.getElementById('theme-toggle');

let theme = document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';

let board, current, next, score, lines, level, paused, gameOver, lastTime, dropAccum, dropInterval, animId;

function createBoard() {
  return Array.from({ length: ROWS }, () => new Array(COLS).fill(0));
}

function randomPiece() {
  const type = Math.floor(Math.random() * 7) + 1;
  const shape = PIECES[type].map(row => [...row]);
  return { type, shape, x: Math.floor(COLS / 2) - Math.floor(shape[0].length / 2), y: 0 };
}

function collide(shape, ox, oy) {
  for (let r = 0; r < shape.length; r++) {
    for (let c = 0; c < shape[r].length; c++) {
      if (!shape[r][c]) continue;
      const nx = ox + c;
      const ny = oy + r;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
      if (ny >= 0 && board[ny][nx]) return true;
    }
  }
  return false;
}

function rotateCW(shape) {
  const rows = shape.length, cols = shape[0].length;
  const result = Array.from({ length: cols }, () => new Array(rows).fill(0));
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      result[c][rows - 1 - r] = shape[r][c];
  return result;
}

function tryRotate() {
  const rotated = rotateCW(current.shape);
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    if (!collide(rotated, current.x + kick, current.y)) {
      current.shape = rotated;
      current.x += kick;
      return;
    }
  }
}

function merge() {
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        board[current.y + r][current.x + c] = current.shape[r][c];
}

function clearLines() {
  let cleared = 0;
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r].every(v => v !== 0)) {
      board.splice(r, 1);
      board.unshift(new Array(COLS).fill(0));
      cleared++;
      r++;
    }
  }
  if (cleared) {
    lines += cleared;
    score += (LINE_SCORES[cleared] || 0) * level;
    level = Math.floor(lines / 10) + 1;
    dropInterval = Math.max(100, 1000 - (level - 1) * 90);
    updateHUD();
  }
}

function ghostY() {
  let gy = current.y;
  while (!collide(current.shape, current.x, gy + 1)) gy++;
  return gy;
}

function hardDrop() {
  const gy = ghostY();
  score += (gy - current.y) * 2;
  current.y = gy;
  lockPiece();
}

function softDrop() {
  if (!collide(current.shape, current.x, current.y + 1)) {
    current.y++;
    score += 1;
    updateHUD();
  } else {
    lockPiece();
  }
}

function lockPiece() {
  merge();
  const linesBefore = lines;
  clearLines();
  updateCombo(lines > linesBefore);
  spawn();
}

function spawn() {
  current = next;
  next = randomPiece();
  if (collide(current.shape, current.x, current.y)) {
    endGame();
  }
  drawNext();
}

function updateHUD() {
  scoreEl.textContent = score.toLocaleString();
  linesEl.textContent = lines;
  levelEl.textContent = level;
}

function drawBlock(context, x, y, colorIndex, size, alpha) {
  if (!colorIndex) return;
  const color = (theme === 'light' ? COLORS_LIGHT : COLORS)[colorIndex];
  context.globalAlpha = alpha ?? 1;
  context.fillStyle = color;
  context.fillRect(x * size + 1, y * size + 1, size - 2, size - 2);
  // highlight
  context.fillStyle = 'rgba(255,255,255,0.12)';
  context.fillRect(x * size + 1, y * size + 1, size - 2, 4);
  context.globalAlpha = 1;
}

function drawGrid() {
  ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--grid-color').trim() || '#22222e';
  ctx.lineWidth = 0.5;
  for (let c = 1; c < COLS; c++) {
    ctx.beginPath();
    ctx.moveTo(c * BLOCK, 0);
    ctx.lineTo(c * BLOCK, ROWS * BLOCK);
    ctx.stroke();
  }
  for (let r = 1; r < ROWS; r++) {
    ctx.beginPath();
    ctx.moveTo(0, r * BLOCK);
    ctx.lineTo(COLS * BLOCK, r * BLOCK);
    ctx.stroke();
  }
}

function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  drawGrid();

  // board
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++)
      drawBlock(ctx, c, r, board[r][c], BLOCK);

  // ghost
  const gy = ghostY();
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      if (current.shape[r][c])
        drawBlock(ctx, current.x + c, gy + r, current.shape[r][c], BLOCK, 0.2);

  // current piece
  for (let r = 0; r < current.shape.length; r++)
    for (let c = 0; c < current.shape[r].length; c++)
      drawBlock(ctx, current.x + c, current.y + r, current.shape[r][c], BLOCK);
}

function drawNext() {
  const NB = 30;
  nextCtx.clearRect(0, 0, nextCanvas.width, nextCanvas.height);
  const shape = next.shape;
  const offX = Math.floor((4 - shape[0].length) / 2);
  const offY = Math.floor((4 - shape.length) / 2);
  for (let r = 0; r < shape.length; r++)
    for (let c = 0; c < shape[r].length; c++)
      drawBlock(nextCtx, offX + c, offY + r, shape[r][c], NB);
}

function endGame() {
  gameOver = true;
  cancelAnimationFrame(animId);
  overlayTitle.textContent = 'GAME OVER';
  overlayScore.textContent = `Puntuación: ${score.toLocaleString()}`;
  overlay.classList.remove('hidden');
  showGameOverRecords();
}

function togglePause() {
  if (!board || gameOver) return;
  paused = !paused;
  if (!paused) {
    lastTime = performance.now();
    loop(lastTime);
  } else {
    cancelAnimationFrame(animId);
    overlayTitle.textContent = 'PAUSA';
    overlayScore.textContent = '';
    overlay.classList.remove('hidden');
  }
}

function loop(ts) {
  const dt = ts - lastTime;
  lastTime = ts;
  dropAccum += dt;
  if (dropAccum >= dropInterval) {
    dropAccum = 0;
    if (!collide(current.shape, current.x, current.y + 1)) {
      current.y++;
    } else {
      lockPiece();
    }
  }
  draw();
  if (gameOver) return; // sin esto, endGame se dispararía otra vez en el siguiente frame
  animId = requestAnimationFrame(loop);
}

function init() {
  board = createBoard();
  score = 0;
  lines = 0;
  level = 1;
  paused = false;
  gameOver = false;
  dropInterval = 1000;
  dropAccum = 0;
  lastTime = performance.now();
  resetRecordsState();
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
  // no interceptar lo que se escribe en campos de formulario
  if (e.target.matches?.('input, select, textarea')) return;
  if (!board) return; // todavía en la pantalla de inicio
  if (e.code === 'KeyP') { togglePause(); return; }
  if (paused || gameOver) return;
  switch (e.code) {
    case 'ArrowLeft':
      if (!collide(current.shape, current.x - 1, current.y)) current.x--;
      break;
    case 'ArrowRight':
      if (!collide(current.shape, current.x + 1, current.y)) current.x++;
      break;
    case 'ArrowDown':
      softDrop();
      break;
    case 'ArrowUp':
    case 'KeyX':
      tryRotate();
      break;
    case 'Space':
      e.preventDefault();
      hardDrop();
      break;
  }
  updateHUD();
});

restartBtn.addEventListener('click', init);

function applyTheme(t) {
  theme = t;
  const light = t === 'light';
  if (light) document.documentElement.dataset.theme = 'light';
  else delete document.documentElement.dataset.theme;
  themeBtn.setAttribute('aria-pressed', String(light));
  themeBtn.setAttribute('aria-label', light ? 'Activar modo oscuro' : 'Activar modo claro');
  themeBtn.textContent = light ? '☾ Oscuro' : '☀ Claro';
  try { localStorage.setItem('theme', t); } catch (e) {}
  if (board) { draw(); drawNext(); }
}

themeBtn.addEventListener('click', () => {
  applyTheme(theme === 'light' ? 'dark' : 'light');
  themeBtn.blur(); // evita que Espacio (caída) active el botón
});

// ---- Tabla de récords ----
const RECORDS_KEY = 'records';
const MAX_RECORDS = 5;
const MAX_NAME = 12;
const DEFAULT_NAME = 'Anónimo';
const FOCUS_DELAY = 500; // ms antes de enfocar el campo del nombre

const startScreen = document.getElementById('start-screen');
const startTable = document.getElementById('start-table');
const playBtn = document.getElementById('play-btn');
const resetRecordsBtn = document.getElementById('reset-records-btn');
const gameOverRecords = document.getElementById('gameover-records');
const gameOverTable = document.getElementById('gameover-table');
const recordNotice = document.getElementById('record-notice');
const recordForm = document.getElementById('record-form');
const recordName = document.getElementById('record-name');

let records = emptyRecords();
let combo = 0;           // piezas consecutivas fijadas que eliminan líneas
let gameBestCombo = 0;   // mejor combo de la partida en curso
let pendingEntry = null; // puntuación que entra en el top y aún no se ha guardado
let resetTimer = null;   // activo mientras se espera la confirmación del reset
let writeFailed = false; // si no se puede escribir, manda lo que hay en memoria

function emptyRecords() {
  return { top: [], bestCombo: 0, maxLines: 0 };
}

function toCount(v) {
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

function cleanName(v) {
  const name = typeof v === 'string' ? v.trim().slice(0, MAX_NAME) : '';
  return name || DEFAULT_NAME;
}

// Tolera datos ausentes o corruptos; si el almacenamiento falla, conserva lo que hay en memoria
function loadRecords() {
  if (writeFailed) return records;
  let raw;
  try { raw = localStorage.getItem(RECORDS_KEY); } catch (e) { return records; }
  let data = null;
  try { data = JSON.parse(raw); } catch (e) {}
  const top = (Array.isArray(data?.top) ? data.top : [])
    .filter(r => r && toCount(r.score) > 0)
    .map(r => ({ name: cleanName(r.name), score: toCount(r.score), lines: toCount(r.lines), level: toCount(r.level) || 1 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RECORDS);
  return { top, bestCombo: toCount(data?.bestCombo), maxLines: toCount(data?.maxLines) };
}

function saveRecords() {
  try {
    localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
    writeFailed = false;
  } catch (e) {
    writeFailed = true;
  }
}

function qualifies(value) {
  return value > 0 && (records.top.length < MAX_RECORDS || value > records.top[MAX_RECORDS - 1].score);
}

function addCell(row, text, tag = 'td') {
  const cell = document.createElement(tag);
  cell.textContent = text;
  row.appendChild(cell);
  return cell;
}

function renderRecords(container, highlight = -1) {
  const table = document.createElement('table');
  table.className = 'records-table';
  const head = table.createTHead().insertRow();
  ['#', 'Nombre', 'Puntos', 'Líneas', 'Nivel'].forEach(t => addCell(head, t, 'th'));
  const body = table.createTBody();
  records.top.forEach((r, i) => {
    const row = body.insertRow();
    if (i === highlight) row.className = 'highlight';
    [i + 1, r.name, r.score.toLocaleString(), r.lines, r.level].forEach(v => addCell(row, v));
  });
  if (!records.top.length) {
    const cell = addCell(body.insertRow(), 'Sin récords todavía');
    cell.colSpan = 5;
    cell.className = 'records-empty';
  }
  const stats = document.createElement('p');
  stats.className = 'records-stats';
  stats.textContent = `Mejor combo: ${records.bestCombo} · Líneas máximas: ${records.maxLines}`;
  container.replaceChildren(table, stats);
}

function updateCombo(cleared) {
  combo = cleared ? combo + 1 : 0;
  gameBestCombo = Math.max(gameBestCombo, combo);
}

// Se llama desde init: limpia el estado de la partida anterior y oculta las vistas de récords
function resetRecordsState() {
  savePendingEntry(); // reiniciar sin pulsar «Guardar» no pierde la puntuación
  combo = 0;
  gameBestCombo = 0;
  recordName.blur();
  startScreen.classList.add('hidden');
  gameOverRecords.hidden = true;
}

function showGameOverRecords() {
  records = loadRecords();
  records.bestCombo = Math.max(records.bestCombo, gameBestCombo);
  records.maxLines = Math.max(records.maxLines, lines);
  saveRecords();

  pendingEntry = qualifies(score) ? { score, lines, level } : null;
  recordNotice.textContent = pendingEntry ? `¡Tu puntuación entra en el top ${MAX_RECORDS}!` : '';
  recordNotice.hidden = !pendingEntry;
  recordForm.hidden = !pendingEntry;
  recordName.value = '';
  renderRecords(gameOverTable);
  gameOverRecords.hidden = false;
  // Con retardo, para que las teclas de juego pulsadas al perder no acaben en el nombre
  if (pendingEntry) setTimeout(() => { if (pendingEntry) recordName.focus({ preventScroll: true }); }, FOCUS_DELAY);
}

function savePendingEntry() {
  if (!pendingEntry) return; // cada partida se guarda una sola vez
  const entry = { name: cleanName(recordName.value), ...pendingEntry };
  pendingEntry = null;
  records = loadRecords();
  records.top.push(entry);
  records.top.sort((a, b) => b.score - a.score);
  records.top.splice(MAX_RECORDS);
  saveRecords();
  const index = records.top.indexOf(entry);
  recordNotice.textContent = index >= 0 ? '¡Puntuación guardada!' : `La puntuación ya no entra en el top ${MAX_RECORDS}`;
  recordForm.hidden = true;
  renderRecords(gameOverTable, index);
}

function cancelResetConfirm() {
  clearTimeout(resetTimer);
  resetTimer = null;
  resetRecordsBtn.textContent = 'Resetear récords';
  resetRecordsBtn.classList.remove('confirm');
}

function showStartScreen() {
  records = loadRecords();
  renderRecords(startTable);
  startScreen.classList.remove('hidden');
}

recordForm.addEventListener('submit', e => {
  e.preventDefault();
  document.activeElement?.blur();
  savePendingEntry();
});

// Evita que un Espacio pulsado de más al terminar la partida llene el campo
recordName.addEventListener('keydown', e => {
  if (e.code === 'Space' && !recordName.value) e.preventDefault();
});

playBtn.addEventListener('click', () => {
  playBtn.blur();
  cancelResetConfirm();
  init();
});

// Confirmación en dos clics
resetRecordsBtn.addEventListener('click', () => {
  resetRecordsBtn.blur();
  if (!resetTimer) {
    resetRecordsBtn.textContent = '¿Seguro? Pulsa otra vez';
    resetRecordsBtn.classList.add('confirm');
    resetTimer = setTimeout(cancelResetConfirm, 3000);
    return;
  }
  cancelResetConfirm();
  records = emptyRecords();
  saveRecords();
  renderRecords(startTable);
});

restartBtn.addEventListener('click', () => restartBtn.blur());

applyTheme(theme);

showStartScreen();
