const canvas = document.querySelector("#plan-canvas");
const context = canvas.getContext("2d");
const areaValue = document.querySelector("#area-value");
const hudTarget = document.querySelector("#hud-target");
const hudCurrent = document.querySelector("#hud-current");
const hudTimer = document.querySelector("#hud-timer");
const hudAttempts = document.querySelector("#hud-attempts");
const hudDurability = document.querySelector("#hud-durability");
const levelGoal = document.querySelector("#level-goal");
const levelEyebrow = document.querySelector("#level-eyebrow");
const pointCount = document.querySelector("#point-count");
const cellCount = document.querySelector("#cell-count");
const canvasHint = document.querySelector("#canvas-hint");
const canvasCoords = document.querySelector("#canvas-coords");
const toggleGrid = document.querySelector("#toggle-grid");
const toggleCells = document.querySelector("#toggle-cells");
const toggleBoundary = document.querySelector("#toggle-boundary");
const togglePlanimeter = document.querySelector("#toggle-planimeter");
const toggleSpotlight = document.querySelector("#toggle-spotlight");
const undoButton = document.querySelector("#undo-button");

const maskCanvas = document.createElement("canvas");
const maskContext = maskCanvas.getContext("2d");
const resetButton = document.querySelector("#reset-button");
const closeButton = document.querySelector("#close-button");
const nextLevelButton = document.querySelector("#next-level-button");
const pauseButton = document.querySelector("#pause-button");
const menuOverlay = document.querySelector("#menu-overlay");
const instructionsOverlay = document.querySelector("#instructions-overlay");
const pauseOverlay = document.querySelector("#pause-overlay");
const startButton = document.querySelector("#start-button");
const instructionsButton = document.querySelector("#instructions-button");
const instructionsBackButton = document.querySelector("#instructions-back-button");
const resumeButton = document.querySelector("#resume-button");
const pauseRestartButton = document.querySelector("#pause-restart-button");
const pauseMenuButton = document.querySelector("#pause-menu-button");

let gameStarted = false;
let isPaused = false;

const GRID_COLS = 20;
const GRID_ROWS = 10;

const points = [];
let isClosed = false;
let canvasWidth = 0;
let canvasHeight = 0;
let hoverCell = null;
let cursorPos = null;
let prevTracerPos = null;
let wheelAngle = 0;
let elbowWheelAngle = 0;
let phaseTime = 0;
let tracerPos = null;
let manualWheelVelocity = 0;
let boundaryParam = 0;
let animationFrameId = null;
let lastFrameTime = 0;
let targetArea = 0;
let attempts = 0;
let timerRunning = false;
let elapsedSeconds = 0;
const MAX_DURABILITY = 3;
let durability = MAX_DURABILITY;
let hitCooldown = 0;
let damageFlash = 0;
const keysPressed = new Set();
const particles = [];
let audioCtx = null;

function ensureAudioContext() {
  if (!audioCtx) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (AudioCtx) {
      audioCtx = new AudioCtx();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playMechanicalTick(pitch = 520, duration = 0.045) {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "triangle";
  osc.frequency.setValueAtTime(pitch, now);
  osc.frequency.exponentialRampToValueAtTime(pitch * 0.45, now + duration);
  gain.gain.setValueAtTime(0.08, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration);
}

function playStoneCrackSound() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;

  // Low stone thud
  const thud = ctx.createOscillator();
  const thudGain = ctx.createGain();
  thud.type = "sine";
  thud.frequency.setValueAtTime(125, now);
  thud.frequency.exponentialRampToValueAtTime(42, now + 0.18);
  thudGain.gain.setValueAtTime(0.18, now);
  thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
  thud.connect(thudGain);
  thudGain.connect(ctx.destination);
  thud.start(now);
  thud.stop(now + 0.2);

  // Filtered noise crunch for stone cracking
  const bufferSize = Math.floor(ctx.sampleRate * 0.18);
  const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i += 1) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
  }
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(900, now);
  filter.Q.setValueAtTime(1.2, now);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.22, now);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
  noise.connect(filter);
  filter.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(now);
}

function playLevelCompleteChime() {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99];
  notes.forEach((freq, idx) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now + idx * 0.08);
    gain.gain.setValueAtTime(0.09, now + idx * 0.08);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + idx * 0.08);
    osc.stop(now + idx * 0.08 + 0.36);
  });
}

function spawnParticles(x, y, count = 10, color = "#6bd4a8") {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 35 + Math.random() * 90;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 15,
      size: 2 + Math.random() * 2.5,
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      color,
    });
  }
}

