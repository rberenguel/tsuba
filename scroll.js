// TSUBA — Physical Sumi-e Scroll PNG Artifact Renderer
// Inspired by 23ag1/ink-wash-painting-skill (Xuan-paper fiber diffusion, edge darkening,
// qibi pressed entry, cefeng side-tip offset core, feibai flying white) and
// ShinMegamiBoson/claude-learns-to-paint (subtractive optical pigment absorption).

function makeRng(seed) {
  let s = (seed >>> 0) || 1337;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2(ix, iy) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x, y) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy);
  const b = hash2(ix + 1, iy);
  const c = hash2(ix, iy + 1);
  const d = hash2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function paperTooth(x, y) {
  const n1 = valueNoise2D(x * 0.085, y * 0.085);
  const n2 = valueNoise2D(x * 0.28 + 19.3, y * 0.28 - 7.1);
  return n1 * 0.62 + n2 * 0.38;
}

// --- PHYSICAL XUAN-PAPER CAPILLARY DIFFUSION & OPTICAL ABSORPTION FIELD ---
class XuanPaperField {
  constructor(simW, simH, fullW, fullH, seed) {
    this.w = simW;
    this.h = simH;
    this.sx = simW / fullW;
    this.sy = simH / fullH;
    const n = simW * simH;

    // 4 wet pigment channels (sumi black, aizome indigo, rokusho pine-jade, cinnabar blood) + water wetness + dried edge-darkening + fiber height
    this.sumi = new Float32Array(n);
    this.indigo = new Float32Array(n);
    this.jade = new Float32Array(n);
    this.blood = new Float32Array(n);
    this.wet = new Float32Array(n);
    this.edgeSumi = new Float32Array(n);
    this.edgeIndigo = new Float32Array(n);
    this.edgeJade = new Float32Array(n);
    this.edgeBlood = new Float32Array(n);
    this.fiber = new Float32Array(n);

    // Precompute anisotropic Xuan paper fiber ridges (slight horizontal mulberry grain + fine tooth)
    const ox = (seed & 255) * 0.37;
    const oy = ((seed >> 8) & 255) * 0.51;
    for (let y = 0; y < simH; y++) {
      const row = y * simW;
      for (let x = 0; x < simW; x++) {
        const coarse = valueNoise2D(x * 0.06 + ox, y * 0.14 + oy);
        const fine = valueNoise2D(x * 0.34 - oy, y * 0.34 + ox);
        const ridge = valueNoise2D(x * 0.025 + ox, y * 0.22 + oy);
        this.fiber[row + x] = coarse * 0.45 + fine * 0.32 + ridge * 0.23;
      }
    }
  }

  deposit(fullX, fullY, fullRadius, { sumi = 0, indigo = 0, jade = 0, blood = 0, wet = 0.65, maxCap = 3.2 }) {
    const cx = fullX * this.sx;
    const cy = fullY * this.sy;
    const r = Math.max(1.2, fullRadius * this.sx);
    const r2 = r * r;
    const x0 = Math.max(1, Math.floor(cx - r - 1));
    const x1 = Math.min(this.w - 2, Math.ceil(cx + r + 1));
    const y0 = Math.max(1, Math.floor(cy - r - 1));
    const y1 = Math.min(this.h - 2, Math.ceil(cy + r + 1));

    for (let y = y0; y <= y1; y++) {
      const dy = y - cy;
      const dy2 = dy * dy;
      const row = y * this.w;
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx;
        const d2 = dx * dx + dy2;
        if (d2 >= r2) continue;
        const t = 1 - Math.sqrt(d2) / r;
        const falloff = t * t * (3 - 2 * t);
        const idx = row + x;
        // Pigment settles slightly deeper into paper valleys (granulation!)
        const valley = 0.72 + (1 - this.fiber[idx]) * 0.56;
        const k = falloff * valley;
        if (sumi > 0) this.sumi[idx] = Math.min(maxCap, this.sumi[idx] + sumi * k);
        if (indigo > 0) this.indigo[idx] = Math.min(Math.min(3.0, maxCap), this.indigo[idx] + indigo * k);
        if (jade > 0) this.jade[idx] = Math.min(Math.min(3.0, maxCap), this.jade[idx] + jade * k);
        if (blood > 0) this.blood[idx] = Math.min(3.4, this.blood[idx] + blood * k);
        if (wet > 0) this.wet[idx] = Math.min(1.0, Math.max(this.wet[idx], wet * falloff));
      }
    }
  }

  // Simulate multi-step capillary water spread, anisotropic fiber wicking, and drying edge-darkening!
  diffuse(steps = 12) {
    const w = this.w;
    const h = this.h;
    const n = w * h;
    const nextSumi = new Float32Array(n);
    const nextIndigo = new Float32Array(n);
    const nextJade = new Float32Array(n);
    const nextBlood = new Float32Array(n);
    const nextWet = new Float32Array(n);

    for (let s = 0; s < steps; s++) {
      nextSumi.set(this.sumi);
      nextIndigo.set(this.indigo);
      nextJade.set(this.jade);
      nextBlood.set(this.blood);
      nextWet.set(this.wet);

      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 1; x < w - 1; x++) {
          const i = row + x;
          const wt = this.wet[i];
          if (wt < 0.04) continue;

          // Anisotropic Xuan fiber wicking: flows faster along paper valleys & slightly wider horizontally
          const fCenter = this.fiber[i];
          const wL = (1.12 - this.fiber[i - 1]) * 0.28;
          const wR = (1.12 - this.fiber[i + 1]) * 0.28;
          const wU = (1.02 - this.fiber[i - w]) * 0.22;
          const wD = (1.02 - this.fiber[i + w]) * 0.22;
          const wSum = wL + wR + wU + wD;

          const rate = wt * (0.22 + (1 - fCenter) * 0.14);
          const dryMask = this.wet[i - 1] < 0.08 || this.wet[i + 1] < 0.08 || this.wet[i - w] < 0.08 || this.wet[i + w] < 0.08;

          // Water spreads & evaporates slowly
          const dWet = wt * 0.18;
          nextWet[i] = Math.max(0, nextWet[i] - dWet - 0.055);
          const wetOut = dWet / wSum;
          nextWet[i - 1] += wetOut * wL;
          nextWet[i + 1] += wetOut * wR;
          nextWet[i - w] += wetOut * wU;
          nextWet[i + w] += wetOut * wD;

          // Pigment carries outward with capillary flow; extra settles at the drying boundary (edge darkening!)
          const sc = this.sumi[i];
          if (sc > 0.004) {
            const flow = sc * rate;
            nextSumi[i] -= flow;
            const f = flow / wSum;
            nextSumi[i - 1] += f * wL;
            nextSumi[i + 1] += f * wR;
            nextSumi[i - w] += f * wU;
            nextSumi[i + w] += f * wD;
            if (dryMask) this.edgeSumi[i] += sc * 0.032;
          }

          const ic = this.indigo[i];
          if (ic > 0.004) {
            const flow = ic * rate * 1.08;
            nextIndigo[i] -= flow;
            const f = flow / wSum;
            nextIndigo[i - 1] += f * wL;
            nextIndigo[i + 1] += f * wR;
            nextIndigo[i - w] += f * wU;
            nextIndigo[i + w] += f * wD;
            if (dryMask) this.edgeIndigo[i] += ic * 0.042;
          }

          const jc = this.jade[i];
          if (jc > 0.004) {
            const flow = jc * rate * 1.08;
            nextJade[i] -= flow;
            const f = flow / wSum;
            nextJade[i - 1] += f * wL;
            nextJade[i + 1] += f * wR;
            nextJade[i - w] += f * wU;
            nextJade[i + w] += f * wD;
            if (dryMask) this.edgeJade[i] += jc * 0.042;
          }

          const bc = this.blood[i];
          if (bc > 0.004) {
            const flow = bc * rate * 1.12;
            nextBlood[i] -= flow;
            const f = flow / wSum;
            nextBlood[i - 1] += f * wL;
            nextBlood[i + 1] += f * wR;
            nextBlood[i - w] += f * wU;
            nextBlood[i + w] += f * wD;
            if (dryMask) this.edgeBlood[i] += bc * 0.048;
          }
        }
      }

      this.sumi.set(nextSumi);
      this.indigo.set(nextIndigo);
      this.jade.set(nextJade);
      this.blood.set(nextBlood);
      this.wet.set(nextWet);
    }
  }

  // Render optical subtractive ink absorption (sumi + indigo + jade; blood is layered cleanly above paths!)
  toAbsorbedCanvas() {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(this.w, this.h);
    const d = img.data;
    const n = this.w * this.h;

    for (let i = 0; i < n; i++) {
      const s = this.sumi[i] + this.edgeSumi[i] * 1.35;
      const ind = this.indigo[i] + this.edgeIndigo[i] * 1.45;
      const jd = this.jade[i] + this.edgeJade[i] * 1.45;
      const total = s + ind + jd;
      const idx = i * 4;
      if (total < 0.004) {
        d[idx] = 255;
        d[idx + 1] = 255;
        d[idx + 2] = 255;
        d[idx + 3] = 255;
        continue;
      }

      // Granulation: carbon & mineral pigment pools deeper in low paper valleys
      const gran = 0.86 + (1 - this.fiber[i]) * 0.30;
      const sv = s * gran;
      const iv = ind * gran;
      const jv = jd * gran;

      // Optical transmittance per channel (multiplied onto warm washi paper!)
      const tr = Math.exp(-(sv * 1.95 + iv * 2.25 + jv * 2.38));
      const tg = Math.exp(-(sv * 2.02 + iv * 1.38 + jv * 0.72));
      const tb = Math.exp(-(sv * 2.12 + iv * 0.62 + jv * 1.48));

      d[idx] = Math.max(8, Math.min(255, Math.round(tr * 255)));
      d[idx + 1] = Math.max(6, Math.min(255, Math.round(tg * 255)));
      d[idx + 2] = Math.max(6, Math.min(255, Math.round(tb * 255)));
      d[idx + 3] = 255;
    }

    ctx.putImageData(img, 0, 0);
    return c;
  }

  // Separate translucent arterial crimson wash layered ABOVE movement paths so blood never vanishes into dark sumi
  toBloodOverlayCanvas() {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(this.w, this.h);
    const d = img.data;
    const n = this.w * this.h;

    for (let i = 0; i < n; i++) {
      const b = this.blood[i] + this.edgeBlood[i] * 1.65;
      const idx = i * 4;
      if (b < 0.012) {
        d[idx] = 0;
        d[idx + 1] = 0;
        d[idx + 2] = 0;
        d[idx + 3] = 0;
        continue;
      }

      const gran = 0.84 + (1 - this.fiber[i]) * 0.34;
      const bv = b * gran;
      // Smooth lacquer-like opacity: soft crimson edges, rich saturated arterial core that gleams over dark ink
      const alpha = Math.min(0.84, 1 - Math.exp(-bv * 1.55));
      const depth = Math.min(1, bv / 1.45);
      const r = Math.round(164 - depth * 56); // 164 (bright cinnabar edge) -> 108 (deep arterial core)
      const g = Math.round(24 - depth * 13);
      const bl = Math.round(24 - depth * 10);

      d[idx] = r;
      d[idx + 1] = g;
      d[idx + 2] = bl;
      d[idx + 3] = Math.round(alpha * 255);
    }

    ctx.putImageData(img, 0, 0);
    return c;
  }
}

