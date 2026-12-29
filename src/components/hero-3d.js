/**
 * OpenReps Interactive 3D Liquid-Glass Chess Sculpture
 * Original real-time 3D canvas artwork: a levitating translucent glass
 * chessboard with glowing tactical trajectory arcs and a faceted crystalline
 * Chess King hovering above it. Supports smooth pointer hover tilt, click-drag
 * 3D orbit, live Dark/Light + Accent adaptation, and reduced-motion support.
 */

function hexToRgb(str, fallback = [10, 132, 255]) {
  const m = String(str || '').match(/\d+/g);
  if (m && m.length >= 3) return [Number(m[0]), Number(m[1]), Number(m[2])];
  return fallback;
}

function createKingMesh() {
  // Lathe profile [radius, y] from base to cross top (centered around y = 0)
  const profile = [
    [0.54, -0.82],
    [0.58, -0.74],
    [0.48, -0.62],
    [0.36, -0.45],
    [0.24, -0.10],
    [0.28, 0.22],
    [0.40, 0.36],
    [0.32, 0.44],
    [0.44, 0.66],
    [0.36, 0.80],
    [0.14, 0.86],
    [0.02, 0.90],
  ];
  const segs = 12;
  const vertices = [];
  const faces = [];

  for (let r = 0; r < profile.length; r++) {
    const [rad, y] = profile[r];
    for (let s = 0; s < segs; s++) {
      const a = (s / segs) * Math.PI * 2;
      vertices.push([Math.cos(a) * rad, y, Math.sin(a) * rad]);
    }
  }
  for (let r = 0; r < profile.length - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      const a = r * segs + s;
      const b = r * segs + next;
      const c = (r + 1) * segs + next;
      const d = (r + 1) * segs + s;
      faces.push([a, b, c, d]);
    }
  }

  // Add subtle 3D cross finial on top of the king
  const baseIdx = vertices.length;
  const addBox = (cx, cy, cz, sx, sy, sz) => {
    const idx = vertices.length;
    const pts = [
      [-sx, -sy, -sz], [sx, -sy, -sz], [sx, sy, -sz], [-sx, sy, -sz],
      [-sx, -sy, sz], [sx, -sy, sz], [sx, sy, sz], [-sx, sy, sz],
    ];
    for (const [x, y, z] of pts) vertices.push([cx + x, cy + y, cz + z]);
    faces.push(
      [idx + 0, idx + 1, idx + 2, idx + 3],
      [idx + 4, idx + 5, idx + 6, idx + 7],
      [idx + 0, idx + 1, idx + 5, idx + 4],
      [idx + 2, idx + 3, idx + 7, idx + 6],
      [idx + 1, idx + 2, idx + 6, idx + 5],
      [idx + 0, idx + 3, idx + 7, idx + 4]
    );
  };
  addBox(0, 1.07, 0, 0.055, 0.19, 0.055);
  addBox(0, 1.10, 0, 0.15, 0.052, 0.055);

  return { vertices, faces, finialStart: baseIdx };
}

function createFloatingPawns() {
  // 4 smaller faceted diamond/pawn crystal satellites hovering near board corners
  return [
    { x: -1.55, z: -1.15, phase: 0.0, scale: 0.24 },
    { x: 1.55, z: -1.25, phase: 1.7, scale: 0.21 },
    { x: -1.45, z: 1.35, phase: 3.1, scale: 0.19 },
    { x: 1.62, z: 1.15, phase: 4.5, scale: 0.23 },
  ];
}

function rotatePoint(p, rx, ry) {
  const [x, y, z] = p;
  const cosY = Math.cos(ry);
  const sinY = Math.sin(ry);
  const x1 = x * cosY + z * sinY;
  const z1 = -x * sinY + z * cosY;
  const cosX = Math.cos(rx);
  const sinX = Math.sin(rx);
  const y2 = y * cosX - z1 * sinX;
  const z2 = y * sinX + z1 * cosX;
  return [x1, y2, z2];
}