function updateAndDrawParticles(dt) {
  context.save();
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
    const alpha = Math.max(0, p.life / p.maxLife);
    context.globalAlpha = alpha;
    context.fillStyle = p.color;
    context.beginPath();
    context.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function formatTimer(totalSeconds) {
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.floor(totalSeconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

const LEVELS = [
  {
    number: 1,
    name: "Introductory Terrace",
    eyebrow: "LEVEL 1 · NO ACTIVE OBSTACLES",
    targetRatio: 0.18,
    tolerance: 0.15,
    timeLimit: 90,
    tracerSpeed: 210,
    shiftSpeed: 380,
    spotlight: false,
    counterweights: 0,
    counterweightSpeed: 0,
  },
  {
    number: 2,
    name: "Courtyard Survey",
    eyebrow: "LEVEL 2 · SPOTLIGHT & COUNTERWEIGHTS",
    targetRatio: 0.24,
    tolerance: 0.12,
    timeLimit: 75,
    tracerSpeed: 185,
    shiftSpeed: 340,
    spotlight: true,
    counterweights: 2,
    counterweightSpeed: 1.15,
  },
  {
    number: 3,
    name: "Imperial Precision",
    eyebrow: "LEVEL 3 · IMPERIAL PRECISION",
    targetRatio: 0.14,
    tolerance: 0.08,
    timeLimit: 60,
    tracerSpeed: 170,
    shiftSpeed: 320,
    spotlight: true,
    counterweights: 3,
    counterweightSpeed: 1.35,
  },
];

let currentLevelIndex = 0;
let levelCompleted = false;

function getCurrentLevel() {
  return LEVELS[currentLevelIndex];
}

function generateTargetArea() {
  const level = getCurrentLevel();
  const approxCanvasArea = Math.max(120000, canvasWidth * canvasHeight || 400000);
  targetArea = Math.round((approxCanvasArea * level.targetRatio) / 500) * 500;
  hudTarget.value = targetArea.toLocaleString("en-US");
}

function shoelaceMetrics(vertices) {
  if (vertices.length < 3) {
    return { area: 0, signedArea: 0, orientation: "—", perimeter: 0 };
  }
  let twiceSignedArea = 0;
  let perimeter = 0;
  for (let index = 0; index < vertices.length; index += 1) {
    const current = vertices[index];
    const next = vertices[(index + 1) % vertices.length];
    twiceSignedArea += current.x * next.y - next.x * current.y;
    perimeter += Math.hypot(next.x - current.x, next.y - current.y);
  }
  const signedArea = twiceSignedArea / 2;
  return {
    area: Math.abs(signedArea),
    signedArea,
    orientation: signedArea >= 0 ? "CW" : "CCW",
    perimeter,
  };
}

function polygonArea(vertices) {
  return shoelaceMetrics(vertices).area;
}

function resizeCanvas() {
  const bounds = canvas.getBoundingClientRect();
  const pixelRatio = window.devicePixelRatio || 1;
  canvasWidth = bounds.width;
  canvasHeight = bounds.height;
  canvas.width = Math.round(bounds.width * pixelRatio);
  canvas.height = Math.round(bounds.height * pixelRatio);
  context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  render();
}

function drawJadeTileBand(x, y, width, height, tileSize = 12, options = {}) {
  const {
    base = "#7fa995",
    alt = "#6f9986",
    grout = "#d6dfd0",
    border = "#4a7260",
    diamond = false,
  } = options;

  context.save();
  context.beginPath();
  context.rect(x, y, width, height);
  context.clip();

  context.fillStyle = base;
  context.fillRect(x, y, width, height);

  const cols = Math.ceil(width / tileSize);
  const rows = Math.ceil(height / tileSize);
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const tx = x + col * tileSize;
      const ty = y + row * tileSize;
      context.fillStyle = (row + col) % 2 === 0 ? base : alt;
      context.fillRect(tx, ty, tileSize, tileSize);

      context.strokeStyle = grout;
      context.lineWidth = 0.7;
      context.strokeRect(tx, ty, tileSize, tileSize);

      if (diamond) {
        context.strokeStyle = "rgba(232, 240, 224, 0.45)";
        context.lineWidth = 0.6;
        context.beginPath();
        context.moveTo(tx + tileSize / 2, ty + 2);
        context.lineTo(tx + tileSize - 2, ty + tileSize / 2);
        context.lineTo(tx + tileSize / 2, ty + tileSize - 2);
        context.lineTo(tx + 2, ty + tileSize / 2);
        context.closePath();
        context.stroke();
      }
    }
  }
  context.restore();

  if (border) {
    context.strokeStyle = border;
    context.lineWidth = 1;
    context.strokeRect(x, y, width, height);
  }
}

function drawStonePlatform(x, y, width, height, options = {}) {
  const {
    top = "#dfd6c0",
    edge = "#bcae90",
    shadow = "rgba(38, 48, 36, 0.22)",
    trim = "#9e8f72",
    slabSize = 24,
  } = options;

  context.fillStyle = shadow;
  context.fillRect(x + 3, y + 4, width, height);

  context.fillStyle = edge;
  context.fillRect(x, y, width, height);
  context.fillStyle = top;
  context.fillRect(x + 2, y + 2, width - 4, height - 5);

  context.save();
  context.beginPath();
  context.rect(x + 2, y + 2, width - 4, height - 5);
  context.clip();
  context.strokeStyle = "rgba(130, 118, 92, 0.25)";
  context.lineWidth = 0.8;
  for (let gx = x + slabSize; gx < x + width; gx += slabSize) {
    context.beginPath();
    context.moveTo(gx, y);
    context.lineTo(gx, y + height);
    context.stroke();
  }
  for (let gy = y + slabSize; gy < y + height; gy += slabSize) {
    context.beginPath();
    context.moveTo(x, gy);
    context.lineTo(x + width, gy);
    context.stroke();
  }
  context.restore();

  context.strokeStyle = trim;
  context.lineWidth = 1;
  context.strokeRect(x, y, width, height);
}

function drawStoneBalustrade(x1, y1, x2, y2, postSpacing = 38) {
  context.save();
  context.strokeStyle = "#efe7d2";
  context.lineWidth = 3.5;
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();

  context.strokeStyle = "#9d9074";
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();

  const length = Math.hypot(x2 - x1, y2 - y1);
  const count = Math.max(1, Math.round(length / postSpacing));
  for (let i = 0; i <= count; i += 1) {
    const t = i / count;
    const px = x1 + (x2 - x1) * t;
    const py = y1 + (y2 - y1) * t;
    context.fillStyle = "#b5a688";
    context.fillRect(px - 3, py - 3, 6, 6);
    context.fillStyle = "#f4edd9";
    context.fillRect(px - 1.8, py - 1.8, 3.6, 3.6);
    // Collision detection against the active tracer node
    if (
      hitCooldown <= 0 &&
      durability > 0 &&
      tracerPos &&
      tracerPos.x >= laneX - w / 2 - 6 &&
      tracerPos.x <= laneX + w / 2 + 6 &&
      tracerPos.y >= cy - h / 2 - 6 &&
      tracerPos.y <= cy + h / 2 + 6
    ) {
      durability = Math.max(0, durability - 1);
      hitCooldown = 1.1;
      damageFlash = 1;
      playStoneCrackSound();
      spawnParticles(tracerPos.x, tracerPos.y, 16, "#c9b898");
    }
  }
  context.restore();
}

function drawStoneLantern(x, y) {
  context.save();
  context.beginPath();
  context.arc(x + 1.5, y + 2, 5.5, 0, Math.PI * 2);
  context.fillStyle = "rgba(38, 48, 36, 0.25)";
  context.fill();

  context.fillStyle = "#9c9178";
  context.fillRect(x - 4.5, y - 4.5, 9, 9);
  context.fillStyle = "#c9bfa6";
  context.fillRect(x - 3.5, y - 3.5, 7, 7);
  context.fillStyle = "#f2c97d";
  context.beginPath();
  context.arc(x, y, 2, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = "#6e6552";
  context.lineWidth = 0.8;
  context.strokeRect(x - 4.5, y - 4.5, 9, 9);
  context.restore();
}

function drawBronzeUrn(x, y, radius = 5.5) {
  context.save();
  context.beginPath();
  context.arc(x + 1, y + 1.5, radius, 0, Math.PI * 2);
  context.fillStyle = "rgba(30, 42, 34, 0.28)";
  context.fill();

  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = "#527a6a";
  context.fill();
  context.lineWidth = 1.2;
  context.strokeStyle = "#c6a869";
  context.stroke();

  context.beginPath();
  context.arc(x, y, radius * 0.45, 0, Math.PI * 2);
  context.fillStyle = "#e3c987";
  context.fill();
  context.restore();
}

function drawPavilionRoof(cx, cy, halfW, halfH) {
  context.save();
  context.fillStyle = "rgba(28, 38, 30, 0.26)";
  context.fillRect(cx - halfW + 4, cy - halfH + 5, halfW * 2, halfH * 2);

  // Outer jade tiled eaves
  context.fillStyle = "#2d5f4e";
  context.fillRect(cx - halfW, cy - halfH, halfW * 2, halfH * 2);
  context.strokeStyle = "#d4b76e";
  context.lineWidth = 1.4;
  context.strokeRect(cx - halfW, cy - halfH, halfW * 2, halfH * 2);

  // Inner roof tier
  context.fillStyle = "#3f7b66";
  context.fillRect(cx - halfW + 6, cy - halfH + 5, (halfW - 6) * 2, (halfH - 5) * 2);

  // Tile ridge lines
  context.strokeStyle = "rgba(218, 232, 214, 0.35)";
  context.lineWidth = 0.8;
  for (let i = -halfW + 6; i < halfW; i += 6) {
    context.beginPath();
    context.moveTo(cx + i, cy - halfH);
    context.lineTo(cx + i, cy + halfH);
    context.stroke();
  }

  // Gold diagonal hips & finial
  context.strokeStyle = "#d9be76";
  context.lineWidth = 1.4;
  context.beginPath();
  context.moveTo(cx - halfW, cy - halfH);
  context.lineTo(cx + halfW, cy + halfH);
  context.moveTo(cx + halfW, cy - halfH);
  context.lineTo(cx - halfW, cy + halfH);
  context.stroke();

  context.beginPath();
  context.arc(cx, cy, 4, 0, Math.PI * 2);
  context.fillStyle = "#f2dca0";
  context.fill();
  context.strokeStyle = "#8a6d33";
  context.lineWidth = 1;
  context.stroke();
  context.restore();
}

function drawLotusPad(x, y, radius) {
  context.save();
  context.beginPath();
  context.arc(x, y, radius, 0.25, Math.PI * 2 - 0.25);
  context.lineTo(x, y);
  context.closePath();
  context.fillStyle = "#4d7c58";
  context.fill();
  context.strokeStyle = "#2f573b";
  context.lineWidth = 0.6;
  context.stroke();
  context.restore();
}

function drawTree(x, y, radius) {
  context.beginPath();
  context.arc(x + 2, y + 3, radius * 1.02, 0, Math.PI * 2);
  context.fillStyle = "rgba(32, 48, 34, 0.22)";
  context.fill();

  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = "#446b4c";
  context.fill();
  context.lineWidth = 1.5;
  context.strokeStyle = "#2a4a33";
  context.stroke();

  context.beginPath();
  context.arc(x - radius * 0.14, y - radius * 0.14, radius * 0.64, 0, Math.PI * 2);
  context.fillStyle = "#5d8760";
  context.fill();

  context.beginPath();
  context.arc(x, y, radius * 0.65, 0, Math.PI * 2);
  context.strokeStyle = "rgba(222, 234, 198, 0.72)";
  context.lineWidth = 0.9;
  context.stroke();

  context.beginPath();
  context.arc(x, y, radius * 0.16, 0, Math.PI * 2);
  context.fillStyle = "#dfd9a3";
  context.fill();
}

function drawParterre(x, y, width, height) {
  // Jade-trimmed stone curb
  context.fillStyle = "#c2b494";
  context.fillRect(x, y, width, height);
  context.strokeStyle = "#547c67";
  context.lineWidth = 1.4;
  context.strokeRect(x, y, width, height);

  context.fillStyle = "#58785a";
  context.fillRect(x + 4, y + 4, width - 8, height - 8);
  context.fillStyle = "#a3b389";
  context.fillRect(x + 9, y + 9, width - 18, height - 18);

  // Inner gravel scroll frame
  context.strokeStyle = "rgba(232, 224, 194, 0.65)";
  context.lineWidth = 1;
  context.strokeRect(x + 12, y + 12, width - 24, height - 24);

  context.strokeStyle = "#3f6348";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(x + width / 2, y + 10);
  context.lineTo(x + width / 2, y + height - 10);
  context.moveTo(x + 10, y + height / 2);
  context.lineTo(x + width - 10, y + height / 2);
  context.stroke();

  context.strokeStyle = "#e5d7ac";
  context.lineWidth = 1.8;
  context.beginPath();
  context.moveTo(x + 18, y + 12);
  context.lineTo(x + width - 18, y + height - 12);
  context.moveTo(x + width - 18, y + 12);
  context.lineTo(x + 18, y + height - 12);
  context.stroke();

  const centerX = x + width / 2;
  const centerY = y + height / 2;
  context.beginPath();
  context.arc(centerX, centerY, Math.min(height * 0.23, 13), 0, Math.PI * 2);
  context.fillStyle = "#76a28f";
  context.fill();
  context.strokeStyle = "#41634a";
  context.lineWidth = 2;
  context.stroke();

  context.beginPath();
  context.arc(centerX, centerY, Math.min(height * 0.11, 6), 0, Math.PI * 2);
  context.fillStyle = "#e8d99b";
  context.fill();

  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < 6; column += 1) {
      const flowerX = x + 20 + column * ((width - 40) / 5);
      const flowerY = y + 16 + row * (height - 32);
      context.beginPath();
      context.arc(flowerX, flowerY, 2.2, 0, Math.PI * 2);
      context.fillStyle = (row + column) % 2 === 0 ? "#c9746f" : "#efe0a4";
      context.fill();
    }
  }
}

