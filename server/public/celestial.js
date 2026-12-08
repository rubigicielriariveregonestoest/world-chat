/*
 * Celestial Universe Engine & HiDPI Viewport Sizing
 * Drives the deterministic isometric hexagonal constellation lattice, harmonic
 * wave twinkling, discrete geometric meteor lanes, and perceptual OKLCH / sRGB
 * fallback color rendering. Caps devicePixelRatio at 2x and halts at 0 FPS
 * when idle or hidden.
 */
(() => {
  const canvas = document.getElementById('celestial-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // --- Perceptual OKLCH Canvas Color Engine with sRGB Fallback ---
  const SUPPORTS_OKLCH = typeof CSS !== 'undefined'
    && typeof CSS.supports === 'function'
    && CSS.supports('color', 'oklch(0.5 0.1 200)');

  function linearToSrgb255(c) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(c) ? c : 0));
    const srgb = clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(srgb * 255)));
  }

  function oklchToRgb(L, C, H) {
    const clampedL = Math.max(0, Math.min(1, Number.isFinite(Number(L)) ? Number(L) : 0));
    const rawC = Math.max(0, Number.isFinite(Number(C)) ? Number(C) : 0);
    const clampedC = rawC < 1e-4 ? 0 : rawC;
    const normH = clampedC === 0
      ? 0
      : (((Number.isFinite(Number(H)) ? Number(H) : 0) % 360) + 360) % 360;
    const rad = (normH * Math.PI) / 180;
    const a = clampedC * Math.cos(rad);
    const b = clampedC * Math.sin(rad);

    const l_ = clampedL + 0.3963377774 * a + 0.2158037573 * b;
    const m_ = clampedL - 0.1055613458 * a - 0.0638541728 * b;
    const s_ = clampedL - 0.0894841775 * a - 1.2914855480 * b;

    const l = l_ * l_ * l_;
    const m = m_ * m_ * m_;
    const s = s_ * s_ * s_;

    const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
    const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
    const lb = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

    return {
      r: linearToSrgb255(lr),
      g: linearToSrgb255(lg),
      b: linearToSrgb255(lb)
    };
  }

  function formatCanvasColor(L, C, H, alpha) {
    const clampedL = Math.max(0, Math.min(1, Number.isFinite(Number(L)) ? Number(L) : 0));
    const rawC = Math.max(0, Number.isFinite(Number(C)) ? Number(C) : 0);
    const isAchromatic = rawC < 1e-4;
    const clampedC = isAchromatic ? 0 : rawC;
    const normH = isAchromatic
      ? 0
      : (((Number.isFinite(Number(H)) ? Number(H) : 0) % 360) + 360) % 360;

    const hasAlpha = alpha !== undefined && alpha !== null && Number.isFinite(Number(alpha));
    const clampedA = hasAlpha ? Math.max(0, Math.min(1, Number(alpha))) : 1;

    if (!SUPPORTS_OKLCH) {
      const { r, g, b } = oklchToRgb(clampedL, clampedC, normH);
      if (hasAlpha && clampedA < 1) {
        return `rgba(${r}, ${g}, ${b}, ${+(clampedA.toFixed(3))})`;
      }
      return `rgb(${r}, ${g}, ${b})`;
    }

    const lPct = +(clampedL * 100).toFixed(2);
    const cVal = +(clampedC.toFixed(4));
    const hVal = +(normH.toFixed(2));

    if (hasAlpha && clampedA < 1) {
      return `oklch(${lPct}% ${cVal} ${hVal} / ${+(clampedA.toFixed(3))})`;
    }
    return `oklch(${lPct}% ${cVal} ${hVal})`;
  }

  // --- Viewport Sizing ---
  let width = 0;
  let height = 0;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    } else {
      ctx.scale(dpr, dpr);
    }
    initStars();
  }

  // --- Dynamic Theme Tracking & Calibrated OKLCH Palettes ---
  let currentTheme = document.documentElement.getAttribute('data-theme') || 'neomorphism-dark';

  function isLightTheme() {
    return currentTheme === 'neomorphism-light' || currentTheme === 'neomorphism' || currentTheme === 'light';
  }

  // Palette definitions calibrated for Midnight Obsidian Dark & Crisp Alabaster Light
  function getStarPalette() {
    if (isLightTheme()) {
      return [
        formatCanvasColor(0.34, 0.085, 255), // Deep Harbor Navy
        formatCanvasColor(0.46, 0.175, 260), // Trust Sapphire
        formatCanvasColor(0.48, 0.105, 184), // Balanced Sage Teal
        formatCanvasColor(0.42, 0.045, 257), // Calm Slate
        formatCanvasColor(0.36, 0.050, 260)  // Structured Charcoal Slate
      ];
    }
    return [
      formatCanvasColor(0.95, 0.012, 248), // Soft Mist Starlight
      formatCanvasColor(0.89, 0.055, 232), // Serene Ice Blue
      formatCanvasColor(0.82, 0.115, 226), // Aurora Cerulean
      formatCanvasColor(0.87, 0.095, 182), // Calm Seafoam
      formatCanvasColor(0.84, 0.075, 266)  // Moonlit Indigo
    ];
  }

  function getConstellationEdgeColor() {
    return isLightTheme()
      ? formatCanvasColor(0.38, 0.085, 256)
      : formatCanvasColor(0.76, 0.105, 232);
  }

  function getRandomStarColor(seedIndex = 0) {
    const palette = getStarPalette();
    const idx = Math.abs(Number(seedIndex) || 0) % palette.length;
    return palette[idx];
  }

  let edgeStrokeColor = getConstellationEdgeColor();

  window.setCelestialTheme = function(theme) {
    currentTheme = theme;
    edgeStrokeColor = getConstellationEdgeColor();
    const palette = getStarPalette();
    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      s.color = palette[s.paletteSlot % palette.length];
    }
  };

  // --- Deterministic Staggered Hexagonal / Triangular Lattice Grid ---
  const stars = [];
  const edges = [];
  const MAX_EDGE_ALPHA = 0.09;

  function initStars() {
    stars.length = 0;
    edges.length = 0;

    const spacing = width <= 640 ? 64 : 84;
    const rowHeight = spacing * Math.sqrt(3) / 2;
    const cx = width / 2;
    const cy = height / 2;

    const minRow = Math.floor((-cy - rowHeight) / rowHeight);
    const maxRow = Math.ceil((height - cy + rowHeight) / rowHeight);
    const minCol = Math.floor((-cx - spacing) / spacing);
    const maxCol = Math.ceil((width - cx + spacing) / spacing);

    const numCols = maxCol - minCol + 1;
    const numRows = maxRow - minRow + 1;
    const gridIndex = new Int32Array(numRows * numCols);
    gridIndex.fill(-1);

    const palette = getStarPalette();
    edgeStrokeColor = getConstellationEdgeColor();

    for (let row = minRow; row <= maxRow; row++) {
      const isOddRow = Math.abs(row) % 2 === 1;
      const rowOffset = isOddRow ? 0.5 * spacing : 0;
      const y = cy + row * rowHeight;

      for (let col = minCol; col <= maxCol; col++) {
        const x = cx + col * spacing + rowOffset;
        if (x < -spacing || x > width + spacing || y < -rowHeight || y > height + rowHeight) {
          continue;
        }

        const index = stars.length;
        const distFromCenter = Math.hypot(x - cx, y - cy);
        const latticeHash = Math.abs((col * 73856093) ^ (row * 19349663));
        const isAnchorNode = ((Math.abs(col) + Math.abs(row)) % 3 === 0) && (latticeHash % 4 === 0);
        const paletteSlot = latticeHash % palette.length;

        // Harmonic spatial wave phase across radial distance and diagonal lattice axes
        const twinklePhase = distFromCenter * 0.015 + (col * 0.42 + row * 0.72);
        const twinkleSpeed = 0.015;

        stars.push({
          x,
          y,
          col,
          row,
          index,
          paletteSlot,
          radius: isAnchorNode ? 1.45 : (0.85 + (latticeHash % 3) * 0.16),
          alpha: isAnchorNode ? 0.78 : (0.42 + (latticeHash % 4) * 0.08),
          twinkleSpeed,
          twinklePhase,
          color: palette[paletteSlot]
        });

        gridIndex[(row - minRow) * numCols + (col - minCol)] = index;
      }
    }

    // Build 60deg and 120deg hex constellation edges in O(N) via direct grid index lookup
    for (let i = 0; i < stars.length; i++) {
      const node = stars[i];
      const nextRow = node.row + 1;
      if (nextRow > maxRow) continue;

      const isOddRow = Math.abs(node.row) % 2 === 1;
      const col60 = node.col + (isOddRow ? 1 : 0);
      const col120 = node.col + (isOddRow ? 0 : -1);
      const nextRowBase = (nextRow - minRow) * numCols;

      if (col60 >= minCol && col60 <= maxCol) {
        const neighbor60 = gridIndex[nextRowBase + (col60 - minCol)];
        if (neighbor60 !== -1) {
          edges.push({ a: i, b: neighbor60, axis: 60 });
        }
      }

      if (col120 >= minCol && col120 <= maxCol) {
        const neighbor120 = gridIndex[nextRowBase + (col120 - minCol)];
        if (neighbor120 !== -1) {
          edges.push({ a: i, b: neighbor120, axis: 120 });
        }
      }
    }
  }

  // --- Discrete Isometric / Geometric Meteor Lanes ---
  const GEOMETRIC_LANES = [Math.PI / 6, Math.PI / 4, Math.PI / 3];

  function snapToGeometricLane(angle) {
    if (!Number.isFinite(angle)) {
      return GEOMETRIC_LANES[Math.floor(Math.random() * GEOMETRIC_LANES.length)];
    }
    let best = GEOMETRIC_LANES[0];
    let bestDiff = Math.abs(angle - best);
    for (let i = 1; i < GEOMETRIC_LANES.length; i++) {
      const diff = Math.abs(angle - GEOMETRIC_LANES[i]);
      if (diff < bestDiff) {
        best = GEOMETRIC_LANES[i];
        bestDiff = diff;
      }
    }
    return best;
  }

  function getMeteorPalette(isShower) {
    if (isLightTheme()) {
      if (isShower) {
        const lightShowerPalettes = [
          {
            head: formatCanvasColor(0.20, 0.040, 264),
            mid: formatCanvasColor(0.44, 0.048, 257, 0.90),
            tail: formatCanvasColor(0.20, 0.040, 264, 0)
          },
          {
            head: formatCanvasColor(0.26, 0.035, 260),
            mid: formatCanvasColor(0.52, 0.028, 65, 0.88),
            tail: formatCanvasColor(0.36, 0.020, 60, 0)
          },
          {
            head: formatCanvasColor(0.20, 0.040, 264),
            mid: formatCanvasColor(0.46, 0.185, 274, 0.86),
            tail: formatCanvasColor(0.26, 0.110, 276, 0)
          }
        ];
        return lightShowerPalettes[Math.floor(Math.random() * lightShowerPalettes.length)];
      }
      return {
        head: formatCanvasColor(0.20, 0.040, 264),
        mid: formatCanvasColor(0.44, 0.048, 257, 0.85),
        tail: formatCanvasColor(0.20, 0.040, 264, 0)
      };
    }

    if (isShower) {
      const darkShowerPalettes = [
        {
          head: formatCanvasColor(0.99, 0.005, 248),
          mid: formatCanvasColor(0.77, 0.145, 230, 0.90),
          tail: formatCanvasColor(0.71, 0.160, 294, 0)
        },
        {
          head: formatCanvasColor(0.99, 0.010, 95),
          mid: formatCanvasColor(0.87, 0.150, 90, 0.90),
          tail: formatCanvasColor(0.70, 0.180, 46, 0)
        },
        {
          head: formatCanvasColor(0.99, 0.005, 250),
          mid: formatCanvasColor(0.80, 0.110, 252, 0.90),
          tail: formatCanvasColor(0.62, 0.190, 260, 0)
        }
      ];
      return darkShowerPalettes[Math.floor(Math.random() * darkShowerPalettes.length)];
    }

    return {
      head: formatCanvasColor(0.99, 0.005, 248),
      mid: formatCanvasColor(0.88, 0.085, 228, 0.86),
      tail: formatCanvasColor(0.76, 0.150, 232, 0)
    };
  }

  // --- Active Meteors Collection ---
  const meteors = [];

  class Meteor {
    constructor(options = {}) {
      this.isShower = options.isShower || false;
      this.angle = snapToGeometricLane(options.angle);
      this.speed = options.speed || (this.isShower ? Math.random() * 6 + 14 : Math.random() * 4 + 12);
      this.length = options.length || (this.isShower ? Math.random() * 80 + 130 : Math.random() * 70 + 100);

      if (Math.random() > 0.4) {
        this.x = options.x !== undefined ? options.x : Math.random() * (width + 200) - 100;
        this.y = options.y !== undefined ? options.y : -20;
      } else {
        this.x = options.x !== undefined ? options.x : -20;
        this.y = options.y !== undefined ? options.y : Math.random() * (height * 0.5);
      }

      this.vx = Math.cos(this.angle) * this.speed;
      this.vy = Math.sin(this.angle) * this.speed;

      this.life = 0;
      this.maxLife = options.maxLife || (Math.random() * 40 + 60);
      this.width = options.width || (this.isShower ? Math.random() * 1.5 + 1.8 : Math.random() * 0.8 + 1.2);
      this.palette = getMeteorPalette(this.isShower);
    }

    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.life++;
    }

    draw(drawCtx) {
      const progress = this.life / this.maxLife;
      let alpha = 1;

      if (progress < 0.15) {
        alpha = progress / 0.15;
      } else if (progress > 0.6) {
        alpha = (1 - progress) / 0.4;
      }

      if (alpha <= 0) return;

      const tailX = this.x - Math.cos(this.angle) * this.length;
      const tailY = this.y - Math.sin(this.angle) * this.length;

      const gradient = drawCtx.createLinearGradient(this.x, this.y, tailX, tailY);
      gradient.addColorStop(0, this.palette.head);
      gradient.addColorStop(0.2, this.palette.mid);
      gradient.addColorStop(1, this.palette.tail);

      drawCtx.save();
      drawCtx.globalAlpha = Math.max(0, Math.min(1, alpha));
      drawCtx.strokeStyle = gradient;
      drawCtx.lineWidth = this.width;
      drawCtx.lineCap = 'round';

      drawCtx.beginPath();
      drawCtx.moveTo(this.x, this.y);
      drawCtx.lineTo(tailX, tailY);
      drawCtx.stroke();

      drawCtx.beginPath();
      drawCtx.arc(this.x, this.y, this.width * 1.6, 0, Math.PI * 2);
      drawCtx.fillStyle = this.palette.head;
      drawCtx.shadowColor = this.palette.mid;
      drawCtx.shadowBlur = this.isShower ? 20 : 14;
      drawCtx.fill();

      drawCtx.restore();
    }

    isDead() {
      return this.life >= this.maxLife || (this.x > width + 300) || (this.y > height + 300);
    }
  }

  // --- Spawner Engine ---
  function spawnShootingStar() {
    const isSlow = Math.random() < 0.40;
    meteors.push(new Meteor({
      isShower: false,
      angle: snapToGeometricLane(),
      speed: isSlow ? (Math.random() * 2.5 + 4.5) : (Math.random() * 6 + 18),
      length: isSlow ? (Math.random() * 40 + 120) : (Math.random() * 60 + 180),
      maxLife: isSlow ? (Math.random() * 40 + 120) : (Math.random() * 25 + 55),
      width: isSlow ? 1.5 : 2.2
    }));
  }

  function spawnMeteorShower() {
    const duration = 4000;
    const startTime = Date.now();
    const laneAngle = snapToGeometricLane();
    const originX = Math.random() * (width * 0.8) - 100;
    const originY = -30;

    meteors.push(new Meteor({
      isShower: true,
      angle: laneAngle,
      x: originX + (Math.random() * 200 - 60),
      y: originY + (Math.random() * 40 - 20),
      speed: Math.random() * 6 + 15,
      length: Math.random() * 80 + 160,
      width: Math.random() * 1.5 + 2.0
    }));

    if (activeShowerInterval) {
      clearInterval(activeShowerInterval);
      activeShowerInterval = null;
    }
    activeShowerInterval = setInterval(() => {
      if (Date.now() - startTime >= duration || isIdle || !isRunning) {
        clearInterval(activeShowerInterval);
        activeShowerInterval = null;
        return;
      }
      meteors.push(new Meteor({
        isShower: true,
        angle: laneAngle,
        x: originX + (Math.random() * 320 - 80),
        y: originY + (Math.random() * 60 - 30),
        speed: Math.random() * 6 + 15,
        length: Math.random() * 80 + 160,
        width: Math.random() * 1.5 + 2.0
      }));
    }, 200);
  }

  // --- Celestial Spawner & Scheduler ---
  let isRunning = true;
  let animFrameId = null;
  let celestialTimerId = null;
  let activeShowerInterval = null;

  function scheduleCelestialEvent(delay) {
    if (celestialTimerId) {
      clearTimeout(celestialTimerId);
      celestialTimerId = null;
    }
    if (isIdle || !isRunning) return;
    const nextInterval = delay !== undefined ? delay : (Math.random() * 3000 + 3500);
    celestialTimerId = setTimeout(triggerCelestialEvent, nextInterval);
  }

  function triggerCelestialEvent() {
    if (isIdle || !isRunning) return;
    const roll = Math.random();
    if (roll < 0.70) {
      spawnShootingStar();
    } else {
      spawnMeteorShower();
    }
    scheduleCelestialEvent();
  }

  // --- Idle / Inactivity Detection Engine ---
  const IDLE_TIMEOUT_MS = 25000;
  let isIdle = false;
  let isIdleHalted = false;
  let idleTimer = null;
  let lastActivityTime = Date.now();

  function onUserActivity() {
    const now = Date.now();
    if (now - lastActivityTime < 250 && !isIdle && !isIdleHalted) {
      return;
    }
    lastActivityTime = now;

    if (isIdle || isIdleHalted) {
      wakeUp();
    }

    clearTimeout(idleTimer);
    idleTimer = setTimeout(enterIdle, IDLE_TIMEOUT_MS);
  }

  function enterIdle() {
    isIdle = true;
    if (celestialTimerId) {
      clearTimeout(celestialTimerId);
      celestialTimerId = null;
    }
    if (activeShowerInterval) {
      clearInterval(activeShowerInterval);
      activeShowerInterval = null;
    }
    if (meteors.length === 0) {
      isIdleHalted = true;
      if (animFrameId) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
      }
    }
  }

  function wakeUp() {
    isIdle = false;
    isIdleHalted = false;
    if (isRunning && !animFrameId) {
      animFrameId = requestAnimationFrame(render);
      spawnShootingStar();
      scheduleCelestialEvent(2000);
    }
  }

  const activityEvents = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'pointerdown', 'scroll', 'wheel'];
  activityEvents.forEach(evt => {
    window.addEventListener(evt, onUserActivity, { passive: true });
  });

  window.celestialEngine = {
    isIdle: () => isIdle,
    isHalted: () => isIdleHalted,
    wakeUp,
    enterIdle,
    oklchToRgb,
    formatCanvasColor,
    getStars: () => stars,
    getEdges: () => edges,
    getGeometricLanes: () => GEOMETRIC_LANES.slice(),
    getRandomStarColor
  };

  idleTimer = setTimeout(enterIdle, IDLE_TIMEOUT_MS);
  setTimeout(() => { if (!isIdle && isRunning) spawnShootingStar(); }, 600);
  scheduleCelestialEvent(3500);

  // --- Main Animation Loop (60 FPS when active, 0 FPS when idle) ---
  function render() {
    if (!isRunning) return;

    ctx.clearRect(0, 0, width, height);

    // 1. Advance harmonic wave phases for lattice nodes
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i];
      star.twinklePhase += star.twinkleSpeed;
      star.waveFactor = 0.62 + 0.38 * Math.sin(star.twinklePhase);
    }

    // 2. Render subtle geometric constellation edges along 60deg/120deg hex axes (O(N), globalAlpha <= 0.09)
    ctx.save();
    ctx.strokeStyle = edgeStrokeColor;
    ctx.lineWidth = 0.75;
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      const nodeA = stars[edge.a];
      const nodeB = stars[edge.b];
      const harmonic = 0.5 * (nodeA.waveFactor + nodeB.waveFactor);
      const edgeAlpha = Math.min(MAX_EDGE_ALPHA, 0.025 + harmonic * 0.055);
      ctx.globalAlpha = edgeAlpha;
      ctx.beginPath();
      ctx.moveTo(nodeA.x, nodeA.y);
      ctx.lineTo(nodeB.x, nodeB.y);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Draw lattice constellation nodes
    for (let i = 0; i < stars.length; i++) {
      const star = stars[i];
      const dynamicAlpha = star.alpha * star.waveFactor;
      ctx.globalAlpha = Math.max(0, Math.min(1, dynamicAlpha));
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 4. Update and draw active meteors along geometric lanes
    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.update();
      m.draw(ctx);
      if (m.isDead()) {
        meteors.splice(i, 1);
      }
    }

    if (isIdle && meteors.length === 0) {
      isIdleHalted = true;
      animFrameId = null;
      return;
    }

    animFrameId = requestAnimationFrame(render);
  }

  // --- Visibility & Lifecycle Management ---
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      isRunning = false;
      if (animFrameId) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
      }
      if (celestialTimerId) {
        clearTimeout(celestialTimerId);
        celestialTimerId = null;
      }
      if (activeShowerInterval) {
        clearInterval(activeShowerInterval);
        activeShowerInterval = null;
      }
    } else {
      isRunning = true;
      onUserActivity();
      if (!isIdleHalted && !animFrameId) {
        animFrameId = requestAnimationFrame(render);
        scheduleCelestialEvent(2500);
      }
    }
  });

  window.addEventListener('resize', resize);

  resize();
  animFrameId = requestAnimationFrame(render);
})();