function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
function norm(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

export function mountHero3D(canvasEl) {
  if (!canvasEl) return () => {};
  const ctx = canvasEl.getContext('2d');
  if (!ctx) return () => {};

  const king = createKingMesh();
  const satellites = createFloatingPawns();
  const particles = Array.from({ length: 34 }, (_, i) => ({
    angle: (i / 34) * Math.PI * 2,
    radius: 1.6 + ((i * 37) % 100) / 52,
    y: -0.9 + ((i * 53) % 100) / 42,
    size: 1.1 + ((i * 19) % 10) / 5.5,
    speed: 0.14 + ((i * 13) % 10) * 0.02,
  }));

  // Tactical opening arcs in 3D board space (e2->e4, g1->f3, f1->c4)
  const arcs = [
    { from: [0.25, -1.05, 1.05], to: [0.25, -1.05, 0.25], height: 0.72, offset: 0.0 },
    { from: [1.05, -1.05, 1.45], to: [0.65, -1.05, 0.65], height: 0.85, offset: 0.33 },
    { from: [0.65, -1.05, 1.45], to: [-0.55, -1.05, 0.25], height: 0.92, offset: 0.66 },
  ];

  let width = 460;
  let height = 420;
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let rafId = 0;
  let destroyed = false;

  let rotY = -0.58;
  let rotX = 0.44;
  let targetRotY = rotY;
  let targetRotX = rotX;
  let dragging = false;
  let lastX = 0;
  let lastY = 0;
  let startTime = performance.now();

  function resize() {
    const rect = canvasEl.getBoundingClientRect();
    width = Math.max(260, Math.round(rect.width || 460));
    height = Math.max(260, Math.round(rect.height || 420));
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvasEl.width = Math.round(width * dpr);
    canvasEl.height = Math.round(height * dpr);
  }

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
  ro?.observe(canvasEl);
  resize();

  const onPointerDown = (e) => {
    dragging = true;
    lastX = e.clientX;
    lastY = e.clientY;
    canvasEl.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const rect = canvasEl.getBoundingClientRect();
    if (dragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      targetRotY += dx * 0.008;
      targetRotX = Math.max(0.18, Math.min(0.88, targetRotX + dy * 0.006));
      return;
    }
    const nx = (e.clientX - rect.left) / (rect.width || 1) - 0.5;
    const ny = (e.clientY - rect.top) / (rect.height || 1) - 0.5;
    targetRotX = 0.44 + ny * 0.22;
    targetRotY += nx * 0.006;
  };
  const onPointerUp = (e) => {
    dragging = false;
    canvasEl.releasePointerCapture?.(e.pointerId);
  };

  canvasEl.addEventListener('pointerdown', onPointerDown);
  canvasEl.addEventListener('pointermove', onPointerMove);
  canvasEl.addEventListener('pointerup', onPointerUp);
  canvasEl.addEventListener('pointercancel', onPointerUp);

  function project(pt) {
    const fov = Math.min(width, height) * 1.18;
    const camZ = 5.4;
    const scale = fov / (camZ - pt[2]);
    return [width * 0.5 + pt[0] * scale, height * 0.53 - pt[1] * scale, scale, pt[2]];
  }

  function drawFrame(now) {
    if (destroyed) return;
    const reduced = document.documentElement.dataset.reduceMotion === 'true';
    const elapsed = (now - startTime) * 0.001;
    if (!dragging && !reduced) {
      targetRotY += 0.0038;
    }
    rotY += (targetRotY - rotY) * 0.08;
    rotX += (targetRotX - rotX) * 0.08;

    const isDark = document.documentElement.dataset.theme === 'dark';
    const rootStyles = getComputedStyle(document.documentElement);
    const [ar, ag, ab] = hexToRgb(rootStyles.getPropertyValue('--accent-strong-rgb'), [10, 132, 255]);
    const [gr, gg, gb] = hexToRgb(rootStyles.getPropertyValue('--good-rgb'), [48, 209, 88]);

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // 1. Atmospheric glass prism aura behind sculpture
    const aura = ctx.createRadialGradient(width * 0.52, height * 0.48, 12, width * 0.52, height * 0.5, width * 0.48);
    if (isDark) {
      aura.addColorStop(0, `rgba(${ar},${ag},${ab},0.28)`);
      aura.addColorStop(0.45, `rgba(${gr},${gg},${gb},0.10)`);
      aura.addColorStop(1, 'rgba(0,0,0,0)');
    } else {
      aura.addColorStop(0, `rgba(${ar},${ag},${ab},0.18)`);
      aura.addColorStop(0.5, `rgba(${gr},${gg},${gb},0.07)`);
      aura.addColorStop(1, 'rgba(245,245,247,0)');
    }
    ctx.fillStyle = aura;
    ctx.fillRect(0, 0, width, height);

    const bob = reduced ? 0 : Math.sin(elapsed * 1.35) * 0.09;
    const lightDir = norm([0.55, 0.78, 0.52]);

    // 2. Orbiting luminous particles (background depth)
    for (const p of particles) {
      const a = p.angle + (reduced ? 0 : elapsed * p.speed);
      const rp = rotatePoint([Math.cos(a) * p.radius, p.y + bob * 0.4, Math.sin(a) * p.radius], rotX, rotY);
      const [sx, sy, sc] = project(rp);
      const alpha = Math.max(0.08, Math.min(0.65, (rp[2] + 2.5) / 5));
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(0.8, p.size * (sc / 110)), 0, Math.PI * 2);
      ctx.fillStyle = isDark ? `rgba(255,255,255,${alpha.toFixed(2)})` : `rgba(${ar},${ag},${ab},${(alpha * 0.65).toFixed(2)})`;
      ctx.fill();
    }

    // 3. Levitating 3D Glass Chessboard (6x6 architectural glass slab for crisp visual clarity)
    const boardY = -1.05 + bob * 0.45;
    const gridN = 6;
    const boardHalf = 1.68;
    const step = (boardHalf * 2) / gridN;
    const tiles = [];

    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        const x0 = -boardHalf + c * step;
        const z0 = -boardHalf + r * step;
        const corners = [
          [x0, boardY, z0],
          [x0 + step, boardY, z0],
          [x0 + step, boardY, z0 + step],
          [x0, boardY, z0 + step],
        ].map((pt) => rotatePoint(pt, rotX, rotY));
        const avgZ = (corners[0][2] + corners[1][2] + corners[2][2] + corners[3][2]) * 0.25;
        tiles.push({ corners, avgZ, dark: (r + c) % 2 === 1, centerDist: Math.hypot(r - 2.5, c - 2.5) });
      }
    }
    tiles.sort((a, b) => a.avgZ - b.avgZ);

    // Subtle glass board under-shadow slab
    const slabCorners = [
      [-boardHalf - 0.08, boardY - 0.14, -boardHalf - 0.08],
      [boardHalf + 0.08, boardY - 0.14, -boardHalf - 0.08],
      [boardHalf + 0.08, boardY - 0.14, boardHalf + 0.08],
      [-boardHalf - 0.08, boardY - 0.14, boardHalf + 0.08],
    ].map((pt) => project(rotatePoint(pt, rotX, rotY)));
    ctx.beginPath();
    ctx.moveTo(slabCorners[0][0], slabCorners[0][1]);
    for (let i = 1; i < 4; i++) ctx.lineTo(slabCorners[i][0], slabCorners[i][1]);
    ctx.closePath();
    ctx.fillStyle = isDark ? 'rgba(10,12,18,0.62)' : 'rgba(15,23,42,0.09)';
    ctx.fill();
    ctx.strokeStyle = isDark ? `rgba(${ar},${ag},${ab},0.35)` : `rgba(${ar},${ag},${ab},0.30)`;
    ctx.lineWidth = 1.1;
    ctx.stroke();

    for (const tile of tiles) {
      const pts = tile.corners.map(project);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      ctx.lineTo(pts[1][0], pts[1][1]);
      ctx.lineTo(pts[2][0], pts[2][1]);
      ctx.lineTo(pts[3][0], pts[3][1]);
      ctx.closePath();
      const highlightCenter = tile.centerDist < 1.1;
      if (isDark) {
        if (highlightCenter) {
          ctx.fillStyle = tile.dark ? `rgba(${ar},${ag},${ab},0.28)` : `rgba(255,255,255,0.16)`;
        } else {
          ctx.fillStyle = tile.dark ? 'rgba(255,255,255,0.045)' : 'rgba(255,255,255,0.11)';
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
      } else {
        if (highlightCenter) {
          ctx.fillStyle = tile.dark ? `rgba(${ar},${ag},${ab},0.26)` : 'rgba(255,255,255,0.88)';
        } else {
          ctx.fillStyle = tile.dark ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.75)';
        }
        ctx.strokeStyle = 'rgba(15,23,42,0.10)';
      }
      ctx.fill();
      ctx.lineWidth = 0.75;
      ctx.stroke();
    }

    // 4. Luminous 3D Tactical Move Arcs rising off the glass board
    for (const arc of arcs) {
      const steps = 20;
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const x = arc.from[0] + (arc.to[0] - arc.from[0]) * t;
        const z = arc.from[2] + (arc.to[2] - arc.from[2]) * t;
        const y = boardY + Math.sin(t * Math.PI) * arc.height;
        const [sx, sy] = project(rotatePoint([x, y, z], rotX, rotY));
        if (i === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = isDark ? `rgba(${ar},${ag},${ab},0.55)` : `rgba(${ar},${ag},${ab},0.50)`;
      ctx.lineWidth = 1.6;
      ctx.stroke();

      // Traveling energy pulse along the arc
      const pulseT = reduced ? 0.5 : (elapsed * 0.42 + arc.offset) % 1;
      const px = arc.from[0] + (arc.to[0] - arc.from[0]) * pulseT;
      const pz = arc.from[2] + (arc.to[2] - arc.from[2]) * pulseT;
      const py = boardY + Math.sin(pulseT * Math.PI) * arc.height;
      const [psx, psy] = project(rotatePoint([px, py, pz], rotX, rotY));
      ctx.beginPath();
      ctx.arc(psx, psy, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isDark ? '#ffffff' : `rgb(${ar},${ag},${ab})`;
      ctx.fill();
    }

    // 5. Floating Crystal Satellites (octahedrons)
    for (const sat of satellites) {
      const syOff = -0.35 + (reduced ? 0 : Math.sin(elapsed * 1.8 + sat.phase) * 0.14);
      const s = sat.scale;
      const top = project(rotatePoint([sat.x, syOff + s * 1.4, sat.z], rotX, rotY));
      const bot = project(rotatePoint([sat.x, syOff - s * 1.4, sat.z], rotX, rotY));
      const ring = [
        [sat.x + s, syOff, sat.z],
        [sat.x, syOff, sat.z + s],
        [sat.x - s, syOff, sat.z],
        [sat.x, syOff, sat.z - s],
      ].map((pt) => project(rotatePoint(pt, rotX, rotY)));
      for (let i = 0; i < 4; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % 4];
        ctx.beginPath();
        ctx.moveTo(top[0], top[1]);
        ctx.lineTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.closePath();
        ctx.fillStyle = isDark ? `rgba(${ar},${ag},${ab},0.22)` : `rgba(${ar},${ag},${ab},0.16)`;
        ctx.fill();
        ctx.strokeStyle = isDark ? 'rgba(255,255,255,0.34)' : `rgba(${ar},${ag},${ab},0.42)`;
        ctx.lineWidth = 0.8;
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(bot[0], bot[1]);
        ctx.lineTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.closePath();
        ctx.fillStyle = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.55)';
        ctx.fill();
        ctx.stroke();
      }
    }

    // 6. Central Faceted 3D Crystalline Chess King Sculpture
    const kingShiftY = 0.18 + bob;
    const kingScale = 1.08;
    const rotatedVerts = king.vertices.map((v) =>
      rotatePoint([v[0] * kingScale, v[1] * kingScale + kingShiftY, v[2] * kingScale], rotX, rotY)
    );

    const drawFaces = [];
    for (const f of king.faces) {
      const p0 = rotatedVerts[f[0]];
      const p1 = rotatedVerts[f[1]];
      const p2 = rotatedVerts[f[2]];
      const p3 = rotatedVerts[f[3]];
      const avgZ = (p0[2] + p1[2] + p2[2] + p3[2]) * 0.25;
      const n = norm(cross(sub(p1, p0), sub(p2, p0)));
      const facing = Math.abs(dot(n, lightDir));
      const spec = Math.pow(Math.max(0, facing), 6);
      drawFaces.push({ pts: [p0, p1, p2, p3], avgZ, facing, spec });
    }
    drawFaces.sort((a, b) => a.avgZ - b.avgZ);

    for (const df of drawFaces) {
      const proj = df.pts.map(project);
      ctx.beginPath();
      ctx.moveTo(proj[0][0], proj[0][1]);
      ctx.lineTo(proj[1][0], proj[1][1]);
      ctx.lineTo(proj[2][0], proj[2][1]);
      ctx.lineTo(proj[3][0], proj[3][1]);
      ctx.closePath();

      if (isDark) {
        const baseA = 0.14 + df.facing * 0.28;
        const r = Math.round(180 + (ar - 180) * 0.35 + df.spec * 75);
        const g = Math.round(200 + (ag - 200) * 0.35 + df.spec * 55);
        const b = Math.round(235 + (ab - 235) * 0.35 + df.spec * 20);
        ctx.fillStyle = `rgba(${Math.min(255, r)},${Math.min(255, g)},${Math.min(255, b)},${baseA.toFixed(2)})`;
        ctx.strokeStyle = `rgba(255,255,255,${(0.16 + df.spec * 0.45).toFixed(2)})`;
      } else {
        const baseA = 0.24 + df.facing * 0.32;
        const r = Math.round(255 - (255 - ar) * (0.28 + (1 - df.facing) * 0.22));
        const g = Math.round(255 - (255 - ag) * (0.28 + (1 - df.facing) * 0.22));
        const b = Math.round(255 - (255 - ab) * (0.18 + (1 - df.facing) * 0.18));
        ctx.fillStyle = `rgba(${r},${g},${b},${baseA.toFixed(2)})`;
        ctx.strokeStyle = `rgba(${ar},${ag},${ab},${(0.24 + df.spec * 0.32).toFixed(2)})`;
      }
      ctx.fill();
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }

    ctx.restore();
    if (!reduced) {
      rafId = requestAnimationFrame(drawFrame);
    }
  }

  rafId = requestAnimationFrame(drawFrame);

  return function destroyHero3D() {
    destroyed = true;
    cancelAnimationFrame(rafId);
    ro?.disconnect();
    canvasEl.removeEventListener('pointerdown', onPointerDown);
    canvasEl.removeEventListener('pointermove', onPointerMove);
    canvasEl.removeEventListener('pointerup', onPointerUp);
    canvasEl.removeEventListener('pointercancel', onPointerUp);
  };
}