function drawImperialGarden() {
  const scaleX = canvasWidth / 1000;
  const scaleY = canvasHeight / 390;
  context.save();
  context.scale(scaleX, scaleY);

  // Outer courtyard background with subtle stone border
  context.fillStyle = "#dfe2d6";
  context.fillRect(0, 0, 1000, 390);

  // Outer jade-tiled perimeter apron
  drawStonePlatform(18, 12, 964, 366, { top: "#e7e1d0", edge: "#b5a888", slabSize: 30 });
  drawJadeTileBand(28, 22, 944, 346, 14, {
    base: "#dce6dc",
    alt: "#cfdcd1",
    grout: "#b8c9bc",
    border: "#5c7f6c",
  });

  // Inner enclosure courtyard
  drawStonePlatform(38, 30, 924, 330, { top: "#efe9d8", edge: "#c2b596", slabSize: 28 });

  // Lower garden lawn
  context.fillStyle = "#819771";
  context.fillRect(54, 113, 892, 230);

  // Jade-tiled axial walkways
  drawJadeTileBand(54, 105, 892, 16, 10, { diamond: true });
  drawJadeTileBand(54, 213, 892, 26, 13, { diamond: true });
  drawJadeTileBand(54, 335, 892, 11, 10, { diamond: false });
  drawJadeTileBand(472, 100, 56, 245, 14, { diamond: true });

  // Upper stone terrace platform
  drawStonePlatform(56, 36, 888, 66, { top: "#e4d8bf", edge: "#bcae8f", slabSize: 26 });
  drawJadeTileBand(312, 58, 98, 18, 9, { diamond: true });
  drawJadeTileBand(590, 58, 98, 18, 9, { diamond: true });

  // Upper terrace balustrades
  drawStoneBalustrade(64, 100, 452, 100, 38);
  drawStoneBalustrade(548, 100, 936, 100, 38);

  // Grand central staircase down from upper terrace
  drawStonePlatform(454, 100, 92, 24, { top: "#dcd1b7", edge: "#a99a7b", slabSize: 46 });
  for (let step = 0; step < 5; step += 1) {
    context.strokeStyle = "rgba(104, 92, 68, 0.55)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(458, 104 + step * 4);
    context.lineTo(542, 104 + step * 4);
    context.stroke();
  }

  // Reflecting pool with jade-tiled basin rim
  drawStonePlatform(415, 45, 170, 42, { top: "#e8dec6", edge: "#b2a484", slabSize: 24 });
  drawJadeTileBand(420, 49, 160, 34, 8, {
    base: "#558784",
    alt: "#4b7b78",
    grout: "#78a6a2",
    border: "#d9cfa9",
  });
  context.beginPath();
  context.arc(500, 66, 9, 0, Math.PI * 2);
  context.fillStyle = "#d9e3cb";
  context.fill();
  context.beginPath();
  context.arc(500, 66, 3.5, 0, Math.PI * 2);
  context.fillStyle = "#f4f0d6";
  context.fill();
  drawLotusPad(446, 60, 4.5);
  drawLotusPad(458, 72, 3.5);
  drawLotusPad(546, 70, 4.5);
  drawLotusPad(556, 58, 3.5);

  // Flank garden beds & miniature pavilions on upper terrace
  drawStonePlatform(84, 48, 224, 38, { top: "#d9caa8", edge: "#b0a080", slabSize: 28 });
  context.fillStyle = "#7e966f";
  context.fillRect(92, 54, 208, 26);
  drawStonePlatform(692, 48, 224, 38, { top: "#d9caa8", edge: "#b0a080", slabSize: 28 });
  context.fillStyle = "#7e966f";
  context.fillRect(700, 54, 208, 26);
  drawPavilionRoof(118, 67, 26, 19);
  drawPavilionRoof(882, 67, 26, 19);

  // Formal parterres
  drawParterre(91, 132, 348, 68);
  drawParterre(561, 132, 348, 68);
  drawParterre(91, 253, 348, 68);
  drawParterre(561, 253, 348, 68);

  // Central stone dais platform & lotus fountain
  drawStonePlatform(454, 240, 92, 92, { top: "#dcd0b3", edge: "#b0a182", slabSize: 23 });
  drawJadeTileBand(462, 248, 76, 76, 12, {
    base: "#8eb3a1",
    alt: "#7ca290",
    grout: "#dbe4d6",
    border: "#4c725e",
    diamond: true,
  });

  context.beginPath();
  context.arc(500, 226, 29, 0, Math.PI * 2);
  context.fillStyle = "rgba(32, 44, 34, 0.22)";
  context.fill();
  context.beginPath();
  context.arc(500, 226, 26, 0, Math.PI * 2);
  context.fillStyle = "#c2b28f";
  context.fill();
  context.beginPath();
  context.arc(500, 226, 21, 0, Math.PI * 2);
  context.fillStyle = "#528582";
  context.fill();
  context.strokeStyle = "#e3d9b8";
  context.lineWidth = 1.5;
  context.stroke();
  drawLotusPad(487, 221, 4);
  drawLotusPad(512, 232, 4);
  context.beginPath();
  context.arc(500, 226, 6.5, 0, Math.PI * 2);
  context.fillStyle = "#e4dcbf";
  context.fill();
  context.beginPath();
  context.arc(500, 226, 2.5, 0, Math.PI * 2);
  context.fillStyle = "#f8f0d9";
  context.fill();

  // Southern ceremonial stone steps
  drawStonePlatform(464, 345, 72, 7, { top: "#dfd3b7", edge: "#ad9e80", slabSize: 36 });
  drawStonePlatform(454, 352, 92, 7, { top: "#d8cbb0", edge: "#a9997b", slabSize: 46 });
  drawStonePlatform(444, 359, 112, 7, { top: "#d0c2a5", edge: "#a39376", slabSize: 56 });

  // Stone lanterns & bronze urns
  drawStoneLantern(448, 128);
  drawStoneLantern(552, 128);
  drawStoneLantern(448, 326);
  drawStoneLantern(552, 326);
  drawStoneLantern(442, 348);
  drawStoneLantern(558, 348);

  drawBronzeUrn(68, 48);
  drawBronzeUrn(932, 48);
  drawBronzeUrn(400, 66);
  drawBronzeUrn(600, 66);

  // Perimeter cypress trees
  for (let index = 0; index < 8; index += 1) {
    drawTree(73 + index * 122, 113, 9);
    drawTree(73 + index * 122, 343, 9);
  }
  drawTree(62, 226, 10);
  drawTree(938, 226, 10);

  context.restore();

  context.save();
  context.fillStyle = "#48604a";
  context.font = "600 9px 'DM Mono', monospace";
  context.textAlign = "center";
  context.fillText("UPPER TERRACE", canvasWidth * 0.22, canvasHeight * 0.19);
  context.fillText("REFLECTING POOL", canvasWidth * 0.5, canvasHeight * 0.12);
  context.fillText("FORMAL PARTERRES", canvasWidth * 0.5, canvasHeight * 0.39);
  context.fillText("CENTRAL FOUNTAIN", canvasWidth * 0.5, canvasHeight * 0.63);
  context.restore();
}