function drawWashiPaper(ctx, w, h, rng) {
  // 1. Warm aged Xuan / Washi rice-paper base
  const bg = ctx.createRadialGradient(w * 0.48, h * 0.44, w * 0.08, w * 0.5, h * 0.5, h * 0.72);
  bg.addColorStop(0.0, '#f3ecdc');
  bg.addColorStop(0.58, '#e6dac0');
  bg.addColorStop(1.0, '#ccb894');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 2. Organic tea-aged cloud patches
  for (let i = 0; i < 18; i++) {
    const cx = rng() * w;
    const cy = rng() * h;
    const r = 120 + rng() * 280;
    const g = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    const warm = rng() < 0.5;
    g.addColorStop(0, warm ? 'rgba(156, 120, 72, 0.05)' : 'rgba(255, 250, 238, 0.06)');
    g.addColorStop(1, 'rgba(156, 120, 72, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  // 3. Delicate horizontal sugeta bamboo laid-paper screen lines
  ctx.strokeStyle = 'rgba(116, 92, 58, 0.03)';
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 5) {
    ctx.beginPath();
    ctx.moveTo(0, y + (rng() - 0.5) * 0.7);
    ctx.lineTo(w, y + (rng() - 0.5) * 0.7);
    ctx.stroke();
  }

  // 4. Embedded kozo mulberry fibers
  ctx.lineCap = 'round';
  for (let i = 0; i < 460; i++) {
    const x = rng() * w;
    const y = rng() * h;
    const len = 6 + rng() * 26;
    const a = rng() * Math.PI * 2;
    const bend = (rng() - 0.5) * 8;
    const mx = x + Math.cos(a) * len * 0.5 - Math.sin(a) * bend;
    const my = y + Math.sin(a) * len * 0.5 + Math.cos(a) * bend;
    const ex = x + Math.cos(a) * len;
    const ey = y + Math.sin(a) * len;

    ctx.strokeStyle = rng() < 0.55
      ? `rgba(255, 251, 240, ${0.14 + rng() * 0.22})`
      : `rgba(128, 100, 64, ${0.06 + rng() * 0.11})`;
    ctx.lineWidth = 0.5 + rng() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();
  }

  // 5. Fine mineral speckles & soft aged border vignette
  for (let i = 0; i < 2000; i++) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.fillStyle = rng() < 0.65
      ? `rgba(110, 86, 54, ${0.03 + rng() * 0.055})`
      : `rgba(255, 252, 244, ${0.05 + rng() * 0.075})`;
    ctx.fillRect(x, y, 1.4, 1.4);
  }

  const frame = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.34, w * 0.5, h * 0.5, h * 0.72);
  frame.addColorStop(0, 'rgba(72, 48, 22, 0)');
  frame.addColorStop(1, 'rgba(62, 40, 18, 0.22)');
  ctx.fillStyle = frame;
  ctx.fillRect(0, 0, w, h);
}

function sampleSmoothSpline(points, stepPx = 3.5) {
  if (!points || points.length === 0) return [];
  if (points.length === 1) return [points[0]];

  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];

    const segDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const steps = Math.max(1, Math.ceil(segDist / stepPx));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t;
      const t3 = t2 * t;
      const x = 0.5 * (
        (2 * p1.x) +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
      );
      const y = 0.5 * (
        (2 * p1.y) +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
      );
      out.push({ x, y, dash: Boolean(p1.dash || p2.dash), flow: Boolean(p1.flow && p2.flow), speed: segDist });
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

// Build the Zen Ensō spine once so both the wet Xuan-paper diffusion AND crisp feibai bristles align identically!
function buildEnsoSpine(cx, cy, R, waveReached, rng) {
  const startAngle = -Math.PI * 0.74 + (rng() - 0.5) * 0.24;
  const sweepFrac = Math.min(1.02, 0.86 + Math.min(10, waveReached) * 0.016);
  const totalAngle = Math.PI * 2 * sweepFrac;
  const steps = 250;
  const phase1 = rng() * Math.PI * 2;
  const phase2 = rng() * Math.PI * 2;
  const spine = [];

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const a = startAngle + u * totalAngle;
    const wobble = Math.sin(u * Math.PI * 2.1 + phase1) * 9.5 + Math.cos(u * Math.PI * 4.3 + phase2) * 3.8;
    const tailLift = u > 0.80 ? Math.pow((u - 0.80) / 0.20, 1.55) * 16 : 0;
    const r = R + wobble + tailLift;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;

    // Qibi (pressed entry) -> bold confident cefeng belly -> tapering lifted exit
    let width;
    if (u < 0.055) {
      const k = u / 0.055;
      width = 28 + Math.sin(k * Math.PI * 0.5) * 18;
    } else if (u < 0.62) {
      width = 46 - (u - 0.055) * 11 + Math.sin(u * Math.PI * 2.6) * 4.2;
    } else {
      const k = (u - 0.62) / 0.38;
      width = Math.max(9, 40 * (1 - k * 0.66));
    }
    spine.push({ x, y, a, u, width });
  }

  for (let i = 0; i <= steps; i++) {
    const prev = spine[Math.max(0, i - 1)];
    const next = spine[Math.min(steps, i + 1)];
    const tx = next.x - prev.x;
    const ty = next.y - prev.y;
    const len = Math.hypot(tx, ty) || 1;
    spine[i].nx = -ty / len;
    spine[i].ny = tx / len;
    spine[i].tx = tx / len;
    spine[i].ty = ty / len;
  }
  return spine;
}

