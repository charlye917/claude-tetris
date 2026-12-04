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

// Paletas de los skins (mismo orden que COLORS: índice 0 = null)
const NEON_COLORS = [null, '#00f6ff', '#fff200', '#d94bff', '#39ff6a', '#ff3b5c', '#5b7bff', '#ff9a1f'];
const PASTEL_COLORS = [null, '#a8e6ef', '#ffe9a8', '#d9bdf0', '#bde8c0', '#f7b9bd', '#b9c4f2', '#ffd3ad'];
const PASTEL_COLORS_LIGHT = [null, '#74cfdd', '#f5d264', '#bd93e3', '#8fd297', '#ef8f97', '#8fa0e6', '#fbb27a'];
const PIXEL_COLORS = [null, '#3cbcfc', '#f8b800', '#b858f8', '#58d854', '#f85850', '#6888fc', '#fc9838'];
const PIXEL_COLORS_LIGHT = [null, '#0088c8', '#d09000', '#8830c8', '#189830', '#c82820', '#3050c8', '#d86000'];

function roundedRectPath(context, x, y, w, h, r) {
  context.beginPath();
  context.moveTo(x + r, y);
  context.arcTo(x + w, y, x + w, y + h, r);
  context.arcTo(x + w, y + h, x, y + h, r);
  context.arcTo(x, y + h, x, y, r);
  context.arcTo(x, y, x + w, y, r);
  context.closePath();
}

// Cada skin define su paleta por tema y cómo dibuja un bloque.
// draw recibe la esquina en píxeles; drawBlock ya aplica la transparencia y hace save/restore.
const SKINS = {
  retro: {
    colors: { dark: COLORS, light: COLORS_LIGHT },
    draw(context, px, py, size, color) {
      context.fillStyle = color;
      context.fillRect(px + 1, py + 1, size - 2, size - 2);
      // highlight
      context.fillStyle = 'rgba(255,255,255,0.12)';
      context.fillRect(px + 1, py + 1, size - 2, 4);
    },
  },
  neon: {
    // El tablero es negro en ambos temas, así que la paleta no cambia
    colors: { dark: NEON_COLORS, light: NEON_COLORS },
    draw(context, px, py, size, color) {
      const alpha = context.globalAlpha;
      context.shadowColor = color;
      context.shadowBlur = 12;
      context.strokeStyle = color;
      context.lineWidth = 2;
      context.strokeRect(px + 3, py + 3, size - 6, size - 6);
      context.shadowBlur = 0;
      context.fillStyle = color;
      context.globalAlpha = alpha * 0.35;
      context.fillRect(px + 4, py + 4, size - 8, size - 8);
      context.globalAlpha = alpha;
      context.fillRect(px + 10, py + 10, size - 20, size - 20);
    },
  },
  pastel: {
    colors: { dark: PASTEL_COLORS, light: PASTEL_COLORS_LIGHT },
    draw(context, px, py, size, color) {
      context.fillStyle = color;
      roundedRectPath(context, px + 1.5, py + 1.5, size - 3, size - 3, 8);
      context.fill();
      // brillo suave en la parte superior
      context.fillStyle = 'rgba(255,255,255,0.4)';
      roundedRectPath(context, px + 6, py + 5, size - 12, 6, 3);
      context.fill();
    },
  },
  pixel: {
    colors: { dark: PIXEL_COLORS, light: PIXEL_COLORS_LIGHT },
    draw(context, px, py, size, color) {
      const u = (size - 2) / 7; // textura sobre una rejilla de 7×7 «píxeles»
      const dot = (cx, cy, w, h) => context.fillRect(px + 1 + cx * u, py + 1 + cy * u, w * u, h * u);
      context.fillStyle = color;
      dot(0, 0, 7, 7);
      // bisel claro arriba e izquierda, con un destello
      context.fillStyle = 'rgba(255,255,255,0.45)';
      dot(0, 0, 6, 1);
      dot(0, 1, 1, 5);
      dot(2, 2, 2, 1);
      dot(2, 3, 1, 1);
      // bisel oscuro abajo y derecha, con tramado
      context.fillStyle = 'rgba(0,0,0,0.35)';
      dot(1, 6, 6, 1);
      dot(6, 1, 1, 5);
      dot(4, 4, 1, 1);
      dot(5, 3, 1, 1);
      dot(3, 5, 1, 1);
      dot(5, 5, 1, 1);
    },
  },
};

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
let skin = Object.hasOwn(SKINS, document.documentElement.dataset.skin) ? document.documentElement.dataset.skin : 'retro';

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
  clearLines();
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
  const { colors, draw: drawSkinBlock } = SKINS[skin];
  context.save();
  context.globalAlpha = alpha ?? 1;
  drawSkinBlock(context, x * size, y * size, size, colors[theme][colorIndex]);
  context.restore();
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
}

function togglePause() {
  if (gameOver) return;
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
  next = randomPiece();
  spawn();
  updateHUD();
  overlay.classList.add('hidden');
  cancelAnimationFrame(animId);
  animId = requestAnimationFrame(loop);
}

document.addEventListener('keydown', e => {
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

/* ---- Selector de skin ---- */
const skinBtns = document.querySelectorAll('#skin-selector button');

function applySkin(name) {
  skin = Object.hasOwn(SKINS, name) ? name : 'retro';
  document.documentElement.dataset.skin = skin;
  skinBtns.forEach(btn => btn.setAttribute('aria-pressed', String(btn.dataset.skinOption === skin)));
  try { localStorage.setItem('skin', skin); } catch (e) {}
  if (board) { draw(); drawNext(); }
}

skinBtns.forEach(btn => btn.addEventListener('click', () => {
  applySkin(btn.dataset.skinOption);
  btn.blur(); // evita que Espacio (caída) active el botón
}));

applySkin(skin);

applyTheme(theme);

init();