function columnLabel(col) {
  let label = "";
  let n = col;
  while (n >= 0) {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

function pointInPolygon(px, py, vertices) {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i, i += 1) {
    const xi = vertices[i].x;
    const yi = vertices[i].y;
    const xj = vertices[j].x;
    const yj = vertices[j].y;

    const intersect =
      yi > py !== yj > py &&
      px < ((xj - xi) * (py - yi)) / (yj - yi) + xi;
    if (intersect) {
      inside = !inside;
    }
  }
  return inside;
}

function getTerritoryCells(vertices, cellW, cellH) {
  if (vertices.length < 3) {
    return [];
  }
  const cells = [];
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      const cx = (col + 0.5) * cellW;
      const cy = (row + 0.5) * cellH;
      if (pointInPolygon(cx, cy, vertices)) {
        cells.push({
          col,
          row,
          x: col * cellW,
          y: row * cellH,
          w: cellW,
          h: cellH,
        });
      }
    }
  }
  return cells;
}

function drawGridOverlay(cellW, cellH) {
  context.save();
  context.strokeStyle = "rgba(36, 91, 66, 0.16)";
  context.lineWidth = 0.8;

  for (let col = 1; col < GRID_COLS; col += 1) {
    const x = col * cellW;
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, canvasHeight);
    context.stroke();
  }

  for (let row = 1; row < GRID_ROWS; row += 1) {
    const y = row * cellH;
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(canvasWidth, y);
    context.stroke();
  }

  context.fillStyle = "rgba(24, 55, 43, 0.68)";
  context.font = "500 9px 'DM Mono', monospace";
  context.textAlign = "center";
  context.textBaseline = "top";
  for (let col = 0; col < GRID_COLS; col += 1) {
    context.fillText(columnLabel(col), (col + 0.5) * cellW, 4);
  }

  context.textAlign = "left";
  context.textBaseline = "middle";
  for (let row = 0; row < GRID_ROWS; row += 1) {
    context.fillText(String(row + 1), 5, (row + 0.5) * cellH);
  }

  if (hoverCell) {
    context.fillStyle = "rgba(36, 91, 66, 0.08)";
    context.fillRect(
      hoverCell.col * cellW,
      hoverCell.row * cellH,
      cellW,
      cellH
    );
    context.strokeStyle = "rgba(36, 91, 66, 0.45)";
    context.lineWidth = 1.2;
    context.strokeRect(
      hoverCell.col * cellW + 0.5,
      hoverCell.row * cellH + 0.5,
      cellW - 1,
      cellH - 1
    );
    // Collision detection against the active tracer node
    if (
      hitCooldown <= 0 &&
      durability > 0 &&
      tracerPos &&
      tracerPos.x >= laneX - w / 2 - 6 &&
      tracerPos.x <= laneX + w / 2 + 6 &&
      tracerPos.y >= cy - h / 2 - 6 &&
      tracerPos.y <= cy + h / 2 + 6
    ) {
      durability = Math.max(0, durability - 1);
      hitCooldown = 1.1;
      damageFlash = 1;
      playStoneCrackSound();
      spawnParticles(tracerPos.x, tracerPos.y, 16, "#c9b898");
    }
  }
  context.restore();
}

function drawTerritoryCells(cells) {
  context.save();
  for (const cell of cells) {
    const wave = 0.5 + 0.5 * Math.sin(phaseTime * 2.4 - (cell.col * 0.45 + cell.row * 0.35));
    const fillAlpha = 0.16 + wave * 0.14;
    const strokeAlpha = 0.35 + wave * 0.3;
    context.fillStyle = `rgba(56, 156, 112, ${fillAlpha.toFixed(3)})`;
    context.fillRect(cell.x + 1, cell.y + 1, cell.w - 2, cell.h - 2);
    context.strokeStyle = `rgba(27, 102, 71, ${strokeAlpha.toFixed(3)})`;
    context.lineWidth = 1;
    context.strokeRect(cell.x + 1.5, cell.y + 1.5, cell.w - 3, cell.h - 3);
    // Collision detection against the active tracer node
    if (
      hitCooldown <= 0 &&
      durability > 0 &&
      tracerPos &&
      tracerPos.x >= laneX - w / 2 - 6 &&
      tracerPos.x <= laneX + w / 2 + 6 &&
      tracerPos.y >= cy - h / 2 - 6 &&
      tracerPos.y <= cy + h / 2 + 6
    ) {
      durability = Math.max(0, durability - 1);
      hitCooldown = 1.1;
      damageFlash = 1;
      playStoneCrackSound();
      spawnParticles(tracerPos.x, tracerPos.y, 16, "#c9b898");
    }
  }
  context.restore();
}

function drawTerritoryBoundary(cells) {
  if (cells.length === 0) {
    return;
  }
  const occupied = new Set(cells.map((c) => `${c.col},${c.row}`));
  const pulse = 0.65 + 0.35 * Math.sin(phaseTime * 3.0);
  context.save();
  context.strokeStyle = "#2ee6a6";
  context.shadowColor = "rgba(46, 230, 166, 0.85)";
  context.shadowBlur = 8 + pulse * 8;
  context.lineWidth = 2.6;
  context.lineCap = "square";

  for (const cell of cells) {
    const { col, row, x, y, w, h } = cell;
    if (!occupied.has(`${col},${row - 1}`)) {
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + w, y);
      context.stroke();
    }
    if (!occupied.has(`${col + 1},${row}`)) {
      context.beginPath();
      context.moveTo(x + w, y);
      context.lineTo(x + w, y + h);
      context.stroke();
    }
    if (!occupied.has(`${col},${row + 1}`)) {
      context.beginPath();
      context.moveTo(x, y + h);
      context.lineTo(x + w, y + h);
      context.stroke();
    }
    if (!occupied.has(`${col - 1},${row}`)) {
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x, y + h);
      context.stroke();
    }
    // Collision detection against the active tracer node
    if (
      hitCooldown <= 0 &&
      durability > 0 &&
      tracerPos &&
      tracerPos.x >= laneX - w / 2 - 6 &&
      tracerPos.x <= laneX + w / 2 + 6 &&
      tracerPos.y >= cy - h / 2 - 6 &&
      tracerPos.y <= cy + h / 2 + 6
    ) {
      durability = Math.max(0, durability - 1);
      hitCooldown = 1.1;
      damageFlash = 1;
      playStoneCrackSound();
      spawnParticles(tracerPos.x, tracerPos.y, 16, "#c9b898");
    }
  }
  context.restore();
}

function drawRotatingWheel(cx, cy, radius, angle) {
  context.save();
  context.translate(cx, cy);
  context.rotate(angle);

  // Soft shadow
  context.beginPath();
  context.arc(1.5, 2, radius, 0, Math.PI * 2);
  context.fillStyle = "rgba(24, 38, 30, 0.25)";
  context.fill();

  // Outer brass rim
  context.beginPath();
  context.arc(0, 0, radius, 0, Math.PI * 2);
  context.fillStyle = "#c9ab63";
  context.fill();
  context.lineWidth = 1.6;
  context.strokeStyle = "#6e5624";
  context.stroke();

  // Inner jade disc
  context.beginPath();
  context.arc(0, 0, radius * 0.72, 0, Math.PI * 2);
  context.fillStyle = "#3f7b65";
  context.fill();

  // Rotating spokes
  context.strokeStyle = "#f0dca0";
  context.lineWidth = 1.2;
  for (let i = 0; i < 6; i += 1) {
    const spokeAngle = (i * Math.PI) / 3;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(
      Math.cos(spokeAngle) * radius * 0.7,
      Math.sin(spokeAngle) * radius * 0.7
    );
    context.stroke();
  }

  // Hub cap
  context.beginPath();
  context.arc(0, 0, radius * 0.24, 0, Math.PI * 2);
  context.fillStyle = "#e8d294";
  context.fill();
  context.strokeStyle = "#5c471d";
  context.lineWidth = 1;
  context.stroke();
  context.restore();
}

