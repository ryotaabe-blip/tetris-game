'use strict';

// ===== CONSTANTS =====
const COLS = 10;
const ROWS = 20;
const BLOCK_SIZE = 30;
const COLORS = {
  I: '#00f0f0',
  O: '#f0f000',
  T: '#a000f0',
  S: '#00f000',
  Z: '#f00000',
  J: '#0000f0',
  L: '#f0a000',
  GHOST: 'rgba(255,255,255,0.12)',
  GRID: '#0d1520',
};

const TETROMINOES = {
  I: { shape: [[0,0,0,0],[1,1,1,1],[0,0,0,0],[0,0,0,0]], color: 'I' },
  O: { shape: [[1,1],[1,1]], color: 'O' },
  T: { shape: [[0,1,0],[1,1,1],[0,0,0]], color: 'T' },
  S: { shape: [[0,1,1],[1,1,0],[0,0,0]], color: 'S' },
  Z: { shape: [[1,1,0],[0,1,1],[0,0,0]], color: 'Z' },
  J: { shape: [[1,0,0],[1,1,1],[0,0,0]], color: 'J' },
  L: { shape: [[0,0,1],[1,1,1],[0,0,0]], color: 'L' },
};

const TETROMINO_KEYS = Object.keys(TETROMINOES);

const SCORE_TABLE = { 1: 100, 2: 300, 3: 500, 4: 800 };
const LEVEL_LINES = 10;

// ===== AUDIO ENGINE =====
class AudioEngine {
  constructor() {
    this.ctx = null;
    this.bgmEnabled = true;
    this.sfxEnabled = true;
    this.bgmGain = null;
    this.sfxGain = null;
    this.bgmNodes = [];
    this.bgmPlaying = false;
    this._init();
  }