// Deposit the wet qibi press-down & cefeng (side-tip) offset ink belly into the Xuan diffusion field
function depositEnsoWetInk(field, spine, rng) {
  const n = spine.length;
  // Heavy qibi pressed-entry pool at the start of the stroke
  const head = spine[2];
  field.deposit(head.x - head.tx * 8, head.y - head.ty * 8, head.width * 1.08, {
    sumi: 0.92,
    wet: 0.95
  });

  for (let i = 0; i < Math.floor(n * 0.78); i++) {
    const pt = spine[i];
    const u = pt.u;
    const wetSupply = u < 0.48 ? 1.0 : Math.max(0, 1 - (u - 0.48) / 0.32);
    if (wetSupply <= 0.02) continue;

    // Cefeng (side-tip brushwork): darkest ink concentrated along the inner edge (-0.28 * width),
    // lighter translucent wash spreading across the outer belly (+0.20 * width)
    const innerX = pt.x - pt.nx * pt.width * 0.28;
    const innerY = pt.y - pt.ny * pt.width * 0.28;
    field.deposit(innerX, innerY, pt.width * 0.68, {
      sumi: 0.38 * wetSupply,
      wet: 0.84 * wetSupply
    });

    const outerX = pt.x + pt.nx * pt.width * 0.18;
    const outerY = pt.y + pt.ny * pt.width * 0.18;
    field.deposit(outerX, outerY, pt.width * 0.76, {
      sumi: 0.16 * wetSupply * (0.7 + rng() * 0.45),
      wet: 0.72 * wetSupply
    });
  }
}