function drawJadeTabletNode(x, y, width, height, label) {
  context.save();
  context.translate(x, y);

  // Drop shadow
  context.fillStyle = "rgba(20, 36, 28, 0.28)";
  context.beginPath();
  context.roundRect(-width / 2 + 2.5, -height / 2 + 3.5, width, height, 6);
  context.fill();

  // Carved jade tablet body
  context.fillStyle = "#2b5e4c";
  context.beginPath();
  context.roundRect(-width / 2, -height / 2, width, height, 6);
  context.fill();

  // Gold bezel
  context.strokeStyle = "#d9be76";
  context.lineWidth = 1.8;
  context.stroke();

  // Inner celadon face
  context.fillStyle = "#6b9c87";
  context.beginPath();
  context.roundRect(-width / 2 + 4, -height / 2 + 4, width - 8, height - 8, 3);
  context.fill();

  // Center jewel pin
  context.beginPath();
  context.arc(0, 0, 3.5, 0, Math.PI * 2);
  context.fillStyle = "#f2dfa6";
  context.fill();
  context.strokeStyle = "#6e5624";
  context.lineWidth = 1;
  context.stroke();

  if (label) {
    context.fillStyle = "#f6f2e2";
    context.font = "600 7.5px 'DM Mono', monospace";
    context.textAlign = "center";
    context.textBaseline = "top";
    context.fillText(label, 0, height / 2 + 4);
    // Collision detection against the active tracer node
    if (
      hitCooldown <= 0 &&
      durability > 0 &&
      tracerPos &&
      tracerPos.x >= laneX - w / 2 - 6 &&
      tracerPos.x <= laneX + w / 2 + 6 &&
      tracerPos.y >= cy - h / 2 - 6 &&
      tracerPos.y <= cy + h / 2 + 6
    ) {
      durability = Math.max(0, durability - 1);
      hitCooldown = 1.1;
      damageFlash = 1;
      playStoneCrackSound();
      spawnParticles(tracerPos.x, tracerPos.y, 16, "#c9b898");
    }
  }
  context.restore();
}

function drawConnectingArm(x1, y1, x2, y2) {
  context.save();
  // Shadow
  context.strokeStyle = "rgba(20, 34, 26, 0.22)";
  context.lineWidth = 9;
  context.lineCap = "round";
  context.beginPath();
  context.moveTo(x1 + 2, y1 + 3);
  context.lineTo(x2 + 2, y2 + 3);
  context.stroke();

  // Outer brass bar
  context.strokeStyle = "#c9ab63";
  context.lineWidth = 7;
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();

  // Inner jade inlay
  context.strokeStyle = "#2f6b56";
  context.lineWidth = 3.2;
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();

  // Center highlight line
  context.strokeStyle = "rgba(242, 224, 168, 0.55)";
  context.lineWidth = 0.8;
  context.beginPath();
  context.moveTo(x1, y1);
  context.lineTo(x2, y2);
  context.stroke();
  context.restore();
}

function drawJadePlanimeter() {
  if (canvasWidth < 40 || canvasHeight < 40) {
    return;
  }

  // Node 1: Pole anchor tablet
  const poleX = canvasWidth * 0.14;
  const poleY = canvasHeight * 0.78;

  // Node 2: Smoothly interpolated tracer tablet
  const target =
    tracerPos ||
    cursorPos ||
    (points.length > 0 ? points[points.length - 1] : { x: canvasWidth * 0.5, y: canvasHeight * 0.5 });

  // 2-link inverse kinematics for connecting arms
  const dx = target.x - poleX;
  const dy = target.y - poleY;
  const dist = Math.hypot(dx, dy);
  const armLen = Math.max(canvasWidth, canvasHeight) * 0.36;
  const clamped = Math.min(Math.max(dist, 2), armLen * 2 - 2);
  const baseAngle = Math.atan2(dy, dx);
  const cosBend = Math.min(1, Math.max(-1, clamped / (2 * armLen)));
  const bendAngle = Math.acos(cosBend);

  const elbowX = poleX + Math.cos(baseAngle - bendAngle) * armLen;
  const elbowY = poleY + Math.sin(baseAngle - bendAngle) * armLen;

  const tracerX = poleX + Math.cos(baseAngle) * clamped;
  const tracerY = poleY + Math.sin(baseAngle) * clamped;

  // Update wheel rotations from motion
  if (prevTracerPos) {
    const moveDist = Math.hypot(tracerX - prevTracerPos.x, tracerY - prevTracerPos.y);
    const moveSign = tracerX >= prevTracerPos.x ? 1 : -1;
    wheelAngle += moveSign * moveDist * 0.08;
    elbowWheelAngle += moveDist * 0.04;
  }
  prevTracerPos = { x: tracerX, y: tracerY };

  // Draw arms beneath nodes
  drawConnectingArm(poleX, poleY, elbowX, elbowY);
  drawConnectingArm(elbowX, elbowY, tracerX, tracerY);

  // Rotating wheels at elbow and tracer arm
  drawRotatingWheel(elbowX, elbowY, 13, elbowWheelAngle);
  const midArmX = elbowX + (tracerX - elbowX) * 0.65;
  const midArmY = elbowY + (tracerY - elbowY) * 0.65;
  drawRotatingWheel(midArmX, midArmY, 10, wheelAngle);

  // Two jade-tablet nodes
  drawJadeTabletNode(poleX, poleY, 34, 24, "POLE NODE");
  drawJadeTabletNode(tracerX, tracerY, 26, 20, "TRACER");
}

function segmentsIntersect(a, b, c, d) {
  function orient(p, q, r) {
    return (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  }
  function onSegment(p, q, r) {
    return (
      Math.min(p.x, r.x) <= q.x + 1e-6 &&
      q.x <= Math.max(p.x, r.x) + 1e-6 &&
      Math.min(p.y, r.y) <= q.y + 1e-6 &&
      q.y <= Math.max(p.y, r.y) + 1e-6
    );
  }
  function intersectionPoint(p1, p2, p3, p4) {
    const denom = (p1.x - p2.x) * (p3.y - p4.y) - (p1.y - p2.y) * (p3.x - p4.x);
    if (Math.abs(denom) < 1e-6) {
      return { x: (p2.x + p3.x) / 2, y: (p2.y + p3.y) / 2 };
    }
    const t = ((p1.x - p3.x) * (p3.y - p4.y) - (p1.y - p3.y) * (p3.x - p4.x)) / denom;
    return { x: p1.x + t * (p2.x - p1.x), y: p1.y + t * (p2.y - p1.y) };
  }

  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);

  if (o1 * o2 < 0 && o3 * o4 < 0) {
    return intersectionPoint(a, b, c, d);
  }
  if (Math.abs(o1) < 1e-6 && onSegment(a, c, b)) return c;
  if (Math.abs(o2) < 1e-6 && onSegment(a, d, b)) return d;
  if (Math.abs(o3) < 1e-6 && onSegment(c, a, d)) return a;
  if (Math.abs(o4) < 1e-6 && onSegment(c, b, d)) return b;
  return null;
}

function findSelfIntersections(vertices, checkClosingEdge) {
  const count = vertices.length;
  const edgeCount = checkClosingEdge && count >= 3 ? count : Math.max(0, count - 1);
  const badEdges = new Set();
  const intersections = [];

  for (let i = 0; i < edgeCount; i += 1) {
    const a = vertices[i];
    const b = vertices[(i + 1) % count];
    for (let j = i + 1; j < edgeCount; j += 1) {
      const adjacent = j === i + 1 || (checkClosingEdge && i === 0 && j === edgeCount - 1);
      if (adjacent) {
        continue;
      }
      const c = vertices[j];
      const d = vertices[(j + 1) % count];
      const hit = segmentsIntersect(a, b, c, d);
      if (hit) {
        badEdges.add(i);
        badEdges.add(j);
        intersections.push(hit);
      }
    }
  }
  return { badEdges, intersections };
}