  _init() {
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.18;
      this.bgmGain.connect(this.ctx.destination);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.35;
      this.sfxGain.connect(this.ctx.destination);
    } catch (e) {
      console.warn('AudioContext not available');
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  // ===== SFX =====
  _playTone(freq, type, duration, gainVal, startTime) {
    if (!this.ctx || !this.sfxEnabled) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(gainVal, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(startTime);
    osc.stop(startTime + duration);
  }

  playMove() {
    if (!this.ctx || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    this._playTone(220, 'square', 0.05, 0.3, t);
  }

  playRotate() {
    if (!this.ctx || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    this._playTone(330, 'square', 0.06, 0.3, t);
    this._playTone(440, 'square', 0.06, 0.2, t + 0.03);
  }

  playDrop() {
    if (!this.ctx || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    this._playTone(150, 'square', 0.08, 0.4, t);
    this._playTone(100, 'square', 0.1, 0.3, t + 0.05);
  }

  playLineClear(lines) {
    if (!this.ctx || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    const freqs = lines === 4
      ? [523, 659, 784, 1047]
      : [392, 523, 659, 784].slice(0, lines);
    freqs.forEach((f, i) => {
      this._playTone(f, 'square', 0.15, 0.4, t + i * 0.06);
    });
  }

  playGameOver() {
    if (!this.ctx || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    [440, 370, 311, 261].forEach((f, i) => {
      this._playTone(f, 'sawtooth', 0.25, 0.5, t + i * 0.15);
    });
  }

  playLevelUp() {
    if (!this.ctx || !this.sfxEnabled) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => {
      this._playTone(f, 'square', 0.12, 0.4, t + i * 0.07);
    });
  }

  // ===== BGM (Korobeiniki / Tetris Theme A) =====
  startBGM() {
    if (!this.ctx || !this.bgmEnabled || this.bgmPlaying) return;
    this.bgmPlaying = true;
    this._scheduleBGM();
  }

  stopBGM() {
    this.bgmPlaying = false;
    this.bgmNodes.forEach(n => { try { n.stop(); } catch(e) {} });
    this.bgmNodes = [];
  }

  _scheduleBGM() {
    if (!this.bgmPlaying || !this.bgmEnabled) return;

    // Korobeiniki (Tetris Theme A) - simplified melody
    const BPM = 160;
    const beat = 60 / BPM;
    const Q = beat;      // quarter note
    const E = beat / 2;  // eighth note
    const H = beat * 2;  // half note
    const D = beat * 1.5;// dotted quarter

    // Note frequencies
    const N = {
      C4:261.63, D4:293.66, E4:329.63, F4:349.23, G4:392.00,
      A4:440.00, B4:493.88, C5:523.25, D5:587.33, E5:659.25,
      F5:698.46, G5:783.99, A5:880.00, B5:987.77,
      A3:220.00, B3:246.94, G3:196.00, F3:174.61, E3:164.81,
      D3:146.83, C3:130.81,
    };

    // Melody: Korobeiniki
    const melody = [
      [N.E5, Q], [N.B4, E], [N.C5, E], [N.D5, Q], [N.C5, E], [N.B4, E],
      [N.A4, Q], [N.A4, E], [N.C5, E], [N.E5, Q], [N.D5, E], [N.C5, E],
      [N.B4, D], [N.C5, E], [N.D5, Q], [N.E5, Q],
      [N.C5, Q], [N.A4, Q], [N.A4, H],

      [N.D5, Q], [N.F5, E], [N.A5, Q], [N.G5, E], [N.F5, E],
      [N.E5, D], [N.C5, E], [N.E5, Q], [N.D5, E], [N.C5, E],
      [N.B4, Q], [N.B4, E], [N.C5, E], [N.D5, Q], [N.E5, Q],
      [N.C5, Q], [N.A4, Q], [N.A4, H],

      // Repeat
      [N.E5, Q], [N.B4, E], [N.C5, E], [N.D5, Q], [N.C5, E], [N.B4, E],
      [N.A4, Q], [N.A4, E], [N.C5, E], [N.E5, Q], [N.D5, E], [N.C5, E],
      [N.B4, D], [N.C5, E], [N.D5, Q], [N.E5, Q],
      [N.C5, Q], [N.A4, Q], [N.A4, H],

      [N.D5, Q], [N.F5, E], [N.A5, Q], [N.G5, E], [N.F5, E],
      [N.E5, D], [N.C5, E], [N.E5, Q], [N.D5, E], [N.C5, E],
      [N.B4, Q], [N.B4, E], [N.C5, E], [N.D5, Q], [N.E5, Q],
      [N.C5, Q], [N.A4, Q], [N.A4, H],
    ];

    const totalDuration = melody.reduce((s, [, d]) => s + d, 0);
    const startTime = this.ctx.currentTime + 0.05;

    let t = startTime;
    melody.forEach(([freq, dur]) => {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.value = freq;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.6, t + 0.01);
      g.gain.setValueAtTime(0.6, t + dur * 0.7);
      g.gain.linearRampToValueAtTime(0, t + dur * 0.95);
      osc.connect(g);
      g.connect(this.bgmGain);
      osc.start(t);
      osc.stop(t + dur);
      this.bgmNodes.push(osc);
      t += dur;
    });

    // Schedule loop
    const loopDelay = (totalDuration + 0.1) * 1000;
    this._bgmTimer = setTimeout(() => {
      if (this.bgmPlaying && this.bgmEnabled) {
        this.bgmNodes = [];
        this._scheduleBGM();
      }
    }, loopDelay);
  }

  toggleBGM() {
    this.bgmEnabled = !this.bgmEnabled;
    if (this.bgmEnabled) {
      this.startBGM();
    } else {
      this.stopBGM();
    }
    return this.bgmEnabled;
  }

  toggleSFX() {
    this.sfxEnabled = !this.sfxEnabled;
    return this.sfxEnabled;
  }
}

// ===== TETROMINO CLASS =====
class Tetromino {
  constructor(type) {
    this.type = type;
    const def = TETROMINOES[type];
    this.shape = def.shape.map(r => [...r]);
    this.color = def.color;
    this.x = Math.floor((COLS - this.shape[0].length) / 2);
    this.y = 0;
  }

  rotate(dir = 1) {
    const rows = this.shape.length;
    const cols = this.shape[0].length;
    const rotated = Array.from({ length: cols }, () => Array(rows).fill(0));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (dir === 1) {
          rotated[c][rows - 1 - r] = this.shape[r][c];
        } else {
          rotated[cols - 1 - c][r] = this.shape[r][c];
        }
      }
    }
    return rotated;
  }

  clone() {
    const t = new Tetromino(this.type);
    t.shape = this.shape.map(r => [...r]);
    t.x = this.x;
    t.y = this.y;
    return t;
  }
}

// ===== GAME CLASS =====
class TetrisGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.nextCanvas = document.getElementById('next-canvas');
    this.nextCtx = this.nextCanvas.getContext('2d');
    this.holdCanvas = document.getElementById('hold-canvas');
    this.holdCtx = this.holdCanvas.getContext('2d');

    this.scoreEl = document.getElementById('score');
    this.levelEl = document.getElementById('level');
    this.linesEl = document.getElementById('lines');
    this.overlay = document.getElementById('overlay');
    this.overlayTitle = document.getElementById('overlay-title');
    this.overlayScore = document.getElementById('overlay-score');
    this.restartBtn = document.getElementById('restart-btn');

    this.audio = new AudioEngine();
    this.board = [];
    this.current = null;
    this.next = null;
    this.held = null;
    this.canHold = true;
    this.score = 0;
    this.level = 1;
    this.lines = 0;
    this.gameOver = false;
    this.paused = false;
    this.lastTime = 0;
    this.dropAccum = 0;
    this.animId = null;
    this.flashRows = [];
    this.flashTimer = 0;

    this._bindEvents();
    this._initBoard();
    this._spawnPiece();
    this._spawnNext();
    this._startLoop();

    // Auto-start BGM on first interaction
    document.addEventListener('keydown', () => {
      this.audio.resume();
      if (!this.audio.bgmPlaying) this.audio.startBGM();
    }, { once: true });
    document.addEventListener('click', () => {
      this.audio.resume();
      if (!this.audio.bgmPlaying) this.audio.startBGM();
    }, { once: true });
  }

  _initBoard() {
    this.board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  _spawnPiece() {
    if (this.next) {
      this.current = this.next;
    } else {
      this.current = new Tetromino(this._randomType());
    }
    this.current.x = Math.floor((COLS - this.current.shape[0].length) / 2);
    this.current.y = 0;
    this.canHold = true;

    if (!this._isValid(this.current.shape, this.current.x, this.current.y)) {
      this._triggerGameOver();
    }
  }

  _spawnNext() {
    this.next = new Tetromino(this._randomType());
  }

  _bag = [];
  _randomType() {
    if (this._bag.length === 0) {
      this._bag = [...TETROMINO_KEYS];
      // Fisher-Yates shuffle
      for (let i = this._bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this._bag[i], this._bag[j]] = [this._bag[j], this._bag[i]];
      }
    }
    return this._bag.pop();
  }

  _isValid(shape, ox, oy) {
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const nx = ox + c;
        const ny = oy + r;
        if (nx < 0 || nx >= COLS || ny >= ROWS) return false;
        if (ny >= 0 && this.board[ny][nx]) return false;
      }
    }
    return true;
  }

  _lock() {
    const { shape, x, y, color } = this.current;
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        const ny = y + r;
        if (ny < 0) { this._triggerGameOver(); return; }
        this.board[ny][x + c] = color;
      }
    }
    this._clearLines();
    this._spawnPiece();
    this._spawnNext();
  }

  _clearLines() {
    const full = [];
    for (let r = 0; r < ROWS; r++) {
      if (this.board[r].every(c => c !== null)) full.push(r);
    }
    if (full.length === 0) return;

    this.flashRows = full;
    this.flashTimer = 8; // frames

    setTimeout(() => {
      full.forEach(r => this.board.splice(r, 1));
      full.forEach(() => this.board.unshift(Array(COLS).fill(null)));
      this.flashRows = [];

      const cleared = full.length;
      const pts = (SCORE_TABLE[cleared] || 0) * this.level;
      this.score += pts;
      this.lines += cleared;

      const newLevel = Math.floor(this.lines / LEVEL_LINES) + 1;
      if (newLevel > this.level) {
        this.level = newLevel;
        this.audio.playLevelUp();
      }

      this._updateUI();
      this.audio.playLineClear(cleared);
    }, 120);
  }

  _dropInterval() {
    // ms per row, decreases with level
    return Math.max(50, 1000 - (this.level - 1) * 90);
  }

  _ghostY() {
    let gy = this.current.y;
    while (this._isValid(this.current.shape, this.current.x, gy + 1)) gy++;
    return gy;
  }

  // ===== INPUT =====
  _bindEvents() {
    document.addEventListener('keydown', e => this._onKey(e));
    this.restartBtn.addEventListener('click', () => this._restart());

    document.getElementById('toggle-bgm').addEventListener('click', () => {
      const on = this.audio.toggleBGM();
      document.getElementById('toggle-bgm').classList.toggle('muted', !on);
    });
    document.getElementById('toggle-sfx').addEventListener('click', () => {
      const on = this.audio.toggleSFX();
      document.getElementById('toggle-sfx').classList.toggle('muted', !on);
    });
  }

  _onKey(e) {
    if (this.gameOver) return;
    if (e.code === 'KeyP') { this._togglePause(); return; }
    if (this.paused) return;

    this.audio.resume();
    if (!this.audio.bgmPlaying) this.audio.startBGM();

    switch (e.code) {
      case 'ArrowLeft':
        e.preventDefault();
        if (this._isValid(this.current.shape, this.current.x - 1, this.current.y)) {
          this.current.x--;
          this.audio.playMove();
        }
        break;
      case 'ArrowRight':
        e.preventDefault();
        if (this._isValid(this.current.shape, this.current.x + 1, this.current.y)) {
          this.current.x++;
          this.audio.playMove();
        }
        break;
      case 'ArrowDown':
        e.preventDefault();
        if (this._isValid(this.current.shape, this.current.x, this.current.y + 1)) {
          this.current.y++;
          this.score += 1;
          this._updateUI();
        }
        break;
      case 'ArrowUp':
        e.preventDefault();
        this._tryRotate(1);
        break;
      case 'KeyZ':
        e.preventDefault();
        this._tryRotate(-1);
        break;
      case 'Space':
        e.preventDefault();
        this._hardDrop();
        break;
      case 'KeyC':
      case 'ShiftLeft':
      case 'ShiftRight':
        e.preventDefault();
        this._holdPiece();
        break;
    }
  }

  _tryRotate(dir) {
    const rotated = this.current.rotate(dir);
    const kicks = [0, 1, -1, 2, -2];
    for (const kick of kicks) {
      if (this._isValid(rotated, this.current.x + kick, this.current.y)) {
        this.current.shape = rotated;
        this.current.x += kick;
        this.audio.playRotate();
        return;
      }
    }
  }

  _hardDrop() {
    const gy = this._ghostY();
    this.score += (gy - this.current.y) * 2;
    this.current.y = gy;
    this.audio.playDrop();
    this._lock();
    this._updateUI();
    this.dropAccum = 0;
  }

  _holdPiece() {
    if (!this.canHold) return;
    this.canHold = false;
    if (this.held) {
      const tmp = this.held;
      this.held = new Tetromino(this.current.type);
      this.current = tmp;
      this.current.x = Math.floor((COLS - this.current.shape[0].length) / 2);
      this.current.y = 0;
    } else {
      this.held = new Tetromino(this.current.type);
      this._spawnPiece();
      this._spawnNext();
    }
    this.audio.playRotate();
  }

  _togglePause() {
    this.paused = !this.paused;
    const pi = document.getElementById('pause-indicator');
    if (pi) pi.classList.toggle('visible', this.paused);
  }

  _triggerGameOver() {
    this.gameOver = true;
    this.audio.stopBGM();
    this.audio.playGameOver();
    this.overlayTitle.textContent = 'GAME OVER';
    this.overlayScore.innerHTML =
      `SCORE: ${this.score}<br>LEVEL: ${this.level}<br>LINES: ${this.lines}`;
    this.overlay.classList.remove('hidden');
  }

  _restart() {
    this.overlay.classList.add('hidden');
    this._initBoard();
    this._bag = [];
    this.current = null;
    this.next = null;
    this.held = null;
    this.canHold = true;
    this.score = 0;
    this.level = 1;
    this.lines = 0;
    this.gameOver = false;
    this.paused = false;
    this.dropAccum = 0;
    this.flashRows = [];
    this._spawnNext();
    this._spawnPiece();
    this._updateUI();
    this.audio.resume();
    this.audio.bgmPlaying = false;
    this.audio.bgmNodes = [];
    this.audio.startBGM();
  }

  _updateUI() {
    this.scoreEl.textContent = this.score;
    this.levelEl.textContent = this.level;
    this.linesEl.textContent = this.lines;
  }

  // ===== GAME LOOP =====
  _startLoop() {
    const loop = (ts) => {
      if (!this.gameOver) {
        const dt = ts - this.lastTime;
        this.lastTime = ts;
        if (!this.paused && this.flashRows.length === 0) {
          this.dropAccum += dt;
          if (this.dropAccum >= this._dropInterval()) {
            this.dropAccum = 0;
            if (this._isValid(this.current.shape, this.current.x, this.current.y + 1)) {
              this.current.y++;
            } else {
              this._lock();
            }
          }
        }
        this._draw();
      }
      this.animId = requestAnimationFrame(loop);
    };
    this.animId = requestAnimationFrame(loop);
  }

  // ===== DRAWING =====
  _draw() {
    const ctx = this.ctx;
    ctx.fillStyle = '#050810';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    this._drawGrid(ctx);
    this._drawBoard(ctx);
    this._drawGhost(ctx);
    this._drawCurrent(ctx);
    this._drawFlash(ctx);
    this._drawNext();
    this._drawHold();
  }

  _drawGrid(ctx) {
    ctx.strokeStyle = COLORS.GRID;
    ctx.lineWidth = 0.5;
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * BLOCK_SIZE, 0);
      ctx.lineTo(c * BLOCK_SIZE, ROWS * BLOCK_SIZE);
      ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * BLOCK_SIZE);
      ctx.lineTo(COLS * BLOCK_SIZE, r * BLOCK_SIZE);
      ctx.stroke();
    }
  }

  _drawBoard(ctx) {
    for (let r = 0; r < ROWS; r++) {
      if (this.flashRows.includes(r)) continue;
      for (let c = 0; c < COLS; c++) {
        if (this.board[r][c]) {
          this._drawBlock(ctx, c, r, COLORS[this.board[r][c]], BLOCK_SIZE);
        }
      }
    }
  }

  _drawGhost(ctx) {
    if (!this.current) return;
    const gy = this._ghostY();
    if (gy === this.current.y) return;
    const { shape, x, color } = this.current;
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        this._drawBlock(ctx, x + c, gy + r, COLORS.GHOST, BLOCK_SIZE, true);
      }
    }
  }

  _drawCurrent(ctx) {
    if (!this.current) return;
    const { shape, x, y, color } = this.current;
    for (let r = 0; r < shape.length; r++) {
      for (let c = 0; c < shape[r].length; c++) {
        if (!shape[r][c]) continue;
        this._drawBlock(ctx, x + c, y + r, COLORS[color], BLOCK_SIZE);
      }
    }
  }

  _drawFlash(ctx) {
    if (this.flashRows.length === 0) return;
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    this.flashRows.forEach(r => {
      ctx.fillRect(0, r * BLOCK_SIZE, COLS * BLOCK_SIZE, BLOCK_SIZE);
    });
  }

  _drawBlock(ctx, col, row, color, size, ghost = false) {
    const x = col * size;
    const y = row * size;
    const pad = 1;

    if (ghost) {
      ctx.fillStyle = color;
      ctx.fillRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1;
      ctx.strokeRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
      return;
    }

    // Main block
    ctx.fillStyle = color;
    ctx.fillRect(x + pad, y + pad, size - pad * 2, size - pad * 2);

    // Highlight (top-left)
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x + pad, y + pad, size - pad * 2, 4);
    ctx.fillRect(x + pad, y + pad, 4, size - pad * 2);

    // Shadow (bottom-right)
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(x + pad, y + size - pad - 4, size - pad * 2, 4);
    ctx.fillRect(x + size - pad - 4, y + pad, 4, size - pad * 2);

    // Inner glow
    const grad = ctx.createRadialGradient(
      x + size / 2, y + size / 2, 0,
      x + size / 2, y + size / 2, size / 2
    );
    grad.addColorStop(0, 'rgba(255,255,255,0.1)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
  }

  _drawPreview(ctx, canvas, piece) {
    ctx.fillStyle = '#050810';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!piece) return;

    const { shape, color } = piece;
    const previewSize = 24;
    const cols = shape[0].length;
    const rows = shape.length;
    const ox = Math.floor((canvas.width - cols * previewSize) / 2);
    const oy = Math.floor((canvas.height - rows * previewSize) / 2);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (!shape[r][c]) continue;
        this._drawBlock(ctx, 0, 0, COLORS[color], previewSize);
        // Re-draw at correct position
        const px = ox + c * previewSize;
        const py = oy + r * previewSize;
        const pad = 1;
        ctx.fillStyle = COLORS[color];
        ctx.fillRect(px + pad, py + pad, previewSize - pad * 2, previewSize - pad * 2);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.fillRect(px + pad, py + pad, previewSize - pad * 2, 3);
        ctx.fillRect(px + pad, py + pad, 3, previewSize - pad * 2);
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(px + pad, py + previewSize - pad - 3, previewSize - pad * 2, 3);
        ctx.fillRect(px + previewSize - pad - 3, py + pad, 3, previewSize - pad * 2);
      }
    }
  }

  _drawNext() {
    this._drawPreview(this.nextCtx, this.nextCanvas, this.next);
  }

  _drawHold() {
    const piece = this.held ? new Tetromino(this.held.type) : null;
    this._drawPreview(this.holdCtx, this.holdCanvas, piece);
    if (this.held && !this.canHold) {
      this.holdCtx.fillStyle = 'rgba(0,0,0,0.5)';
      this.holdCtx.fillRect(0, 0, this.holdCanvas.width, this.holdCanvas.height);
    }
  }
}

// ===== PAUSE INDICATOR =====
const pauseIndicator = document.createElement('div');
pauseIndicator.id = 'pause-indicator';
pauseIndicator.textContent = 'PAUSE';
document.getElementById('game-area').appendChild(pauseIndicator);

// ===== INIT =====
window.addEventListener('DOMContentLoaded', () => {
  new TetrisGame();
});
