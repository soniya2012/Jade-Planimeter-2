const canvas = document.querySelector("#plan-canvas");
const context = canvas.getContext("2d");
const areaValue = document.querySelector("#area-value");
const pointCount = document.querySelector("#point-count");
const canvasHint = document.querySelector("#canvas-hint");
const undoButton = document.querySelector("#undo-button");
const resetButton = document.querySelector("#reset-button");
const closeButton = document.querySelector("#close-button");

const points = [];
let isClosed = false;
let canvasWidth = 0;
let canvasHeight = 0;

function polygonArea(vertices) {
  let twiceArea = 0;
  for (let index = 0; index < vertices.length; index += 1) {
    const current = vertices[index];
    const next = vertices[(index + 1) % vertices.length];
    twiceArea += current.x * next.y - next.x * current.y;
  }
  return Math.abs(twiceArea) / 2;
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

function drawTree(x, y, radius) {
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fillStyle = "#527557";
  context.fill();
  context.lineWidth = 1.5;
  context.strokeStyle = "#345b3e";
  context.stroke();
  context.beginPath();
  context.arc(x, y, radius * 0.65, 0, Math.PI * 2);
  context.strokeStyle = "rgba(222, 232, 190, 0.8)";
  context.stroke();
  context.beginPath();
  context.arc(x, y, radius * 0.12, 0, Math.PI * 2);
  context.fillStyle = "#d7d5a1";
  context.fill();
}

function drawParterre(x, y, width, height) {
  context.fillStyle = "#c7b998";
  context.fillRect(x, y, width, height);
  context.fillStyle = "#6f8968";
  context.fillRect(x + 4, y + 4, width - 8, height - 8);
  context.fillStyle = "#aab78d";
  context.fillRect(x + 9, y + 9, width - 18, height - 18);

  context.strokeStyle = "#526f50";
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(x + width / 2, y + 10);
  context.lineTo(x + width / 2, y + height - 10);
  context.moveTo(x + 10, y + height / 2);
  context.lineTo(x + width - 10, y + height / 2);
  context.stroke();

  context.strokeStyle = "#e5d7ac";
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x + 18, y + 12);
  context.lineTo(x + width - 18, y + height - 12);
  context.moveTo(x + width - 18, y + 12);
  context.lineTo(x + 18, y + height - 12);
  context.stroke();

  const centerX = x + width / 2;
  const centerY = y + height / 2;
  context.beginPath();
  context.arc(centerX, centerY, Math.min(height * 0.22, 12), 0, Math.PI * 2);
  context.fillStyle = "#d9c994";
  context.fill();
  context.strokeStyle = "#496b4c";
  context.lineWidth = 2;
  context.stroke();

  for (let row = 0; row < 2; row += 1) {
    for (let column = 0; column < 5; column += 1) {
      const flowerX = x + 20 + column * ((width - 40) / 4);
      const flowerY = y + 16 + row * (height - 32);
      context.beginPath();
      context.arc(flowerX, flowerY, 2, 0, Math.PI * 2);
      context.fillStyle = (row + column) % 2 === 0 ? "#c97d76" : "#e8d99b";
      context.fill();
    }
  }
}