function drawCrackingCounterweights() {
  const count = getCurrentLevel().counterweights || 0;
  if (count === 0) {
    return;
  }
  const speedBase = getCurrentLevel().counterweightSpeed || 1.05;
  context.save();
  for (let i = 0; i < count; i += 1) {
    const laneX = canvasWidth * (0.28 + i * 0.22);
    const travel = canvasHeight * 0.24;
    const baseY = canvasHeight * 0.5;
    const speed = speedBase + i * 0.24;
    const phase = phaseTime * speed + i * 2.1;
    const cy = baseY + Math.sin(phase) * travel;
    const w = 44;
    const h = 34;

    // Guide rail
    context.strokeStyle = "rgba(92, 82, 62, 0.35)";
    context.lineWidth = 2;
    context.setLineDash([4, 4]);
    context.beginPath();
    context.moveTo(laneX, baseY - travel - h / 2);
    context.lineTo(laneX, baseY + travel + h / 2);
    context.stroke();
    context.setLineDash([]);

    // Drop shadow
    context.fillStyle = "rgba(18, 28, 22, 0.28)";
    context.fillRect(laneX - w / 2 + 3, cy - h / 2 + 4, w, h);

    // Carved stone counterweight block
    context.fillStyle = "#9b9380";
    context.fillRect(laneX - w / 2, cy - h / 2, w, h);
    context.fillStyle = "#b8b09c";
    context.fillRect(laneX - w / 2 + 3, cy - h / 2 + 3, w - 6, h - 7);
    context.strokeStyle = "#5c5444";
    context.lineWidth = 1.5;
    context.strokeRect(laneX - w / 2, cy - h / 2, w, h);

    // Animated stress cracks
    const crackIntensity = 0.35 + 0.65 * Math.abs(Math.sin(phase * 1.6));
    context.strokeStyle = `rgba(42, 34, 24, ${(0.55 + crackIntensity * 0.4).toFixed(2)})`;
    context.lineWidth = 1.2 + crackIntensity * 0.8;
    context.beginPath();
    context.moveTo(laneX - w * 0.28, cy - h * 0.45);
    context.lineTo(laneX - w * 0.05, cy - h * 0.08);
    context.lineTo(laneX + w * 0.18, cy + h * 0.12);
    context.lineTo(laneX + w * 0.32, cy + h * 0.42);
    context.moveTo(laneX - w * 0.05, cy - h * 0.08);
    context.lineTo(laneX - w * 0.24, cy + h * 0.28);
    context.stroke();

    // Subtle amber/jade stress glow inside cracks
    context.strokeStyle = `rgba(240, 178, 92, ${(crackIntensity * 0.55).toFixed(2)})`;
    context.lineWidth = 0.9;
    context.stroke();

    // Falling stone dust particles
    for (let p = 0; p < 3; p += 1) {
      const drift = (phaseTime * 28 + p * 17 + i * 11) % 24;
      const px = laneX + (p - 1) * 10 + Math.sin(phaseTime * 3 + p) * 2;
      const py = cy + h / 2 + drift;
      const alpha = (1 - drift / 24) * 0.55;
      context.fillStyle = `rgba(218, 208, 184, ${alpha.toFixed(2)})`;
      context.beginPath();
      context.arc(px, py, 1.5, 0, Math.PI * 2);
      context.fill();
    }
    // Collision detection against the active tracer node
    if (
      hitCooldown <= 0 &&
      durability > 0 &&
      tracerPos &&
      tracerPos.x >= laneX - w / 2 - 6 &&
      tracerPos.x <= laneX + w / 2 + 6 &&
      tracerPos.y >= cy - h / 2 - 6 &&
      tracerPos.y <= cy + h / 2 + 6
    ) {
      durability = Math.max(0, durability - 1);
      hitCooldown = 1.1;
      damageFlash = 1;
      playStoneCrackSound();
      spawnParticles(tracerPos.x, tracerPos.y, 16, "#c9b898");
    }
  }
  context.restore();
}

function drawSpotlightMask() {
  if (canvasWidth < 10 || canvasHeight < 10) {
    return;
  }
  if (maskCanvas.width !== Math.round(canvasWidth) || maskCanvas.height !== Math.round(canvasHeight)) {
    maskCanvas.width = Math.round(canvasWidth);
    maskCanvas.height = Math.round(canvasHeight);
  }

  const originX = canvasWidth * 0.5;
  const originY = canvasHeight * 0.5;
  const angle = phaseTime * 0.55;
  const halfCone = Math.PI / 7;
  const coneRadius = Math.hypot(canvasWidth, canvasHeight) * 0.65;

  maskContext.save();
  maskContext.globalCompositeOperation = "source-over";
  maskContext.clearRect(0, 0, maskCanvas.width, maskCanvas.height);
  maskContext.fillStyle = "rgba(10, 22, 18, 0.72)";
  maskContext.fillRect(0, 0, maskCanvas.width, maskCanvas.height);

  maskContext.globalCompositeOperation = "destination-out";

  // Rotating spotlight cone
  const coneGrad = maskContext.createRadialGradient(
    originX,
    originY,
    8,
    originX,
    originY,
    coneRadius
  );
  coneGrad.addColorStop(0, "rgba(0, 0, 0, 1)");
  coneGrad.addColorStop(0.75, "rgba(0, 0, 0, 0.92)");
  coneGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  maskContext.fillStyle = coneGrad;
  maskContext.beginPath();
  maskContext.moveTo(originX, originY);
  maskContext.arc(originX, originY, coneRadius, angle - halfCone, angle + halfCone);
  maskContext.closePath();
  maskContext.fill();

  // Soft lantern halo around the center pedestal
  const centerGrad = maskContext.createRadialGradient(originX, originY, 4, originX, originY, 70);
  centerGrad.addColorStop(0, "rgba(0, 0, 0, 0.95)");
  centerGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
  maskContext.fillStyle = centerGrad;
  maskContext.beginPath();
  maskContext.arc(originX, originY, 70, 0, Math.PI * 2);
  maskContext.fill();

  // Subtle visibility halo around the tracer node
  if (tracerPos) {
    const tracerGrad = maskContext.createRadialGradient(
      tracerPos.x,
      tracerPos.y,
      6,
      tracerPos.x,
      tracerPos.y,
      95
    );
    tracerGrad.addColorStop(0, "rgba(0, 0, 0, 0.95)");
    tracerGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    maskContext.fillStyle = tracerGrad;
    maskContext.beginPath();
    maskContext.arc(tracerPos.x, tracerPos.y, 95, 0, Math.PI * 2);
    maskContext.fill();
  }

  maskContext.restore();
  context.drawImage(maskCanvas, 0, 0, canvasWidth, canvasHeight);
}