// Crisp high-res dry-brush feibai ("flying white") & cefeng bristles painted right over the diffused wash
function paintEnsoFeibaiBristles(ctx, spine, rng) {
  const steps = spine.length - 1;
  const numHairs = 128;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.lineCap = 'round';

  for (let h = 0; h < numHairs; h++) {
    const raw = (h / (numHairs - 1)) * 2 - 1;
    // Skew bristle density slightly toward the cefeng inner spine (-0.25)
    const lateral = Math.sign(raw) * Math.pow(Math.abs(raw), 0.85) + (rng() - 0.5) * 0.05;
    // Inner cefeng edge stays ink-loaded longer; outer belly dries into dramatic flying-white streaks earlier!
    const cefengBias = (1 - lateral) * 0.14;
    const dryPoint = 0.48 + cefengBias + (1 - Math.abs(lateral)) * 0.22 + (rng() - 0.5) * 0.24;
    const fadeSpan = 0.18 + rng() * 0.24;
    const hairWidth = (1.1 + rng() * 2.2) * (1.12 - Math.abs(lateral) * 0.34);
    const hairSeed = rng() * 120;
    const splayAmp = Math.abs(lateral) > 0.6 ? (Math.sign(lateral) * rng() * 0.30) : (rng() - 0.5) * 0.08;
    const startIdx = Math.floor(rng() * 4);
    const endIdx = Math.min(steps, Math.floor(steps * (0.64 + rng() * 0.36)));

    let prevX = null;
    let prevY = null;
    for (let i = startIdx; i <= endIdx; i++) {
      const pt = spine[i];
      const u = pt.u;
      const streakNoise = valueNoise2D(u * 13 + hairSeed, h * 0.67);
      const inkLevel = Math.max(0, Math.min(1, 1 - (u - dryPoint) / fadeSpan));

      const lift = u > 0.68 ? (u - 0.68) / 0.32 : 0;
      const offset = (lateral + splayAmp * lift) * pt.width * (0.96 + (streakNoise - 0.5) * 0.12);
      const hx = pt.x + pt.nx * offset;
      const hy = pt.y + pt.ny * offset;

      const tooth = paperTooth(hx, hy);
      // Continuous flying-white dropout along paper ridges as the brush lifts & runs dry
      const visible = inkLevel > 0.05 && (inkLevel * 0.76 + streakNoise * 0.34 + tooth * 0.16 > 0.58);

      if (visible && prevX !== null) {
        const tailTaper = u > 0.84 ? Math.max(0.22, 1 - (u - 0.84) / 0.16) : 1.0;
        const alpha = Math.min(0.84, (0.22 + 0.58 * inkLevel) * (0.72 + 0.28 * tooth) * tailTaper);
        ctx.strokeStyle = `rgba(22, 19, 17, ${alpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(0.65, hairWidth * (0.55 + 0.55 * inkLevel) * tailTaper);
        ctx.beginPath();
        ctx.moveTo(prevX, prevY);
        ctx.lineTo(hx, hy);
        ctx.stroke();
      }
      prevX = hx;
      prevY = hy;
    }
  }

  // Tangential dry-tail sumi flick droplets
  for (let i = 0; i < 16; i++) {
    const idx = Math.floor(steps * (0.70 + rng() * 0.29));
    const pt = spine[idx];
    const scatter = (rng() - 0.5) * pt.width * 2.5;
    const fwd = (rng() - 0.15) * 36;
    const dx = pt.x + pt.nx * scatter + pt.tx * fwd;
    const dy = pt.y + pt.ny * scatter + pt.ty * fwd;
    const dr = 0.8 + rng() * 2.5;
    ctx.fillStyle = `rgba(20, 17, 15, ${(0.28 + rng() * 0.45).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function depositPathWetInk(field, samples, { channel, amount, radius, wet, ageMin = 1.0, ageMax = 1.0, maxCap = 1.48 }) {
  if (!samples || samples.length < 2) return;
  for (let i = 0; i < samples.length; i += 2) {
    const pt = samples[i];
    const frac = i / (samples.length - 1);
    const taper = frac < 0.06 ? 0.55 + (frac / 0.06) * 0.45 : frac > 0.88 ? Math.max(0.35, 1 - (frac - 0.88) / 0.12) : 1.0;
    const dashScale = pt.dash ? 0.62 : 1.0;
    const age = ageMin + (ageMax - ageMin) * Math.pow(frac, 1.35);
    const payload = { wet: wet * (pt.dash ? 0.5 : 1.0) * (0.55 + 0.45 * age), maxCap };
    payload[channel] = amount * taper * dashScale * age;
    field.deposit(pt.x, pt.y, radius * taper * dashScale * (0.78 + 0.22 * age), payload);
  }
}

function paintCrispPathBristles(ctx, samples, opts, rng) {
  if (!samples || samples.length < 2) return;
  const {
    rgb = [20, 18, 16],
    numHairs = 26,
    radius = 9,
    baseAlpha = 0.46,
    inkDecay = 0.0007,
    kasureBoost = 1.1,
    splatterChance = 0.0,
    ageMin = 1.0,
    ageMax = 1.0
  } = opts;

  const [cr, cg, cb] = rgb;
  const hairs = [];
  const start = samples[0];
  for (let i = 0; i < numHairs; i++) {
    const a = rng() * Math.PI * 2;
    const r = Math.pow(rng(), 0.6) * radius;
    const ox = Math.cos(a) * r;
    const oy = Math.sin(a) * r;
    hairs.push({
      ox, oy,
      x: start.x + ox, y: start.y + oy,
      px: start.x + ox, py: start.y + oy,
      ink: 0.72 + rng() * 0.36,
      weight: 0.65 + rng() * 1.1
    });
  }

  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.lineCap = 'round';
  const total = samples.length;

  for (let idx = 1; idx < total; idx++) {
    const pt = samples[idx];
    const prev = samples[idx - 1];
    const frac = idx / (total - 1);
    const stepLen = Math.hypot(pt.x - prev.x, pt.y - prev.y);
    const age = ageMin + (ageMax - ageMin) * Math.pow(frac, 1.35);

    let pressure = 1.0;
    if (frac < 0.07) pressure *= 0.45 + (frac / 0.07) * 0.55;
    if (frac > 0.84) pressure *= Math.max(0.22, 1 - ((frac - 0.84) / 0.16) * 0.78);
    if (pt.dash) pressure *= 0.62;

    const dryness = Math.min(1.4, (pt.dash ? 0.55 : 0) + (stepLen * 0.028) * kasureBoost + (1 - age) * 0.38);

    if (splatterChance > 0 && age > 0.42 && (pt.dash || dryness > 0.68) && rng() < splatterChance * age) {
      const ang = Math.atan2(pt.y - prev.y, pt.x - prev.x) + (rng() - 0.5) * 1.0;
      const dist = radius * (0.9 + rng() * 2.4);
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${((0.24 + rng() * 0.35) * age).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(pt.x + Math.cos(ang) * dist, pt.y + Math.sin(ang) * dist, 0.8 + rng() * 2.0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < hairs.length; i++) {
      const h = hairs[i];
      h.px = h.x;
      h.py = h.y;
      const spread = pressure * (1 + dryness * 0.15) * (0.78 + 0.22 * age);
      h.x += (pt.x + h.ox * spread - h.x) * 0.58;
      h.y += (pt.y + h.oy * spread - h.y) * 0.58;
      h.ink = Math.max(0.14, h.ink - inkDecay * (1 + dryness * 0.7));

      const tooth = paperTooth(h.x, h.y);
      const threshold = Math.max(0, (1 - h.ink) * 0.72 + dryness * 0.22 - 0.25);
      if (tooth < threshold) continue;

      const alpha = Math.min(0.76, baseAlpha * h.ink * (0.55 + tooth * 0.5) * age);
      if (alpha < 0.015) continue;
      ctx.strokeStyle = `rgba(${cr},${cg},${cb},${alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(0.55, h.weight * (0.62 + pressure * 0.48) * (0.74 + 0.26 * age));
      ctx.beginPath();
      ctx.moveTo(h.px, h.py);
      ctx.lineTo(h.x, h.y);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function depositBloodIntoField(field, x, y, dirX, dirZ, intensity, isPlayer, rng) {
  field.deposit(x, y, (18 + rng() * 10) * intensity, {
    blood: (isPlayer ? 0.95 : 0.78) * intensity,
    wet: Math.min(0.95, 0.72 * intensity)
  });
  const baseAngle = Math.atan2(dirZ, dirX);
  const splashes = 3 + Math.floor(intensity * 3);
  for (let i = 0; i < splashes; i++) {
    const a = baseAngle + (rng() - 0.5) * 0.9;
    const dist = (10 + rng() * 34) * intensity;
    field.deposit(x + Math.cos(a) * dist, y + Math.sin(a) * dist, (7 + rng() * 9) * Math.sqrt(intensity), {
      blood: 0.46 * intensity,
      wet: 0.55
    });
  }
}

function paintCrispBloodDroplets(ctx, x, y, dirX, dirZ, intensity, isPlayer, rng) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  const baseAngle = Math.atan2(dirZ, dirX);
  const count = Math.floor(8 + 16 * intensity);
  for (let i = 0; i < count; i++) {
    const a = baseAngle + (rng() - 0.5) * 1.15;
    const dist = (8 + rng() * 72) * intensity;
    const dx = x + Math.cos(a) * dist;
    const dy = y + Math.sin(a) * dist;
    const rx = (1.5 + rng() * 4.4) * Math.sqrt(intensity);
    const ry = rx * (0.34 + rng() * 0.44);

    ctx.save();
    ctx.translate(dx, dy);
    ctx.rotate(a);
    ctx.fillStyle = rng() < 0.52
      ? `rgba(${isPlayer ? 106 : 126}, 14, 18, ${(0.64 + rng() * 0.26).toFixed(3)})`
      : `rgba(164, 24, 26, ${(0.52 + rng() * 0.30).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// Clean razor katana slice through the dried washi paper & ink (perfect uncontested kills inlaid with kintsugi gold!)
function drawPaperSlice(ctx, x, y, dirX, dirZ, lethal, isBoss, perfectCut, rng) {
  const isPerfect = Boolean(lethal && perfectCut);
  const halfLen = isPerfect
    ? (isBoss ? (76 + rng() * 14) : (60 + rng() * 14))
    : isBoss
      ? (52 + rng() * 12)
      : lethal
        ? (34 + rng() * 12)
        : (16 + rng() * 7);
  const nx = -dirZ;
  const ny = dirX;
  const x0 = x - dirX * halfLen;
  const y0 = y - dirZ * halfLen;
  const x1 = x + dirX * halfLen;
  const y1 = y + dirZ * halfLen;
  // Graceful sweeping iai curve on perfect cuts; taut straight razor slit on normal/glancing cuts
  const bowSign = rng() < 0.5 ? 1 : -1;
  const bow = isPerfect ? bowSign * (10 + rng() * 6) : (rng() - 0.5) * (lethal ? 5 : 3);
  const mx = x + nx * bow;
  const my = y + ny * bow;

  ctx.save();
  ctx.lineCap = 'round';

  if (!lethal) {
    // Subtle, quiet grazing hairline so non-lethal scratches never compete with kills
    const grazeGrad = ctx.createLinearGradient(x0, y0, x1, y1);
    grazeGrad.addColorStop(0.0, 'rgba(38, 24, 14, 0)');
    grazeGrad.addColorStop(0.3, 'rgba(38, 24, 14, 0.32)');
    grazeGrad.addColorStop(0.7, 'rgba(38, 24, 14, 0.32)');
    grazeGrad.addColorStop(1.0, 'rgba(38, 24, 14, 0)');
    ctx.strokeStyle = grazeGrad;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(mx, my, x1, y1);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (isPerfect) {
    // Perfect Cut (enemy never parried once): slender, needle-tapered kintsugi gold-leaf slit + fine maki-e dust!
    const traceTaperedArc = (maxHalfW, offN = 0) => {
      const steps = 18;
      const topPts = [];
      const botPts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const omt = 1 - t;
        const px = omt * omt * x0 + 2 * omt * t * mx + t * t * x1;
        const py = omt * omt * y0 + 2 * omt * t * my + t * t * y1;
        // Local tangent -> perpendicular normal for exact razor taper to 0px needle tips
        const tx = 2 * omt * (mx - x0) + 2 * t * (x1 - mx);
        const ty = 2 * omt * (my - y0) + 2 * t * (y1 - my);
        const tlen = Math.hypot(tx, ty) || 1;
        const lnx = -ty / tlen;
        const lny = tx / tlen;
        const hw = maxHalfW * Math.pow(Math.sin(t * Math.PI), 0.85);
        topPts.push([px + lnx * (offN + hw), py + lny * (offN + hw)]);
        botPts.push([px + lnx * (offN - hw), py + lny * (offN - hw)]);
      }
      ctx.beginPath();
      ctx.moveTo(topPts[0][0], topPts[0][1]);
      for (let i = 1; i <= steps; i++) ctx.lineTo(topPts[i][0], topPts[i][1]);
      for (let i = steps - 1; i >= 0; i--) ctx.lineTo(botPts[i][0], botPts[i][1]);
      ctx.closePath();
    };

    // 1. Crisp dark sumi shadow/slit edge offset cleanly to one side so it frames the gold without covering it!
    const rimShadow = ctx.createLinearGradient(x0, y0, x1, y1);
    rimShadow.addColorStop(0.0, 'rgba(20, 12, 7, 0.10)');
    rimShadow.addColorStop(0.16, 'rgba(18, 11, 6, 0.86)');
    rimShadow.addColorStop(0.84, 'rgba(18, 11, 6, 0.86)');
    rimShadow.addColorStop(1.0, 'rgba(20, 12, 7, 0.10)');
    ctx.fillStyle = rimShadow;
    traceTaperedArc(1.65, 1.05);
    ctx.fill();

    // 2. Uncovered slender burnished ochre-gold kintsugi inlay painted cleanly ON TOP (~3.4px center max)
    const goldBody = ctx.createLinearGradient(x0, y0, x1, y1);
    goldBody.addColorStop(0.0, 'rgba(182, 118, 16, 0.18)');
    goldBody.addColorStop(0.14, 'rgba(190, 126, 18, 0.98)');
    goldBody.addColorStop(0.50, 'rgba(236, 178, 42, 1.0)');
    goldBody.addColorStop(0.86, 'rgba(190, 126, 18, 0.98)');
    goldBody.addColorStop(1.0, 'rgba(182, 118, 16, 0.18)');
    ctx.fillStyle = goldBody;
    traceTaperedArc(1.75, -0.35);
    ctx.fill();

    // 3. Hairline metallic gold-leaf sheen along the bright top ridge of the gold vein
    const goldSheen = ctx.createLinearGradient(x0, y0, x1, y1);
    goldSheen.addColorStop(0.0, 'rgba(255, 242, 182, 0)');
    goldSheen.addColorStop(0.22, 'rgba(255, 238, 164, 0.84)');
    goldSheen.addColorStop(0.50, 'rgba(255, 250, 212, 0.98)');
    goldSheen.addColorStop(0.78, 'rgba(255, 238, 164, 0.84)');
    goldSheen.addColorStop(1.0, 'rgba(255, 242, 182, 0)');
    ctx.fillStyle = goldSheen;
    traceTaperedArc(0.55, -0.85);
    ctx.fill();

    // 4. Delicate maki-e gold leaf dust flecks scattered subtly along the arc
    const flecks = isBoss ? 9 : 6;
    for (let i = 0; i < flecks; i++) {
      const t = 0.16 + rng() * 0.68;
      const omt = 1 - t;
      const fx = omt * omt * x0 + 2 * omt * t * mx + t * t * x1;
      const fy = omt * omt * y0 + 2 * omt * t * my + t * t * y1;
      const spread = (rng() - 0.5) * 12;
      const gx = fx + nx * spread + (rng() - 0.5) * 3;
      const gy = fy + ny * spread + (rng() - 0.5) * 3;
      const gr = 0.8 + rng() * 1.1;
      ctx.fillStyle = rng() < 0.55
        ? `rgba(186, 124, 18, ${(0.70 + rng() * 0.25).toFixed(2)})`
        : `rgba(232, 178, 48, ${(0.65 + rng() * 0.28).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    return;
  }

  // Contested lethal kill: clean, monochrome sumi & raw-paper razor slit (distinct from gold perfect cuts)
  const shadGrad = ctx.createLinearGradient(x0, y0, x1, y1);
  shadGrad.addColorStop(0.0, 'rgba(34, 22, 12, 0)');
  shadGrad.addColorStop(0.22, 'rgba(34, 22, 12, 0.28)');
  shadGrad.addColorStop(0.78, 'rgba(34, 22, 12, 0.28)');
  shadGrad.addColorStop(1.0, 'rgba(34, 22, 12, 0)');
  ctx.strokeStyle = shadGrad;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(x0 + nx * 1.2, y0 + ny * 1.2);
  ctx.quadraticCurveTo(mx + nx * 1.4, my + ny * 1.4, x1 + nx * 1.2, y1 + ny * 1.2);
  ctx.stroke();

  const paperLip = ctx.createLinearGradient(x0, y0, x1, y1);
  paperLip.addColorStop(0.0, 'rgba(253, 248, 236, 0)');
  paperLip.addColorStop(0.18, 'rgba(253, 248, 236, 0.88)');
  paperLip.addColorStop(0.82, 'rgba(253, 248, 236, 0.88)');
  paperLip.addColorStop(1.0, 'rgba(253, 248, 236, 0)');
  ctx.strokeStyle = paperLip;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(x0 - nx * 1.2, y0 - ny * 1.2);
  ctx.quadraticCurveTo(mx - nx * 1.4, my - ny * 1.4, x1 - nx * 1.2, y1 - ny * 1.2);
  ctx.stroke();

  const slitGrad = ctx.createLinearGradient(x0, y0, x1, y1);
  slitGrad.addColorStop(0.0, 'rgba(26, 16, 10, 0)');
  slitGrad.addColorStop(0.16, 'rgba(22, 14, 9, 0.94)');
  slitGrad.addColorStop(0.84, 'rgba(22, 14, 9, 0.94)');
  slitGrad.addColorStop(1.0, 'rgba(26, 16, 10, 0)');
  ctx.strokeStyle = slitGrad;
  ctx.lineWidth = 1.55;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(mx, my, x1, y1);
  ctx.stroke();

  ctx.restore();
}

function drawParrySpark(ctx, x, y, rng) {
  ctx.save();
  ctx.lineCap = 'round';
  const rays = 4 + Math.floor(rng() * 2);
  const baseA = rng() * Math.PI * 2;
  for (let i = 0; i < rays; i++) {
    // Evenly spaced with slight organic jitter so it reads immediately as a steel-on-steel clash spark
    const a = baseA + (i / rays) * Math.PI * 2 + (rng() - 0.5) * 0.45;
    const d0 = 2.0 + rng() * 2.2;
    const d1 = d0 + 4.5 + rng() * 9.5;
    ctx.strokeStyle = i % 2 === 0
      ? `rgba(68, 84, 108, ${(0.58 + rng() * 0.28).toFixed(3)})`
      : `rgba(98, 114, 134, ${(0.48 + rng() * 0.28).toFixed(3)})`;
    ctx.lineWidth = 0.9 + rng() * 0.9;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * d0, y + Math.sin(a) * d0);
    ctx.lineTo(x + Math.cos(a) * d1, y + Math.sin(a) * d1);
    ctx.stroke();
  }
  // Tiny tempered-steel clash pinpoint at center
  ctx.fillStyle = 'rgba(72, 88, 112, 0.78)';
  ctx.beginPath();
  ctx.arc(x, y, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// Precomputed ISO/IEC 18004 QR Version 3-M (29x29) for https://mostlymaths.net/tsuba (works 100% offline!)
const TSUBA_QR_ROWS = [
  '#######..#..#..##..##.#######',
  '#.....#..#..#.......#.#.....#',
  '#.###.#.#.#.#.#.#.#.#.#.###.#',
  '#.###.#.#.##....###...#.###.#',
  '#.###.#.##.#####.####.#.###.#',
  '#.....#.#.##.#####....#.....#',
  '#######.#.#.#.#.#.#.#.#######',
  '........##.#.#.#...##........',
  '#.#####....#..##.#.#..#####..',
  '.#..#..####.#..##..######...#',
  '.....##.###.#.........#.#....',
  '#.###..##..#..#.#.####.###.#.',
  '.#.##.#.###.#...##.#...#.##..',
  '#.#..#..#..#.###...#..###...#',
  '.#.#..#####.#######.####.##..',
  '###..#.#.###.#.#...#....#..#.',
  '#.###.####.#..##.#..#..#.##..',
  '######.#...##..##..######.#.#',
  '#.######.#............##..#..',
  '#.#.##.##..##.#.#......#...#.',
  '#..##.##...##...##.######.###',
  '........####.###..#.#...#####',
  '#######..############.#.###..',
  '#.....#.#.##.#.#..###...#....',
  '#.###.#.#..##.##.#..#####.#.#',
  '#.###.#.#....#.##.#......##..',
  '#.###.#.#.##.##...##.#######.',
  '#.....#...#...#.#..###.###.#.',
  '#######.###.##....##...#..#..'
];

// Vermilion red-seal QR chop (matching ~/code/bonsai/llm/haiku/sumi.js style) -> https://mostlymaths.net/tsuba
function drawHankoSeal(ctx, cx, cy, size, rng) {
  const n = TSUBA_QR_ROWS.length;
  const pad = Math.max(8, Math.round(size * 0.085));
  const inner = size - pad * 2;
  const cell = inner / n;
  const half = size * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.03);
  ctx.translate(-half, -half);

  // Soft washi paper backing so vermilion QR modules stay high-contrast & effortlessly scannable
  ctx.fillStyle = 'rgba(248, 243, 232, 0.90)';
  ctx.beginPath();
  ctx.roundRect(0, 0, size, size, 6);
  ctx.fill();

  // Carved vermilion hanko frame
  ctx.strokeStyle = 'rgba(166, 32, 24, 0.90)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(2, 2, size - 4, size - 4, 5);
  ctx.stroke();

  // Vermilion QR modules
  ctx.fillStyle = '#9e1f18';
  for (let r = 0; r < n; r++) {
    const row = TSUBA_QR_ROWS[r];
    for (let c = 0; c < n; c++) {
      if (row.charCodeAt(c) === 35) {
        ctx.fillRect(pad + c * cell, pad + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }

  ctx.restore();
}

// Authoritative registry of all 18 Swordmaster Collector Seals (all earned strictly within Waves 1–10!)
export const SEAL_CATALOG = [
  { id: 'musashi',    kanji: '武蔵',  label: 'MUSASHI',    shape: 'oval',      color: '#9c2519', inverted: false, hint: 'Beat Wave 10 with Bokken + Zanshin' },
  { id: 'muramasa',   kanji: '妖刀',  label: 'MURAMASA',   shape: 'cartouche', color: '#7d0e15', inverted: true,  hint: 'Beat Wave 10 wielding cursed Muramasa' },
  { id: 'kojiro',     kanji: '小次郎', label: 'KOJIRŌ',     shape: 'tall',      color: '#1f3c6b', inverted: false, hint: 'Beat Wave 10 with Nodachi + Swallow Reversal' },
  { id: 'one_cut',    kanji: '一太刀', label: 'ONE CUT',    shape: 'tall',      color: '#9c6a16', inverted: true,  hint: 'Beat Wave 10 carrying cursed One Cut' },
  { id: 'unbroken',   kanji: '不屈',  label: 'UNBROKEN',   shape: 'circle',    color: '#8f5d16', inverted: false, hint: 'Beat Wave 10 without using Bind Wounds' },
  { id: 'gale',       kanji: '疾風',  label: 'GALE',       shape: 'oval',      color: '#1f5466', inverted: true,  hint: 'Beat Wave 10 in under 3 minutes' },
  { id: 'purist',     kanji: '無銘',  label: 'PURIST',     shape: 'square',    color: '#2b241e', inverted: false, hint: 'Beat Wave 10 with starting Katana & zero cards' },
  { id: 'duo_master', kanji: '二対一', label: '2v1',        shape: 'tall',      color: '#1e5c3d', inverted: false, hint: 'Beat Wave 10 in 2v1 Duo Mode' },
  { id: 'master',     kanji: '達人',  label: 'MASTER',     shape: 'square',    color: '#1e3a5f', inverted: true,  hint: 'Beat Wave 10 on Master (+鎧 with Plate)' },
  { id: 'kensei',     kanji: '剣聖',  label: 'KENSEI',     shape: 'square',    color: '#8a1218', inverted: true,  hint: 'Beat Wave 10 on Kensei (+鎧 with Plate)' },
  { id: 'shura',      kanji: '修羅',  label: 'SHURA',      shape: 'square',    color: '#126378', inverted: true,  isPlateMastery: true, hint: 'Beat Wave 10 with Plate ON (any tier)' },
  { id: 'kabutowari', kanji: '兜割',  label: 'KABUTOWARI', shape: 'tall',      color: '#145a74', inverted: false, hint: 'Fell an armored boss via a shattered Kabuto breach (Waves 1–10)' },
  { id: 'pinpoint',   kanji: '一点',  label: 'PINPOINT',   shape: 'circle',    color: '#186b7a', inverted: false, hint: 'Slay 6 armored rivals shattering only 1 plate each (Waves 1–10)' },
  { id: 'unmade',     kanji: '全砕',  label: 'UNMADE',     shape: 'cartouche', color: '#1a4c6e', inverted: true,  hint: 'Shatter all 6 plates on one rival before felling them (Waves 1–10)' },
  { id: 'breeze',     kanji: '微風',  label: 'BREEZE',     shape: 'circle',    color: '#386f66', inverted: false, hint: 'Reach Wave 5 without taking a single hit' },
  { id: 'flawless',   kanji: '無傷',  label: 'FLAWLESS',   shape: 'circle',    color: '#b5841d', inverted: true,  hint: 'Beat Wave 10 without taking a single hit' },
  { id: 'flow',       kanji: '無碍',  label: 'FLOW',       shape: 'oval',      color: '#a87618', inverted: true,  hint: '5 consecutive uncontested kills within Waves 1–10' },
  { id: 'aiuchi',     kanji: '相討',  label: 'AIUCHI',     shape: 'cartouche', color: '#7a1622', inverted: true,  hint: 'Fell a rival on the blow that slays you (Waves 1–10)' }
];

const SEAL_BY_ID = new Map(SEAL_CATALOG.map((s) => [s.id, s]));

// Secret historical Swordmaster collector seals stamped onto exported scrolls!
export function getVictorySeals(combat) {
  const snap = combat?.victorySnapshot || (
    (combat?.victoryTriggered && combat?.player?.hp > 0)
      ? {
          blade: combat.player?.build?.blade || 'katana',
          passives: [...(combat.player?.build?.passives || [])],
          duoMode: Boolean(combat.duoMode),
          difficulty: combat.difficulty || 'normal',
          armorMode: Boolean(combat.armorMode),
          damageTaken: combat.stats?.damageTaken ?? 1,
          cardsTaken: combat.stats?.cardsTaken ?? 1,
          usedBindWounds: Boolean(combat.stats?.usedBindWounds),
          elapsed: combat.elapsed || 999
        }
      : null
  );

  const seals = [];
  const push = (id, overrides = null) => {
    const s = SEAL_BY_ID.get(id);
    if (s) seals.push(overrides ? { ...s, ...overrides } : s);
  };

  if (snap) {
    const passives = new Set(snap.passives || []);
    const armored = Boolean(snap.armorMode);

    if (snap.blade === 'bokken' && passives.has('zanshin')) push('musashi');
    if (snap.blade === 'muramasa') push('muramasa');
    if (snap.blade === 'nodachi' && passives.has('swallow_reversal')) push('kojiro');
    if (passives.has('one_cut')) push('one_cut');
    if (!snap.usedBindWounds) push('unbroken');
    if (typeof snap.elapsed === 'number' && snap.elapsed > 0 && snap.elapsed <= 180) push('gale');
    if (snap.blade === 'katana' && passives.size === 0 && snap.cardsTaken === 0) push('purist');
    if (snap.duoMode) push('duo_master');

    // Difficulty Seal + optional Luminous Plate (+鎧) seal modifier!
    if (snap.difficulty === 'master') {
      push('master', armored ? { armoredMod: true, armoredTier: 'master', label: 'MASTER + 鎧' } : null);
    } else if (snap.difficulty === 'kensei') {
      push('kensei', armored ? { armoredMod: true, armoredTier: 'kensei', label: 'KENSEI + 鎧' } : null);
    } else if (armored) {
      push('shura', { kanji: '浪人', label: 'RONIN + 鎧', color: '#7a5216', armoredMod: true, armoredTier: 'normal' });
    }

    if ((snap.damageTaken ?? 1) === 0) push('flawless');
  }

  // Plate-mastery achievements (strictly within Waves 1–10)
  if (combat?.kabutowariEarned) push('kabutowari');
  if (combat?.pinpointEarned) push('pinpoint');
  if (combat?.unmadeEarned) push('unmade');

  // Breeze: Reached Wave 5 without taking a single hit (strictly within Waves 1–10)
  if (combat?.breezeEarned || (!combat?.endlessMode && (combat?.wave || 1) >= 5 && (combat?.wave || 1) <= 10 && (combat?.stats?.damageTaken ?? 1) === 0)) {
    push('breeze');
  }

  // Aiuchi (Mutual Strike): Killed an enemy at the exact same moment you fell within Waves 1–10
  if (combat?.aiuchiEarned) {
    push('aiuchi');
  }

  // Flow (Unobstructed): 5 consecutive uncontested kills earned strictly within Waves 1–10
  if (combat?.flowSealEarned) {
    push('flow');
  }

  return seals;
}

// Hand-carved museum yūin / menkyo collector chop stamped into the upper margins of the Xuan scroll
function drawCollectorSeal(ctx, seal, cx, cy, rng) {
  const chars = Array.from(seal.kanji || '');
  const isThree = chars.length >= 3;
  const w = seal.shape === 'circle' ? 78 : seal.shape === 'square' ? 74 : seal.shape === 'oval' ? 66 : 62;
  const h = seal.shape === 'circle' ? 78 : seal.shape === 'square' ? 74 : isThree ? 106 : 92;
  const tilt = (rng() - 0.5) * 0.08 - 0.02;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);

  const traceShape = (inset = 0) => {
    const rw = w - inset * 2;
    const rh = h - inset * 2;
    ctx.beginPath();
    if (seal.shape === 'oval') {
      ctx.ellipse(0, 0, rw * 0.5, rh * 0.5, 0, 0, Math.PI * 2);
    } else if (seal.shape === 'circle') {
      ctx.arc(0, 0, rw * 0.5, 0, Math.PI * 2);
    } else {
      ctx.roundRect(-rw * 0.5, -rh * 0.5, rw, rh, seal.shape === 'cartouche' ? 12 : 6);
    }
  };

  if (seal.inverted) {
    // Hakubun (carved white characters on solid crimson/gold seal ink)
    ctx.fillStyle = seal.color;
    ctx.globalAlpha = 0.90;
    traceShape(0);
    ctx.fill();
    ctx.globalAlpha = 1.0;

    ctx.strokeStyle = 'rgba(244, 236, 218, 0.58)';
    ctx.lineWidth = 1.4;
    traceShape(4.5);
    ctx.stroke();
  } else {
    // Shubun (carved colored characters inside double-rimmed seal border)
    ctx.fillStyle = 'rgba(248, 242, 228, 0.42)';
    traceShape(0);
    ctx.fill();

    ctx.strokeStyle = seal.color;
    ctx.globalAlpha = 0.90;
    ctx.lineWidth = 3.2;
    traceShape(0);
    ctx.stroke();

    ctx.lineWidth = 1.1;
    traceShape(5.2);
    ctx.stroke();
    ctx.globalAlpha = 1.0;
  }

  // Vertical classical calligraphy kanji stacked inside the seal
  const fontSize = isThree ? 23 : 28;
  ctx.font = `700 ${fontSize}px "Hiragino Mincho ProN", "Yu Mincho", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = seal.inverted ? '#f4ecda' : seal.color;
  const stepY = isThree ? 27 : 32;
  const startY = -((chars.length - 1) * stepY) * 0.5 + 1;
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], 0, startY + i * stepY);
  }

  // Organic dry-stamp paper tooth specks so the seal sits naturally in the Xuan paper fibers
  ctx.fillStyle = 'rgba(238, 226, 202, 0.52)';
  for (let i = 0; i < 28; i++) {
    const sx = (rng() - 0.5) * (w - 6);
    const sy = (rng() - 0.5) * (h - 6);
    ctx.fillRect(sx, sy, 1.4 + rng() * 1.8, 1.2 + rng() * 1.6);
  }

  // Luminous Plate (+鎧) seal modifier: spirit-teal outer frame + carved 鎧 corner counter-stamp!
  if (seal.armoredMod) {
    ctx.strokeStyle = '#12738c';
    ctx.globalAlpha = 0.88;
    ctx.lineWidth = 2.4;
    traceShape(-4.2);
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    const bx = w * 0.44;
    const by = -h * 0.42;
    ctx.save();
    ctx.translate(bx, by);
    ctx.beginPath();
    ctx.arc(0, 0, 15.5, 0, Math.PI * 2);
    ctx.fillStyle = '#106980';
    ctx.fill();
    ctx.lineWidth = 2.0;
    ctx.strokeStyle = '#f4ecda';
    ctx.stroke();
    ctx.font = '700 16px "Hiragino Mincho ProN", "Yu Mincho", Georgia, serif';
    ctx.fillStyle = '#f4ecda';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('鎧', 0, 1);
    ctx.restore();
  }

  // Tiny crisp English honorific subtitle cleanly beneath the stamp
  ctx.rotate(-tilt * 0.6);
  ctx.font = '700 12px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
  ctx.fillStyle = seal.color;
  ctx.globalAlpha = 0.80;
  ctx.fillText(seal.label, 0, h * 0.5 + 15);

  ctx.restore();
}

// Crisp minimalist sumi-e ink glyphs paired with kanji on the colophon stats line
function drawStatGlyph(ctx, kind, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'wave') {
    // Two curling ukiyo-e / brushstroke wave crests
    ctx.strokeStyle = 'rgba(54, 42, 30, 0.86)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-10, 3);
    ctx.bezierCurveTo(-6, -7, 0, -7, 3, -1);
    ctx.bezierCurveTo(5, 3, 9, 2, 10, -2);
    ctx.stroke();

    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(54, 42, 30, 0.66)';
    ctx.beginPath();
    ctx.moveTo(-9, 8);
    ctx.bezierCurveTo(-4, 1, 2, 1, 5, 5);
    ctx.bezierCurveTo(7, 8, 10, 7, 11, 4);
    ctx.stroke();
  } else if (kind === 'victory') {
    // Vermilion rising crest for Victory
    ctx.strokeStyle = 'rgba(158, 36, 28, 0.90)';
    ctx.fillStyle = 'rgba(158, 36, 28, 0.85)';
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 6.5, Math.sin(a) * 6.5);
      ctx.lineTo(Math.cos(a) * 10, Math.sin(a) * 10);
      ctx.stroke();
    }
  } else if (kind === 'cuts') {
    // Diagonal curved katana blade + tiny tsuba handguard + crimson nick
    ctx.strokeStyle = 'rgba(46, 36, 26, 0.90)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-9, 9);
    ctx.quadraticCurveTo(0, -1, 10, -9);
    ctx.stroke();
    // Hilt & tsuba guard
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-7, 3);
    ctx.lineTo(-2, 8);
    ctx.stroke();
    // Subtle crimson slash glint at the edge
    ctx.fillStyle = 'rgba(154, 30, 26, 0.85)';
    ctx.beginPath();
    ctx.arc(6.5, -2.5, 2.0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'parry') {
    // Crisp 4-point shiny steel clash glint in burnished gold + bright core
    ctx.fillStyle = 'rgba(182, 126, 28, 0.94)';
    ctx.beginPath();
    const outer = 11.2;
    const inner = 2.5;
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? outer : inner;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();

    // Diagonal secondary micro-rays for extra steel sparkle
    ctx.strokeStyle = 'rgba(182, 126, 28, 0.62)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * 0.25 + (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 3.2, Math.sin(a) * 3.2);
      ctx.lineTo(Math.cos(a) * 6.8, Math.sin(a) * 6.8);
      ctx.stroke();
    }

    // Warm ivory highlight pin at center
    ctx.fillStyle = 'rgba(255, 249, 224, 0.95)';
    ctx.beginPath();
    ctx.arc(0, 0, 2.0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'time') {
    // Minimalist ink hourglass
    ctx.strokeStyle = 'rgba(68, 52, 36, 0.82)';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-6, -8);
    ctx.lineTo(6, -8);
    ctx.moveTo(-6, 8);
    ctx.lineTo(6, 8);
    ctx.moveTo(-5, -8);
    ctx.lineTo(5, 8);
    ctx.moveTo(5, -8);
    ctx.lineTo(-5, 8);
    ctx.stroke();
  }

  ctx.restore();
}

export function renderRunScroll(combat, quote = '') {
  const W = 1200;
  const H = 1500;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');

  const seed = Math.floor((combat.elapsed || 1) * 1000) ^ (combat.kills * 7919) ^ (combat.stats.parries * 104729) ^ (combat.wave * 313);
  const rng = makeRng(seed);

  // 1. Hand-made Xuan / Washi rice paper base
  drawWashiPaper(ctx, W, H, rng);

  const victorySeals = getVictorySeals(combat);
  const hasSeals = victorySeals.length > 0;
  const cx = W * 0.5;
  const cy = hasSeals ? 682 : 635;
  const ensoR = hasSeals ? 412 : 428;
  const trace = combat.runTrace || {};
  const arenaR = trace.arenaRadius || 6.9;
  const scale = (ensoR * 0.84) / arenaR;
  const toCanvas = (pt) => ({
    x: cx + pt.x * scale,
    y: cy + pt.z * scale,
    dash: Boolean(pt.dash),
    flow: Boolean(pt.flow)
  });

  // 2. Physical Xuan-paper wet capillary diffusion & optical pigment absorption (360 x 450 grid)
  const field = new XuanPaperField(360, 450, W, H, seed);
  const ensoSpine = buildEnsoSpine(cx, cy, ensoR, combat.wave || 1, rng);
  depositEnsoWetInk(field, ensoSpine, rng);

  const smoothEnemyPaths = [];
  let hasDuoPaths = false;
  let hasSoloPaths = false;
  let totalPathSamples = 0;
  for (const ep of (trace.enemyPaths || [])) {
    if (!ep.points || ep.points.length < 2) continue;
    const smooth = sampleSmoothSpline(ep.points.map(toCanvas), 4.0);
    const isDuo = Boolean(ep.isDuo);
    if (isDuo) hasDuoPaths = true;
    else hasSoloPaths = true;
    totalPathSamples += smooth.length;
    smoothEnemyPaths.push({ ep, smooth, isDuo });
  }

  let smoothPlayer = null;
  if (trace.playerPath && trace.playerPath.length >= 2) {
    smoothPlayer = sampleSmoothSpline(trace.playerPath.map(toCanvas), 3.5);
    totalPathSamples += smoothPlayer.length;
  }

  // Adaptive ink thinning + chronological "old ink" fading so epic 30+ kill Victory runs stay airy & calligraphic!
  const crowding = Math.max(0, Math.min(1, (totalPathSamples - 450) / 2200));
  const densityScale = 1.0 - crowding * 0.58; // 1.0 on short duels -> 0.42 on massive runs
  const radiusScale = 1.0 - crowding * 0.28;  // 1.0 -> 0.72 thinner strokes on dense runs
  const hairScale = 1.0 - crowding * 0.36;    // fewer stacked bristles so center never turns into a black slab
  const pathWetCap = 1.55 - crowding * 0.45;  // soft sumi ceiling inside arena (Ensō still hits full 3.2!)

  const enemyCount = smoothEnemyPaths.length;
  for (let i = 0; i < enemyCount; i++) {
    const item = smoothEnemyPaths[i];
    const { ep, smooth, isDuo } = item;
    const eProg = enemyCount > 1 ? i / (enemyCount - 1) : 1;
    // Older rivals fade softly into misty usuzumi washes; recent rivals & bosses stay crisp
    const minFloor = 1.0 - crowding * 0.80;
    const baseAge = minFloor + (1 - minFloor) * Math.pow(eProg, 1.45);
    item.age = Math.min(1.0, baseAge + (ep.isBoss ? 0.18 : 0));

    depositPathWetInk(field, smooth, {
      channel: isDuo ? 'jade' : 'indigo',
      amount: (ep.isBoss ? 0.38 : 0.26) * densityScale,
      radius: (ep.isBoss ? 13.5 : 9.5) * radiusScale,
      wet: 0.74,
      ageMin: item.age * 0.82,
      ageMax: item.age,
      maxCap: pathWetCap
    });
  }

  const playerAgeMin = 1.0 - crowding * 0.82;
  if (smoothPlayer) {
    depositPathWetInk(field, smoothPlayer, {
      channel: 'sumi',
      amount: 0.32 * densityScale,
      radius: 10.5 * radiusScale,
      wet: 0.64,
      ageMin: playerAgeMin,
      ageMax: 1.0,
      maxCap: pathWetCap
    });
  }

  // Adaptive blood thinning on massive Endless runs (>35 splashes) so the center stays calligraphic instead of solid red!
  const bloodList = trace.blood || [];
  const bloodCount = bloodList.length;
  const bloodCrowding = Math.max(0, Math.min(1, (bloodCount - 35) / 110));
  const bloodFieldScale = bloodCount <= 35 ? 1.0 : Math.max(0.26, Math.sqrt(35 / bloodCount));
  for (let i = 0; i < bloodCount; i++) {
    const b = bloodList[i];
    const p = toCanvas(b);
    const prog = bloodCount > 1 ? i / (bloodCount - 1) : 1;
    // Older Endless blood washes dry/fade softly into the washi while recent kills & player hits stay vivid
    const ageFade = b.isPlayer ? 1.0 : (1.0 - bloodCrowding * 0.55 * (1 - prog * prog));
    depositBloodIntoField(field, p.x, p.y, b.dirX || 0, b.dirZ || 1, (b.intensity || 1) * bloodFieldScale * ageFade, Boolean(b.isPlayer), rng);
  }
  if (trace.deathPos) {
    const dp = toCanvas(trace.deathPos);
    depositBloodIntoField(field, dp.x, dp.y, 0, 1, 1.35, true, rng);
  }

  // Run multi-step anisotropic fiber diffusion + drying perimeter edge-darkening!
  field.diffuse(13);

  // Composite optically-absorbed wet movement/Ensō ink onto the rice paper via multiply
  const wetCanvas = field.toAbsorbedCanvas();
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(wetCanvas, 0, 0, W, H);
  ctx.restore();

  // 3. High-resolution crisp cefeng & feibai dry-brush hairs over the diffused wet wash
  paintEnsoFeibaiBristles(ctx, ensoSpine, rng);

  for (const { ep, smooth, isDuo, age } of smoothEnemyPaths) {
    const rgb = isDuo
      ? (ep.duoSlot ? [34, 98, 64] : [22, 74, 52])
      : (ep.isBoss ? [18, 42, 82] : [32, 66, 108]);
    paintCrispPathBristles(ctx, smooth, {
      rgb,
      numHairs: Math.max(8, Math.round((ep.isBoss ? 26 : 16) * hairScale)),
      radius: (ep.isBoss ? 10.5 : 7.2) * radiusScale,
      baseAlpha: (ep.isBoss ? 0.36 : 0.28) * (0.48 + 0.52 * densityScale),
      inkDecay: 0.0008,
      kasureBoost: 0.85,
      ageMin: age * 0.82,
      ageMax: age
    }, rng);
  }

  if (smoothPlayer) {
    paintCrispPathBristles(ctx, smoothPlayer, {
      rgb: [18, 16, 14],
      numHairs: Math.max(12, Math.round(26 * hairScale)),
      radius: 9.2 * radiusScale,
      baseAlpha: 0.42 * (0.48 + 0.52 * densityScale),
      inkDecay: 0.00045,
      kasureBoost: 1.2,
      splatterChance: 0.08 * densityScale,
      ageMin: playerAgeMin,
      ageMax: 1.0
    }, rng);

    // Whisper-thin burnished gold kintsugi thread linking footsteps taken during a 3+ uncontested kill Flow streak
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    let inRun = false;
    ctx.beginPath();
    for (let i = 1; i < smoothPlayer.length; i++) {
      const prev = smoothPlayer[i - 1];
      const cur = smoothPlayer[i];
      if (cur.flow && prev.flow) {
        if (!inRun) {
          ctx.moveTo(prev.x, prev.y);
          inRun = true;
        }
        ctx.lineTo(cur.x, cur.y);
      } else {
        inRun = false;
      }
    }
    ctx.strokeStyle = 'rgba(198, 140, 26, 0.56)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(252, 232, 164, 0.48)';
    ctx.lineWidth = 0.7;
    ctx.stroke();
    ctx.restore();
  }

  // 4. Arterial crimson blood wash + crisp directional spray droplets layered CLEANLY ABOVE the dried movement ink!
  const bloodCanvas = field.toBloodOverlayCanvas();
  ctx.save();
  ctx.globalCompositeOperation = 'source-over';
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(bloodCanvas, 0, 0, W, H);
  ctx.restore();

  const dropKeepChance = bloodCount <= 40 ? 1.0 : Math.max(0.28, 40 / bloodCount);
  for (let i = 0; i < bloodCount; i++) {
    const b = bloodList[i];
    const isRecent = i >= bloodCount - 28;
    // On huge Endless runs, keep player wounds & recent waves crisp while thinning older droplet clusters so washi breathes
    if (!b.isPlayer && !isRecent && rng() > dropKeepChance) continue;
    const p = toCanvas(b);
    const dropScale = b.isPlayer ? 1.0 : (isRecent ? (1.0 - bloodCrowding * 0.25) : Math.max(0.45, bloodFieldScale));
    paintCrispBloodDroplets(ctx, p.x, p.y, b.dirX || 0, b.dirZ || 1, (b.intensity || 1) * dropScale, Boolean(b.isPlayer), rng);
  }
  if (trace.deathPos) {
    const dp = toCanvas(trace.deathPos);
    paintCrispBloodDroplets(ctx, dp.x, dp.y, 0, 1, 1.25, true, rng);
  }

  // 5. Antique-gold parry flicks where steel met cleanly
  for (const pr of (trace.parries || [])) {
    const p = toCanvas(pr);
    drawParrySpark(ctx, p.x, p.y, rng);
  }

  // 6. Physical razor slices cut right through the dried paper & soaked ink (kintsugi gold bevel on perfect unparried kills!)
  for (const sl of (trace.slashes || [])) {
    const p = toCanvas(sl);
    drawPaperSlice(ctx, p.x, p.y, sl.dirX || 1, sl.dirZ || 0, Boolean(sl.lethal), Boolean(sl.isBoss), Boolean(sl.perfectCut), rng);
  }

  // 7. Minimalist Japanese Colophon & Vermilion Hanko Seal
  const baseY = 1235;
  ctx.fillStyle = 'rgba(26, 20, 16, 0.88)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '700 44px "Hiragino Mincho ProN", "Yu Mincho", Georgia, serif';
  ctx.fillText('T S U B A', 110, baseY);

  // Hand-drawn ink stat glyphs paired with kanji + figures so every metric reads at a glance
  const isVictory = Boolean(combat.victoryTriggered && combat.player.hp > 0);
  const baseDiffTag = combat.difficulty === 'kensei' ? '剣聖' : combat.difficulty === 'master' ? '達人' : (combat.armorMode ? '浪人' : '');
  const diffTag = baseDiffTag ? ` · ${baseDiffTag}${combat.armorMode ? '+鎧' : ''}` : '';
  const statItems = [
    { kind: isVictory ? 'victory' : 'wave', text: (isVictory ? '勝 VICTORY' : `波 ${combat.wave || 1}`) + diffTag },
    { kind: 'cuts', text: `斬 ${combat.kills || 0}` },
    { kind: 'parry', text: `見切 ${combat.stats?.parries || 0}` },
    { kind: 'time', text: `${(combat.elapsed || 0).toFixed(1)}s` }
  ];
  const statY = baseY + 46;
  ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
  let curX = 110;
  for (let i = 0; i < statItems.length; i++) {
    const item = statItems[i];
    if (i > 0) {
      ctx.fillStyle = 'rgba(92, 74, 54, 0.50)';
      ctx.fillText('·', curX, statY);
      curX += ctx.measureText('·').width + 18;
    }
    drawStatGlyph(ctx, item.kind, curX + 10, statY - 7);
    curX += 28;
    ctx.fillStyle = 'rgba(72, 54, 38, 0.86)';
    ctx.fillText(item.text, curX, statY);
    curX += ctx.measureText(item.text).width + 18;
  }

  ctx.fillStyle = 'rgba(84, 68, 52, 0.64)';
  ctx.font = '500 17px -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif';
  const legend = hasDuoPaths && hasSoloPaths
    ? 'Sumi: You   ·   Indigo: 1v1   ·   Pine: 2v1   ·   Cuts & Blood: Steel met'
    : hasDuoPaths
      ? 'Sumi: Your steps   ·   Pine: 2v1 Rivals   ·   Cuts & Blood: Steel met'
      : 'Sumi: Your steps   ·   Indigo: Rivals   ·   Cuts & Blood: Steel met';
  ctx.fillText(legend, 110, baseY + 84);

  if (quote) {
    ctx.fillStyle = 'rgba(46, 36, 26, 0.72)';
    ctx.font = 'italic 22px Georgia, "Iowan Old Style", serif';
    ctx.fillText(`“${quote}”`, 110, baseY + 140, W - 260);
  }

  drawHankoSeal(ctx, W - 168, baseY + 46, 134, rng);

  // 8. Secret Swordmaster Collector Seals centered in a balanced top header row above the Ensō
  if (hasSeals) {
    const count = victorySeals.length;
    const spacing = count >= 8 ? 104 : count >= 6 ? 114 : 124;
    const startX = cx - ((count - 1) * spacing) * 0.5;
    const sealY = 104;
    for (let i = 0; i < count; i++) {
      drawCollectorSeal(ctx, victorySeals[i], startX + i * spacing, sealY, rng);
    }
  }

  return canvas;
}