function drawImperialGarden() {
  const scaleX = canvasWidth / 1000;
  const scaleY = canvasHeight / 390;
  context.save();
  context.scale(scaleX, scaleY);

  context.fillStyle = "#e8e6d8";
  context.fillRect(0, 0, 1000, 390);

  context.fillStyle = "#cbbf9f";
  context.fillRect(24, 18, 952, 354);
  context.fillStyle = "#eee8d8";
  context.fillRect(31, 25, 938, 340);
  context.strokeStyle = "#a99d7c";
  context.lineWidth = 1;
  context.strokeRect(37, 31, 926, 328);

  context.fillStyle = "#8b9d78";
  context.fillRect(54, 113, 892, 230);
  context.fillStyle = "#d2c7aa";
  context.fillRect(54, 105, 892, 14);
  context.fillRect(54, 214, 892, 25);
  context.fillRect(54, 337, 892, 8);
  context.fillRect(473, 100, 54, 245);

  context.fillStyle = "#e2d6bd";
  context.fillRect(60, 38, 880, 62);
  context.fillStyle = "#d0c2a2";
  context.fillRect(60, 96, 880, 5);
  for (let step = 0; step < 5; step += 1) {
    context.strokeStyle = "rgba(126, 112, 82, 0.55)";
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(456, 103 + step * 4);
    context.lineTo(544, 103 + step * 4);
    context.stroke();
  }

  context.fillStyle = "#668c8a";
  context.fillRect(421, 49, 158, 34);
  context.strokeStyle = "#f0e4c8";
  context.lineWidth = 2;
  context.strokeRect(426, 53, 148, 26);
  context.beginPath();
  context.arc(500, 66, 8, 0, Math.PI * 2);
  context.fillStyle = "#d9e3cb";
  context.fill();
  context.beginPath();
  context.arc(500, 66, 3, 0, Math.PI * 2);
  context.fillStyle = "#f4f0d6";
  context.fill();
  context.fillStyle = "#d9caa8";
  context.fillRect(88, 54, 220, 30);
  context.fillRect(692, 54, 220, 30);
  context.fillStyle = "#91a27d";
  context.fillRect(96, 59, 204, 20);
  context.fillRect(700, 59, 204, 20);
  context.fillStyle = "#dfd4b8";
  context.fillRect(313, 62, 96, 12);
  context.fillRect(591, 62, 96, 12);

  drawParterre(91, 132, 348, 68);
  drawParterre(561, 132, 348, 68);
  drawParterre(91, 253, 348, 68);
  drawParterre(561, 253, 348, 68);

  context.fillStyle = "#d3c5a6";
  context.fillRect(460, 244, 80, 89);
  context.beginPath();
  context.arc(500, 226, 25, 0, Math.PI * 2);
  context.fillStyle = "#c2b28f";
  context.fill();
  context.beginPath();
  context.arc(500, 226, 20, 0, Math.PI * 2);
  context.fillStyle = "#668c8a";
  context.fill();
  context.beginPath();
  context.arc(500, 226, 6, 0, Math.PI * 2);
  context.fillStyle = "#e4dcbf";
  context.fill();
  context.beginPath();
  context.arc(500, 226, 2.5, 0, Math.PI * 2);
  context.fillStyle = "#f8f0d9";
  context.fill();

  context.fillStyle = "#d7c8a8";
  context.fillRect(464, 346, 72, 6);
  context.fillRect(454, 353, 92, 6);
  context.fillRect(444, 360, 112, 6);

  for (let index = 0; index < 8; index += 1) {
    drawTree(73 + index * 122, 113, 9);
    drawTree(73 + index * 122, 343, 9);
  }
  drawTree(62, 226, 10);
  drawTree(938, 226, 10);

  context.restore();

  context.save();
  context.fillStyle = "#536b53";
  context.font = "600 9px 'DM Mono', monospace";
  context.textAlign = "center";
  context.fillText("UPPER TERRACE", canvasWidth * 0.2, canvasHeight * 0.17);
  context.fillText("REFLECTING POOL", canvasWidth * 0.5, canvasHeight * 0.13);
  context.fillText("FORMAL PARTERRES", canvasWidth * 0.5, canvasHeight * 0.39);
  context.fillText("CENTRAL FOUNTAIN", canvasWidth * 0.5, canvasHeight * 0.63);
  context.restore();
}

function render() {
  context.clearRect(0, 0, canvasWidth, canvasHeight);
  drawImperialGarden();

  if (points.length > 0) {
    context.beginPath();
    context.moveTo(points[0].x, points[0].y);
    for (let index = 1; index < points.length; index += 1) {
      context.lineTo(points[index].x, points[index].y);
    }

    if (isClosed) {
      context.closePath();
      context.fillStyle = "rgba(63, 125, 83, 0.12)";
      context.fill();
    }

    context.strokeStyle = "#39734d";
    context.lineWidth = 2;
    context.lineJoin = "round";
    context.stroke();

    for (const point of points) {
      context.beginPath();
      context.arc(point.x, point.y, 4, 0, Math.PI * 2);
      context.fillStyle = "#fbfcf9";
      context.fill();
      context.strokeStyle = "#245b42";
      context.lineWidth = 2;
      context.stroke();
    }
  }

  pointCount.textContent = String(points.length);
  areaValue.value = isClosed ? polygonArea(points).toFixed(2) : "—";
  canvasHint.textContent = isClosed
    ? "Shape closed"
    : points.length > 0
      ? "Add points, then close the shape"
      : "Click to trace a garden area";
  undoButton.disabled = points.length === 0 || isClosed;
  resetButton.disabled = points.length === 0;
  closeButton.disabled = points.length < 3 || isClosed;
}

canvas.addEventListener("click", (event) => {
  if (isClosed) {
    return;
  }

  const bounds = canvas.getBoundingClientRect();
  points.push({
    x: event.clientX - bounds.left,
    y: event.clientY - bounds.top,
  });
  render();
});

undoButton.addEventListener("click", () => {
  if (points.length > 0 && !isClosed) {
    points.pop();
    render();
  }
});

resetButton.addEventListener("click", () => {
  points.length = 0;
  isClosed = false;
  render();
});

closeButton.addEventListener("click", () => {
  if (points.length >= 3) {
    isClosed = true;
    render();
  }
});

const resizeObserver = new ResizeObserver(resizeCanvas);
resizeObserver.observe(canvas);