function render() {
  context.clearRect(0, 0, canvasWidth, canvasHeight);
  drawImperialGarden();

  const cellW = canvasWidth / GRID_COLS;
  const cellH = canvasHeight / GRID_ROWS;
  const { badEdges, intersections } = findSelfIntersections(points, isClosed || points.length >= 3);
  const isInvalidPath = badEdges.size > 0;
  const territoryCells = isClosed && !isInvalidPath ? getTerritoryCells(points, cellW, cellH) : [];

  if (toggleGrid.checked) {
    drawGridOverlay(cellW, cellH);
  }

  if (toggleCells.checked && territoryCells.length > 0) {
    drawTerritoryCells(territoryCells);
  }

  if (toggleBoundary.checked && territoryCells.length > 0) {
    drawTerritoryBoundary(territoryCells);
  }

  if (points.length > 0) {
    context.save();
    if (isClosed) {
      context.beginPath();
      context.moveTo(points[0].x, points[0].y);
      for (let index = 1; index < points.length; index += 1) {
        context.lineTo(points[index].x, points[index].y);
      }
      context.closePath();
      context.fillStyle = isInvalidPath
        ? "rgba(181, 59, 53, 0.14)"
        : "rgba(63, 125, 83, 0.12)";
      context.fill();
    }

    const edgeCount = isClosed && points.length >= 3 ? points.length : Math.max(0, points.length - 1);
    for (let i = 0; i < edgeCount; i += 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      context.beginPath();
      context.moveTo(a.x, a.y);
      context.lineTo(b.x, b.y);
      context.strokeStyle = badEdges.has(i)
        ? "#b53b35"
        : isClosed
          ? "#245b42"
          : "#39734d";
      context.lineWidth = badEdges.has(i) ? 2.6 : 2;
      context.setLineDash(isClosed || badEdges.has(i) ? [] : [6, 4]);
      context.stroke();
    }
    context.setLineDash([]);

    // Draw subtle preview closing edge while tracing with 3+ points
    if (!isClosed && points.length >= 3) {
      const last = points[points.length - 1];
      const first = points[0];
      context.beginPath();
      context.moveTo(last.x, last.y);
      context.lineTo(first.x, first.y);
      context.strokeStyle = badEdges.has(points.length - 1)
        ? "rgba(181, 59, 53, 0.75)"
        : "rgba(57, 115, 77, 0.4)";
      context.lineWidth = 1.5;
      context.setLineDash([4, 4]);
      context.stroke();
      context.setLineDash([]);
    }

    for (const hit of intersections) {
      context.beginPath();
      context.arc(hit.x, hit.y, 6, 0, Math.PI * 2);
      context.fillStyle = "rgba(181, 59, 53, 0.2)";
      context.fill();
      context.strokeStyle = "#b53b35";
      context.lineWidth = 1.6;
      context.stroke();

      context.beginPath();
      context.moveTo(hit.x - 3, hit.y - 3);
      context.lineTo(hit.x + 3, hit.y + 3);
      context.moveTo(hit.x + 3, hit.y - 3);
      context.lineTo(hit.x - 3, hit.y + 3);
      context.stroke();
    }

    for (let index = 0; index < points.length; index += 1) {
      const point = points[index];
      context.beginPath();
      context.arc(point.x, point.y, 4.5, 0, Math.PI * 2);
      context.fillStyle = "#fbfcf9";
      context.fill();
      context.strokeStyle = isInvalidPath ? "#b53b35" : "#245b42";
      context.lineWidth = 2;
      context.stroke();

      if (toggleBoundary.checked) {
        context.fillStyle = isInvalidPath ? "#8c2621" : "#18372b";
        context.font = "600 9px 'DM Mono', monospace";
        context.textAlign = "left";
        context.textBaseline = "bottom";
        context.fillText(String(index + 1), point.x + 6, point.y - 4);
      }
    }
    context.restore();
  }

  if (togglePlanimeter.checked) {
    drawJadePlanimeter();
  }

  drawCrackingCounterweights();

  updateAndDrawParticles(0);

  if (damageFlash > 0.01) {
    context.save();
    context.strokeStyle = `rgba(181, 59, 53, ${(damageFlash * 0.85).toFixed(2)})`;
    context.lineWidth = 10;
    context.strokeRect(5, 5, canvasWidth - 10, canvasHeight - 10);
    context.fillStyle = `rgba(181, 59, 53, ${(damageFlash * 0.16).toFixed(2)})`;
    context.fillRect(0, 0, canvasWidth, canvasHeight);
    context.restore();
  }

  if (toggleSpotlight && toggleSpotlight.checked) {
    drawSpotlightMask();
  }

  const metrics = isClosed && !isInvalidPath ? shoelaceMetrics(points) : null;
  const cellArea = cellW * cellH;
  const exactCellCount = metrics && cellArea > 0 ? metrics.area / cellArea : 0;

  pointCount.textContent = String(points.length);
  cellCount.textContent = metrics
    ? `${territoryCells.length} (${exactCellCount.toFixed(2)} exact)`
    : String(territoryCells.length);
  const formattedArea = metrics ? metrics.area.toFixed(2) : "—";
  areaValue.value = formattedArea;
  hudCurrent.value = formattedArea;
  const remainingSeconds = Math.max(0, (getCurrentLevel().timeLimit || 90) - elapsedSeconds);
  const isTimedOut = remainingSeconds <= 0;
  hudTimer.value = formatTimer(remainingSeconds);
  hudAttempts.value = String(attempts);
  if (hudDurability) {
    hudDurability.value = `${durability} / ${MAX_DURABILITY}`;
  }
  if (!targetArea) {
    generateTargetArea();
  }
  const level = getCurrentLevel();
  let levelMessage = `Level ${level.number} · ${level.name}: enclose the target area (±${Math.round(level.tolerance * 100)}%).`;
  if (durability <= 0) {
    levelMessage = `Durability depleted! Click Reset to restore durability and retry Level ${level.number}.`;
  } else if (isTimedOut && !levelCompleted) {
    levelMessage = `Time's up! Click Reset to retry Level ${level.number}.`;
  } else if (metrics && targetArea > 0) {
    const errorRatio = Math.abs(metrics.area - targetArea) / targetArea;
    const accuracy = Math.max(0, 100 * (1 - errorRatio));
    if (errorRatio <= level.tolerance) {
      levelCompleted = true;
      const isFinalLevel = currentLevelIndex === LEVELS.length - 1;
      levelMessage = isFinalLevel
        ? `All Levels Complete! Final accuracy: ${accuracy.toFixed(1)}%. Click Reset to replay.`
        : `Level ${level.number} Complete! (${accuracy.toFixed(1)}% accuracy). Click Next level to continue.`;
    } else {
      levelCompleted = false;
      const hint = metrics.area < targetArea ? "too small" : "too large";
      levelMessage = `Level ${level.number}: Area is ${hint} (${accuracy.toFixed(1)}% accuracy). Click Reset and aim for ${targetArea.toLocaleString("en-US")} px².`;
    }
  } else {
    levelCompleted = false;
  }
  if (levelEyebrow) {
    levelEyebrow.textContent = level.eyebrow;
  }
  if (levelGoal) {
    levelGoal.textContent = levelMessage;
  }
  if (nextLevelButton) {
    nextLevelButton.hidden = !(levelCompleted && currentLevelIndex < LEVELS.length - 1);
  }

  canvasHint.textContent = isInvalidPath
    ? "Invalid path: self-intersecting edges"
    : metrics
      ? `Closed (${metrics.orientation}) · ${metrics.perimeter.toFixed(0)} px perimeter`
      : points.length > 0
        ? "Add points, then close the shape"
        : "Click to trace a garden area";
  undoButton.disabled = points.length === 0 || isClosed;
  resetButton.disabled = points.length === 0;
  closeButton.disabled = points.length < 3 || isClosed || isInvalidPath;
}

function pointAlongClosedBoundary(t) {
  if (points.length < 2) {
    return points[0] || { x: canvasWidth * 0.5, y: canvasHeight * 0.5 };
  }
  const segmentLengths = [];
  let totalLength = 0;
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    segmentLengths.push(len);
    totalLength += len;
  }
  if (totalLength === 0) {
    return points[0];
  }
  let wrapped = ((t % 1) + 1) % 1;
  let dist = wrapped * totalLength;
  for (let i = 0; i < points.length; i += 1) {
    if (dist <= segmentLengths[i] || i === points.length - 1) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      const ratio = segmentLengths[i] > 0 ? dist / segmentLengths[i] : 0;
      return { x: a.x + (b.x - a.x) * ratio, y: a.y + (b.y - a.y) * ratio };
    }
    dist -= segmentLengths[i];
  }
  return points[0];
}

function stepAnimation(timestamp) {
  const dt = lastFrameTime ? Math.min(0.05, (timestamp - lastFrameTime) / 1000) : 0.016;
  lastFrameTime = timestamp;

  if (!isPaused && gameStarted) {
    phaseTime += dt;

    if (timerRunning && !isClosed) {
      elapsedSeconds += dt;
    }

    if (hitCooldown > 0) {
      hitCooldown = Math.max(0, hitCooldown - dt);
    }
    if (damageFlash > 0) {
      damageFlash = Math.max(0, damageFlash - dt * 2.2);
    }
    if (particles.length > 0) {
      for (let i = particles.length - 1; i >= 0; i -= 1) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          particles.splice(i, 1);
        } else {
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += 120 * dt;
        }
      }
    }

    // Ambient jade wheel rotation
    if (togglePlanimeter.checked) {
      wheelAngle += dt * 0.65;
      elbowWheelAngle -= dt * 0.35;
    }
  }

  if (canvasWidth > 0 && canvasHeight > 0) {
    if (!tracerPos) {
      tracerPos = { x: canvasWidth * 0.5, y: canvasHeight * 0.5 };
    }

    const level = getCurrentLevel();
    const speed = keysPressed.has("shift") ? level.shiftSpeed : level.tracerSpeed;
    let vx = 0;
    let vy = 0;
    if (keysPressed.has("arrowleft") || keysPressed.has("a")) vx -= 1;
    if (keysPressed.has("arrowright") || keysPressed.has("d")) vx += 1;
    if (keysPressed.has("arrowup") || keysPressed.has("w")) vy -= 1;
    if (keysPressed.has("arrowdown") || keysPressed.has("s")) vy += 1;

    if (vx !== 0 || vy !== 0) {
      const mag = Math.hypot(vx, vy);
      tracerPos.x = Math.max(0, Math.min(canvasWidth, tracerPos.x + (vx / mag) * speed * dt));
      tracerPos.y = Math.max(0, Math.min(canvasHeight, tracerPos.y + (vy / mag) * speed * dt));
      cursorPos = null;
      const col = Math.min(GRID_COLS - 1, Math.max(0, Math.floor((tracerPos.x / canvasWidth) * GRID_COLS)));
      const row = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor((tracerPos.y / canvasHeight) * GRID_ROWS)));
      hoverCell = { col, row };
      canvasCoords.textContent = `${columnLabel(col)}${row + 1} · ${Math.round(tracerPos.x)}, ${Math.round(tracerPos.y)}`;
    } else if (cursorPos) {
      const ease = 1 - Math.exp(-14 * dt);
      tracerPos.x += (cursorPos.x - tracerPos.x) * ease;
      tracerPos.y += (cursorPos.y - tracerPos.y) * ease;
    }

    if (keysPressed.has("q")) {
      manualWheelVelocity -= 12 * dt;
    }
    if (keysPressed.has("e")) {
      manualWheelVelocity += 12 * dt;
    }

    if (Math.abs(manualWheelVelocity) > 0.01) {
      wheelAngle += manualWheelVelocity * dt;
      elbowWheelAngle += manualWheelVelocity * 0.55 * dt;
      manualWheelVelocity *= Math.exp(-6 * dt);
    } else {
      manualWheelVelocity = 0;
    }
  }

  render();

  const stillMoving =
    gameStarted &&
    !isPaused &&
    (togglePlanimeter.checked ||
      (toggleSpotlight && toggleSpotlight.checked) ||
      (isClosed && points.length >= 3) ||
      keysPressed.size > 0 ||
      Math.abs(manualWheelVelocity) > 0.01 ||
      (cursorPos && tracerPos && Math.hypot(cursorPos.x - tracerPos.x, cursorPos.y - tracerPos.y) > 0.5));

  if (stillMoving) {
    animationFrameId = requestAnimationFrame(stepAnimation);
  } else {
    animationFrameId = null;
    lastFrameTime = 0;
  }
}

