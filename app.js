(() => {
  const canvas = document.getElementById('planimeter-canvas');
  const ctx = canvas.getContext('2d');

  const btnTrace = document.getElementById('btn-mode-trace');
  const btnPoly = document.getElementById('btn-mode-poly');
  const btnClose = document.getElementById('btn-close');
  const btnClaim = document.getElementById('btn-claim');
  const btnClear = document.getElementById('btn-clear');
  const btnGridToggle = document.getElementById('btn-grid-toggle');
  const btnSnapToggle = document.getElementById('btn-snap-toggle');
  const gridSizeSelect = document.getElementById('grid-size-select');
  const envSelect = document.getElementById('env-select');
  const presetSelect = document.getElementById('preset-select');
  const hintText = document.getElementById('hint-text');

  const territoryListEl = document.getElementById('territory-list');
  const totalAreaEl = document.getElementById('total-area');

  const readoutArea = document.getElementById('readout-area');
  const readoutPerimeter = document.getElementById('readout-perimeter');
  const readoutPoints = document.getElementById('readout-points');

  // Scale: 40 px = 1 cm (major grid cell)
  const PX_PER_CM = 40;
  const TERRITORY_PALETTE = [
    { stroke: '#6ee7bf', fill: 'rgba(56, 193, 150, 0.24)' },
    { stroke: '#f0c987', fill: 'rgba(240, 201, 135, 0.22)' },
    { stroke: '#e5989b', fill: 'rgba(229, 152, 155, 0.24)' },
    { stroke: '#7bdff2', fill: 'rgba(123, 223, 242, 0.22)' },
    { stroke: '#c7b8ea', fill: 'rgba(199, 184, 234, 0.24)' },
  ];

  const state = {
    mode: 'trace', // 'trace' | 'poly'
    environment: 'garden', // 'garden' | 'grid'
    showGrid: true,
    snapToGrid: false,
    gridSize: 40,
    points: [],
    closed: false,
    isDrawing: false,
    territories: [],
    selectedTerritoryId: null,
    nextTerritoryId: 1,
    width: 0,
    height: 0,
    pointer: { x: 0, y: 0 },
    pole: { x: 0, y: 0 },
    time: 0,
  };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    state.width = rect.width;
    state.height = rect.height;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Anchor polar planimeter pole near the lower-left of the drafting area
    state.pole = {
      x: Math.max(80, rect.width * 0.16),
      y: Math.max(120, rect.height * 0.72),
    };
    if (state.pointer.x === 0 && state.pointer.y === 0) {
      state.pointer = { x: rect.width * 0.5, y: rect.height * 0.45 };
    }
    render();
  }

  function setMode(mode) {
    state.mode = mode;
    btnTrace.classList.toggle('active', mode === 'trace');
    btnPoly.classList.toggle('active', mode === 'poly');
    hintText.textContent =
      mode === 'trace'
        ? 'Drag to trace a closed shape, or switch to Polygon to click vertices.'
        : 'Click to place vertices. Click "Close Shape" or double-click to finish.';
  }

  function computeMetrics(points, closed) {
    if (points.length < 2) {
      return { areaPx: 0, perimeterPx: 0 };
    }

    let perimeterPx = 0;
    const count = closed ? points.length : points.length - 1;
    for (let i = 0; i < count; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      perimeterPx += Math.hypot(b.x - a.x, b.y - a.y);
    }

    let signedArea = 0;
    if (points.length >= 3) {
      for (let i = 0; i < points.length; i++) {
        const a = points[i];
        const b = points[(i + 1) % points.length];
        signedArea += a.x * b.y - b.x * a.y;
      }
      signedArea = Math.abs(signedArea) * 0.5;
    }

    return { areaPx: signedArea, perimeterPx };
  }

  function updateReadouts() {
    const { areaPx, perimeterPx } = computeMetrics(state.points, state.closed);
    const areaCm2 = areaPx / (PX_PER_CM * PX_PER_CM);
    const perimeterCm = perimeterPx / PX_PER_CM;

    readoutArea.textContent = `${areaCm2.toFixed(2)} cm²`;
    readoutPerimeter.textContent = `${perimeterCm.toFixed(2)} cm`;
    readoutPoints.textContent = String(state.points.length);
  }

  function drawGrid() {
    if (!state.showGrid) return;
    const { width, height, gridSize } = state;
    ctx.save();

    // Minor grid (half spacing)
    const minor = gridSize / 2;
    ctx.beginPath();
    ctx.strokeStyle =
      state.environment === 'garden'
        ? 'rgba(212, 182, 121, 0.08)'
        : 'rgba(56, 193, 150, 0.06)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += minor) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = 0; y <= height; y += minor) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    // Major grid
    ctx.beginPath();
    ctx.strokeStyle =
      state.environment === 'garden'
        ? 'rgba(212, 182, 121, 0.18)'
        : 'rgba(56, 193, 150, 0.15)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += gridSize) {
      ctx.moveTo(x + 0.5, 0);
      ctx.lineTo(x + 0.5, height);
    }
    for (let y = 0; y <= height; y += gridSize) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(width, y + 0.5);
    }
    ctx.stroke();

    ctx.restore();
  }

  function getCentroid(points) {
    let sx = 0;
    let sy = 0;
    for (const p of points) {
      sx += p.x;
      sy += p.y;
    }
    const n = points.length || 1;
    return { x: sx / n, y: sy / n };
  }

  function drawTerritories() {
    for (const t of state.territories) {
      if (!t.visible || t.points.length < 3) continue;
      const isSelected = t.id === state.selectedTerritoryId;

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(t.points[0].x, t.points[0].y);
      for (let i = 1; i < t.points.length; i++) {
        ctx.lineTo(t.points[i].x, t.points[i].y);
      }
      ctx.closePath();
      ctx.fillStyle = t.color.fill;
      ctx.fill();
      ctx.strokeStyle = t.color.stroke;
      ctx.lineWidth = isSelected ? 3 : 1.75;
      ctx.stroke();

      const c = getCentroid(t.points);
      ctx.font = '600 12px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(12, 21, 18, 0.72)';
      ctx.fillRect(c.x - 48, c.y - 17, 96, 34);
      ctx.fillStyle = '#f0eee6';
      ctx.fillText(t.name, c.x, c.y - 6);
      ctx.font = '500 10.5px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
      ctx.fillStyle = t.color.stroke;
      ctx.fillText(`${t.areaCm2.toFixed(2)} cm²`, c.x, c.y + 8);
      ctx.restore();
    }
  }

  function renderTerritoryPanel() {
    const total = state.territories.reduce((sum, t) => sum + t.areaCm2, 0);
    totalAreaEl.textContent = `${total.toFixed(2)} cm²`;

    if (state.territories.length === 0) {
      territoryListEl.innerHTML =
        '<li class="territory-empty">Close a shape and click "Claim Territory".</li>';
      return;
    }

    territoryListEl.innerHTML = '';
    for (const t of state.territories) {
      const li = document.createElement('li');
      li.className = `territory-item${t.id === state.selectedTerritoryId ? ' selected' : ''}`;
      li.addEventListener('click', () => {
        state.selectedTerritoryId = t.id;
        renderTerritoryPanel();
        render();
      });

      const swatch = document.createElement('span');
      swatch.className = 'territory-swatch';
      swatch.style.background = t.color.stroke;

      const meta = document.createElement('div');
      meta.className = 'territory-meta';
      const name = document.createElement('span');
      name.className = 'territory-name';
      name.textContent = t.name;
      const area = document.createElement('span');
      area.className = 'territory-area';
      area.textContent = `${t.areaCm2.toFixed(2)} cm²`;
      meta.append(name, area);

      const actions = document.createElement('div');
      actions.className = 'territory-actions';
      const visBtn = document.createElement('button');
      visBtn.className = 'icon-btn';
      visBtn.textContent = t.visible ? 'Hide' : 'Show';
      visBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        t.visible = !t.visible;
        renderTerritoryPanel();
        render();
      });
      const delBtn = document.createElement('button');
      delBtn.className = 'icon-btn';
      delBtn.textContent = '×';
      delBtn.title = 'Delete territory';
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        state.territories = state.territories.filter((item) => item.id !== t.id);
        if (state.selectedTerritoryId === t.id) state.selectedTerritoryId = null;
        renderTerritoryPanel();
        render();
      });
      actions.append(visBtn, delBtn);

      li.append(swatch, meta, actions);
      territoryListEl.append(li);
    }
  }

  function drawShape() {
    const { points, closed } = state;
    if (points.length === 0) return;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x, points[i].y);
    }
    if (closed && points.length >= 3) {
      ctx.closePath();
      ctx.fillStyle = 'rgba(56, 193, 150, 0.18)';
      ctx.fill();
    }

    ctx.strokeStyle = '#6ee7bf';
    ctx.lineWidth = 2.25;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Draw vertices in polygon mode or when small point count
    if (state.mode === 'poly' || points.length <= 16) {
      for (const p of points) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
        ctx.fillStyle = '#e6f4ef';
        ctx.fill();
        ctx.strokeStyle = '#0c1513';
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function solveElbow(pole, target, l1, l2) {
    const dx = target.x - pole.x;
    const dy = target.y - pole.y;
    const maxReach = l1 + l2 - 0.5;
    const minReach = Math.abs(l1 - l2) + 0.5;
    const d = Math.max(minReach, Math.min(maxReach, Math.hypot(dx, dy)));
    const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
    const ux = dx / (Math.hypot(dx, dy) || 1);
    const uy = dy / (Math.hypot(dx, dy) || 1);
    const midX = pole.x + a * ux;
    const midY = pole.y + a * uy;
    return {
      x: midX - h * uy,
      y: midY + h * ux,
    };
  }

  function drawPlanimeterArm() {
    const { pole, pointer, width, height } = state;
    const armLength = Math.max(220, Math.hypot(width, height) * 0.42);
    const elbow = solveElbow(pole, pointer, armLength * 0.52, armLength * 0.52);

    ctx.save();
    // Pole arm
    ctx.beginPath();
    ctx.moveTo(pole.x, pole.y);
    ctx.lineTo(elbow.x, elbow.y);
    ctx.strokeStyle = 'rgba(240, 201, 135, 0.72)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Tracer arm
    ctx.beginPath();
    ctx.moveTo(elbow.x, elbow.y);
    ctx.lineTo(pointer.x, pointer.y);
    ctx.strokeStyle = 'rgba(110, 231, 191, 0.85)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Fixed pole anchor
    ctx.beginPath();
    ctx.arc(pole.x, pole.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#f0c987';
    ctx.fill();
    ctx.strokeStyle = '#0c1513';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Elbow pivot joint + integrating wheel indicator
    ctx.beginPath();
    ctx.arc(elbow.x, elbow.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#e6f4ef';
    ctx.fill();
    ctx.strokeStyle = '#38c196';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Tracer reticle
    ctx.beginPath();
    ctx.arc(pointer.x, pointer.y, 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#6ee7bf';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(pointer.x, pointer.y, 2, 0, Math.PI * 2);
    ctx.fillStyle = '#6ee7bf';
    ctx.fill();

    ctx.restore();
  }

  function drawImperialGarden() {
    const { width, height, time } = state;
    const cx = width * 0.5;
    const cy = height * 0.5;
    const outerW = Math.min(width * 0.88, 980);
    const outerH = Math.min(height * 0.84, 640);
    const ox = cx - outerW / 2;
    const oy = cy - outerH / 2;

    ctx.save();

    // Base warm mossy earth / outer grounds
    const bgGrad = ctx.createRadialGradient(cx, cy, outerH * 0.1, cx, cy, Math.max(width, height) * 0.72);
    bgGrad.addColorStop(0, '#1e332b');
    bgGrad.addColorStop(0.65, '#14241f');
    bgGrad.addColorStop(1, '#0c1512');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Outer stepped terrace shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(ox - 10, oy + 12, outerW + 28, outerH + 14);

    // Lower limestone terrace slab
    ctx.fillStyle = '#2d3a34';
    ctx.strokeStyle = 'rgba(212, 182, 121, 0.42)';
    ctx.lineWidth = 3;
    ctx.fillRect(ox, oy, outerW, outerH);
    ctx.strokeRect(ox, oy, outerW, outerH);

    // Inner stone terrace deck
    const pad = 26;
    ctx.fillStyle = '#23322c';
    ctx.strokeStyle = 'rgba(212, 182, 121, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(ox + pad, oy + pad, outerW - pad * 2, outerH - pad * 2);
    ctx.strokeRect(ox + pad, oy + pad, outerW - pad * 2, outerH - pad * 2);

    // Symmetrical raked gravel walkways (cross axes)
    const pathW = 46;
    ctx.fillStyle = 'rgba(182, 175, 152, 0.14)';
    ctx.fillRect(ox + pad, cy - pathW / 2, outerW - pad * 2, pathW);
    ctx.fillRect(cx - pathW / 2, oy + pad, pathW, outerH - pad * 2);

    // Fine stone paving overlay lines
    ctx.strokeStyle = 'rgba(212, 182, 121, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ox + pad; x <= ox + outerW - pad; x += PX_PER_CM) {
      ctx.moveTo(x + 0.5, oy + pad);
      ctx.lineTo(x + 0.5, oy + outerH - pad);
    }
    for (let y = oy + pad; y <= oy + outerH - pad; y += PX_PER_CM) {
      ctx.moveTo(ox + pad, y + 0.5);
      ctx.lineTo(ox + outerW - pad, y + 0.5);
    }
    ctx.stroke();

    // Flanking lotus & koi ponds (left & right)
    const pondW = outerW * 0.24;
    const pondH = outerH * 0.3;
    const ponds = [
      { x: ox + pad + 32, y: oy + pad + 28 },
      { x: ox + outerW - pad - 32 - pondW, y: oy + outerH - pad - 28 - pondH },
    ];
    for (const p of ponds) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, pondW, pondH, 16);
      const waterGrad = ctx.createLinearGradient(p.x, p.y, p.x + pondW, p.y + pondH);
      waterGrad.addColorStop(0, '#123e42');
      waterGrad.addColorStop(0.5, '#195452');
      waterGrad.addColorStop(1, '#0e3034');
      ctx.fillStyle = waterGrad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 182, 121, 0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Animated subtle water ripples
      const rx = p.x + pondW * 0.5;
      const ry = p.y + pondH * 0.5;
      for (let i = 0; i < 2; i++) {
        const phase = (time * 0.45 + i * 0.5) % 1;
        const r = 10 + phase * Math.min(pondW, pondH) * 0.38;
        ctx.beginPath();
        ctx.arc(rx, ry, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(126, 232, 197, ${(1 - phase) * 0.22})`;
        ctx.lineWidth = 1.25;
        ctx.stroke();
      }

      // Lily pads
      const pads = [
        { dx: 0.28, dy: 0.35, r: 9 },
        { dx: 0.72, dy: 0.65, r: 11 },
        { dx: 0.62, dy: 0.28, r: 7 },
      ];
      for (const lp of pads) {
        ctx.beginPath();
        ctx.arc(p.x + pondW * lp.dx, p.y + pondH * lp.dy, lp.r, 0.3, Math.PI * 2 - 0.3);
        ctx.lineTo(p.x + pondW * lp.dx, p.y + pondH * lp.dy);
        ctx.closePath();
        ctx.fillStyle = 'rgba(64, 145, 108, 0.78)';
        ctx.fill();
      }
      ctx.restore();
    }

    // Symmetrical imperial boxwood garden beds (other two corners)
    const beds = [
      { x: ox + outerW - pad - 32 - pondW, y: oy + pad + 28 },
      { x: ox + pad + 32, y: oy + outerH - pad - 28 - pondH },
    ];
    for (const b of beds) {
      ctx.save();
      ctx.fillStyle = '#1b4332';
      ctx.strokeStyle = 'rgba(212, 182, 121, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(b.x, b.y, pondW, pondH, 10);
      ctx.fill();
      ctx.stroke();

      // Inner trimmed hedge border
      ctx.strokeStyle = 'rgba(110, 231, 191, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(b.x + 12, b.y + 12, pondW - 24, pondH - 24, 6);
      ctx.stroke();

      // Blossom canopy clusters
      const trees = [
        { dx: 0.32, dy: 0.42, r: 18, c: '#d8a7b1' },
        { dx: 0.68, dy: 0.56, r: 22, c: '#e5989b' },
      ];
      for (const t of trees) {
        ctx.beginPath();
        ctx.arc(b.x + pondW * t.dx + 3, b.y + pondH * t.dy + 4, t.r, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(b.x + pondW * t.dx, b.y + pondH * t.dy, t.r, 0, Math.PI * 2);
        ctx.fillStyle = t.c;
        ctx.globalAlpha = 0.72;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    }

    // Central octagonal Jade Courtyard pavilion base
    const octR = Math.min(outerW, outerH) * 0.23;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const px = cx + Math.cos(a) * octR;
      const py = cy + Math.sin(a) * octR;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#2b473e';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 182, 121, 0.65)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Inner jade compass medallion
    ctx.beginPath();
    ctx.arc(cx, cy, octR * 0.64, 0, Math.PI * 2);
    ctx.fillStyle = '#1f3d34';
    ctx.fill();
    ctx.strokeStyle = 'rgba(126, 232, 197, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * octR * 0.64, cy + Math.sin(a) * octR * 0.64);
    }
    ctx.strokeStyle = 'rgba(212, 182, 121, 0.22)';
    ctx.stroke();

    // Warm corner stone lanterns
    const lanterns = [
      { x: ox + 13, y: oy + 13 },
      { x: ox + outerW - 13, y: oy + 13 },
      { x: ox + 13, y: oy + outerH - 13 },
      { x: ox + outerW - 13, y: oy + outerH - 13 },
    ];
    for (const l of lanterns) {
      const glow = ctx.createRadialGradient(l.x, l.y, 1, l.x, l.y, 34);
      glow.addColorStop(0, 'rgba(255, 214, 130, 0.55)');
      glow.addColorStop(0.5, 'rgba(255, 196, 102, 0.16)');
      glow.addColorStop(1, 'rgba(255, 196, 102, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(l.x, l.y, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.arc(l.x, l.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffe29a';
      ctx.fill();
      ctx.strokeStyle = '#6c5a37';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.restore();
  }

  function render() {
    ctx.clearRect(0, 0, state.width, state.height);
    if (state.environment === 'garden') {
      drawImperialGarden();
    }
    drawGrid();
    drawTerritories();
    drawShape();
    drawPlanimeterArm();
    updateReadouts();
  }

  function getCanvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    let x = event.clientX - rect.left;
    let y = event.clientY - rect.top;
    if (state.snapToGrid) {
      const step = state.gridSize / 2;
      x = Math.round(x / step) * step;
      y = Math.round(y / step) * step;
    }
    return { x, y };
  }

  function loadPreset(name) {
    if (!name) return;
    const cx = state.width * 0.56;
    const cy = state.height * 0.48;
    const r = Math.min(state.width, state.height) * 0.22;

    if (name === 'square') {
      state.points = [
        { x: cx - r, y: cy - r },
        { x: cx + r, y: cy - r },
        { x: cx + r, y: cy + r },
        { x: cx - r, y: cy + r },
      ];
    } else if (name === 'triangle') {
      state.points = [
        { x: cx, y: cy - r * 1.15 },
        { x: cx + r * 1.15, y: cy + r * 0.85 },
        { x: cx - r * 1.15, y: cy + r * 0.85 },
      ];
    } else if (name === 'circle') {
      const steps = 64;
      state.points = Array.from({ length: steps }, (_, i) => {
        const angle = (i / steps) * Math.PI * 2;
        return {
          x: cx + Math.cos(angle) * r,
          y: cy + Math.sin(angle) * r,
        };
      });
    } else if (name === 'lshape') {
      state.points = [
        { x: cx - r, y: cy - r },
        { x: cx, y: cy - r },
        { x: cx, y: cy },
        { x: cx + r, y: cy },
        { x: cx + r, y: cy + r },
        { x: cx - r, y: cy + r },
      ];
    }

    state.closed = true;
    state.pointer = { ...state.points[0] };
    presetSelect.value = '';
    render();
  }

  canvas.addEventListener('pointerdown', (event) => {
    const pos = getCanvasPos(event);
    state.pointer = pos;

    if (state.mode === 'trace') {
      state.isDrawing = true;
      state.closed = false;
      state.points = [pos];
      canvas.setPointerCapture(event.pointerId);
    } else {
      if (state.closed) {
        state.points = [];
        state.closed = false;
      }
      state.points.push(pos);
    }
    render();
  });

  canvas.addEventListener('pointermove', (event) => {
    const pos = getCanvasPos(event);
    state.pointer = pos;

    if (state.mode === 'trace' && state.isDrawing) {
      const last = state.points[state.points.length - 1];
      if (!last || Math.hypot(pos.x - last.x, pos.y - last.y) >= 4) {
        state.points.push(pos);
      }
    }
    render();
  });

  canvas.addEventListener('pointerup', () => {
    if (state.mode === 'trace' && state.isDrawing) {
      state.isDrawing = false;
      if (state.points.length >= 3) {
        state.closed = true;
      }
      render();
    }
  });

  canvas.addEventListener('dblclick', () => {
    if (state.mode === 'poly' && state.points.length >= 3) {
      state.closed = true;
      render();
    }
  });

  btnTrace.addEventListener('click', () => setMode('trace'));
  btnPoly.addEventListener('click', () => setMode('poly'));
  btnClose.addEventListener('click', () => {
    if (state.points.length >= 3) {
      state.closed = true;
      render();
    }
  });
  btnClaim.addEventListener('click', () => {
    if (state.points.length < 3) return;
    const { areaPx, perimeterPx } = computeMetrics(state.points, true);
    const id = state.nextTerritoryId++;
    const color = TERRITORY_PALETTE[(id - 1) % TERRITORY_PALETTE.length];
    state.territories.push({
      id,
      name: `Territory ${id}`,
      points: state.points.map((p) => ({ ...p })),
      areaCm2: areaPx / (PX_PER_CM * PX_PER_CM),
      perimeterCm: perimeterPx / PX_PER_CM,
      color,
      visible: true,
    });
    state.selectedTerritoryId = id;
    state.points = [];
    state.closed = false;
    renderTerritoryPanel();
    render();
  });
  btnClear.addEventListener('click', () => {
    state.points = [];
    state.closed = false;
    state.isDrawing = false;
    render();
  });
  btnGridToggle.addEventListener('click', () => {
    state.showGrid = !state.showGrid;
    btnGridToggle.classList.toggle('active', state.showGrid);
    render();
  });
  btnSnapToggle.addEventListener('click', () => {
    state.snapToGrid = !state.snapToGrid;
    btnSnapToggle.classList.toggle('active', state.snapToGrid);
  });
  gridSizeSelect.addEventListener('change', (event) => {
    state.gridSize = Number(event.target.value);
    render();
  });
  envSelect.addEventListener('change', (event) => {
    state.environment = event.target.value;
    render();
  });
  presetSelect.addEventListener('change', (event) => {
    loadPreset(event.target.value);
  });

  function animate(now) {
    state.time = now * 0.001;
    if (state.environment === 'garden') {
      render();
    }
    requestAnimationFrame(animate);
  }

  window.addEventListener('resize', resize);
  setMode('trace');
  resize();
  requestAnimationFrame(animate);
})();