function ensureAnimationLoop() {
  if (animationFrameId === null) {
    lastFrameTime = 0;
    animationFrameId = requestAnimationFrame(stepAnimation);
  }
}

canvas.addEventListener("pointermove", (event) => {
  if (!gameStarted || isPaused) {
    return;
  }
  const bounds = canvas.getBoundingClientRect();
  const x = event.clientX - bounds.left;
  const y = event.clientY - bounds.top;
  const col = Math.min(GRID_COLS - 1, Math.max(0, Math.floor((x / bounds.width) * GRID_COLS)));
  const row = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor((y / bounds.height) * GRID_ROWS)));
  hoverCell = { col, row };
  cursorPos = { x, y };
  canvasCoords.textContent = `${columnLabel(col)}${row + 1} · ${Math.round(x)}, ${Math.round(y)}`;
  ensureAnimationLoop();
});

canvas.addEventListener("pointerleave", () => {
  hoverCell = null;
  cursorPos = null;
  canvasCoords.textContent = "—";
  render();
});

canvas.addEventListener(
  "wheel",
  (event) => {
    if (!gameStarted || isPaused) {
      return;
    }
    event.preventDefault();
    const delta = Math.sign(event.deltaY) * Math.min(60, Math.abs(event.deltaY)) * 0.012;
    manualWheelVelocity += delta * 2.5;
    if (isClosed && points.length >= 3) {
      boundaryParam += delta * 0.03;
      const onEdge = pointAlongClosedBoundary(boundaryParam);
      tracerPos = { x: onEdge.x, y: onEdge.y };
      cursorPos = null;
      const col = Math.min(GRID_COLS - 1, Math.max(0, Math.floor((onEdge.x / canvasWidth) * GRID_COLS)));
      const row = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor((onEdge.y / canvasHeight) * GRID_ROWS)));
      hoverCell = { col, row };
      canvasCoords.textContent = `${columnLabel(col)}${row + 1} · ${Math.round(onEdge.x)}, ${Math.round(onEdge.y)}`;
    }
    ensureAnimationLoop();
  },
  { passive: false }
);

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "p" || key === "escape") {
    if (gameStarted && instructionsOverlay && instructionsOverlay.hidden) {
      setPaused(!isPaused);
    }
    return;
  }
  if (!gameStarted || isPaused) {
    return;
  }
  if (
    ["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", "q", "e", "shift"].includes(key)
  ) {
    if (key.startsWith("arrow")) {
      event.preventDefault();
    }
    keysPressed.add(key);
    ensureAnimationLoop();
  } else if ((key === "enter" || key === " ") && tracerPos && !isClosed) {
    if (document.activeElement === document.body || document.activeElement === canvas) {
      event.preventDefault();
      points.push({ x: tracerPos.x, y: tracerPos.y });
      playMechanicalTick(560, 0.04);
      spawnParticles(tracerPos.x, tracerPos.y, 8, "#4cd9a4");
      if (!timerRunning) {
        timerRunning = true;
        ensureAnimationLoop();
      }
      render();
    }
  }
});

window.addEventListener("keyup", (event) => {
  keysPressed.delete(event.key.toLowerCase());
});

toggleGrid.addEventListener("change", render);
toggleCells.addEventListener("change", render);
toggleBoundary.addEventListener("change", render);
togglePlanimeter.addEventListener("change", render);
if (toggleSpotlight) {
  toggleSpotlight.addEventListener("change", () => {
    ensureAnimationLoop();
    render();
  });
}

function restartLevel() {
  points.length = 0;
  particles.length = 0;
  isClosed = false;
  levelCompleted = false;
  timerRunning = false;
  elapsedSeconds = 0;
  durability = MAX_DURABILITY;
  hitCooldown = 0;
  damageFlash = 0;
  generateTargetArea();
  render();
}

function setPaused(paused) {
  isPaused = paused;
  if (pauseOverlay) {
    pauseOverlay.hidden = !paused;
  }
  if (pauseButton) {
    pauseButton.textContent = paused ? "Resume" : "Pause";
  }
  if (!paused) {
    ensureAnimationLoop();
  }
  render();
}

canvas.addEventListener("click", (event) => {
  const isTimedOut = elapsedSeconds >= (getCurrentLevel().timeLimit || 90);
  if (!gameStarted || isPaused || isClosed || durability <= 0 || isTimedOut) {
    return;
  }

  const bounds = canvas.getBoundingClientRect();
  const px = event.clientX - bounds.left;
  const py = event.clientY - bounds.top;
  points.push({ x: px, y: py });
  playMechanicalTick(560, 0.04);
  spawnParticles(px, py, 8, "#4cd9a4");
  if (!timerRunning) {
    timerRunning = true;
    ensureAnimationLoop();
  }
  render();
});

undoButton.addEventListener("click", () => {
  if (points.length > 0 && !isClosed) {
    points.pop();
    render();
  }
});

resetButton.addEventListener("click", restartLevel);

if (pauseButton) {
  pauseButton.addEventListener("click", () => {
    if (gameStarted) setPaused(!isPaused);
  });
}
if (resumeButton) {
  resumeButton.addEventListener("click", () => setPaused(false));
}
if (pauseRestartButton) {
  pauseRestartButton.addEventListener("click", () => {
    setPaused(false);
    restartLevel();
  });
}
if (pauseMenuButton) {
  pauseMenuButton.addEventListener("click", () => {
    setPaused(false);
    gameStarted = false;
    if (menuOverlay) menuOverlay.hidden = false;
  });
}
if (startButton) {
  startButton.addEventListener("click", () => {
    gameStarted = true;
    isPaused = false;
    if (menuOverlay) menuOverlay.hidden = true;
    if (instructionsOverlay) instructionsOverlay.hidden = true;
    if (pauseOverlay) pauseOverlay.hidden = true;
    restartLevel();
    ensureAnimationLoop();
  });
}
if (instructionsButton) {
  instructionsButton.addEventListener("click", () => {
    if (menuOverlay) menuOverlay.hidden = true;
    if (instructionsOverlay) instructionsOverlay.hidden = false;
  });
}
if (instructionsBackButton) {
  instructionsBackButton.addEventListener("click", () => {
    if (instructionsOverlay) instructionsOverlay.hidden = true;
    if (menuOverlay) menuOverlay.hidden = false;
  });
}

closeButton.addEventListener("click", () => {
  if (points.length >= 3) {
    isClosed = true;
    timerRunning = false;
    attempts += 1;
    playMechanicalTick(420, 0.07);
    const center = points.reduce((acc, p) => ({ x: acc.x + p.x / points.length, y: acc.y + p.y / points.length }), { x: 0, y: 0 });
    spawnParticles(center.x, center.y, 14, "#2ee6a6");
    render();
    if (levelCompleted) {
      playLevelCompleteChime();
    }
  }
});

if (nextLevelButton) {
  nextLevelButton.addEventListener("click", () => {
    if (currentLevelIndex < LEVELS.length - 1) {
      currentLevelIndex += 1;
      const nextLevel = getCurrentLevel();
      if (toggleSpotlight) {
        toggleSpotlight.checked = nextLevel.spotlight;
      }
      points.length = 0;
      isClosed = false;
      levelCompleted = false;
      timerRunning = false;
      elapsedSeconds = 0;
      attempts = 0;
      durability = MAX_DURABILITY;
      hitCooldown = 0;
      damageFlash = 0;
      generateTargetArea();
      ensureAnimationLoop();
      render();
    }
  });
}

const resizeObserver = new ResizeObserver(resizeCanvas);
resizeObserver.observe(canvas);
ensureAnimationLoop();
