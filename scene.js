import * as THREE from 'three';

// Guarded toggle: keep 2v1 camera strictly centered on the focused rival (no flanker yaw tug)
const ENABLE_DUO_CAMERA_LEAN = false;

function createCurvedBladeGeometry(length = 1.02, width = 0.040, thickness = 0.012, curve = 0.055) {
  const segs = 16;
  // 2 width segments create a real katana shinogi (beveled ridge) so both flat bevels catch contrasting silver reflections!
  const geom = new THREE.BoxGeometry(width, length, thickness, 2, segs, 1);
  const pos = geom.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) + length * 0.5; // 0 at base, length at tip
    const t = y / length;
    let x = pos.getX(i);
    let z = pos.getZ(i);

    const tipTaper = t > 0.82 ? Math.max(0.06, 1 - (t - 0.82) / 0.18) : 1 - t * 0.16;
    const isCenterRidge = Math.abs(x) < width * 0.15;
    const isCuttingEdge = x < -width * 0.15;

    x *= tipTaper;
    if (isCenterRidge) {
      // Raised shinogi ridge along the middle of the blade
      z *= 1.45 * (1 - t * 0.42);
    } else if (isCuttingEdge) {
      // Razor-thin leading cutting edge
      z *= 0.12 * (1 - t * 0.45);
    } else {
      // Spine (mune)
      z *= 0.92 * (1 - t * 0.45);
    }

    const bend = curve * t * t;
    pos.setXYZ(i, x + bend, y, z);
  }
  geom.computeVertexNormals();
  return geom;
}

let _sharedHamonTex = null;
function getHamonRoughnessTexture() {
  if (_sharedHamonTex) return _sharedHamonTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const ctx = c.getContext('2d');
  // Base polished steel roughness (dark = very shiny mirror)
  ctx.fillStyle = '#222222';
  ctx.fillRect(0, 0, 128, 512);
  // Subtle vertical forging polish grain
  for (let i = 0; i < 90; i++) {
    const x = Math.random() * 128;
    ctx.fillStyle = `rgba(255,255,255,${0.03 + Math.random() * 0.05})`;
    ctx.fillRect(x, 0, 1.5, 512);
  }
  // Wavy traditional hamon temper line along the cutting edge (slightly frosted satin sheen)
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let y = 0; y <= 512; y += 8) {
    const wave = 34 + Math.sin(y * 0.065) * 9 + Math.sin(y * 0.17) * 4;
    ctx.lineTo(wave, y);
  }
  ctx.lineTo(0, 512);
  ctx.closePath();
  const grad = ctx.createLinearGradient(0, 0, 48, 0);
  grad.addColorStop(0, 'rgba(210,210,210,0.42)');
  grad.addColorStop(0.65, 'rgba(245,245,245,0.58)');
  grad.addColorStop(1, 'rgba(34,34,34,0)');
  ctx.fillStyle = grad;
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  _sharedHamonTex = tex;
  return tex;
}

export function buildKatana({ accentColor = 0xc9933b, bladeColor = 0xf4f7fc, wrapColor = 0x1a1e28, isPlayer = false } = {}) {
  const group = new THREE.Group();

  // Tsuka (handle)
  const handleMat = new THREE.MeshStandardMaterial({
    color: wrapColor,
    roughness: 0.85,
    metalness: 0.12
  });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.02, 0.28, 10), handleMat);
  handle.position.y = -0.14;
  handle.scale.set(1.15, 1, 0.72);
  group.add(handle);

  // Kashira (pommel cap)
  const metalAccent = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.35,
    metalness: 0.85
  });
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 10), metalAccent);
  pommel.position.y = -0.285;
  group.add(pommel);

  // Tsuba (handguard)
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.012, 18), metalAccent);
  tsuba.position.y = 0.004;
  tsuba.scale.set(1.08, 1, 0.92);
  group.add(tsuba);

  // Habaki (blade collar)
  const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.032, 0.016), metalAccent);
  habaki.position.y = 0.024;
  group.add(habaki);

  // Mirror-polished cold forged steel blade with subtle wavy hamon temper line
  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: bladeColor,
    metalness: isPlayer ? 0.90 : 0.82,
    roughness: isPlayer ? 0.08 : 0.24,
    roughnessMap: getHamonRoughnessTexture(),
    clearcoat: isPlayer ? 1.0 : 0.35,
    clearcoatRoughness: 0.05,
    reflectivity: 1.0,
    envMapIntensity: isPlayer ? 2.85 : 1.05,
    emissive: 0x1c2838,
    emissiveIntensity: isPlayer ? 0.22 : 0.08
  });
  const blade = new THREE.Mesh(createCurvedBladeGeometry(1.04, 0.038, 0.009, 0.058), bladeMat);
  blade.position.y = 0.03;
  group.add(blade);

  const glint = createGlintSprite();
  glint.position.set(0.04, 0.84, 0);
  group.add(glint);

  // Tip anchor for ribbon trail & world clash point
  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(0.05, 1.05, 0);
  group.add(tipAnchor);

  const baseAnchor = new THREE.Object3D();
  baseAnchor.position.set(0.0, 0.14, 0);
  group.add(baseAnchor);

  return { group, blade, bladeMat, glint, tipAnchor, baseAnchor };
}

let _sharedGlintTex = null;
function getGlintTexture() {
  if (_sharedGlintTex) return _sharedGlintTex;
  const glintCanvas = document.createElement('canvas');
  glintCanvas.width = 64;
  glintCanvas.height = 64;
  const gctx = glintCanvas.getContext('2d');
  const grad = gctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.24, 'rgba(255,220,130,0.92)');
  grad.addColorStop(0.55, 'rgba(255,105,65,0.35)');
  grad.addColorStop(1, 'rgba(255,80,50,0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 64, 64);
  gctx.strokeStyle = 'rgba(255,248,220,0.9)';
  gctx.lineWidth = 2;
  gctx.beginPath();
  gctx.moveTo(4, 32);
  gctx.lineTo(60, 32);
  gctx.moveTo(32, 4);
  gctx.lineTo(32, 60);
  gctx.stroke();
  _sharedGlintTex = new THREE.CanvasTexture(glintCanvas);
  return _sharedGlintTex;
}

let _sharedLanternTex = null;
function getLanternGlowTexture() {
  if (_sharedLanternTex) return _sharedLanternTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 200, 110, 0.72)');
  g.addColorStop(0.4, 'rgba(255, 148, 60, 0.28)');
  g.addColorStop(1, 'rgba(255, 120, 40, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  _sharedLanternTex = new THREE.CanvasTexture(c);
  return _sharedLanternTex;
}

function createGlintSprite() {
  const glintMat = new THREE.SpriteMaterial({
    map: getGlintTexture(),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const glint = new THREE.Sprite(glintMat);
  glint.scale.set(0.55, 0.55, 1);
  return glint;
}

function disposeObject3D(root) {
  if (!root) return;
  const disposedGeo = new Set();
  root.traverse((obj) => {
    if (obj.geometry && !disposedGeo.has(obj.geometry)) {
      disposedGeo.add(obj.geometry);
      obj.geometry.dispose();
    }
    if (obj.material) {
      const disposeMat = (m) => {
        if (m.userData && m.userData.shared) return;
        if (m.uniforms && m.uniforms.uMaskTex && m.uniforms.uMaskTex.value) {
          m.uniforms.uMaskTex.value.dispose();
        }
        m.dispose();
      };
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) disposeMat(m);
      } else {
        disposeMat(obj.material);
      }
    }
  });
}

export function buildYari({ accentColor = 0xc8d2de, bladeColor = 0xf4f8ff, wrapColor = 0x2b241d } = {}) {
  const group = new THREE.Group();

  // Long dark lacquered wooden shaft (grip centered at y = 0, butt at -0.82, neck at +1.22)
  const shaftMat = new THREE.MeshStandardMaterial({
    color: wrapColor,
    roughness: 0.78,
    metalness: 0.14
  });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 2.04, 8), shaftMat);
  shaft.position.y = 0.20;
  group.add(shaft);

  const metalAccent = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.32,
    metalness: 0.86
  });

  // Iron end-cap (ishizuki)
  const buttCap = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.014, 0.09, 8), metalAccent);
  buttCap.position.y = -0.83;
  group.add(buttCap);

  // Metal ferrule collar + dark crimson binding bands right below the spearhead
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.019, 0.11, 10), metalAccent);
  collar.position.y = 1.22;
  group.add(collar);

  const bandMat = new THREE.MeshStandardMaterial({ color: 0x7d1c1e, roughness: 0.72, metalness: 0.1 });
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.023, 0.023, 0.07, 10), bandMat);
  band.position.y = 1.12;
  group.add(band);

  // Gleaming tapered diamond-section silver spearhead
  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: bladeColor,
    metalness: 0.86,
    roughness: 0.18,
    roughnessMap: getHamonRoughnessTexture(),
    clearcoat: 0.55,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
    envMapIntensity: 1.45,
    emissive: 0x203044,
    emissiveIntensity: 0.12
  });
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.48, 4), bladeMat);
  head.scale.set(0.88, 1.0, 0.30);
  head.position.y = 1.50;
  group.add(head);

  const glint = createGlintSprite();
  glint.position.set(0, 1.54, 0);
  group.add(glint);

  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(0, 1.74, 0);
  group.add(tipAnchor);

  const baseAnchor = new THREE.Object3D();
  baseAnchor.position.set(0, 1.22, 0);
  group.add(baseAnchor);

  return { group, blade: head, bladeMat, glint, tipAnchor, baseAnchor };
}

export function buildOdachi({ accentColor = 0xd88c3a, bladeColor = 0xf4f8ff, wrapColor = 0x2a1814 } = {}) {
  const group = new THREE.Group();

  const handleMat = new THREE.MeshStandardMaterial({
    color: wrapColor,
    roughness: 0.84,
    metalness: 0.12
  });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.024, 0.42, 10), handleMat);
  handle.position.y = -0.21;
  handle.scale.set(1.18, 1, 0.72);
  group.add(handle);

  const metalAccent = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.34,
    metalness: 0.85
  });
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.028, 10), metalAccent);
  pommel.position.y = -0.425;
  group.add(pommel);

  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.015, 18), metalAccent);
  tsuba.position.y = 0.005;
  tsuba.scale.set(1.08, 1, 0.92);
  group.add(tsuba);

  const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.042, 0.02), metalAccent);
  habaki.position.y = 0.03;
  group.add(habaki);

  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: bladeColor,
    metalness: 0.84,
    roughness: 0.22,
    roughnessMap: getHamonRoughnessTexture(),
    clearcoat: 0.42,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
    envMapIntensity: 1.2,
    emissive: 0x241d1c,
    emissiveIntensity: 0.10
  });
  // Towering 1.55x oversized curved blade
  const blade = new THREE.Mesh(createCurvedBladeGeometry(1.56, 0.055, 0.013, 0.105), bladeMat);
  blade.position.y = 0.038;
  group.add(blade);

  const glint = createGlintSprite();
  glint.position.set(0.08, 1.30, 0);
  group.add(glint);

  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(0.10, 1.60, 0);
  group.add(tipAnchor);

  const baseAnchor = new THREE.Object3D();
  baseAnchor.position.set(0, 0.20, 0);
  group.add(baseAnchor);

  return { group, blade, bladeMat, glint, tipAnchor, baseAnchor };
}

export function buildWakizashi({ accentColor = 0xc9524a, bladeColor = 0xf4f8ff, wrapColor = 0x241422 } = {}) {
  const group = new THREE.Group();

  const handleMat = new THREE.MeshStandardMaterial({
    color: wrapColor,
    roughness: 0.84,
    metalness: 0.12
  });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.20, 10), handleMat);
  handle.position.y = -0.10;
  handle.scale.set(1.12, 1, 0.72);
  group.add(handle);

  const metalAccent = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.34,
    metalness: 0.85
  });
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.010, 16), metalAccent);
  tsuba.position.y = 0.004;
  group.add(tsuba);

  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: bladeColor,
    metalness: 0.84,
    roughness: 0.22,
    roughnessMap: getHamonRoughnessTexture(),
    clearcoat: 0.4,
    clearcoatRoughness: 0.06,
    reflectivity: 1.0,
    envMapIntensity: 1.15,
    emissive: 0x221c2a,
    emissiveIntensity: 0.09
  });
  const blade = new THREE.Mesh(createCurvedBladeGeometry(0.68, 0.032, 0.008, 0.036), bladeMat);
  blade.position.y = 0.025;
  group.add(blade);

  const glint = createGlintSprite();
  glint.position.set(0.03, 0.56, 0);
  group.add(glint);

  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(0.035, 0.70, 0);
  group.add(tipAnchor);

  const baseAnchor = new THREE.Object3D();
  baseAnchor.position.set(0, 0.10, 0);
  group.add(baseAnchor);

  return { group, blade, bladeMat, glint, tipAnchor, baseAnchor };
}

let _sharedOakTex = null;
function getOakWoodTexture() {
  if (_sharedOakTex) return _sharedOakTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 512;
  const ctx = c.getContext('2d');
  // Rich Japanese akagashi (red oak) base
  const base = ctx.createLinearGradient(0, 0, 128, 0);
  base.addColorStop(0.0, '#6e4220');
  base.addColorStop(0.45, '#925d32');
  base.addColorStop(0.75, '#7e4d26');
  base.addColorStop(1.0, '#5e3518');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 128, 512);

  // Longitudinal oak grain fibers
  for (let i = 0; i < 95; i++) {
    const x = (i * 17.3) % 128;
    const dark = i % 3 !== 0;
    ctx.strokeStyle = dark ? 'rgba(46, 22, 8, 0.24)' : 'rgba(196, 140, 82, 0.18)';
    ctx.lineWidth = 0.8 + (i % 4) * 0.55;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    for (let y = 32; y <= 512; y += 32) {
      const wave = Math.sin(y * 0.022 + i * 0.7) * 2.4;
      ctx.lineTo(x + wave, y);
    }
    ctx.stroke();
  }
  _sharedOakTex = new THREE.CanvasTexture(c);
  _sharedOakTex.wrapS = THREE.RepeatWrapping;
  _sharedOakTex.wrapT = THREE.RepeatWrapping;
  _sharedOakTex.colorSpace = THREE.SRGBColorSpace;
  return _sharedOakTex;
}

export function buildBokken({ isPlayer = false } = {}) {
  const group = new THREE.Group();
  const oakTex = getOakWoodTexture();

  // Weathered matte hand-carved oak wood (continuous grain across hilt & wooden blade, zero lacquer gloss)
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0xa87446,
    map: oakTex,
    metalness: 0.0,
    roughness: 0.88,
    envMapIntensity: 0.22,
    emissive: 0x1e1006,
    emissiveIntensity: isPlayer ? 0.12 : 0.05
  });

  // Oval-section carved oak handle
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.31, 10), woodMat);
  handle.position.y = -0.155;
  handle.scale.set(1.18, 1, 0.74);
  group.add(handle);

  // Matte dark leather/horn tsuba ring
  const tsubaMat = new THREE.MeshStandardMaterial({
    color: 0x261a12,
    roughness: 0.80,
    metalness: 0.06
  });
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.011, 16), tsubaMat);
  tsuba.position.y = 0.008;
  tsuba.scale.set(1.06, 1, 0.90);
  group.add(tsuba);

  // Slightly thicker carved curved wooden blade (oak bokken silhouette!)
  const blade = new THREE.Mesh(createCurvedBladeGeometry(1.06, 0.041, 0.016, 0.056), woodMat);
  blade.position.y = 0.025;
  group.add(blade);

  const glint = createGlintSprite();
  glint.position.set(0.04, 0.85, 0);
  glint.material.opacity = 0;
  group.add(glint);

  const tipAnchor = new THREE.Object3D();
  tipAnchor.position.set(0.05, 1.08, 0);
  group.add(tipAnchor);

  const baseAnchor = new THREE.Object3D();
  baseAnchor.position.set(0.0, 0.14, 0);
  group.add(baseAnchor);

  return { group, blade, bladeMat: woodMat, glint, tipAnchor, baseAnchor };
}

// Ethereal Fresnel-rim ghostly samurai hand shader (semitransparent moonlit mist that dissolves upward on death!)
function createGhostHandMaterial(muramasaTint = false, isSleeve = false) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: isSleeve ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      uTime: { value: 0 },
      uEvaporate: { value: 0 },
      uIsSleeve: { value: isSleeve ? 1.0 : 0.0 },
      uColorCore: { value: new THREE.Color(muramasaTint ? 0x7c2a38 : 0x6c96be) },
      uColorRim: { value: new THREE.Color(muramasaTint ? 0xffb0bc : 0xe4f3ff) },
      uOpacity: { value: 0.78 }
    },
    vertexShader: `
      uniform float uTime;
      uniform float uEvaporate;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      varying vec2 vUv;

      void main() {
        vec3 pos = position;
        float drift = uEvaporate * uEvaporate;
        // Subtle living ethereal ripple + upward smoke evaporation drift when slain
        float wave = sin(pos.y * 18.0 + uTime * 3.1 + pos.x * 12.0) * 0.0022;
        pos.x += wave + sin(pos.y * 14.0 + uTime * 5.0) * drift * 0.045;
        pos.z += cos(pos.y * 16.0 - uTime * 2.6) * 0.0020 + cos(pos.x * 20.0 + uTime * 4.2) * drift * 0.045;
        pos.y += drift * (0.14 + abs(sin(pos.x * 24.0 + pos.z * 24.0)) * 0.12);

        vLocalPos = position;
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uEvaporate;
      uniform float uIsSleeve;
      uniform vec3 uColorCore;
      uniform vec3 uColorRim;
      uniform float uOpacity;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      varying vec2 vUv;

      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewPos);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        // Strong Fresnel rim so knuckles, fingers & haori cuff read cleanly without blocking vision!
        float fresnel = pow(1.0 - ndotv, 1.65);

        // Soft organic mist shimmer across the ghostly skin & sleeve
        float wisp = 0.5 + 0.5 * sin(vLocalPos.y * 26.0 - uTime * 2.8 + sin(vLocalPos.x * 22.0 + vLocalPos.z * 22.0) * 1.8);
        // Fade the draped kimono sleeve cuff smoothly to invisible mist at its open hem (vUv.y == 0)
        float sleeveFade = mix(1.0, smoothstep(0.05, 0.72, vUv.y), uIsSleeve);

        // Wispy dissolve erosion ONLY when evaporating on death (1.0 when alive!)
        float dissolveNoise = 0.5 + 0.5 * sin(vLocalPos.x * 38.0 + uTime * 3.0) * cos(vLocalPos.y * 34.0 - uTime * 4.0) * sin(vLocalPos.z * 38.0 + 1.3);
        float evapMask = uEvaporate <= 0.001
          ? 1.0
          : smoothstep(uEvaporate * 1.15 - 0.15, uEvaporate * 1.15 + 0.18, dissolveNoise * 0.78 + 0.12);
        float evapFade = (1.0 - uEvaporate) * evapMask;

        float alpha = (0.24 + fresnel * 0.72) * (0.82 + 0.18 * wisp) * sleeveFade * uOpacity * evapFade;
        if (alpha < 0.012) discard;

        vec3 col = mix(uColorCore, uColorRim, clamp(fresnel * 1.15 + wisp * 0.16 + uEvaporate * 0.35, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

// Sculpted single ethereal samurai hand gripping a hilt along Y (+Y=tip, +Z=up, -Z=down, +X=right, -X=left)
// side = +1 (right hand coming from down-back-right +X,-Y,-Z), side = -1 (left hand coming from down-back-left -X,-Y,-Z)
function buildSingleGhostHand(mat, sleeveMat, side = 1, includeSleeve = true) {
  const hand = new THREE.Group();

  // Palm & back-of-hand wrapping naturally around the outer-lower side (+side X, -Z) of the oval tsuka
  const palm = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), mat);
  palm.scale.set(0.76, 1.18, 0.92);
  palm.position.set(side * 0.022, -0.006, -0.012);
  hand.add(palm);

  // 4 curled fingers arching cleanly OVER the top (+Z) of the hilt from outer side (+side X) to inner side (-side X)
  const fingerYs = [0.024, 0.005, -0.014, -0.032];
  const fingerLens = [0.040, 0.043, 0.040, 0.034];
  const fingerRads = [0.0082, 0.0086, 0.0080, 0.0070];
  for (let i = 0; i < 4; i++) {
    const fy = fingerYs[i];
    const r = fingerRads[i];
    const len = fingerLens[i];
    // Knuckle + proximal phalanx curving up & across the top ridge (+Z)
    const prox = new THREE.Mesh(new THREE.CapsuleGeometry(r, len * 0.54, 4, 8), mat);
    prox.position.set(side * 0.004, fy, 0.018);
    prox.rotation.set(0.08, side * -0.18, Math.PI * 0.5 - side * 0.14);
    hand.add(prox);

    // Curled fingertip wrapping snug down the far inner side (-side X)
    const dist = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.86, len * 0.46, 4, 8), mat);
    dist.position.set(side * -0.022, fy - 0.002, 0.002);
    dist.rotation.set(Math.PI * 0.48, side * 0.12, side * -0.22);
    hand.add(dist);
  }

  // Thumb resting firmly along the upper-inner side (+Z) right below the tsuba
  const thumbBase = new THREE.Mesh(new THREE.CapsuleGeometry(0.0092, 0.022, 4, 8), mat);
  thumbBase.position.set(side * 0.016, 0.022, -0.020);
  thumbBase.rotation.set(0.35, 0, side * 0.42);
  hand.add(thumbBase);

  const thumbTip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0084, 0.022, 4, 8), mat);
  thumbTip.position.set(side * -0.006, 0.032, -0.014);
  thumbTip.rotation.set(-0.18, side * 0.25, Math.PI * 0.48 + side * 0.18);
  hand.add(thumbTip);

  // Wrist & tapered forearm extending naturally DOWN-BACK toward the player's hip/elbow (+side X, -Y, -Z)
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.030, 0.090, 10), sleeveMat);
  wrist.position.set(side * 0.038, -0.058, -0.034);
  wrist.rotation.set(-0.42, 0, side * 0.34);
  hand.add(wrist);

  if (includeSleeve) {
    // Open draped samurai kimono / haori cuff hanging cleanly down-back along the forearm
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.068, 0.17, 12, 4, true), sleeveMat);
    cuff.position.set(side * 0.072, -0.145, -0.074);
    cuff.rotation.set(-0.46, 0, side * 0.38);
    hand.add(cuff);
  }

  return hand;
}

// Shared ethereal Fresnel shader material for leftover fallen enemy weapons (matches player's ghostly hand!)
let _fallenGhostBladeMat = null;
let _fallenGhostHiltMat = null;

function createFallenGhostMaterial(isBlade = true) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColorCore: { value: new THREE.Color(isBlade ? 0x6288b2 : 0x2c3e58) },
      uColorRim: { value: new THREE.Color(isBlade ? 0xe0f2ff : 0x9ab8dc) },
      uOpacity: { value: isBlade ? 0.56 : 0.44 }
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorCore;
      uniform vec3 uColorRim;
      uniform float uOpacity;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      varying vec3 vLocalPos;
      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewPos);
        float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 1.6);
        float wisp = 0.5 + 0.5 * sin(vLocalPos.y * 14.0 - uTime * 2.2 + vLocalPos.x * 18.0);
        float alpha = (0.20 + fresnel * 0.76) * (0.82 + 0.18 * wisp) * uOpacity;
        if (alpha < 0.01) discard;
        vec3 col = mix(uColorCore, uColorRim, clamp(fresnel * 1.15 + wisp * 0.14, 0.0, 1.0));
        gl_FragColor = vec4(col, alpha);
      }
    `
  });
  mat.userData.shared = true;
  return mat;
}

function applyFallenGhostMaterial(weapon) {
  if (!_fallenGhostBladeMat) _fallenGhostBladeMat = createFallenGhostMaterial(true);
  if (!_fallenGhostHiltMat) _fallenGhostHiltMat = createFallenGhostMaterial(false);
  if (weapon.glint) weapon.glint.visible = false;
  weapon.group.traverse((obj) => {
    if (!obj.isMesh) return;
    const oldMat = obj.material;
    obj.material = obj === weapon.blade ? _fallenGhostBladeMat : _fallenGhostHiltMat;
    if (oldMat && !oldMat.userData?.shared) {
      if (Array.isArray(oldMat)) oldMat.forEach((m) => m.dispose());
      else oldMat.dispose();
    }
  });
}

// Complete ghost grip assembly mounted directly onto the player's sword hilt (2D + WebXR!)
function buildGhostSwordHands({ twoHanded = true, side = 1, lowerY = -0.21, muramasaTint = false } = {}) {
  const group = new THREE.Group();
  const mat = createGhostHandMaterial(muramasaTint, false);
  const sleeveMat = createGhostHandMaterial(muramasaTint, true);

  // Primary hand gripping right beneath the tsuba handguard
  const upperHand = buildSingleGhostHand(mat, sleeveMat, side, true);
  upperHand.position.set(0, -0.056, 0);
  group.add(upperHand);

  // Lower off-hand anchored near the pommel for two-handed katana / nodachi / bokken / muramasa
  if (twoHanded) {
    const lowerHand = buildSingleGhostHand(mat, sleeveMat, -side, true);
    lowerHand.position.set(0, lowerY, 0);
    lowerHand.scale.setScalar(0.94);
    group.add(lowerHand);
  }

  // Subtle drifting spirit-mist wisps rising off the ghostly hands (flares upward on death evaporation!)
  const wispCount = twoHanded ? 18 : 12;
  const wispPos = new Float32Array(wispCount * 3);
  const wispData = [];
  for (let i = 0; i < wispCount; i++) {
    const baseY = twoHanded && i >= 10 ? lowerY : -0.06;
    wispData.push({
      baseY,
      ang: Math.random() * Math.PI * 2,
      rad: 0.028 + Math.random() * 0.036,
      phase: Math.random() * Math.PI * 2,
      speed: 0.65 + Math.random() * 0.85,
      rise: Math.random()
    });
  }
  const wispGeo = new THREE.BufferGeometry();
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  const wispMat = new THREE.PointsMaterial({
    size: 0.075,
    map: getSmokePuffTexture(),
    color: muramasaTint ? 0xeaa2b0 : 0xc6e2ff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false
  });
  const wisps = new THREE.Points(wispGeo, wispMat);
  wisps.frustumCulled = false;
  group.add(wisps);

  return { group, mat, sleeveMat, wispGeo, wispMat, wispData, wisps };
}

// Ethereal third-person Floating Blade + Sculpted Ghostly Hands + Spirit-Mist for Out-of-Body Replays!
// Matches the minimalist first-person spirit aesthetic (zero rigid mannequin geometry).
function buildGhostPlayerRig(bladeId = 'katana') {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const isMuramasa = bladeId === 'muramasa';
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.10, 1.18, 0.36);
  body.add(swordPivot);

  let weapon;
  let offhandWeapon = null;
  let offhandPivot = null;
  if (bladeId === 'nodachi') {
    weapon = buildOdachi({ accentColor: 0xe3b154, bladeColor: 0xf8fbff, wrapColor: 0x1a1512 });
    weapon.group.scale.setScalar(0.94);
  } else if (bladeId === 'wakizashi') {
    weapon = buildWakizashi({ accentColor: 0xe3b154, bladeColor: 0xf8fbff, wrapColor: 0x161922 });
    weapon.group.scale.setScalar(1.08);
  } else if (bladeId === 'bokken') {
    weapon = buildBokken({ isPlayer: true });
  } else if (bladeId === 'muramasa') {
    weapon = buildKatana({ accentColor: 0xb8221a, bladeColor: 0xc42026, wrapColor: 0x1a080a, isPlayer: true });
    weapon.bladeMat.emissive.setHex(0x8e1018);
    weapon.bladeMat.emissiveIntensity = 0.52;
  } else {
    weapon = buildKatana({
      accentColor: bladeId === 'niten' ? 0xd96858 : 0xe3b154,
      bladeColor: 0xf8fbff,
      wrapColor: 0x161922,
      isPlayer: true
    });
    if (bladeId === 'niten') {
      offhandPivot = new THREE.Group();
      offhandPivot.position.set(-0.28, 1.12, 0.32);
      body.add(offhandPivot);
      offhandWeapon = buildWakizashi({ accentColor: 0xd96858, bladeColor: 0xf4f8ff, wrapColor: 0x161922 });
      offhandWeapon.group.scale.setScalar(0.92);
      offhandWeapon.group.rotation.set(0.65, -0.25, -0.35);
      offhandPivot.add(offhandWeapon.group);
    }
  }

  // Mount the exact sculpted translucent ghostly hands from 1st-person directly on the hilt
  const twoHanded = bladeId !== 'wakizashi' && bladeId !== 'niten';
  const lowerY = bladeId === 'nodachi' ? -0.29 : -0.21;
  const ghostHands = buildGhostSwordHands({
    twoHanded,
    side: 1,
    lowerY,
    muramasaTint: isMuramasa
  });
  weapon.group.add(ghostHands.group);

  let offhandGhostHand = null;
  if (offhandWeapon) {
    offhandGhostHand = buildGhostSwordHands({
      twoHanded: false,
      side: -1,
      muramasaTint: false
    });
    offhandWeapon.group.add(offhandGhostHand.group);
  }

  swordPivot.add(weapon.group);

  // Subtle trailing ethereal spirit-mist wisps anchoring the player's presence in the courtyard
  const wispCount = 44;
  const wispPos = new Float32Array(wispCount * 3);
  const wispData = [];
  for (let i = 0; i < wispCount; i++) {
    wispData.push({
      ang: Math.random() * Math.PI * 2,
      rad: 0.06 + Math.random() * 0.16,
      yBase: 0.42 + Math.random() * 1.05,
      phase: Math.random() * Math.PI * 2,
      speed: 0.6 + Math.random() * 0.85,
      rise: Math.random()
    });
  }
  const wispGeo = new THREE.BufferGeometry();
  wispGeo.setAttribute('position', new THREE.BufferAttribute(wispPos, 3));
  const wispMat = new THREE.PointsMaterial({
    size: 0.22,
    map: getSmokePuffTexture(),
    color: isMuramasa ? 0xf2a6b6 : 0xcce6ff,
    transparent: true,
    opacity: 0.24,
    depthWrite: false
  });
  const wisps = new THREE.Points(wispGeo, wispMat);
  wisps.frustumCulled = false;
  body.add(wisps);

  return {
    root,
    body,
    bladeId,
    ghostHands,
    offhandGhostHand,
    swordPivot,
    weapon,
    offhandPivot,
    offhandWeapon,
    wispGeo,
    wispMat,
    wispData,
    wisps,
    deathFall: 0,
    poseInitialized: false,
    curPos: new THREE.Vector3(0.10, 1.18, 0.36),
    curQuat: new THREE.Quaternion(),
    targetPos: new THREE.Vector3(),
    targetEuler: new THREE.Euler(),
    targetQuat: new THREE.Quaternion()
  };
}

const ARCHETYPE_VISUALS = {
  ronin:  { smokeTint: [0.15, 0.17, 0.26], accentColor: 0xd4a44a, wrapColor: 0x20293d },
  yari:   { smokeTint: [0.22, 0.26, 0.32], accentColor: 0xc8d2de, wrapColor: 0x2b241d },
  odachi: { smokeTint: [0.26, 0.17, 0.13], accentColor: 0xd88c3a, wrapColor: 0x2a1814 },
  niten:  { smokeTint: [0.26, 0.13, 0.23], accentColor: 0xc9524a, wrapColor: 0x241422 },
  iaido:  { smokeTint: [0.27, 0.24, 0.18], accentColor: 0xe6c878, wrapColor: 0x1c1c1e }
};

function getArchetypeVisual(archetype) {
  return ARCHETYPE_VISUALS[archetype] || ARCHETYPE_VISUALS.ronin;
}

function buildKunai() {
  const group = new THREE.Group();

  const bladeMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f8ff,
    metalness: 0.9,
    roughness: 0.14,
    emissive: 0x3a2c1c,
    emissiveIntensity: 0.28
  });
  // Pointed diamond kunai blade aligned along +Z (flight direction)
  const blade = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.24, 4), bladeMat);
  blade.rotation.x = Math.PI * 0.5;
  blade.scale.set(1.0, 1.0, 0.32);
  blade.position.z = 0.08;
  group.add(blade);

  const gripMat = new THREE.MeshStandardMaterial({ color: 0x241a18, roughness: 0.8 });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.12, 6), gripMat);
  grip.rotation.x = Math.PI * 0.5;
  grip.position.z = -0.09;
  group.add(grip);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.024, 0.005, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0xd4a44a, metalness: 0.85, roughness: 0.3 })
  );
  ring.position.z = -0.17;
  group.add(ring);

  // Subtle bright glint so an incoming kunai reads unmistakably against the twilight courtyard
  const glint = createGlintSprite();
  glint.scale.set(0.38, 0.38, 1);
  glint.material.opacity = 0.72;
  glint.position.z = 0.12;
  group.add(glint);

  return { group, glint };
}

class SlashRibbon {
  constructor(scene, color = 0xfff0cc, maxSegments = 14) {
    this.maxSegments = maxSegments;
    this.points = [];
    const vertCount = maxSegments * 2;
    this.positions = new Float32Array(vertCount * 3);
    this.alphas = new Float32Array(vertCount);
    const indices = [];
    for (let i = 0; i < maxSegments - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('aAlpha', new THREE.BufferAttribute(this.alphas, 1));
    this.geometry.setIndex(indices);

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: 0.56 }
      },
      vertexShader: `
        attribute float aAlpha;
        varying float vAlpha;
        void main() {
          vAlpha = aAlpha;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uOpacity;
        varying float vAlpha;
        void main() {
          float a = vAlpha * uOpacity;
          if (a < 0.005) discard;
          gl_FragColor = vec4(uColor, a);
        }
      `
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  sample(basePos, tipPos, active, colorHex, minStep = 0, decayBudget = 2) {
    if (colorHex !== undefined) this.material.uniforms.uColor.value.setHex(colorHex);
    if (active) {
      const head = this.points[0];
      const moved = !head || head.tip.distanceTo(tipPos) >= minStep;
      if (moved) {
        this.points.unshift({ base: basePos.clone(), tip: tipPos.clone() });
        if (this.points.length > this.maxSegments) this.points.pop();
      }
    } else if (this.points.length > 0 && decayBudget > 0) {
      for (let k = 0; k < decayBudget && this.points.length > 0; k++) {
        this.points.pop();
      }
    }

    if (this.points.length < 2) {
      this.mesh.visible = false;
      return;
    }

    this.mesh.visible = true;
    const len = this.points.length;
    const last = this.points[len - 1];
    for (let i = 0; i < this.maxSegments; i++) {
      const p = this.points[i] || last;
      const idx = i * 6;
      this.positions[idx] = p.base.x;
      this.positions[idx + 1] = p.base.y;
      this.positions[idx + 2] = p.base.z;
      this.positions[idx + 3] = p.tip.x;
      this.positions[idx + 4] = p.tip.y;
      this.positions[idx + 5] = p.tip.z;

      // Taper smoothly from blazing bright outer blade edge at head -> wispy transparent tail (zero polygonal fan!)
      const u = i < len ? (1 - i / Math.max(1, len - 1)) : 0;
      const fade = u * u;
      this.alphas[i * 2] = fade * 0.14;      // soft feathered inner hilt edge
      this.alphas[i * 2 + 1] = fade * 1.0;   // bright razor outer cutting edge
    }
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.aAlpha.needsUpdate = true;
    this.material.uniforms.uOpacity.value = Math.min(0.62, (len / this.maxSegments) * 0.72);
  }

  clear() {
    this.points.length = 0;
    this.mesh.visible = false;
  }
}

let _sparkDotTex = null;
function getSparkDotTexture() {
  if (_sparkDotTex) return _sparkDotTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  g.addColorStop(0.32, 'rgba(255, 238, 190, 0.85)');
  g.addColorStop(0.7, 'rgba(255, 160, 70, 0.25)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  _sparkDotTex = new THREE.CanvasTexture(c);
  return _sparkDotTex;
}

function createBloodDropMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uViewportH: { value: 900.0 }
    },
    vertexShader: `
      attribute vec3 aVel;
      attribute float aSize;
      attribute float aLife;
      attribute float aSeed;
      uniform float uViewportH;
      varying vec2 vDir;
      varying float vStretch;
      varying float vLife;
      varying float vSeed;

      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;

        float dist = max(0.30, -mvPos.z);
        vec3 viewVel = (modelViewMatrix * vec4(aVel, 0.0)).xyz;
        vec2 vel2d = viewVel.xy;
        float speed2d = length(vel2d);
        vDir = speed2d > 0.08 ? (vel2d / speed2d) : vec2(0.0, -1.0);
        // Fast particles shear into thin, ragged high-speed liquid streaks; slow flecks stay tiny
        vStretch = clamp(1.0 + speed2d * 0.45, 1.0, 3.8);

        vLife = aLife;
        vSeed = aSeed;

        // Realistic tiny physical flecks (2mm-18mm) — never giant cartoon marbles
        float px = aSize * vStretch * projectionMatrix[1][1] * uViewportH * 0.5 / dist;
        gl_PointSize = clamp(px, 1.4, 22.0);
      }
    `,
    fragmentShader: `
      varying vec2 vDir;
      varying float vStretch;
      varying float vLife;
      varying float vSeed;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        p.y = -p.y;

        // Rotate into travel direction so high-speed flecks shear naturally along velocity
        vec2 fwd = vDir;
        vec2 side = vec2(-fwd.y, fwd.x);
        float along = dot(p, fwd);
        float across = dot(p, side);

        // Thin jagged liquid streak / irregular splatter fleck (zero smooth cartoon teardrop)
        vec2 q = vec2(along * 1.15, across * vStretch * 1.25);

        // High-frequency organic breakup so droplets look like ragged fluid spray / splatter
        float n1 = vnoise(q * 3.4 + vec2(vSeed * 19.7, vSeed * 7.3));
        float n2 = vnoise(vec2(along * 6.5, across * 5.0) + vSeed * 41.2);
        float breakup = (n1 - 0.5) * 0.55 + (n2 - 0.5) * 0.25;

        float dist2 = dot(q, q) + breakup;
        if (dist2 > 0.88) discard;

        // Dark, gritty arterial crimson (matches ground decals & moonlit sumi-e mood — no plastic specular!)
        float density = smoothstep(0.88, 0.22, dist2);
        float shade = fract(vSeed * 13.37);
        vec3 darkClot = vec3(0.11, 0.004, 0.008);
        vec3 deepCrimson = vec3(0.38, 0.012, 0.020);
        // Subtle darker core, slightly richer translucent crimson rim
        vec3 col = mix(deepCrimson, darkClot, density * 0.58 + shade * 0.25);

        float lifeFade = smoothstep(0.0, 0.28, vLife);
        float alpha = density * lifeFade * (0.72 + shade * 0.22);
        if (alpha < 0.03) discard;

        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

function createBloodMistMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      uViewportH: { value: 900.0 },
      uTime: { value: 0.0 }
    },
    vertexShader: `
      attribute float aSize;
      attribute float aAge;
      attribute float aSeed;
      uniform float uViewportH;
      varying float vAge;
      varying float vSeed;

      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;

        float dist = max(0.35, -mvPos.z);
        vAge = aAge;
        vSeed = aSeed;

        float px = aSize * projectionMatrix[1][1] * uViewportH * 0.5 / dist;
        gl_PointSize = clamp(px, 6.0, 220.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying float vAge;
      varying float vSeed;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float rot = vSeed * 6.2831 + vAge * (vSeed > 0.5 ? 0.9 : -0.9);
        float c = cos(rot), s = sin(rot);
        vec2 rp = vec2(c * p.x - s * p.y, s * p.x + c * p.y);

        float r = length(rp);
        if (r > 1.0) discard;

        // Fine turbulent aerosol mist (wispy dark arterial vapor, zero solid blobs)
        vec2 np = rp * 2.8 + vec2(vSeed * 11.7, vSeed * 5.3 - uTime * 0.4);
        float n = vnoise(np) * 0.58 + vnoise(np * 2.4 + 3.1) * 0.42;

        float radial = pow(max(0.0, 1.0 - r), 2.1);
        float density = radial * smoothstep(0.26, 0.92, n + radial * 0.32);

        float env = smoothstep(0.0, 0.12, vAge) * pow(max(0.0, 1.0 - vAge), 1.65);
        float alpha = density * env * 0.28;
        if (alpha < 0.01) discard;

        // Deep moonlit dark-crimson vapor (never bright pink)
        vec3 deepCol = vec3(0.14, 0.004, 0.008);
        vec3 litCol = vec3(0.36, 0.012, 0.020);
        vec3 col = mix(deepCol, litCol, n * 0.7);

        gl_FragColor = vec4(col, alpha);
      }
    `
  });
}

function createSpiritMistMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uViewportH: { value: 900.0 },
      uTime: { value: 0.0 }
    },
    vertexShader: `
      attribute float aSize;
      attribute float aAge;
      attribute float aSeed;
      attribute vec3 aColor;
      uniform float uViewportH;
      varying float vAge;
      varying float vSeed;
      varying vec3 vColor;

      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;

        float dist = max(0.35, -mvPos.z);
        vAge = aAge;
        vSeed = aSeed;
        vColor = aColor;

        float px = aSize * projectionMatrix[1][1] * uViewportH * 0.5 / dist;
        gl_PointSize = clamp(px, 4.0, 180.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying float vAge;
      varying float vSeed;
      varying vec3 vColor;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float rot = vSeed * 6.2831 + vAge * (vSeed > 0.5 ? 1.8 : -1.8);
        float c = cos(rot), s = sin(rot);
        vec2 rp = vec2(c * p.x - s * p.y, s * p.x + c * p.y);

        float r = length(rp);
        if (r > 1.0) discard;

        // Curling, noise-eroded spirit-vapor tendrils (never uniform round dots!)
        vec2 np = rp * 2.6 + vec2(vSeed * 13.7 + uTime * 0.45, vSeed * 7.1 - uTime * 0.85);
        float n = vnoise(np) * 0.60 + vnoise(np * 2.35 + 4.1) * 0.40;

        float radial = pow(max(0.0, 1.0 - r), 2.3);
        float wisp = radial * smoothstep(0.30, 0.90, n + radial * 0.25);

        float env = smoothstep(0.0, 0.16, vAge) * pow(max(0.0, 1.0 - vAge), 1.85);
        float alpha = wisp * env * 0.56;
        if (alpha < 0.008) discard;

        vec3 col = mix(vColor, vec3(1.0, 0.99, 0.96), wisp * 0.45);
        gl_FragColor = vec4(col * alpha, alpha);
      }
    `
  });
}

class SparkSystem {
  constructor(scene, maxSparks = 520, maxDrops = 1100, maxMist = 90, maxSpiritMist = 110) {
    this.maxSparks = maxSparks;
    this.maxDrops = maxDrops;
    this.maxMist = maxMist;
    this.maxSpiritMist = maxSpiritMist;
    this.sparks = [];
    this.bloodDrops = [];
    this.bloodMist = [];
    this.bloodJets = [];
    this.spiritMist = [];
    this._time = 0;

    // 1. Velocity-stretched steel spark streaks (razor-thin glowing trails, zero boxy squares!)
    const linePos = new Float32Array(maxSparks * 6);
    const lineCol = new Float32Array(maxSparks * 6);
    this.lineGeo = new THREE.BufferGeometry();
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
    this.lineGeo.setAttribute('color', new THREE.BufferAttribute(lineCol, 3));
    const lineMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.sparkLines = new THREE.LineSegments(this.lineGeo, lineMat);
    this.sparkLines.frustumCulled = false;
    scene.add(this.sparkLines);

    // 2. Fine circular hot-ember heads (tiny soft dots, 3.5x smaller than old squares!)
    const dotPos = new Float32Array(maxSparks * 3);
    const dotCol = new Float32Array(maxSparks * 3);
    this.dotGeo = new THREE.BufferGeometry();
    this.dotGeo.setAttribute('position', new THREE.BufferAttribute(dotPos, 3));
    this.dotGeo.setAttribute('color', new THREE.BufferAttribute(dotCol, 3));
    const dotMat = new THREE.PointsMaterial({
      size: 0.036,
      map: getSparkDotTexture(),
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.sparkDots = new THREE.Points(this.dotGeo, dotMat);
    this.sparkDots.frustumCulled = false;
    scene.add(this.sparkDots);

    // 3. Soft volumetric crimson blood-mist aerosol clouds (noise-sculpted billowing vapor)
    this.bloodMistGeo = new THREE.BufferGeometry();
    this.bloodMistGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxMist * 3), 3));
    this.bloodMistGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(maxMist), 1));
    this.bloodMistGeo.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(maxMist), 1));
    this.bloodMistGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(maxMist), 1));
    this.bloodMistMat = createBloodMistMaterial();
    this.bloodMistPoints = new THREE.Points(this.bloodMistGeo, this.bloodMistMat);
    this.bloodMistPoints.frustumCulled = false;
    this.bloodMistPoints.renderOrder = 2;
    scene.add(this.bloodMistPoints);

    // 4. High-density volumetric wet blood droplets & pressurized splatter (per-drop size, wet specular & velocity teardrop)
    this.bloodDropGeo = new THREE.BufferGeometry();
    this.bloodDropGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxDrops * 3), 3));
    this.bloodDropGeo.setAttribute('aVel', new THREE.BufferAttribute(new Float32Array(maxDrops * 3), 3));
    this.bloodDropGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(maxDrops), 1));
    this.bloodDropGeo.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(maxDrops), 1));
    this.bloodDropGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(maxDrops), 1));
    this.bloodDropMat = createBloodDropMaterial();
    this.bloodDropPoints = new THREE.Points(this.bloodDropGeo, this.bloodDropMat);
    this.bloodDropPoints.frustumCulled = false;
    this.bloodDropPoints.renderOrder = 3;
    scene.add(this.bloodDropPoints);

    // 5. World-space curling spirit-light vapor wisps leaking from cracked ō-yoroi plates (trails real movement & night wind!)
    this.spiritMistGeo = new THREE.BufferGeometry();
    this.spiritMistGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(maxSpiritMist * 3), 3));
    this.spiritMistGeo.setAttribute('aColor', new THREE.BufferAttribute(new Float32Array(maxSpiritMist * 3), 3));
    this.spiritMistGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(maxSpiritMist), 1));
    this.spiritMistGeo.setAttribute('aAge', new THREE.BufferAttribute(new Float32Array(maxSpiritMist), 1));
    this.spiritMistGeo.setAttribute('aSeed', new THREE.BufferAttribute(new Float32Array(maxSpiritMist), 1));
    this.spiritMistMat = createSpiritMistMaterial();
    this.spiritMistPoints = new THREE.Points(this.spiritMistGeo, this.spiritMistMat);
    this.spiritMistPoints.frustumCulled = false;
    this.spiritMistPoints.renderOrder = 4;
    scene.add(this.spiritMistPoints);
  }

  _pushBloodDrop(x, y, z, vx, vy, vz, size, maxLife) {
    if (this.bloodDrops.length >= this.maxDrops) this.bloodDrops.shift();
    this.bloodDrops.push({
      x, y, z, vx, vy, vz,
      size,
      life: maxLife,
      maxLife,
      seed: Math.random(),
      splashed: false
    });
  }

  _pushBloodMist(x, y, z, vx, vy, vz, startSize, endSize, maxLife) {
    if (this.bloodMist.length >= this.maxMist) this.bloodMist.shift();
    this.bloodMist.push({
      x, y, z, vx, vy, vz,
      startSize,
      endSize,
      age: 0,
      maxLife,
      seed: Math.random()
    });
  }

  burst(origin, count = 34, type = 'parry', dir = null) {
    if (type === 'blood') {
      const hasDir = dir && (Math.abs(dir.x) > 0.01 || Math.abs(dir.z) > 0.01);
      const baseYaw = hasDir ? Math.atan2(dir.z, dir.x) : Math.random() * Math.PI * 2;
      const isLethal = count >= 26;
      const isHeavy = count >= 16;

      // A) Pressurized continuous arterial spray jets (high-velocity fine mist & dark crimson flecks!)
      const jetCount = isLethal ? 3 : isHeavy ? 2 : 1;
      for (let j = 0; j < jetCount; j++) {
        const yawSpread = j === 0 ? (Math.random() - 0.5) * 0.26 : (Math.random() - 0.5) * 1.15;
        const duration = (isLethal ? 0.20 : isHeavy ? 0.15 : 0.09) * (0.82 + Math.random() * 0.34);
        this.bloodJets.push({
          x: origin.x + (Math.random() - 0.5) * 0.07,
          y: origin.y + (Math.random() - 0.5) * 0.09,
          z: origin.z + (Math.random() - 0.5) * 0.07,
          yaw: baseYaw + yawSpread,
          yawRate: (Math.random() - 0.5) * 2.2,
          elev: (j === 0 ? 0.28 : 0.12) + Math.random() * 0.48,
          speed: (isLethal ? 5.2 : isHeavy ? 4.2 : 3.2) * (0.82 + Math.random() * 0.42),
          rate: isLethal ? 680 : isHeavy ? 500 : 340, // dense fine spray per nozzle
          age: 0,
          duration,
          acc: 0
        });
      }

      // B) Violent high-density splatter spray (hundreds of tiny 3mm-18mm ragged dark crimson flecks!)
      const splashCount = isLethal ? 240 : isHeavy ? 150 : 75;
      for (let i = 0; i < splashCount; i++) {
        const isDirectional = i < splashCount * 0.76;
        const yaw = baseYaw + (Math.random() - 0.5) * (isDirectional ? 1.05 : Math.PI * 2);
        const elev = isDirectional ? (-0.16 + Math.random() * 0.88) : (-0.30 + Math.random() * 1.20);
        // Realistic scale: fine arterial mist specks (3-8mm) up to crisp dark splatter flecks (10-18mm)
        const u = Math.pow(Math.random(), 2.4);
        const size = 0.0035 + u * (isLethal ? 0.0155 : 0.0125);
        const speedBase = isDirectional ? (2.4 + Math.random() * 5.2) : (1.2 + Math.random() * 3.0);
        const speed = speedBase * (1.18 - u * 0.32);
        const maxLife = 0.30 + Math.random() * 0.42 + u * 0.16;
        this._pushBloodDrop(
          origin.x + (Math.random() - 0.5) * 0.12,
          origin.y + (Math.random() - 0.5) * 0.14,
          origin.z + (Math.random() - 0.5) * 0.12,
          Math.cos(yaw) * Math.cos(elev) * speed,
          Math.sin(elev) * speed + (isDirectional ? 0.85 : 0.40),
          Math.sin(yaw) * Math.cos(elev) * speed,
          size,
          maxLife
        );
      }

      // C) Subtle dark-crimson arterial vapor cloud blooming behind the fine spray
      const mistCount = isLethal ? 18 : isHeavy ? 11 : 5;
      for (let m = 0; m < mistCount; m++) {
        const yaw = baseYaw + (Math.random() - 0.5) * 1.5;
        const elev = -0.08 + Math.random() * 0.65;
        const speed = 0.9 + Math.random() * 2.4;
        this._pushBloodMist(
          origin.x + (Math.random() - 0.5) * 0.14,
          origin.y + (Math.random() - 0.5) * 0.18,
          origin.z + (Math.random() - 0.5) * 0.14,
          Math.cos(yaw) * Math.cos(elev) * speed,
          Math.sin(elev) * speed + 0.25,
          Math.sin(yaw) * Math.cos(elev) * speed,
          0.14 + Math.random() * 0.10,
          0.38 + Math.random() * (isLethal ? 0.28 : 0.18),
          0.32 + Math.random() * 0.32
        );
      }
      return;
    }

    // Fine molten metal sparks (velocity-stretched streaks + tiny round hot embers)
    const isArmorCrack = type === 'armor_crack';
    const isArmorShatter = type === 'armor_shatter';
    const isArmorShower = isArmorCrack || isArmorShatter;
    const sparkCount = isArmorShatter
      ? Math.min(280, Math.max(180, count))
      : isArmorCrack
        ? Math.min(180, Math.max(120, count))
        : Math.min(56, Math.max(14, Math.round(count * 1.25)));

    for (let i = 0; i < sparkCount; i++) {
      if (this.sparks.length >= this.maxSparks) this.sparks.shift();
      const baseSpd = isArmorShatter ? 7.6 : isArmorCrack ? 6.4 : (type === 'parry' ? 5.6 : 3.4);
      const speed = baseSpd * (0.34 + Math.random() * (isArmorShower ? 1.08 : 0.92));
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - (isArmorShower ? 0.30 : 0.25)) * Math.PI * 0.92;
      const vx = Math.cos(theta) * Math.cos(phi) * speed;
      const vy = Math.sin(phi) * speed + (isArmorShatter ? 2.6 : isArmorCrack ? 2.2 : type === 'parry' ? 1.9 : 1.0);
      const vz = Math.sin(theta) * Math.cos(phi) * speed;

      let r = 1.0, g = 0.86, b = 0.44;
      if (type === 'parry' || isArmorShower) {
        // Same incandescent molten steel-on-steel sparks as swordfights (white-hot -> blazing gold -> molten amber)
        const hot = Math.random();
        if (isArmorShower && hot > 0.86) {
          // Occasional blinding white-hot flash spark
          r = 1.0; g = 0.96; b = 0.88;
        } else {
          r = 1.0;
          g = 0.68 + hot * 0.32;
          b = 0.20 + hot * 0.72;
        }
      } else if (type === 'armor_cyan') {
        const hot = Math.random();
        r = 0.56 + hot * 0.44;
        g = 0.90 + hot * 0.10;
        b = 1.0;
      } else if (type === 'armor_gold') {
        const hot = Math.random();
        r = 1.0;
        g = 0.80 + hot * 0.20;
        b = 0.36 + hot * 0.54;
      } else if (type === 'block') {
        r = 1.0; g = 0.64; b = 0.24;
      }

      const maxLife = isArmorShatter
        ? (0.40 + Math.random() * 0.52)
        : isArmorCrack
          ? (0.32 + Math.random() * 0.44)
          : (0.22 + Math.random() * 0.30);
      const spread = isArmorShower ? 0.16 : 0.06;
      this.sparks.push({
        x: origin.x + (Math.random() - 0.5) * spread,
        y: origin.y + (Math.random() - 0.5) * spread,
        z: origin.z + (Math.random() - 0.5) * spread,
        vx, vy, vz,
        r, g, b,
        life: maxLife,
        maxLife
      });
    }
  }

  // Emit a single live crackling ember spitting out of a fractured armor seam (inherits real world motion!)
  emitCrackEmber(origin, isBoss = false, velX = 0, velZ = 0) {
    if (this.sparks.length >= this.maxSparks) this.sparks.shift();
    const ang = Math.random() * Math.PI * 2;
    const spd = 0.8 + Math.random() * 2.1;
    const hot = Math.random();
    const useFire = hot < 0.62;
    const r = useFire ? 1.0 : (isBoss ? 1.0 : 0.62);
    const g = useFire ? (0.72 + hot * 0.28) : (isBoss ? 0.84 : 0.94);
    const b = useFire ? (0.24 + hot * 0.62) : (isBoss ? 0.42 : 1.0);
    const maxLife = 0.18 + Math.random() * 0.28;
    this.sparks.push({
      x: origin.x + (Math.random() - 0.5) * 0.14,
      y: origin.y + (Math.random() - 0.5) * 0.14,
      z: origin.z + (Math.random() - 0.5) * 0.10,
      vx: velX * 0.45 + Math.cos(ang) * spd,
      vy: 0.45 + Math.random() * 1.7,
      vz: velZ * 0.45 + Math.sin(ang) * spd,
      r, g, b,
      life: maxLife,
      maxLife
    });
  }

  // Emit a world-space curling spirit-vapor wisp off a cracked armor fissure (trails movement & catches courtyard breeze!)
  emitSpiritWisp(origin, velX = 0, velZ = 0, isBoss = false, intensity = 0.7) {
    if (this.spiritMist.length >= this.maxSpiritMist) this.spiritMist.shift();
    const ang = Math.random() * Math.PI * 2;
    const puff = 0.12 + Math.random() * 0.34;
    const hot = Math.random();
    let r, g, b;
    if (isBoss) {
      r = 1.0;
      g = 0.72 + hot * 0.24;
      b = 0.28 + hot * 0.42;
    } else {
      r = 0.42 + hot * 0.48;
      g = 0.86 + hot * 0.14;
      b = 1.0;
    }
    this.spiritMist.push({
      x: origin.x + (Math.random() - 0.5) * 0.15,
      y: origin.y + (Math.random() - 0.5) * 0.14,
      z: origin.z + (Math.random() - 0.5) * 0.12,
      // Inherit only part of the fighter's momentum so air drag leaves a natural trailing wake behind movement!
      vx: velX * 0.26 + Math.cos(ang) * puff,
      vy: 0.06 + Math.random() * 0.36 * (0.65 + intensity * 0.45),
      vz: velZ * 0.26 + Math.sin(ang) * puff,
      r, g, b,
      startSize: 0.065 + Math.random() * 0.055,
      endSize: 0.20 + Math.random() * 0.16 * (0.75 + intensity * 0.35),
      age: 0,
      maxLife: 0.45 + Math.random() * 0.58,
      seed: Math.random(),
      buoyancy: 0.16 + Math.random() * 0.34
    });
  }

  update(dt, viewportH = 900) {
    this._time += dt;
    this.bloodDropMat.uniforms.uViewportH.value = viewportH;
    this.bloodMistMat.uniforms.uViewportH.value = viewportH;
    this.bloodMistMat.uniforms.uTime.value = this._time;
    this.spiritMistMat.uniforms.uViewportH.value = viewportH;
    this.spiritMistMat.uniforms.uTime.value = this._time;

    // 1. Update steel sparks (streaks + tiny round heads, subtle stone bounce!)
    const linePos = this.lineGeo.attributes.position.array;
    const lineCol = this.lineGeo.attributes.color.array;
    const dotPos = this.dotGeo.attributes.position.array;
    const dotCol = this.dotGeo.attributes.color.array;
    const drag = Math.pow(0.28, dt);

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      s.vy -= 10.5 * dt;
      s.vx *= drag;
      s.vz *= drag;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      if (s.y < 0.025) {
        s.y = 0.025;
        s.vy = Math.abs(s.vy) * 0.38;
        s.vx *= 0.72;
        s.vz *= 0.72;
      }
    }

    for (let i = 0; i < this.maxSparks; i++) {
      const lIdx = i * 6;
      const dIdx = i * 3;
      if (i < this.sparks.length) {
        const s = this.sparks[i];
        const fade = Math.max(0, s.life / s.maxLife);
        const trailT = 0.032; // crisp velocity-proportional streak length
        const tx = s.x - s.vx * trailT;
        const ty = Math.max(0.02, s.y - s.vy * trailT);
        const tz = s.z - s.vz * trailT;

        linePos[lIdx] = s.x;
        linePos[lIdx + 1] = s.y;
        linePos[lIdx + 2] = s.z;
        linePos[lIdx + 3] = tx;
        linePos[lIdx + 4] = ty;
        linePos[lIdx + 5] = tz;

        lineCol[lIdx] = s.r * fade;
        lineCol[lIdx + 1] = s.g * fade;
        lineCol[lIdx + 2] = s.b * fade;
        lineCol[lIdx + 3] = s.r * fade * 0.35;
        lineCol[lIdx + 4] = s.g * fade * 0.16;
        lineCol[lIdx + 5] = s.b * fade * 0.05;

        dotPos[dIdx] = s.x;
        dotPos[dIdx + 1] = s.y;
        dotPos[dIdx + 2] = s.z;
        dotCol[dIdx] = s.r * fade;
        dotCol[dIdx + 1] = s.g * fade;
        dotCol[dIdx + 2] = s.b * fade;
      } else {
        linePos[lIdx + 1] = -100;
        linePos[lIdx + 4] = -100;
        dotPos[dIdx + 1] = -100;
      }
    }
    this.lineGeo.attributes.position.needsUpdate = true;
    this.lineGeo.attributes.color.needsUpdate = true;
    this.dotGeo.attributes.position.needsUpdate = true;
    this.dotGeo.attributes.color.needsUpdate = true;

    // 2. Emit continuous pressurized arterial fluid streams (creates cohesive curving liquid arcs made purely of droplets!)
    for (let j = this.bloodJets.length - 1; j >= 0; j--) {
      const jet = this.bloodJets[j];
      jet.age += dt;
      if (jet.age >= jet.duration) {
        this.bloodJets.splice(j, 1);
        continue;
      }
      const pressure = Math.max(0.15, 1.0 - (jet.age / jet.duration) * 0.78);
      jet.yaw += jet.yawRate * dt;
      jet.y = Math.max(0.25, jet.y - 0.38 * dt);
      jet.acc += jet.rate * pressure * dt;
      const emitN = Math.min(40, Math.floor(jet.acc));
      jet.acc -= emitN;
      for (let k = 0; k < emitN; k++) {
        // Sub-frame jitter so stream reads as continuous high-speed spray rather than beaded pulses
        const subT = Math.random() * dt;
        const cone = 0.11 + (1 - pressure) * 0.20;
        const yw = jet.yaw + (Math.random() - 0.5) * cone;
        const el = jet.elev * pressure + (Math.random() - 0.5) * cone;
        const sp = jet.speed * pressure * (0.78 + Math.random() * 0.42);
        const vx = Math.cos(yw) * Math.cos(el) * sp;
        const vy = Math.sin(el) * sp + 0.45 * pressure;
        const vz = Math.sin(yw) * Math.cos(el) * sp;
        const u = Math.pow(Math.random(), 2.2);
        const size = 0.004 + u * 0.014;
        this._pushBloodDrop(
          jet.x + vx * subT + (Math.random() - 0.5) * 0.025,
          jet.y + vy * subT + (Math.random() - 0.5) * 0.025,
          jet.z + vz * subT + (Math.random() - 0.5) * 0.025,
          vx, vy, vz,
          size,
          0.34 + Math.random() * 0.34
        );
      }
    }

    // 3. Update volumetric crimson blood-mist aerosol puffs
    const mistPos = this.bloodMistGeo.attributes.position.array;
    const mistSize = this.bloodMistGeo.attributes.aSize.array;
    const mistAge = this.bloodMistGeo.attributes.aAge.array;
    const mistSeed = this.bloodMistGeo.attributes.aSeed.array;
    const mistDrag = Math.pow(0.08, dt);

    for (let i = this.bloodMist.length - 1; i >= 0; i--) {
      const m = this.bloodMist[i];
      m.age += dt;
      if (m.age >= m.maxLife) {
        this.bloodMist.splice(i, 1);
        continue;
      }
      m.vx *= mistDrag;
      m.vy = (m.vy - 0.45 * dt) * mistDrag;
      m.vz *= mistDrag;
      m.x += m.vx * dt;
      m.y = Math.max(0.08, m.y + m.vy * dt);
      m.z += m.vz * dt;
    }

    for (let i = 0; i < this.maxMist; i++) {
      const idx = i * 3;
      if (i < this.bloodMist.length) {
        const m = this.bloodMist[i];
        const frac = Math.min(1, m.age / m.maxLife);
        const expand = 1 - Math.pow(1 - frac, 2.2);
        mistPos[idx] = m.x;
        mistPos[idx + 1] = m.y;
        mistPos[idx + 2] = m.z;
        mistSize[i] = m.startSize + (m.endSize - m.startSize) * expand;
        mistAge[i] = frac;
        mistSeed[i] = m.seed;
      } else {
        mistPos[idx + 1] = -100;
        mistSize[i] = 0;
        mistAge[i] = 1;
      }
    }
    this.bloodMistGeo.attributes.position.needsUpdate = true;
    this.bloodMistGeo.attributes.aSize.needsUpdate = true;
    this.bloodMistGeo.attributes.aAge.needsUpdate = true;
    this.bloodMistGeo.attributes.aSeed.needsUpdate = true;

    // 3b. Update world-space curling spirit-light vapor wisps (air drag + night breeze + erratic curl!)
    const smPos = this.spiritMistGeo.attributes.position.array;
    const smCol = this.spiritMistGeo.attributes.aColor.array;
    const smSize = this.spiritMistGeo.attributes.aSize.array;
    const smAge = this.spiritMistGeo.attributes.aAge.array;
    const smSeed = this.spiritMistGeo.attributes.aSeed.array;
    const smDrag = Math.pow(0.14, dt);
    const windX = Math.sin(this._time * 0.42) * 0.42 + Math.cos(this._time * 1.05) * 0.18;
    const windZ = Math.cos(this._time * 0.34) * 0.34 + Math.sin(this._time * 0.88) * 0.16;

    for (let i = this.spiritMist.length - 1; i >= 0; i--) {
      const m = this.spiritMist[i];
      m.age += dt;
      if (m.age >= m.maxLife) {
        this.spiritMist.splice(i, 1);
        continue;
      }
      const curlA = this._time * 2.4 + m.seed * 19.3;
      const swirlX = Math.cos(curlA) * 0.32;
      const swirlZ = Math.sin(curlA * 0.87) * 0.32;
      m.vx = m.vx * smDrag + (windX + swirlX) * (1 - smDrag);
      m.vz = m.vz * smDrag + (windZ + swirlZ) * (1 - smDrag);
      m.vy = m.vy * Math.pow(0.45, dt) + m.buoyancy * dt;
      m.x += m.vx * dt;
      m.y = Math.max(0.12, m.y + m.vy * dt);
      m.z += m.vz * dt;
    }

    for (let i = 0; i < this.maxSpiritMist; i++) {
      const idx = i * 3;
      if (i < this.spiritMist.length) {
        const m = this.spiritMist[i];
        const frac = Math.min(1, m.age / m.maxLife);
        const expand = 1 - Math.pow(1 - frac, 2.0);
        smPos[idx] = m.x;
        smPos[idx + 1] = m.y;
        smPos[idx + 2] = m.z;
        smCol[idx] = m.r;
        smCol[idx + 1] = m.g;
        smCol[idx + 2] = m.b;
        smSize[i] = m.startSize + (m.endSize - m.startSize) * expand;
        smAge[i] = frac;
        smSeed[i] = m.seed;
      } else {
        smPos[idx + 1] = -100;
        smSize[i] = 0;
        smAge[i] = 1;
      }
    }
    this.spiritMistPoints.visible = this.spiritMist.length > 0;
    if (this.spiritMistPoints.visible || this._hadSpiritMist) {
      this.spiritMistGeo.attributes.position.needsUpdate = true;
      this.spiritMistGeo.attributes.aColor.needsUpdate = true;
      this.spiritMistGeo.attributes.aSize.needsUpdate = true;
      this.spiritMistGeo.attributes.aAge.needsUpdate = true;
      this.spiritMistGeo.attributes.aSeed.needsUpdate = true;
      this._hadSpiritMist = this.spiritMist.length > 0;
    }

    // 4. Update high-density wet blood droplets (size-dependent drag + gravel splash-back!)
    const dropPos = this.bloodDropGeo.attributes.position.array;
    const dropVel = this.bloodDropGeo.attributes.aVel.array;
    const dropSize = this.bloodDropGeo.attributes.aSize.array;
    const dropLife = this.bloodDropGeo.attributes.aLife.array;
    const dropSeed = this.bloodDropGeo.attributes.aSeed.array;
    const fineDrag = Math.pow(0.24, dt);
    const heavyDrag = Math.pow(0.62, dt);

    for (let i = this.bloodDrops.length - 1; i >= 0; i--) {
      const b = this.bloodDrops[i];
      b.life -= dt;
      const heaviness = Math.min(1, Math.max(0, (b.size - 0.0035) / 0.014));
      const d = fineDrag + (heavyDrag - fineDrag) * heaviness;
      b.vy -= (10.0 + heaviness * 2.8) * dt;
      b.vx *= d;
      b.vz *= d;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.z += b.vz * dt;
      if (b.y <= 0.025) {
        // Heavy fast drops splash tiny micro-droplets back up off the gravel!
        if (!b.splashed && heaviness > 0.45 && Math.abs(b.vy) > 1.8 && Math.random() < 0.30) {
          b.splashed = true;
          b.y = 0.028;
          const a = Math.random() * Math.PI * 2;
          const sp = 0.45 + Math.random() * 0.95;
          b.vx = Math.cos(a) * sp;
          b.vy = 0.55 + Math.random() * 1.15;
          b.vz = Math.sin(a) * sp;
          b.size *= 0.48;
          b.life = Math.min(b.life, 0.24);
          continue;
        }
        this.bloodDrops.splice(i, 1);
        continue;
      }
      if (b.life <= 0) {
        this.bloodDrops.splice(i, 1);
      }
    }

    for (let i = 0; i < this.maxDrops; i++) {
      const idx = i * 3;
      if (i < this.bloodDrops.length) {
        const b = this.bloodDrops[i];
        dropPos[idx] = b.x;
        dropPos[idx + 1] = b.y;
        dropPos[idx + 2] = b.z;
        dropVel[idx] = b.vx;
        dropVel[idx + 1] = b.vy;
        dropVel[idx + 2] = b.vz;
        dropSize[i] = b.size;
        dropLife[i] = Math.max(0, b.life / b.maxLife);
        dropSeed[i] = b.seed;
      } else {
        dropPos[idx + 1] = -100;
        dropSize[i] = 0;
        dropLife[i] = 0;
      }
    }
    this.bloodDropGeo.attributes.position.needsUpdate = true;
    this.bloodDropGeo.attributes.aVel.needsUpdate = true;
    this.bloodDropGeo.attributes.aSize.needsUpdate = true;
    this.bloodDropGeo.attributes.aLife.needsUpdate = true;
    this.bloodDropGeo.attributes.aSeed.needsUpdate = true;
  }
}

// "No form makes a form": Pure living sumi-e smoke swirl hinting at torso, crown & billowing sleeves
let _smokeTex = null;

function getSmokePuffTexture() {
  if (_smokeTex) return _smokeTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0.0, 'rgba(255, 255, 255, 0.96)');
  g.addColorStop(0.38, 'rgba(228, 234, 246, 0.66)');
  g.addColorStop(0.72, 'rgba(165, 175, 198, 0.24)');
  g.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _smokeTex = new THREE.CanvasTexture(c);
  return _smokeTex;
}

function solveArmIK(shoulder, hand, upperLen, foreLen, side, outElbow) {
  const dx = hand.x - shoulder.x;
  const dy = hand.y - shoulder.y;
  const dz = hand.z - shoulder.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < 0.001) {
    outElbow.set(shoulder.x + side * 0.14, shoulder.y - 0.14, shoulder.z - 0.06);
    return outElbow;
  }

  // Elastic samurai-smoke reach: if a wide slash or knockback extends beyond rigid reach,
  // gently stretch upper/forearm lengths so the smoky hand stays locked to the hilt with a natural bend.
  let L1 = upperLen;
  let L2 = foreLen;
  const maxR = L1 + L2 - 0.015;
  if (d > maxR) {
    const stretch = (d + 0.025) / (L1 + L2);
    L1 *= stretch;
    L2 *= stretch;
  }

  const ux = dx / d;
  const uy = dy / d;
  const uz = dz / d;

  // Law of cosines for exact elbow projection along shoulder -> hand axis
  const a = Math.max(0.02, Math.min(L1 - 0.01, (L1 * L1 + d * d - L2 * L2) / (2 * d)));
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));

  // Kenjutsu pole direction: elbows flare naturally outward (+side X), downward (-Y), slightly back (-Z)
  let px = side * 0.80;
  let py = -0.56;
  let pz = -0.24;
  // Gram-Schmidt orthogonalize pole against unit direction u
  const dot = px * ux + py * uy + pz * uz;
  px -= dot * ux;
  py -= dot * uy;
  pz -= dot * uz;
  let plen = Math.hypot(px, py, pz);
  if (plen < 0.001) {
    px = side * 0.7;
    py = 0;
    pz = -0.7;
    const d2 = px * ux + py * uy + pz * uz;
    px -= d2 * ux;
    py -= d2 * uy;
    pz -= d2 * uz;
    plen = Math.hypot(px, py, pz) || 1;
  }
  px /= plen;
  py /= plen;
  pz /= plen;

  outElbow.set(
    shoulder.x + ux * a + px * h,
    shoulder.y + uy * a + py * h,
    shoulder.z + uz * a + pz * h
  );
  return outElbow;
}

function buildSmokeBody(count = 168, dimmed = false, tint = [0.15, 0.17, 0.26]) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const particles = [];

  const armCount = Math.floor(count * 0.40); // 20% right arm+grip, 20% left arm+grip, 60% torso/head
  const coreCount = count - armCount;

  for (let i = 0; i < count; i++) {
    if (i < coreCount) {
      // Core torso & drifting crown wisp (slightly tighter silhouette so higher density feels ink-solid)
      const hNorm = Math.random(); // 0 = hem, 0.78 = shoulders, 1.0 = crown/head mist
      let baseRadius;
      if (hNorm < 0.42) {
        baseRadius = 0.29 - hNorm * 0.26; // flared lower hakama mist
      } else if (hNorm < 0.80) {
        baseRadius = 0.17 + Math.sin(((hNorm - 0.42) / 0.38) * Math.PI) * 0.15; // chest/shoulders
      } else {
        baseRadius = 0.135 * (1 - (hNorm - 0.80) / 0.25); // dense head crown
      }
      particles.push({
        kind: 'core',
        hNorm,
        angle: Math.random() * Math.PI * 2,
        angSpeed: (0.85 + Math.random() * 1.1) * (Math.random() < 0.5 ? 1 : -1),
        riseSpeed: 0.11 + Math.random() * 0.13,
        baseRadius: Math.max(0.035, baseRadius) * (0.62 + Math.random() * 0.50),
        phase: Math.random() * Math.PI * 2,
        ox: 0, oy: 0, oz: 0,
        vx: 0, vy: 0, vz: 0,
        crimson: 0
      });
    } else {
      // Left (+1) & right (-1) physics-driven smoke arms, billowing haori sleeves & gripping hands
      const armIdx = i - coreCount;
      const side = (armIdx % 2 === 0) ? -1 : 1; // -1 = enemy right arm, +1 = enemy left arm
      const isGrip = (armIdx % 5 === 0); // ~20% of arm puffs cling tightly to the hilt/hand grip
      particles.push({
        kind: 'arm',
        side,
        isGrip,
        armT: isGrip ? (0.88 + Math.random() * 0.12) : Math.random(), // 0 = shoulder, 0.5 = elbow, 1.0 = gripping hand
        flowSpeed: isGrip ? 0.04 : (0.18 + Math.random() * 0.18),
        angle: Math.random() * Math.PI * 2,
        angSpeed: (1.2 + Math.random() * 1.2) * side,
        baseRadius: isGrip ? (0.018 + Math.random() * 0.018) : (0.030 + Math.random() * 0.046),
        phase: Math.random() * Math.PI * 2,
        // Spring-damper physical state so smoke arms & sleeves trail with real momentum during slashes
        physInit: false,
        curX: 0, curY: 1.2, curZ: 0,
        pvx: 0, pvy: 0, pvz: 0,
        ox: 0, oy: 0, oz: 0,
        vx: 0, vy: 0, vz: 0,
        crimson: 0
      });
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: dimmed ? 0.20 : 0.24,
    map: getSmokePuffTexture(),
    vertexColors: true,
    transparent: true,
    opacity: dimmed ? 0.44 : 0.78,
    depthWrite: false
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  return { points, geo, mat, particles, dimmed, tint };
}

function updateSmokeBody(smoke, dt, time, rigPose = null) {
  const pos = smoke.geo.attributes.position.array;
  const col = smoke.geo.attributes.color.array;
  const dim = smoke.dimmed ? 0.68 : 1.0;
  const [tr, tg, tb] = smoke.tint || [0.15, 0.17, 0.26];
  const simDt = Math.min(dt, 0.045);

  const torsoYaw = rigPose ? rigPose.torsoYaw : 0;
  const torsoLean = rigPose ? rigPose.torsoLean : 0;
  const cosTY = Math.cos(torsoYaw);
  const sinTY = Math.sin(torsoYaw);

  for (let i = 0; i < smoke.particles.length; i++) {
    const p = smoke.particles[i];
    p.angle += p.angSpeed * dt;

    // Damped recovery after a glancing slash parts the smoke
    p.ox += p.vx * dt;
    p.oy += p.vy * dt;
    p.oz += p.vz * dt;
    const damp = Math.pow(0.06, dt);
    p.vx *= damp;
    p.vy *= damp;
    p.vz *= damp;
    p.ox *= Math.pow(0.18, dt);
    p.oy *= Math.pow(0.18, dt);
    p.oz *= Math.pow(0.18, dt);
    p.crimson = Math.max(0, p.crimson - dt * 0.65);

    let px, py, pz, edgeFade;
    if (p.kind === 'core') {
      p.hNorm += p.riseSpeed * dt;
      if (p.hNorm > 1.0) p.hNorm -= 1.0;
      const y = 0.08 + p.hNorm * 1.66;
      const morph = 1.0 + Math.sin(time * 1.8 + p.phase + p.hNorm * 4.0) * 0.20;
      const r = p.baseRadius * morph;
      const swayX = Math.sin(time * 1.2 + p.hNorm * 2.5) * 0.048;
      const swayZ = Math.cos(time * 1.1 + p.hNorm * 2.2) * 0.040;
      const lx = Math.cos(p.angle) * r + swayX;
      const lz = Math.sin(p.angle) * r * 0.72 + swayZ - 0.06;

      // Upper torso & shoulders twist and lean naturally into every windup, cut, and parry recoil
      const upperW = Math.max(0, Math.min(1, (p.hNorm - 0.30) / 0.52));
      const rx = lx * (1 - upperW) + (lx * cosTY + lz * sinTY) * upperW;
      const rz = lz * (1 - upperW) + (-lx * sinTY + lz * cosTY) * upperW + torsoLean * upperW * 0.85;

      px = rx + p.ox;
      py = y - Math.abs(torsoLean) * upperW * 0.12 + p.oy;
      pz = rz + p.oz;
      edgeFade = Math.sin(p.hNorm * Math.PI);
    } else if (rigPose) {
      // Physics-driven human-like smoke arm following 2-bone IK (shoulder -> elbow -> weapon grip)
      if (!p.isGrip) {
        p.armT += p.flowSpeed * dt;
        if (p.armT > 1.0) p.armT -= 1.0;
      }
      const t = p.armT;
      const sh = p.side < 0 ? rigPose.rightShoulder : rigPose.leftShoulder;
      const el = p.side < 0 ? rigPose.rightElbow : rigPose.leftElbow;
      const hd = p.side < 0 ? rigPose.rightHand : rigPose.leftHand;

      // Smooth anatomical curve through shoulder (t=0) -> elbow (t=0.5) -> gripping hand (t=1.0)
      let cx, cy, cz;
      if (t < 0.5) {
        const u = t * 2.0;
        cx = sh.x + (el.x - sh.x) * u;
        cy = sh.y + (el.y - sh.y) * u;
        cz = sh.z + (el.z - sh.z) * u;
      } else {
        const u = (t - 0.5) * 2.0;
        cx = el.x + (hd.x - el.x) * u;
        cy = el.y + (hd.y - el.y) * u;
        cz = el.z + (hd.z - el.z) * u;
      }

      // Billowing samurai haori sleeve drape widest near elbow/mid-forearm, tightening smoothly at the gripping hand
      const sleeveBulge = p.isGrip ? 0.55 : (0.72 + Math.sin(t * Math.PI) * 0.78);
      const sleeveDrop = p.isGrip ? 0 : (Math.sin(t * Math.PI) * 0.055);
      const r = p.baseRadius * sleeveBulge;
      const tx = cx + Math.cos(p.angle) * r;
      const ty = cy + Math.sin(p.angle) * r - sleeveDrop;
      const tz = cz + Math.sin(p.angle + 1.2) * r;

      if (!p.physInit) {
        p.curX = tx;
        p.curY = ty;
        p.curZ = tz;
        p.pvx = p.pvy = p.pvz = 0;
        p.physInit = true;
      } else {
        // High spring stiffness at the gripping hand (stays locked to the sword hilt!),
        // looser aerodynamic lag along the sleeve/elbow so smoke trails dynamically behind fast slashes!
        const stiffness = p.isGrip ? 240.0 : (92.0 + t * 88.0);
        const damping = p.isGrip ? 24.0 : (13.5 + t * 5.0);
        const ax = (tx - p.curX) * stiffness - p.pvx * damping;
        const ay = (ty - p.curY) * stiffness - p.pvy * damping;
        const az = (tz - p.curZ) * stiffness - p.pvz * damping;
        p.pvx += ax * simDt;
        p.pvy += ay * simDt;
        p.pvz += az * simDt;
        p.curX += p.pvx * simDt;
        p.curY += p.pvy * simDt;
        p.curZ += p.pvz * simDt;
      }

      px = p.curX + p.ox;
      py = p.curY + p.oy;
      pz = p.curZ + p.oz;
      edgeFade = p.isGrip ? 0.95 : (0.55 + Math.sin(t * Math.PI) * 0.45);
    } else {
      // Fallback draped idle smoke arm for distant waiting samurai
      p.armT += p.flowSpeed * dt;
      if (p.armT > 1.0) p.armT -= 1.0;
      const t = p.armT;
      const wave = Math.sin(time * 2.1 + p.phase + t * 3.2) * 0.065;
      const cx = p.side * (0.22 + t * 0.34);
      const cy = 1.38 - t * 0.44 + wave;
      const cz = -0.02 + t * 0.20 + Math.cos(time * 1.7 + p.phase) * 0.04;
      const r = p.baseRadius * (1.0 - t * 0.35);
      px = cx + Math.cos(p.angle) * r + p.ox;
      py = cy + Math.sin(p.angle) * r + p.oy;
      pz = cz + Math.sin(p.angle + 1.2) * r + p.oz;
      edgeFade = Math.sin(t * Math.PI) * 0.9;
    }

    const idx = i * 3;
    pos[idx] = px;
    pos[idx + 1] = py;
    pos[idx + 2] = pz;

    const baseR = (tr + 0.11 * edgeFade) * dim;
    const baseG = (tg + 0.12 * edgeFade) * dim;
    const baseB = (tb + 0.14 * edgeFade) * dim;
    col[idx] = baseR + p.crimson * 0.44;
    col[idx + 1] = baseG * (1 - p.crimson * 0.82);
    col[idx + 2] = baseB * (1 - p.crimson * 0.82);
  }

  smoke.geo.attributes.position.needsUpdate = true;
  smoke.geo.attributes.color.needsUpdate = true;
}

// Generative woodblock-inspired geometric Japanese Oni / Hannya / Menpo mask overlaid very faintly in the head smoke
function createGeometricOniTexture(seed = 1, isBoss = false) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Deterministic Mulberry32 PRNG so each rival has a distinct geometric demon face
  let s = (seed | 0) ^ 0x9e3779b9;
  const rand = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = (n) => Math.floor(rand() * n);

  const cx = 128;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.96)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Helper to draw bilaterally symmetrical strokes across x = 128
  const mirror = (fn) => {
    for (const sign of [-1, 1]) {
      ctx.save();
      ctx.translate(cx, 0);
      ctx.scale(sign, 1);
      fn();
      ctx.restore();
    }
  };

  const hornStyle = pick(4);
  const eyeStyle = pick(4);
  const browStyle = pick(3);
  const mouthStyle = pick(4);
  const faceW = 62 + rand() * 14;
  const jawW = 36 + rand() * 14;

  // 1. Bold woodblock-style geometric facial contour & cheekbone ridge (thick enough to survive 3D distance!)
  mirror(() => {
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    ctx.moveTo(0, 54);
    ctx.lineTo(faceW * 0.72, 60);
    ctx.lineTo(faceW, 108);
    ctx.lineTo(faceW * 0.88, 162);
    ctx.lineTo(jawW, 214);
    ctx.lineTo(0, 226);
    ctx.stroke();

    // Inner angular cheekbone & temple facet lines
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(faceW * 0.92, 114);
    ctx.lineTo(faceW * 0.56, 138);
    ctx.lineTo(jawW * 0.92, 166);
    ctx.stroke();

    // Woodblock-style geometric cheek/temple hatching lines
    ctx.lineWidth = 2.8;
    const hatchCount = 4 + pick(2);
    for (let i = 0; i < hatchCount; i++) {
      const u = i / Math.max(1, hatchCount - 1);
      const x0 = faceW * (0.64 + u * 0.24);
      const y0 = 136 + u * 30;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 - 16, y0 + 11);
      ctx.stroke();
    }
  });

  // 2. Generative Oni / Hannya Horns (bold woodblock silhouettes with parallel band rings!)
  mirror(() => {
    const baseX = faceW * (0.48 + rand() * 0.14);
    const baseY = 66;
    const tipH = isBoss ? 12 : (18 + rand() * 14);
    ctx.lineWidth = 6.2;

    if (hornStyle === 0) {
      // Swept curved Hannya horns with concentric band lines
      const tipX = baseX + 34 + rand() * 14;
      ctx.beginPath();
      ctx.moveTo(baseX - 10, baseY + 6);
      ctx.quadraticCurveTo(baseX + 16, baseY - 18, tipX, tipH);
      ctx.quadraticCurveTo(baseX + 26, baseY - 6, baseX + 12, baseY + 12);
      ctx.stroke();
      ctx.lineWidth = 3.0;
      for (let b = 1; b <= 4; b++) {
        const u = b / 5;
        const bx = baseX + u * (tipX - baseX) * 0.82;
        const by = baseY + (tipH - baseY) * u * 0.88;
        ctx.beginPath();
        ctx.moveTo(bx - 8 * (1 - u * 0.65), by - 3);
        ctx.lineTo(bx + 8 * (1 - u * 0.65), by + 4);
        ctx.stroke();
      }
    } else if (hornStyle === 1) {
      // Angular stepped geometric lightning horns
      const midX = baseX + 18;
      const midY = baseY - 22;
      const tipX = baseX + 10;
      ctx.beginPath();
      ctx.moveTo(baseX - 9, baseY + 6);
      ctx.lineTo(midX - 5, midY + 4);
      ctx.lineTo(tipX, tipH);
      ctx.lineTo(midX + 10, midY - 2);
      ctx.lineTo(baseX + 11, baseY + 10);
      ctx.stroke();
    } else if (hornStyle === 2) {
      // Tall twin vertical Oni spikes with geometric diamond base
      const tipX = baseX + 6;
      ctx.beginPath();
      ctx.moveTo(baseX - 9, baseY + 8);
      ctx.lineTo(tipX, tipH);
      ctx.lineTo(baseX + 10, baseY + 8);
      ctx.stroke();
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(baseX, baseY + 14);
      ctx.lineTo(baseX + 9, baseY + 6);
      ctx.lineTo(baseX, baseY - 5);
      ctx.lineTo(baseX - 9, baseY + 6);
      ctx.closePath();
      ctx.stroke();
    } else {
      // Wide low crescent bull-demon horns
      const tipX = baseX + 38;
      ctx.beginPath();
      ctx.moveTo(baseX - 7, baseY + 10);
      ctx.lineTo(baseX + 26, baseY + 4);
      ctx.lineTo(tipX, tipH + 10);
      ctx.lineTo(baseX + 34, baseY + 16);
      ctx.lineTo(baseX + 8, baseY + 20);
      ctx.stroke();
    }
  });

  // 3. Geometric Forehead Crest & Vertical Brow Hatching
  ctx.lineWidth = 4.6;
  if (browStyle === 0) {
    // Triple-chevron uroko crest
    for (let k = 0; k < 2; k++) {
      const y = 66 + k * 13;
      ctx.beginPath();
      ctx.moveTo(cx - 18 + k * 4, y);
      ctx.lineTo(cx, y + 13);
      ctx.lineTo(cx + 18 - k * 4, y);
      ctx.stroke();
    }
  } else if (browStyle === 1) {
    // Concentric diamond third-eye seal
    ctx.beginPath();
    ctx.moveTo(cx, 60);
    ctx.lineTo(cx + 16, 76);
    ctx.lineTo(cx, 92);
    ctx.lineTo(cx - 16, 76);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, 76, 5.0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Bold V-furrow crest
    ctx.beginPath();
    ctx.moveTo(cx - 24, 64);
    ctx.lineTo(cx, 94);
    ctx.lineTo(cx + 24, 64);
    ctx.stroke();
  }

  // Parallel woodblock vertical brow ridges
  mirror(() => {
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(6, 108);
    ctx.lineTo(22, 90);
    ctx.lineTo(52, 95);
    ctx.stroke();

    ctx.lineWidth = 3.2;
    for (let i = 0; i < 4; i++) {
      const x = 16 + i * 10;
      ctx.beginPath();
      ctx.moveTo(x, 80 + i * 1.5);
      ctx.lineTo(x + 2, 94 + i * 1.2);
      ctx.stroke();
    }
  });

  // 4. Generative Glaring Demon Eyes (bold enough to glimmer faintly through smoke!)
  mirror(() => {
    const ex = 28;
    const ey = 120;
    ctx.lineWidth = 5.4;
    if (eyeStyle === 0) {
      // Stark concentric staring rings (woodblock Hannya / Oni glare)
      ctx.beginPath();
      ctx.arc(ex, ey, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.arc(ex, ey, 9.0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex, ey, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (eyeStyle === 1) {
      // Sharp slanted geometric diamond eyes
      ctx.beginPath();
      ctx.moveTo(ex - 15, ey + 5);
      ctx.lineTo(ex, ey - 9);
      ctx.lineTo(ex + 17, ey - 5);
      ctx.lineTo(ex + 2, ey + 10);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex + 1, ey, 4.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (eyeStyle === 2) {
      // Fierce double-crescent Kabuki glare
      ctx.beginPath();
      ctx.moveTo(ex - 14, ey + 5);
      ctx.quadraticCurveTo(ex + 2, ey - 13, ex + 17, ey - 3);
      ctx.quadraticCurveTo(ex + 2, ey + 11, ex - 14, ey + 5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex + 1, ey, 5.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Geometric hexagonal demon eyes with vertical slit pupil
      ctx.beginPath();
      ctx.moveTo(ex - 14, ey + 2);
      ctx.lineTo(ex - 5, ey - 9);
      ctx.lineTo(ex + 10, ey - 9);
      ctx.lineTo(ex + 16, ey - 1);
      ctx.lineTo(ex + 7, ey + 9);
      ctx.lineTo(ex - 7, ey + 9);
      ctx.closePath();
      ctx.stroke();
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(ex + 1, ey - 7);
      ctx.lineTo(ex + 1, ey + 7);
      ctx.stroke();
    }
  });

  // 5. Geometric Nose Bridge
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.moveTo(cx, 108);
  ctx.lineTo(cx - 12, 146);
  ctx.lineTo(cx, 152);
  ctx.lineTo(cx + 12, 146);
  ctx.closePath();
  ctx.stroke();

  // 6. Generative Geometric Fangs / Grimace / Samurai Menpo Lattice
  mirror(() => {
    ctx.lineWidth = 5.4;
    if (mouthStyle === 0) {
      // Wide angular fanged Oni grin with geometric teeth bars
      ctx.beginPath();
      ctx.moveTo(0, 168);
      ctx.lineTo(24, 171);
      ctx.lineTo(44, 162);
      ctx.lineTo(34, 194);
      ctx.lineTo(14, 198);
      ctx.lineTo(0, 195);
      ctx.stroke();

      // Sharp geometric fangs & teeth
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(18, 170);
      ctx.lineTo(24, 189);
      ctx.lineTo(30, 168);
      ctx.stroke();
      ctx.lineWidth = 3.0;
      for (let t = 5; t <= 15; t += 5) {
        ctx.beginPath();
        ctx.moveTo(t, 169);
        ctx.lineTo(t, 182);
        ctx.stroke();
      }
    } else if (mouthStyle === 1) {
      // Snarling crescent mouth with prominent lower tusks
      ctx.beginPath();
      ctx.moveTo(0, 174);
      ctx.quadraticCurveTo(22, 166, 42, 176);
      ctx.quadraticCurveTo(24, 202, 0, 194);
      ctx.stroke();
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.moveTo(18, 194);
      ctx.lineTo(26, 169);
      ctx.lineTo(32, 190);
      ctx.stroke();
    } else if (mouthStyle === 2) {
      // Stoic geometric samurai Menpo war-mask lattice
      ctx.beginPath();
      ctx.moveTo(0, 166);
      ctx.lineTo(36, 168);
      ctx.lineTo(26, 204);
      ctx.lineTo(0, 210);
      ctx.stroke();
      ctx.lineWidth = 3.4;
      for (let k = 0; k < 3; k++) {
        const y = 176 + k * 9;
        ctx.beginPath();
        ctx.moveTo(4, y);
        ctx.lineTo(28 - k * 3, y - 3);
        ctx.stroke();
      }
    } else {
      // Minimalist jagged geometric chevron mouth
      ctx.beginPath();
      ctx.moveTo(0, 174);
      ctx.lineTo(12, 185);
      ctx.lineTo(24, 172);
      ctx.lineTo(38, 183);
      ctx.stroke();
    }
  });

  // Soft radial feathering so the geometric mask has zero hard border and dissolves naturally into the head smoke
  ctx.globalCompositeOperation = 'destination-in';
  const fade = ctx.createRadialGradient(cx, 128, 42, cx, 128, 124);
  fade.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  fade.addColorStop(0.76, 'rgba(255, 255, 255, 0.85)');
  fade.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = fade;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(c);
  // Disable mipmapping so bold geometric linework never gets crushed to zero alpha at 3-5m dueling distance
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function buildOniFaceOverlay(seed = 1, isBoss = false, armored = false) {
  const tex = createGeometricOniTexture(seed, isBoss);

  // Gently bowed 3D mask curvature (never looks like a flat pasted sticker)
  const geo = new THREE.PlaneGeometry(0.36, 0.40, 6, 6);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const zCurve = (1 - Math.min(1, (x * x) / 0.036 + (y * y) / 0.055)) * 0.055;
    pos.setZ(i, zCurve);
  }
  geo.computeVertexNormals();

  const maskColor = armored
    ? (isBoss ? 0xffcf6a : 0x9ef0ff)
    : (isBoss ? 0xdcb4a4 : 0xb6c4da);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: armored ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: {
      uMaskTex: { value: tex },
      uTime: { value: 0.0 },
      uSeed: { value: ((seed & 1023) / 1023) * 10.0 },
      uOpacity: { value: armored ? (isBoss ? 0.62 : 0.54) : (isBoss ? 0.21 : 0.18) },
      uColor: { value: new THREE.Color(maskColor) },
      uArmored: { value: armored ? 1.0 : 0.0 }
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform sampler2D uMaskTex;
      uniform float uTime;
      uniform float uSeed;
      uniform float uOpacity;
      uniform vec3 uColor;
      uniform float uArmored;
      varying vec2 vUv;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.5);
        return fract(p.x * p.y);
      }

      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        // Gentle rising smoke turbulence warping the geometric demon lines (crisper in Shura armored mode!)
        float t = uTime * 0.65 + uSeed;
        float warpAmp = mix(0.026, 0.013, uArmored);
        vec2 warp = vec2(
          vnoise(vUv * 3.8 + vec2(t * 0.4, -t * 0.7)) - 0.5,
          vnoise(vUv * 4.2 + vec2(-t * 0.35, -t * 0.9 + 5.1)) - 0.5
        ) * warpAmp;
        vec4 texel = texture2D(uMaskTex, vUv + warp);
        if (texel.a < 0.04) discard;

        // Drifting smoke veil: faint in normal modes, burning clearly beneath the horned kabuto in Shura mode
        float wisp = vnoise(vUv * 2.5 + vec2(uSeed, -uTime * 0.54)) * 0.65
                   + vnoise(vUv * 5.0 + vec2(-uTime * 0.28, -uTime * 0.84)) * 0.35;
        float veilNormal = 0.06 + 0.94 * smoothstep(0.20, 0.80, wisp);
        float veilShura = 0.48 + 0.52 * smoothstep(0.08, 0.70, wisp);
        float veil = mix(veilNormal, veilShura, uArmored);

        // In Shura mode, let the glaring Oni eye band burn slightly hotter white-gold/cyan!
        float eyeBand = exp(-pow((vUv.y - 0.53) / 0.11, 2.0));
        vec3 col = mix(uColor, mix(uColor, vec3(1.0, 0.98, 0.94), 0.55), uArmored * eyeBand * 0.75);
        float alpha = texel.a * uOpacity * veil * (1.0 + uArmored * eyeBand * 0.35);
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col, min(0.95, alpha));
      }
    `
  });

  const mesh = new THREE.Mesh(geo, mat);
  // Sit cleanly on the front surface of the head smoke (right beneath the curved kabuto visor in Shura mode)
  mesh.position.set(0, 1.56, armored ? 0.185 : 0.16);
  mesh.renderOrder = armored ? 2 : 1;
  return { mesh, mat, tex };
}

// --- FLOATING LUMINOUS Ō-YOROI ARMOR (Shura Mode: 6 Left/Right Sculpted 3D Zones) ---
function createYoroiPlateMaterial(isBoss = false, seed = 1) {
  const baseCol = isBoss ? new THREE.Color(0x2a0c12) : new THREE.Color(0x0b1326);
  const glowCol = isBoss ? new THREE.Color(0xffc85c) : new THREE.Color(0x6ee4ff);
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uSeed: { value: (seed % 997) * 0.31 },
      uBaseColor: { value: baseCol },
      uGlowColor: { value: glowCol },
      uDamage: { value: 0 },     // 0 = intact, 0.5 = hairline crack, 1.0 = critical glowing fracture
      uHitFlash: { value: 0 },   // brief white-hot impact flash
      uFade: { value: 1.0 }      // smooth vanish fade after armor clatters to the gravel on kill
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      varying float vWorldY;
      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldY = worldPos.y;
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSeed;
      uniform vec3 uBaseColor;
      uniform vec3 uGlowColor;
      uniform float uDamage;
      uniform float uHitFlash;
      uniform float uFade;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      varying float vWorldY;

      float hash31(vec3 p) {
        return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453123);
      }

      float vnoise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = fract(p);
        vec3 u = f * f * (3.0 - 2.0 * f);
        float n000 = hash31(i + vec3(0,0,0));
        float n100 = hash31(i + vec3(1,0,0));
        float n010 = hash31(i + vec3(0,1,0));
        float n110 = hash31(i + vec3(1,1,0));
        float n001 = hash31(i + vec3(0,0,1));
        float n101 = hash31(i + vec3(1,0,1));
        float n011 = hash31(i + vec3(0,1,1));
        float n111 = hash31(i + vec3(1,1,1));
        return mix(
          mix(mix(n000, n100, u.x), mix(n010, n110, u.x), u.y),
          mix(mix(n001, n101, u.x), mix(n011, n111, u.x), u.y),
          u.z
        );
      }

      vec3 hash33(vec3 p) {
        p = vec3(
          dot(p, vec3(127.1, 311.7, 74.7)),
          dot(p, vec3(269.5, 183.3, 246.1)),
          dot(p, vec3(113.5, 271.9, 124.6))
        );
        return fract(sin(p) * 43758.5453123);
      }

      // 3D Voronoi cell-edge distance -> crisp jagged crystalline armor fracture seams!
      vec2 voronoiCrack(vec3 p) {
        vec3 n = floor(p);
        vec3 f = fract(p);
        float d1 = 8.0;
        float d2 = 8.0;
        float cellId = 0.0;
        for (int z = -1; z <= 1; z++) {
          for (int y = -1; y <= 1; y++) {
            for (int x = -1; x <= 1; x++) {
              vec3 g = vec3(float(x), float(y), float(z));
              vec3 o = hash33(n + g);
              vec3 r = g + o - f;
              float d = dot(r, r);
              if (d < d1) {
                d2 = d1;
                d1 = d;
                cellId = o.x;
              } else if (d < d2) {
                d2 = d;
              }
            }
          }
        }
        return vec2(sqrt(d2) - sqrt(d1), cellId);
      }

      void main() {
        vec3 N = normalize(vNormalW);
        if (!gl_FrontFacing) N = -N;
        vec3 V = normalize(vViewDir);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.25);

        // Directional moonlit lacquer shading so curved 3D contours & fluted ridges sculpt cleanly
        vec3 L = normalize(vec3(0.35, 0.78, 0.52));
        vec3 H = normalize(L + V);
        float diff = 0.35 + 0.65 * max(dot(N, L), 0.0);
        float spec = pow(max(dot(N, H), 0.0), 34.0);
        float pulse = 0.88 + 0.12 * sin(uTime * 3.0 + uSeed + vLocalPos.y * 7.5);

        // Subtle moving spirit-light energy texture inside intact plates:
        // dual-layer drifting luminous aurora currents + delicate caustic light filaments + rising body wave
        vec3 fp = vLocalPos * 7.2 + vec3(uSeed * 0.4, -uTime * 0.58, uTime * 0.22);
        float flow1 = vnoise3(fp);
        float flow2 = vnoise3(vLocalPos * 13.5 + vec3(-uTime * 0.34, -uTime * 0.96, uTime * 0.28) + flow1 * 1.45);
        float caustic = pow(1.0 - abs(flow2 - 0.5) * 2.0, 4.2);
        float mistSwirl = smoothstep(0.36, 0.84, flow1 * 0.55 + flow2 * 0.45);
        float bodyWave = pow(0.5 + 0.5 * sin(vWorldY * 3.4 - uTime * 2.0 + flow1 * 1.6), 5.0);

        // Deep lacquered obsidian body + crisp moonlight sheen + living spirit-light subsurface currents & rim
        vec3 col = uBaseColor * (0.76 + 0.72 * diff);
        col += mix(uGlowColor, vec3(0.95, 0.98, 1.0), 0.55) * spec * 0.55;
        col += uGlowColor * (0.12 + fresnel * 1.24) * pulse;
        col += uGlowColor * (mistSwirl * 0.20 + caustic * 0.42 + bodyWave * 0.24) * (0.78 + 0.45 * fresnel);
        col += mix(uGlowColor, vec3(1.0, 0.99, 0.96), 0.6) * caustic * bodyWave * 0.28;

        // ALIVE armor fracture network: jagged Voronoi clefts, physical alpha fissures & surging light currents!
        if (uDamage > 0.04) {
          vec3 p = vLocalPos * 12.5 + vec3(uSeed, uSeed * 1.37, -uSeed * 0.83);
          vec2 v1 = voronoiCrack(p);
          vec2 v2 = voronoiCrack(p * 2.15 + 3.7);
          float edge1 = v1.x;
          float edge2 = v2.x;

          // Physical cleft split: widest fractured fissures actually open dark-smoke gaps through the plate!
          float cleftW = mix(0.010, 0.044, uDamage);
          if (uDamage > 0.38 && edge1 < cleftW) {
            discard;
          }

          // Flowing electric spirit-light surge racing along fracture veins + unstable surge flicker
          float flowWave = 0.55 + 0.45 * sin(uTime * 11.0 - vLocalPos.y * 34.0 + v1.y * 12.0);
          float flicker = 0.84 + 0.16 * sin(uTime * 27.0 + uSeed * 4.0) + 0.18 * pow(max(0.0, sin(uTime * 6.5 + v1.y * 18.0)), 6.0);

          float core1 = 1.0 - smoothstep(cleftW, cleftW + mix(0.032, 0.072, uDamage), edge1);
          float halo1 = 1.0 - smoothstep(cleftW, cleftW + mix(0.11, 0.22, uDamage), edge1);
          float sub2  = (1.0 - smoothstep(0.0, mix(0.025, 0.065, uDamage), edge2)) * smoothstep(0.28, 0.85, uDamage);

          // Slightly shift individual fractured cell faces so pieces feel physically split & unseated!
          col *= 0.84 + 0.30 * v1.y;

          vec3 whiteHot = vec3(1.0, 0.99, 0.95);
          vec3 warmSurge = mix(uGlowColor, vec3(1.0, 0.86, 0.48), 0.35 * flowWave);
          col += warmSurge * halo1 * (0.85 + uDamage * 1.15) * flicker;
          col += whiteHot * max(core1, sub2 * 0.85) * (1.75 + uDamage * 1.85) * (0.75 + 0.55 * flowWave) * flicker;
          // Unstable fractured outer rim surges brightly as spirit-light leaks out
          col += uGlowColor * fresnel * uDamage * 0.95 * flicker;
        }

        // Sharp incandescent impact flash
        if (uHitFlash > 0.01) {
          col = mix(col, vec3(1.0, 0.99, 0.96), uHitFlash * 0.90);
        }

        float alpha = clamp(0.82 + fresnel * 0.16 + uDamage * 0.10 + uHitFlash * 0.18, 0.0, 0.98) * uFade;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(col * (0.35 + 0.65 * uFade), alpha);
      }
    `
  });
}

// Parametric double-walled curved 3D samurai armor shell (smooth elliptical contour, real bevel thickness, zero boxy slabs!)
function createCurvedArmorShell({
  rTop = 0.22,
  rBot = 0.20,
  yTop = 0.15,
  yBot = -0.15,
  thetaStart = 0.06,
  thetaEnd = 1.35,
  zScale = 0.80,
  thickness = 0.014,
  bulge = 0.0,
  flareBot = 0.0,
  curvePitch = 0.0,
  fluteCount = 0,
  fluteAmp = 0.0,
  taperEnds = 0.0,
  segsU = 12,
  segsV = 6
}) {
  const pos = [];
  const idx = [];
  const cols = segsU + 1;
  const rows = segsV + 1;

  const evalPt = (u, v, isInner) => {
    const th = thetaStart + (thetaEnd - thetaStart) * u;
    const endTaper = taperEnds > 0 ? (1 - taperEnds * Math.pow(Math.abs(u * 2 - 1), 2.2)) : 1;
    const yMid = (yTop + yBot) * 0.5;
    const halfH = (yTop - yBot) * 0.5 * endTaper;
    const y = (yMid + halfH) - (halfH * 2) * v;

    let r = rTop + (rBot - rTop) * v;
    r += Math.sin(v * Math.PI) * bulge;
    r += v * v * flareBot;
    if (fluteCount > 0 && fluteAmp > 0) {
      r += Math.abs(Math.sin(u * Math.PI * fluteCount)) * fluteAmp * (1 - v * 0.25);
    }
    const rUse = isInner ? Math.max(0.01, r - thickness) : r;
    const x = Math.sin(th) * rUse;
    const z = Math.cos(th) * rUse * zScale + Math.sin(v * Math.PI) * curvePitch;
    return [x, y, z];
  };

  // Outer surface vertices [0 .. rows*cols - 1]
  for (let iv = 0; iv < rows; iv++) {
    const v = iv / segsV;
    for (let iu = 0; iu < cols; iu++) {
      const u = iu / segsU;
      const p = evalPt(u, v, false);
      pos.push(p[0], p[1], p[2]);
    }
  }
  const innerOff = rows * cols;
  // Inner surface vertices [innerOff .. 2*rows*cols - 1]
  for (let iv = 0; iv < rows; iv++) {
    const v = iv / segsV;
    for (let iu = 0; iu < cols; iu++) {
      const u = iu / segsU;
      const p = evalPt(u, v, true);
      pos.push(p[0], p[1], p[2]);
    }
  }

  const flip = thetaEnd < thetaStart;
  const pushQuad = (a, b, c, d, rev = false) => {
    if (rev === flip) {
      idx.push(a, c, b, b, c, d);
    } else {
      idx.push(a, b, c, b, d, c);
    }
  };

  // Outer & inner faces
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * cols + iu;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      pushQuad(a, b, c, d, false);
      pushQuad(innerOff + a, innerOff + b, innerOff + c, innerOff + d, true);
    }
  }
  // Top & bottom rim caps
  for (let iu = 0; iu < segsU; iu++) {
    const t0 = iu;
    const t1 = iu + 1;
    pushQuad(t0, t1, innerOff + t0, innerOff + t1, true);
    const b0 = segsV * cols + iu;
    const b1 = b0 + 1;
    pushQuad(b0, b1, innerOff + b0, innerOff + b1, false);
  }
  // Left & right vertical rim caps
  for (let iv = 0; iv < segsV; iv++) {
    const l0 = iv * cols;
    const l1 = (iv + 1) * cols;
    pushQuad(l0, l1, innerOff + l0, innerOff + l1, false);
    const r0 = iv * cols + segsU;
    const r1 = (iv + 1) * cols + segsU;
    pushQuad(r0, r1, innerOff + r0, innerOff + r1, true);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted fluted Suji-kabuto half-dome (real curved multi-plate samurai helmet bowl)
function createFlutedKabutoHalfGeo(side) {
  const segsU = 14;
  const segsV = 10;
  const cols = segsU + 1;
  const rows = segsV + 1;
  const pos = [];
  const idx = [];

  const th0 = side * 0.04;
  const th1 = side * (Math.PI * 0.96);
  const phi0 = 0.06;
  const phi1 = Math.PI * 0.54;

  const evalHelm = (u, v, inner) => {
    const th = th0 + (th1 - th0) * u;
    const phi = phi0 + (phi1 - phi0) * v;
    const flute = Math.pow(Math.abs(Math.sin(u * Math.PI * 5.0)), 1.6) * 0.0085 * Math.sin(phi);
    const brimFlare = Math.pow(v, 3.2) * 0.020;
    const rx = 0.168 + flute + brimFlare - (inner ? 0.012 : 0);
    const ry = 0.158 + flute * 0.4 - (inner ? 0.012 : 0);
    const rz = 0.186 + flute + brimFlare - (inner ? 0.012 : 0);
    const sp = Math.sin(phi);
    const cp = Math.cos(phi);
    return [
      Math.sin(th) * sp * rx,
      cp * ry,
      Math.cos(th) * sp * rz
    ];
  };

  for (let iv = 0; iv < rows; iv++) {
    const v = iv / segsV;
    for (let iu = 0; iu < cols; iu++) {
      const p = evalHelm(iu / segsU, v, false);
      pos.push(p[0], p[1], p[2]);
    }
  }
  const innerOff = rows * cols;
  for (let iv = 0; iv < rows; iv++) {
    const v = iv / segsV;
    for (let iu = 0; iu < cols; iu++) {
      const p = evalHelm(iu / segsU, v, true);
      pos.push(p[0], p[1], p[2]);
    }
  }

  const flip = side < 0;
  const pushQuad = (a, b, c, d, rev = false) => {
    if (rev === flip) idx.push(a, c, b, b, c, d);
    else idx.push(a, b, c, b, d, c);
  };
  for (let iv = 0; iv < segsV; iv++) {
    for (let iu = 0; iu < segsU; iu++) {
      const a = iv * cols + iu;
      pushQuad(a, a + 1, a + cols, a + cols + 1, false);
      pushQuad(innerOff + a, innerOff + a + 1, innerOff + a + cols, innerOff + a + cols + 1, true);
    }
  }
  // Rim cap along bottom brim & medial seam
  for (let iu = 0; iu < segsU; iu++) {
    const b0 = segsV * cols + iu;
    pushQuad(b0, b0 + 1, innerOff + b0, innerOff + b0 + 1, false);
  }
  for (let iv = 0; iv < segsV; iv++) {
    const m0 = iv * cols;
    pushQuad(m0, m0 + cols, innerOff + m0, innerOff + m0 + cols, false);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// Sculpted 3D diamond-ridge Kuwagata samurai crescent horn (sweeps smoothly out, up, and gracefully forward)
function createSweptKuwagataHornGeo(side) {
  const segs = 14;
  const pos = [];
  const idx = [];
  // Spine control points in helmet-brow space
  const p0 = new THREE.Vector3(side * 0.012, 0.0, 0.0);
  const p1 = new THREE.Vector3(side * 0.095, 0.035, 0.025);
  const p2 = new THREE.Vector3(side * 0.195, 0.145, 0.038);
  const p3 = new THREE.Vector3(side * 0.165, 0.275, 0.015);
  const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);

  const up = new THREE.Vector3(0, 0, 1);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const c = curve.getPoint(t);
    const tang = curve.getTangent(t).normalize();
    const binorm = new THREE.Vector3().crossVectors(tang, up).normalize();
    const norm = new THREE.Vector3().crossVectors(binorm, tang).normalize();

    // Swept flat-blade width tapers elegantly from broad flared crescent to razor tip
    const width = (0.024 + Math.sin(t * Math.PI * 0.85) * 0.022) * Math.pow(1 - t, 0.65);
    const thick = (0.0085 + (1 - t) * 0.005) * (1 - t * 0.72);

    // 4-point diamond cross-section: outer edge, front ridge, inner edge, back ridge
    const v0 = c.clone().addScaledVector(binorm, width);
    const v1 = c.clone().addScaledVector(norm, thick);
    const v2 = c.clone().addScaledVector(binorm, -width);
    const v3 = c.clone().addScaledVector(norm, -thick);
    pos.push(v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z, v3.x, v3.y, v3.z);
  }

  for (let i = 0; i < segs; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const k2 = (k + 1) % 4;
      idx.push(a + k, b + k, a + k2, a + k2, b + k, b + k2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function buildFloatingYoroi(isBoss = false, seed = 1) {
  const root = new THREE.Group();
  const sc = isBoss ? 1.11 : 1.0;
  root.scale.setScalar(sc);

  const plates = {};
  const makeZone = (id, bx, by, bz, anchorOff, phase, buildFn, anchorOff2 = null) => {
    const mat = createYoroiPlateMaterial(isBoss, seed + phase * 17);
    const group = new THREE.Group();
    group.position.set(bx, by, bz);
    buildFn(group, mat);
    // Exact world-space visual center anchor(s) for 2D screen hit projection (2-point segment for helmet->shoulder!)
    const anchor = new THREE.Object3D();
    anchor.position.set(anchorOff[0], anchorOff[1], anchorOff[2]);
    group.add(anchor);
    let anchor2 = null;
    if (anchorOff2) {
      anchor2 = new THREE.Object3D();
      anchor2.position.set(anchorOff2[0], anchorOff2[1], anchorOff2[2]);
      group.add(anchor2);
    }
    root.add(group);
    plates[id] = {
      id,
      group,
      anchor,
      anchor2,
      mat,
      baseX: bx,
      baseY: by,
      baseZ: bz,
      phase,
      hitFlash: 0,
      curDamage: 0,
      lastHp: -1
    };
  };

  // 1 & 2. Upper-Left / Upper-Right: Sculpted Fluted Suji-Kabuto Half + Swept Kuwagata Horn + Curved Ō-Sode Pauldron
  for (const side of [-1, 1]) {
    const id = side < 0 ? 'sodeL' : 'sodeR';
    // Dual anchor spans horned Kabuto brow (y=1.64) -> outer Sode shoulder pauldron (y=1.36) so BOTH head & arm cuts hit!
    makeZone(id, 0, 1.56, 0, [side * 0.16, 0.08, 0.12], side < 0 ? 0.3 : 1.9, (g, mat) => {
      // A) Fluted Suji-kabuto half-dome
      const helm = new THREE.Mesh(createFlutedKabutoHalfGeo(side), mat);
      helm.position.set(0, 0.04, -0.01);
      g.add(helm);

      // B) Forward-jutting curved Mabizashi brow visor
      const visor = new THREE.Mesh(
        createCurvedArmorShell({
          rTop: 0.172, rBot: 0.205, yTop: 0.025, yBot: -0.022,
          thetaStart: side * 0.04, thetaEnd: side * 0.68,
          zScale: 1.08, thickness: 0.010, flareBot: 0.028, taperEnds: 0.35, segsU: 10, segsV: 4
        }),
        mat
      );
      visor.position.set(0, 0.04, 0.01);
      g.add(visor);

      // C) Curled Fukigaeshi temple wing flaring cleanly beside the cheek
      const earWing = new THREE.Mesh(
        createCurvedArmorShell({
          rTop: 0.19, rBot: 0.215, yTop: 0.01, yBot: -0.075,
          thetaStart: side * 0.62, thetaEnd: side * 1.18,
          zScale: 0.96, thickness: 0.010, flareBot: 0.032, bulge: 0.012, taperEnds: 0.25, segsU: 8, segsV: 4
        }),
        mat
      );
      earWing.position.set(0, 0.02, -0.01);
      g.add(earWing);

      // D) 3 overlapping curved Shikoro neck-guard lames fanning gracefully behind the jaw
      for (let tier = 0; tier < 3; tier++) {
        const shikoro = new THREE.Mesh(
          createCurvedArmorShell({
            rTop: 0.178 + tier * 0.020,
            rBot: 0.204 + tier * 0.024,
            yTop: 0.01 - tier * 0.046,
            yBot: -0.042 - tier * 0.046,
            thetaStart: side * 0.95,
            thetaEnd: side * (Math.PI * 0.95),
            zScale: 0.98,
            thickness: 0.010,
            flareBot: 0.014,
            segsU: 10,
            segsV: 3
          }),
          mat
        );
        shikoro.position.set(0, 0.01, -0.01);
        g.add(shikoro);
      }

      // E) Sculpted 3D diamond-section sweeping Kuwagata crescent horn
      const horn = new THREE.Mesh(createSweptKuwagataHornGeo(side), mat);
      horn.position.set(0, 0.095, 0.175);
      horn.rotation.x = -0.18;
      g.add(horn);

      // F) Curved 5-lame Ō-Sode samurai shoulder pauldron wrapping around the outer deltoid (zero blocky boxes!)
      const sodeGroup = new THREE.Group();
      sodeGroup.position.set(side * 0.23, -0.14, 0.0);
      sodeGroup.rotation.z = -side * 0.16;
      // Curved top Kanmuri-ita shoulder arch cap
      const cap = new THREE.Mesh(
        createCurvedArmorShell({
          rTop: 0.115, rBot: 0.155, yTop: 0.055, yBot: -0.005,
          thetaStart: side * 0.55, thetaEnd: side * 2.48,
          zScale: 0.96, thickness: 0.012, bulge: 0.016, taperEnds: 0.20, segsU: 10, segsV: 4
        }),
        mat
      );
      sodeGroup.add(cap);
      // 4 overlapping curved hanging shoulder lames cascading gracefully downward
      for (let tier = 0; tier < 4; tier++) {
        const lame = new THREE.Mesh(
          createCurvedArmorShell({
            rTop: 0.148 + tier * 0.007,
            rBot: 0.164 + tier * 0.008,
            yTop: -0.004 - tier * 0.052,
            yBot: -0.064 - tier * 0.052,
            thetaStart: side * 0.62,
            thetaEnd: side * 2.42,
            zScale: 0.94,
            thickness: 0.011,
            flareBot: 0.010,
            taperEnds: 0.10,
            segsU: 10,
            segsV: 3
          }),
          mat
        );
        sodeGroup.add(lame);
      }
      g.add(sodeGroup);
    }, [side * 0.29, -0.20, 0.08]);
  }

  // 3 & 4. Mid-Left / Mid-Right: Full 360° Contoured Okegawa-Dō Cuirass Halves (Front Chest + Back Plate + Waist Lames)
  for (const side of [-1, 1]) {
    const id = side < 0 ? 'doL' : 'doR';
    makeZone(id, 0, 1.18, 0, [side * 0.15, 0.0, 0.17], side < 0 ? 3.1 : 4.7, (g, mat) => {
      // Sculpted upper-chest collar rim (Muna-ita)
      const collar = new THREE.Mesh(
        createCurvedArmorShell({
          rTop: 0.225, rBot: 0.244, yTop: 0.205, yBot: 0.150,
          thetaStart: side * 0.05, thetaEnd: side * 1.15,
          zScale: 0.78, thickness: 0.015, bulge: 0.008, taperEnds: 0.24, segsU: 12, segsV: 3
        }),
        mat
      );
      g.add(collar);

      // Sculpted upper-back shoulder-blade rim (Oshitsuke-no-ita) so 3rd-person replays show a full samurai back!
      const backRim = new THREE.Mesh(
        createCurvedArmorShell({
          rTop: 0.222, rBot: 0.244, yTop: 0.215, yBot: 0.148,
          thetaStart: side * 1.88, thetaEnd: side * (Math.PI - 0.05),
          zScale: 0.78, thickness: 0.015, bulge: 0.010, taperEnds: 0.22, segsU: 10, segsV: 3
        }),
        mat
      );
      g.add(backRim);

      // Anatomically contoured Dō cuirass half wrapping cleanly from sternum around ribs to rear spine seam
      const cuirass = new THREE.Mesh(
        createCurvedArmorShell({
          rTop: 0.246, rBot: 0.222, yTop: 0.160, yBot: -0.035,
          thetaStart: side * 0.045, thetaEnd: side * (Math.PI - 0.045),
          zScale: 0.77, thickness: 0.016, bulge: 0.022, fluteCount: 5, fluteAmp: 0.004, segsU: 20, segsV: 6
        }),
        mat
      );
      g.add(cuirass);

      // 3 overlapping curved horizontal Kozane lower-torso ribs cinching all the way around front & back waist
      for (let r = 0; r < 3; r++) {
        const rib = new THREE.Mesh(
          createCurvedArmorShell({
            rTop: 0.222 - r * 0.006,
            rBot: 0.226 - r * 0.004,
            yTop: -0.028 - r * 0.054,
            yBot: -0.088 - r * 0.054,
            thetaStart: side * 0.05,
            thetaEnd: side * (Math.PI - 0.05),
            zScale: 0.77,
            thickness: 0.013,
            flareBot: 0.010,
            segsU: 20,
            segsV: 3
          }),
          mat
        );
        g.add(rib);
      }
    });
  }

  // 5 & 6. Lower-Left / Lower-Right: Full 360° Flared Curved Kusazuri Tassets (Front-Thigh + Outer-Hip + Rear Skirts)
  for (const side of [-1, 1]) {
    const id = side < 0 ? 'kusazuriL' : 'kusazuriR';
    // Anchor sits at upper-hip tasset (y=0.88) so low skirt cuts stay cleanly above mobile footwork pad
    makeZone(id, 0, 0.85, 0, [side * 0.20, 0.03, 0.16], side < 0 ? 1.1 : 5.4, (g, mat) => {
      // Three distinct curved tasset aprons per side (front-thigh + outer-hip + rear) = full 6-apron samurai skirt!
      const aprons = [
        { th0: side * 0.07, th1: side * 0.68 },
        { th0: side * 0.78, th1: side * 1.46 },
        { th0: side * 1.56, th1: side * (Math.PI - 0.07) }
      ];
      for (const ap of aprons) {
        for (let tier = 0; tier < 4; tier++) {
          const rBase = 0.228 + tier * 0.024;
          const lame = new THREE.Mesh(
            createCurvedArmorShell({
              rTop: rBase,
              rBot: rBase + 0.022,
              yTop: 0.115 - tier * 0.064,
              yBot: 0.045 - tier * 0.064,
              thetaStart: ap.th0,
              thetaEnd: ap.th1,
              zScale: 0.80,
              thickness: 0.012,
              flareBot: 0.014,
              taperEnds: 0.06,
              segsU: 9,
              segsV: 3
            }),
            mat
          );
          g.add(lame);
        }
      }
    });
  }

  return { root, plates, isBoss, mistAcc: 0, sparkAcc: 0 };
}

export function buildSamuraiRig(style = {}, archetype = 'ronin', isBoss = false, isXR = false, seed = 1, armored = false) {
  const vis = getArchetypeVisual(archetype);
  const accentColor = isBoss ? 0xf2c05a : (vis.accentColor || style.accentColor || 0xd4a44a);
  const wrapColor = vis.wrapColor || style.armorColor || 0x1b2232;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Soft ground shadow so 3D distance (maai) stays readable
  const shadowDisc = new THREE.Mesh(
    new THREE.CircleGeometry(isBoss ? 0.54 : archetype === 'odachi' ? 0.48 : 0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: isBoss ? 0.44 : 0.34, depthWrite: false })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.015;
  root.add(shadowDisc);

  // Living, shape-shifting sumi-e smoke swirl (many small, fine puffs for crisp ink density)
  const bossTint = isBoss
    ? [Math.min(0.45, vis.smokeTint[0] + 0.10), Math.min(0.32, vis.smokeTint[1] + 0.03), Math.max(0.08, vis.smokeTint[2] - 0.04)]
    : vis.smokeTint;
  const puffCount = isXR ? (isBoss ? 290 : 230) : (isBoss ? 520 : 420);
  const smoke = buildSmokeBody(puffCount, false, bossTint);
  if (isBoss) {
    smoke.points.scale.set(1.12, 1.10, 1.12);
    smoke.mat.size = 0.27;
    smoke.mat.opacity = 0.82;
  }
  body.add(smoke.points);

  // Generative geometric Oni / Hannya face emerging on the front of the head smoke (awakened & glowing in Shura mode!)
  const oniMask = buildOniFaceOverlay(seed, isBoss, armored);
  if (isBoss) {
    oniMask.mesh.scale.setScalar(armored ? 1.18 : 1.14);
    oniMask.mesh.position.set(0, 1.68, armored ? 0.205 : 0.18);
  } else if (armored) {
    oniMask.mesh.scale.setScalar(1.06);
  }
  body.add(oniMask.mesh);

  // Shura Mode: Floating luminous 6-piece left/right ō-yoroi armor hovering around the smoke body
  const yoroi = armored ? buildFloatingYoroi(isBoss, seed) : null;
  if (yoroi) {
    body.add(yoroi.root);
  }

  // Primary floating weapon stands cleanly IN FRONT of the smoke swirl
  const swordPivot = new THREE.Group();
  swordPivot.position.set(0, 1.24, 0.38);
  body.add(swordPivot);

  const bossScale = isBoss ? 1.08 : 1.0;
  let katana;
  if (archetype === 'yari') {
    katana = buildYari({ accentColor, bladeColor: 0xf4f8ff, wrapColor });
    katana.group.scale.setScalar(1.06 * bossScale);
    katana.group.position.set(0, 0, 0);
  } else if (archetype === 'odachi') {
    katana = buildOdachi({ accentColor, bladeColor: 0xf4f8ff, wrapColor });
    katana.group.scale.setScalar(1.06 * bossScale);
    katana.group.position.set(0, -0.14, 0);
  } else {
    katana = buildKatana({ accentColor, bladeColor: 0xf4f8ff, wrapColor });
    katana.group.scale.setScalar(1.16 * bossScale);
    katana.group.position.set(0, -0.12, 0);
  }
  swordPivot.add(katana.group);

  // Off-hand Wakizashi for Niten (twin-blade) archetype
  let offhandPivot = null;
  let offhandWeapon = null;
  if (archetype === 'niten') {
    offhandPivot = new THREE.Group();
    offhandPivot.position.set(0.38, 1.08, 0.34);
    body.add(offhandPivot);
    offhandWeapon = buildWakizashi({ accentColor, bladeColor: 0xf0f4ff, wrapColor });
    offhandWeapon.group.scale.setScalar(1.12 * bossScale);
    offhandWeapon.group.position.set(0, -0.08, 0);
    offhandPivot.add(offhandWeapon.group);
  }

  // Exact weapon grip anchor offsets in weapon-group local coordinates for 2-bone IK smoke arms
  const rightGripLocal = archetype === 'yari'
    ? new THREE.Vector3(0, -0.32, 0)
    : archetype === 'odachi'
      ? new THREE.Vector3(0, -0.08, 0)
      : archetype === 'niten'
        ? new THREE.Vector3(0, -0.09, 0)
        : new THREE.Vector3(0, -0.06, 0);
  const leftGripLocal = archetype === 'yari'
    ? new THREE.Vector3(0, 0.26, 0)
    : archetype === 'odachi'
      ? new THREE.Vector3(0, -0.32, 0)
      : archetype === 'niten'
        ? new THREE.Vector3(0, -0.09, 0) // anchored on offhandWeapon.group
        : new THREE.Vector3(0, -0.22, 0);

  const pose = {
    torsoYaw: 0,
    torsoLean: 0,
    rightShoulder: new THREE.Vector3(-0.24, 1.38, -0.02),
    leftShoulder: new THREE.Vector3(0.24, 1.38, -0.02),
    rightElbow: new THREE.Vector3(-0.34, 1.12, 0.08),
    leftElbow: new THREE.Vector3(0.34, 1.12, 0.08),
    rightHand: new THREE.Vector3(-0.08, 1.18, 0.36),
    leftHand: new THREE.Vector3(0.08, 1.12, 0.34)
  };

  return {
    root,
    body,
    smoke,
    oniMask,
    yoroi,
    armored: Boolean(armored),
    archetype,
    isBoss,
    swordPivot,
    katana,
    offhandPivot,
    offhandWeapon,
    rightGripLocal,
    leftGripLocal,
    pose
  };
}

export class DuelScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.isMobile = Boolean(
      window.matchMedia?.('(pointer: coarse)').matches ||
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '')
    );
    // Avoid pinning mobile GPU clocks to max boost; cap mobile DPR to 1.5 (44% fewer shaded pixels on OLED)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.localClippingEnabled = true;
    this.renderer.xr.enabled = true;
    this.renderer.xr.setReferenceSpaceType('local-floor');

    this.slicedRemains = [];
    this.armorShards = [];
    this.fallenArmor = [];
    this._frameCount = 0;
    this._tmpPBase = new THREE.Vector3();
    this._tmpPTip = new THREE.Vector3();
    this._tmpOBase = new THREE.Vector3();
    this._tmpOTip = new THREE.Vector3();
    this._tmpEBase = new THREE.Vector3();
    this._tmpETip = new THREE.Vector3();
    this._tmpTrans = new THREE.Vector3();
    this._tmpProj = new THREE.Vector3();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0d101b);
    this.scene.fog = new THREE.FogExp2(0x131522, 0.048);

    // XR Rig parents camera + Quest controllers (stays at world origin in 2D mode)
    this.xrRig = new THREE.Group();
    this.scene.add(this.xrRig);

    // Portrait-friendly FOV
    this.baseFov = window.innerHeight > window.innerWidth ? 60 : 50;
    this.camera = new THREE.PerspectiveCamera(this.baseFov, window.innerWidth / window.innerHeight, 0.08, 90);
    this.xrRig.add(this.camera);

    // WebXR controllers & natural katana grip mounts (Quest 2 Touch controllers)
    this.xrController0 = this.renderer.xr.getController(0);
    this.xrController1 = this.renderer.xr.getController(1);
    this.xrGrip0 = this.renderer.xr.getControllerGrip(0);
    this.xrGrip1 = this.renderer.xr.getControllerGrip(1);
    this.xrRig.add(this.xrController0, this.xrController1, this.xrGrip0, this.xrGrip1);
    this._xrHandByIdx = [null, null];
    this.xrController0.addEventListener('connected', (ev) => {
      this._xrHandByIdx[0] = ev.data?.handedness || null;
    });
    this.xrController1.addEventListener('connected', (ev) => {
      this._xrHandByIdx[1] = ev.data?.handedness || null;
    });

    // Natural Quest 2 Touch katana grip:
    // -Y=-PI/2 aligns the katana's curved cutting edge (-X local) straight FORWARD (-Z along knuckles)
    // -X=-1.02 rad (-58 deg) pitches the blade forward & slightly up like a real ergonomic tsuka hold!
    this.xrSwordMount = new THREE.Group();
    this.xrSwordMount.position.set(0, 0.01, -0.02);
    this.xrSwordMount.rotation.set(-1.02, -Math.PI * 0.5, 0);
    this.xrOffhandMount = new THREE.Group();
    this.xrOffhandMount.position.set(0, 0.01, -0.02);
    this.xrOffhandMount.rotation.set(-1.02, -Math.PI * 0.5, 0);

    // World-space physical steel hosts that follow the controller mounts with weapon-weighted inertia
    this.xrPhysicalSword = new THREE.Group();
    this.xrPhysicalSword.visible = false;
    this.xrPhysicalOffhand = new THREE.Group();
    this.xrPhysicalOffhand.visible = false;
    this.scene.add(this.xrPhysicalSword, this.xrPhysicalOffhand);
    this._xrPhysInit = false;
    this._xrTargetPos = new THREE.Vector3();
    this._xrTargetQuat = new THREE.Quaternion();
    this._xrRecoilQuat = new THREE.Quaternion();
    this._xrRecoilTimer = 0;
    this._xrBlockedEnemy = null;
    this._xrBlockSide = 1;
    this._xrBlockTimer = 0;

    this.xrDominantHand = 'right';
    this.xrInput = null;
    this.xrUi = null;

    this.sparks = new SparkSystem(this.scene);
    this.playerRibbon = new SlashRibbon(this.scene, 0xfff3d4, 14);
    this.playerOffhandRibbon = new SlashRibbon(this.scene, 0xfff3d4, 14);
    this.enemyRigMap = new Map();
    this._xrBladeSegPool = [];

    this.lanternHalos = [];
    this.bambooMesh = null;
    this.time = 0;
    this.lookYaw = Math.PI; // smoothly tracks yaw toward active rival without snapping
    this.lookPitch = -0.06;
    this.cameraInitialized = false;

    this._buildEnvironment();
    this._buildPlayerWeapon();

    this.enemyRig = null;
    this.setOpponentStyle({});

    window.addEventListener('resize', () => this.resize());
  }

  isXRPresenting() {
    return Boolean(this.renderer?.xr?.isPresenting);
  }

  getXRSwordController() {
    const ctrls = [this.xrController0, this.xrController1];
    let swordIdx = this._xrHandByIdx.indexOf(this.xrDominantHand);
    if (swordIdx === -1) swordIdx = this.xrDominantHand === 'right' ? 1 : 0;
    return ctrls[swordIdx];
  }

  syncXRControllerHandedness(dominantHand = this.xrDominantHand) {
    this.xrDominantHand = dominantHand === 'left' ? 'left' : 'right';
    const grips = [this.xrGrip0, this.xrGrip1];
    let swordIdx = this._xrHandByIdx.indexOf(this.xrDominantHand);
    if (swordIdx === -1) swordIdx = this.xrDominantHand === 'right' ? 1 : 0;
    const offIdx = swordIdx === 0 ? 1 : 0;

    grips[swordIdx].add(this.xrSwordMount);
    grips[offIdx].add(this.xrOffhandMount);
    if (this.xrUi) {
      this.xrUi.attachWristTo(grips[offIdx]);
      this.xrUi.attachPointerTo(this.getXRSwordController());
    }
  }

  triggerXRSwordRecoil(strength = 0.28, enemy = null) {
    if (!this.isXRPresenting()) return;
    // Brief physical bounce-back around local spine axis when steel clashes off a guard
    const side = enemy ? (Math.cos(enemy.deflectAngle || 0) >= 0 ? 1 : -1) : 1;
    this._xrRecoilQuat.setFromEuler(new THREE.Euler(0, side * strength * 0.65, -strength));
    this.xrPhysicalSword.quaternion.multiply(this._xrRecoilQuat);
    this._xrRecoilTimer = 0.26;
    if (enemy && enemy.state === 'deflect') {
      this._xrBlockedEnemy = enemy;
      this._xrBlockSide = side;
      this._xrBlockTimer = 0.45;
    }
  }

  isXRBladeRecoiling() {
    return this._xrRecoilTimer > 0 || this._xrBlockTimer > 0;
  }

  _updateXRPhysicalBlades(dt) {
    this.xrRig.updateMatrixWorld(true);
    this._xrRecoilTimer = Math.max(0, this._xrRecoilTimer - dt);
    this._xrBlockTimer = Math.max(0, this._xrBlockTimer - dt);

    const bladeId = this.playerBladeId || 'katana';
    // Real blade heft: Katana trails wrist with ~1.2kg inertia; Bokken is nimble oak; Wakizashi is fastest; Nodachi feels massive
    const posRate = bladeId === 'wakizashi' ? 13.5 : bladeId === 'bokken' ? 10.2 : bladeId === 'nodachi' ? 6.0 : 8.5;
    const maxAng = bladeId === 'wakizashi' ? 5.8 : bladeId === 'bokken' ? 4.3 : bladeId === 'nodachi' ? 2.5 : 3.6;
    const rotRate = bladeId === 'wakizashi' ? 9.2 : bladeId === 'bokken' ? 6.8 : bladeId === 'nodachi' ? 4.0 : 5.8;

    const stepPhysical = (mount, phys, isOffhand) => {
      mount.getWorldPosition(this._xrTargetPos);
      mount.getWorldQuaternion(this._xrTargetQuat);
      if (!this._xrPhysInit) {
        phys.position.copy(this._xrTargetPos);
        phys.quaternion.copy(this._xrTargetQuat);
        return;
      }

      // If deflected by an enemy guard, keep the 3D sword physically blocked outside their torso guard radius
      // until the player pulls their real hand clear or the deflect window expires!
      if (!isOffhand && this._xrBlockedEnemy) {
        const be = this._xrBlockedEnemy;
        if (be.state === 'defeated') {
          this._xrBlockedEnemy = null;
          this._xrBlockTimer = 0;
        } else {
          const dx = this._xrTargetPos.x - be.x;
          const dz = this._xrTargetPos.z - be.z;
          const handDist = Math.hypot(dx, dz);
          if (handDist > 0.92 && this._xrBlockTimer <= 0) {
            this._xrBlockedEnemy = null;
          } else if (handDist < 0.86) {
            const nx = handDist > 0.001 ? dx / handDist : 0;
            const nz = handDist > 0.001 ? dz / handDist : 1;
            const rx = -nz * this._xrBlockSide;
            const rz = nx * this._xrBlockSide;
            // Hold sword hilt/blade cleanly pushed out & deflected to the side of their guard
            this._xrTargetPos.x = be.x + nx * 0.86 + rx * 0.16;
            this._xrTargetPos.z = be.z + nz * 0.86 + rz * 0.16;
            this._xrRecoilQuat.setFromEuler(new THREE.Euler(0, this._xrBlockSide * 0.42, -0.35));
            this._xrTargetQuat.multiply(this._xrRecoilQuat);
          }
        }
      }

      const pAlpha = 1 - Math.exp(-(isOffhand ? 13.0 : posRate) * dt);
      phys.position.lerp(this._xrTargetPos, pAlpha);
      // Allow smooth physical lag up to 30cm behind rapid hand whips without harsh snapping
      const drift = phys.position.distanceTo(this._xrTargetPos);
      if (drift > 0.30) {
        phys.position.sub(this._xrTargetPos).multiplyScalar(0.30 / drift).add(this._xrTargetPos);
      }

      // Weighted angular velocity cap gives authentic katana steel mass
      const cap = (isOffhand ? 5.8 : maxAng) * (this._xrRecoilTimer > 0 && !isOffhand ? 0.45 : 1.0);
      const rAlpha = 1 - Math.exp(-(isOffhand ? 9.0 : rotRate) * dt);
      const angleToTarget = phys.quaternion.angleTo(this._xrTargetQuat);
      const maxStep = cap * dt;
      if (angleToTarget > 1e-4) {
        const t = Math.min(rAlpha, maxStep / angleToTarget);
        phys.quaternion.slerp(this._xrTargetQuat, Math.min(1, t));
      }
    };

    stepPhysical(this.xrSwordMount, this.xrPhysicalSword, false);
    if (this.playerOffhandWeapon) {
      stepPhysical(this.xrOffhandMount, this.xrPhysicalOffhand, true);
    }
    this._xrPhysInit = true;
    this.xrPhysicalSword.updateMatrixWorld(true);
    if (this.playerOffhandWeapon) this.xrPhysicalOffhand.updateMatrixWorld(true);
  }

  setXRPresenting(flag) {
    this._xrPhysInit = false;
    if (flag) {
      this.xrRig.position.set(0, 0, 0);
      this.xrRig.rotation.set(0, 0, 0);
      this.syncXRControllerHandedness(this.xrDominantHand);
      this._mountPlayerBladesForCurrentMode();
      this.playerRibbon.clear();
      this.playerOffhandRibbon.clear();
    } else {
      this.xrRig.position.set(0, 0, 0);
      this.xrRig.rotation.set(0, 0, 0);
      this.cameraInitialized = false;
      this._mountPlayerBladesForCurrentMode();
      this.playerRibbon.clear();
      this.playerOffhandRibbon.clear();
      this.resize();
    }
  }

  _mountPlayerBladesForCurrentMode() {
    const inXR = this.isXRPresenting();
    this.xrPhysicalSword.visible = inXR;
    this.xrPhysicalOffhand.visible = inXR && this.playerBladeId === 'niten';
    if (this.playerKatana) {
      if (inXR) {
        this.xrPhysicalSword.add(this.playerKatana.group);
        this.playerKatana.group.position.set(0, 0.16, 0);
        this.playerKatana.group.rotation.set(0, 0, 0);
        this.playerWeaponAnchor.visible = false;
      } else {
        this.playerWeaponAnchor.add(this.playerKatana.group);
        this.playerKatana.group.position.set(0, 0, 0);
        this.playerWeaponAnchor.position.set(0.26, -0.34, -0.68);
        this.playerWeaponAnchor.visible = true;
      }
    }
    if (this.playerOffhandWeapon) {
      if (inXR) {
        this.xrPhysicalOffhand.add(this.playerOffhandWeapon.group);
        this.playerOffhandWeapon.group.position.set(0, 0.12, 0);
        this.playerOffhandWeapon.group.rotation.set(0, 0, 0);
        this.playerOffhandAnchor.visible = false;
      } else {
        this.playerOffhandAnchor.add(this.playerOffhandWeapon.group);
        this.playerOffhandWeapon.group.position.set(0, 0, 0);
        this.playerOffhandAnchor.visible = this.playerBladeId === 'niten';
      }
    }
  }

  getActiveEnemyBladeSegments(state) {
    const out = [];
    const list = Array.isArray(state.enemies) && state.enemies.length > 0
      ? state.enemies
      : (state.enemy ? [state.enemy] : []);
    let poolIdx = 0;
    const allocSlot = () => {
      if (!this._xrBladeSegPool[poolIdx]) {
        this._xrBladeSegPool[poolIdx] = { enemy: null, base: new THREE.Vector3(), tip: new THREE.Vector3() };
      }
      return this._xrBladeSegPool[poolIdx++];
    };

    for (const en of list) {
      if (!en || en.state === 'defeated') continue;
      const entry = this.enemyRigMap.get(en.id ?? 0);
      if (!entry) continue;
      const weap = (en.currentAttack?.offhand && entry.rig.offhandWeapon)
        ? entry.rig.offhandWeapon
        : entry.rig.katana;
      if (weap?.baseAnchor && weap?.tipAnchor) {
        const slot = allocSlot();
        slot.enemy = en;
        weap.baseAnchor.getWorldPosition(slot.base);
        weap.tipAnchor.getWorldPosition(slot.tip);
        out.push(slot);
      }
    }
    return out;
  }

  resize() {
    if (this.isXRPresenting()) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.baseFov = h > w ? 60 : 50;
    this.camera.fov = this.baseFov;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 1.5 : 2));
    this.renderer.setSize(w, h);
  }

  _buildSteelEnvMap() {
    // High-contrast cool silver/chrome studio reflection dome (no golden/yellow cast on steel!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();

    const domeGeo = new THREE.SphereGeometry(20, 24, 16);
    const envCanvas = document.createElement('canvas');
    envCanvas.width = 512;
    envCanvas.height = 256;
    const ctx = envCanvas.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, '#182438');
    g.addColorStop(0.24, '#7d98c4');
    g.addColorStop(0.38, '#eef5ff'); // bright cool-silver upper gleam band
    g.addColorStop(0.46, '#2a3852');
    g.addColorStop(0.56, '#dce8fa'); // crisp horizon chrome reflection strip
    g.addColorStop(0.68, '#1b2230');
    g.addColorStop(1.0, '#0c1018');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 256);

    // Crisp white-silver specular reflection streaks all around the dome
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fillRect(40, 58, 95, 28);
    ctx.fillRect(210, 44, 120, 34);
    ctx.fillRect(380, 62, 95, 26);
    ctx.fillStyle = 'rgba(220, 238, 255, 0.85)';
    ctx.fillRect(110, 124, 140, 22);
    ctx.fillRect(310, 118, 130, 24);

    const envTex = new THREE.CanvasTexture(envCanvas);
    envTex.colorSpace = THREE.SRGBColorSpace;
    const domeMat = new THREE.MeshBasicMaterial({ map: envTex, side: THREE.BackSide });
    envScene.add(new THREE.Mesh(domeGeo, domeMat));

    this.scene.environment = pmrem.fromScene(envScene, 0.015).texture;
    pmrem.dispose();
  }

  _buildEnvironment() {
    this._buildSteelEnvMap();

    // Lean lighting (no unused shadow pass, no 4 per-pixel lantern PointLights)
    const hemi = new THREE.HemisphereLight(0x90a4d4, 0x45342c, 1.45);
    this.scene.add(hemi);

    const moonLight = new THREE.DirectionalLight(0xffcb8c, 2.05);
    moonLight.position.set(8, 13, -12);
    this.scene.add(moonLight);

    this.moonLight = moonLight;

    // Cool front-side specular rim light so blades gleam clearly
    const rim = new THREE.DirectionalLight(0x9bc0ff, 1.35);
    rim.position.set(-6, 7, 11);
    this.scene.add(rim);

    // Crisp cool-white camera-mounted steel specular key light so the beveled ridge gleams ice-silver
    const camFill = new THREE.PointLight(0xeef6ff, 2.4, 6.5, 1.2);
    camFill.position.set(0.45, 0.55, 0.15);
    this.camera.add(camFill);

    // Low dusk moon (gradually deepens into blood-moon night as kills accumulate)
    this.moonMat = new THREE.MeshBasicMaterial({ color: 0xf4a95a, fog: false });
    const moon = new THREE.Mesh(new THREE.CircleGeometry(4.2, 32), this.moonMat);
    moon.position.set(0, 7.2, -32);
    this.scene.add(moon);

    this.haloMoonMat = new THREE.MeshBasicMaterial({ color: 0xc95238, transparent: true, opacity: 0.22, fog: false });
    const halo = new THREE.Mesh(new THREE.CircleGeometry(7.6, 32), this.haloMoonMat);
    halo.position.set(0, 7.2, -32.2);
    this.scene.add(halo);

    // Pre-allocated dusk -> blood-moon palette colors
    this._cBgDusk = new THREE.Color(0x0d101b);
    this._cBgBlood = new THREE.Color(0x0a050a);
    this._cFogDusk = new THREE.Color(0x131522);
    this._cFogBlood = new THREE.Color(0x1c0a10);
    this._cMoonDusk = new THREE.Color(0xf4a95a);
    this._cMoonBlood = new THREE.Color(0xcf3828);
    this._cLightDusk = new THREE.Color(0xffcb8c);
    this._cLightBlood = new THREE.Color(0xe06a58);
    this._cBladeClean = new THREE.Color(0xf5f8ff);
    this._cBladeBlood = new THREE.Color(0x9e3638);
    this._cEmissiveClean = new THREE.Color(0x3b4d68);
    this._cEmissiveBlood = new THREE.Color(0x5c1418);
    this._cMuramasaBase = new THREE.Color(0xc42026);
    this._cMuramasaFresh = new THREE.Color(0x820c12);
    this._cMuramasaEmissive = new THREE.Color(0x8e1018);
    this._cBokkenBase = new THREE.Color(0xc88d58);
    this._cBokkenScuff = new THREE.Color(0x8c5632);
    this._cBokkenEmissive = new THREE.Color(0x2e1808);

    // Ground courtyard with procedural gravel/stone canvas texture
    const gCanvas = document.createElement('canvas');
    gCanvas.width = 512;
    gCanvas.height = 512;
    const ctx = gCanvas.getContext('2d');
    ctx.fillStyle = '#1b1d24';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6500; i++) {
      const v = 22 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgb(${v},${v},${v + 6})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }
    // Subtle concentric Zen rake rings
    ctx.strokeStyle = 'rgba(230,210,180,0.06)';
    ctx.lineWidth = 2;
    for (let r = 30; r < 250; r += 16) {
      ctx.beginPath();
      ctx.arc(256, 256, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const gTex = new THREE.CanvasTexture(gCanvas);
    gTex.wrapS = gTex.wrapT = THREE.RepeatWrapping;
    gTex.repeat.set(4, 4);

    // Fast Lambert courtyard ground (saves per-pixel PBR + envMap lookups across the entire screen)
    const ground = new THREE.Mesh(
      new THREE.CircleGeometry(32, 48),
      new THREE.MeshLambertMaterial({ map: gTex })
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    // Persistent 1:1 dark arterial blood decal layer over the gravel courtyard (-10..+10m)
    this.bloodCanvas = document.createElement('canvas');
    this.bloodCanvas.width = 1024;
    this.bloodCanvas.height = 1024;
    this.bloodCtx = this.bloodCanvas.getContext('2d');
    this.bloodTex = new THREE.CanvasTexture(this.bloodCanvas);
    this.bloodTex.colorSpace = THREE.SRGBColorSpace;
    const bloodPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(20, 20),
      new THREE.MeshBasicMaterial({
        map: this.bloodTex,
        transparent: true,
        depthWrite: false
      })
    );
    bloodPlane.rotation.x = -Math.PI / 2;
    bloodPlane.position.y = 0.012;
    this.scene.add(bloodPlane);

    // Dueling ring border
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(7.2, 7.42, 64),
      new THREE.MeshBasicMaterial({ color: 0xd4a454, transparent: true, opacity: 0.38, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    this.scene.add(ring);

    // Optional Maai Ring gravel overlays (shown only when player carries the Maai Ring kata)
    const makeMaaiRing = (color, opacity) => {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(0.975, 1.0, 64),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.018;
      m.visible = false;
      this.scene.add(m);
      return m;
    };
    this.playerMaaiRing = makeMaaiRing(0xeab962, 0.34);
    this.enemyMaaiRing = makeMaaiRing(0xd94638, 0.32);
    this.yariDeadRing = makeMaaiRing(0xaac8e8, 0.28);

    // Torii gate silhouette in background (fast Lambert)
    const torii = new THREE.Group();
    const toriiMat = new THREE.MeshLambertMaterial({ color: 0x3b1718 });
    const postGeo = new THREE.CylinderGeometry(0.18, 0.22, 4.6, 10);
    const pL = new THREE.Mesh(postGeo, toriiMat);
    pL.position.set(-2.1, 2.3, 0);
    const pR = new THREE.Mesh(postGeo, toriiMat);
    pR.position.set(2.1, 2.3, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.32, 0.36), toriiMat);
    topBar.position.set(0, 4.55, 0);
    const subBar = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.22, 0.24), toriiMat);
    subBar.position.set(0, 3.85, 0);
    torii.add(pL, pR, topBar, subBar);
    torii.position.set(0, 0, -14.5);
    this.scene.add(torii);

    // Stone Lanterns (Toro) around ring — warm glow halo sprites instead of 4 expensive PointLights
    const stoneMat = new THREE.MeshLambertMaterial({ color: 0x2f333e });
    const lanternBoxMat = new THREE.MeshBasicMaterial({ color: 0xffb85c });
    const lanternTex = getLanternGlowTexture();
    const lanternAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
    for (const a of lanternAngles) {
      const lx = Math.cos(a) * 8.4;
      const lz = Math.sin(a) * 8.4;
      const lGroup = new THREE.Group();
      lGroup.position.set(lx, 0, lz);
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 1.35, 6), stoneMat);
      pillar.position.y = 0.675;
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.3, 0.32), lanternBoxMat);
      box.position.y = 1.5;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 6), stoneMat);
      roof.position.y = 1.8;
      lGroup.add(pillar, box, roof);
      this.scene.add(lGroup);

      const haloMat = new THREE.SpriteMaterial({
        map: lanternTex,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const haloSprite = new THREE.Sprite(haloMat);
      haloSprite.position.set(lx, 1.55, lz);
      haloSprite.scale.set(2.6, 2.6, 1);
      this.scene.add(haloSprite);
      this.lanternHalos.push({ sprite: haloSprite, mat: haloMat, phase: Math.random() * 10 });
    }

    // Bamboo silhouettes batched into a single InstancedMesh (42 draw calls -> 1 draw call!)
    const bambooCount = 42;
    const bambooGeo = new THREE.CylinderGeometry(0.045, 0.068, 1.0, 6);
    const bambooMat = new THREE.MeshLambertMaterial({ color: 0x16221c });
    const bambooMesh = new THREE.InstancedMesh(bambooGeo, bambooMat, bambooCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < bambooCount; i++) {
      const angle = (i / bambooCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
      const rad = 10.2 + Math.random() * 7.5;
      const height = 5.5 + Math.random() * 5.5;
      dummy.position.set(Math.cos(angle) * rad, height * 0.5, Math.sin(angle) * rad);
      dummy.rotation.set(0, 0, (Math.random() - 0.5) * 0.08);
      dummy.scale.set(1, height, 1);
      dummy.updateMatrix();
      bambooMesh.setMatrixAt(i, dummy.matrix);
    }
    bambooMesh.instanceMatrix.needsUpdate = true;
    this.scene.add(bambooMesh);
    this.bambooMesh = bambooMesh;
  }

  _buildPlayerWeapon() {
    this.playerWeaponAnchor = new THREE.Group();
    this.camera.add(this.playerWeaponAnchor);

    this.playerOffhandAnchor = new THREE.Group();
    this.camera.add(this.playerOffhandAnchor);
    this.playerOffhandAnchor.position.set(-0.34, -0.44, -0.58);
    this.playerOffhandAnchor.visible = false;

    this.playerBladeId = 'katana';
    this.setPlayerBlade('katana');
  }

  setPlayerBlade(bladeId = 'katana') {
    this.playerBladeId = bladeId;
    for (const host of [this.playerWeaponAnchor, this.xrSwordMount, this.xrPhysicalSword]) {
      if (!host) continue;
      while (host.children.length > 0) {
        const ch = host.children[0];
        host.remove(ch);
        disposeObject3D(ch);
      }
    }
    for (const host of [this.playerOffhandAnchor, this.xrOffhandMount, this.xrPhysicalOffhand]) {
      if (!host) continue;
      while (host.children.length > 0) {
        const ch = host.children[0];
        host.remove(ch);
        disposeObject3D(ch);
      }
    }
    this.playerOffhandAnchor.visible = false;
    this.playerOffhandWeapon = null;
    this.playerGhostHands = null;
    this.playerOffhandGhostHand = null;
    if (this.playerRibbon) this.playerRibbon.clear();
    if (this.playerOffhandRibbon) this.playerOffhandRibbon.clear();

    if (bladeId === 'nodachi') {
      this.playerKatana = buildOdachi({
        accentColor: 0xe3b154,
        bladeColor: 0xf8fbff,
        wrapColor: 0x1a1512
      });
      this.playerKatana.group.scale.setScalar(0.90);
    } else if (bladeId === 'wakizashi') {
      this.playerKatana = buildWakizashi({
        accentColor: 0xe3b154,
        bladeColor: 0xf8fbff,
        wrapColor: 0x161922
      });
      this.playerKatana.group.scale.setScalar(1.06);
    } else if (bladeId === 'bokken') {
      this.playerKatana = buildBokken({ isPlayer: true });
    } else if (bladeId === 'muramasa') {
      this.playerKatana = buildKatana({
        accentColor: 0xb8221a,
        bladeColor: 0xc42026,
        wrapColor: 0x1a080a,
        isPlayer: true
      });
      this.playerKatana.bladeMat.emissive.setHex(0x8e1018);
      this.playerKatana.bladeMat.emissiveIntensity = 0.48;
    } else {
      this.playerKatana = buildKatana({
        accentColor: bladeId === 'niten' ? 0xd96858 : 0xe3b154,
        bladeColor: 0xf8fbff,
        wrapColor: 0x161922,
        isPlayer: true
      });
      if (bladeId === 'niten') {
        const off = buildWakizashi({
          accentColor: 0xd96858,
          bladeColor: 0xf4f8ff,
          wrapColor: 0x161922
        });
        off.group.scale.setScalar(0.88);
        this.playerOffhandWeapon = off;
      }
    }

    // Mount ethereal semitransparent ghost samurai hand(s) gripping the player's blade hilt (2D + WebXR!)
    const twoHanded = bladeId !== 'wakizashi' && bladeId !== 'niten';
    const lowerY = bladeId === 'nodachi' ? -0.29 : -0.21;
    this.playerGhostHands = buildGhostSwordHands({
      twoHanded,
      side: 1,
      lowerY,
      muramasaTint: bladeId === 'muramasa'
    });
    this.playerKatana.group.add(this.playerGhostHands.group);

    if (this.playerOffhandWeapon) {
      this.playerOffhandGhostHand = buildGhostSwordHands({
        twoHanded: false,
        side: -1,
        muramasaTint: false
      });
      this.playerOffhandWeapon.group.add(this.playerOffhandGhostHand.group);
    }

    this._mountPlayerBladesForCurrentMode();
  }

  _clearEnemyRigs() {
    if (!this.enemyRigMap) return;
    for (const entry of this.enemyRigMap.values()) {
      this.scene.remove(entry.rig.root);
      disposeObject3D(entry.rig.root);
      if (entry.ribbon?.mesh) {
        this.scene.remove(entry.ribbon.mesh);
        disposeObject3D(entry.ribbon.mesh);
      }
    }
    this.enemyRigMap.clear();
    this.enemyRig = null;
  }

  _syncActiveEnemyRigs(state) {
    const list = Array.isArray(state.enemies) && state.enemies.length > 0
      ? state.enemies
      : (state.enemy ? [state.enemy] : []);
    const aliveIds = new Set();

    for (const en of list) {
      if (!en || en.state === 'defeated') continue;
      const key = en.id ?? 0;
      aliveIds.add(key);
      if (!this.enemyRigMap.has(key) || Boolean(this.enemyRigMap.get(key)?.rig?.armored) !== Boolean(en.armor)) {
        const old = this.enemyRigMap.get(key);
        if (old) {
          this.scene.remove(old.rig.root);
          disposeObject3D(old.rig.root);
          if (old.ribbon?.mesh) {
            this.scene.remove(old.ribbon.mesh);
            disposeObject3D(old.ribbon.mesh);
          }
        }
        const archHash = (en.archetype || 'ronin').split('').reduce((acc, ch) => ((acc * 31) + ch.charCodeAt(0)) | 0, 17);
        const maskSeed = (((key + 1) * 2654435761) ^ archHash ^ ((state.wave || 1) * 97)) >>> 0;
        const rig = buildSamuraiRig(this.currentStyle || {}, en.archetype || 'ronin', Boolean(en.isBoss), this.isXRPresenting(), maskSeed, Boolean(en.armor));
        rig.root.position.set(en.x, 0, en.z);
        this.scene.add(rig.root);
        const ribbon = new SlashRibbon(this.scene, 0xff9b7a, 14);
        this.enemyRigMap.set(key, { rig, ribbon, archetype: en.archetype, isBoss: Boolean(en.isBoss) });
      }
    }

    for (const [id, entry] of this.enemyRigMap.entries()) {
      if (!aliveIds.has(id)) {
        this.scene.remove(entry.rig.root);
        disposeObject3D(entry.rig.root);
        if (entry.ribbon?.mesh) {
          this.scene.remove(entry.ribbon.mesh);
          disposeObject3D(entry.ribbon.mesh);
        }
        this.enemyRigMap.delete(id);
      }
    }

    const primaryId = state.enemy?.id ?? 0;
    this.enemyRig = this.enemyRigMap.get(primaryId)?.rig || null;
  }

  setOpponentStyle(style, archetype = 'ronin', isBoss = false) {
    this.currentStyle = style || {};
    this._clearEnemyRigs();

    if (this.waitingLineGroup) {
      this.scene.remove(this.waitingLineGroup);
      disposeObject3D(this.waitingLineGroup);
    }
    this.waitingLineGroup = new THREE.Group();
    this.waitingMeshes = [];
    this.scene.add(this.waitingLineGroup);

    if (this.fallenGroup) {
      this.scene.remove(this.fallenGroup);
      disposeObject3D(this.fallenGroup);
    }
    this.fallenGroup = new THREE.Group();
    this.fallenCount = 0;
    this.scene.add(this.fallenGroup);

    if (this.projectileGroup) {
      this.scene.remove(this.projectileGroup);
      disposeObject3D(this.projectileGroup);
    }
    this.projectileGroup = new THREE.Group();
    this.projectileMeshes = new Map();
    this.scene.add(this.projectileGroup);

    // Clear any lingering dispersed smoke & floating armor shards on reset
    for (const s of this.slicedRemains) {
      this.scene.remove(s.root);
      disposeObject3D(s.root);
    }
    this.slicedRemains = [];
    for (const sh of this.armorShards) {
      this.scene.remove(sh.group);
      disposeObject3D(sh.group);
    }
    this.armorShards = [];
    for (const fa of this.fallenArmor) {
      this.scene.remove(fa.group);
      disposeObject3D(fa.group);
    }
    this.fallenArmor = [];

    this.playerRibbon.clear();
    this.clearBlood();
    this.cameraInitialized = false;
  }

  setEnemyArchetype(_archetype = 'ronin', _isBoss = false) {
    // Active enemy rigs are managed dynamically per enemy.id by _syncActiveEnemyRigs()
  }

  clearBlood() {
    if (!this.bloodCtx) return;
    this.bloodCtx.clearRect(0, 0, this.bloodCanvas.width, this.bloodCanvas.height);
    this.bloodTex.needsUpdate = true;
  }

  addBloodSplatter(worldX, worldZ, dirX = 0, dirZ = 1, intensity = 1.0) {
    if (!this.bloodCtx) return;
    const ctx = this.bloodCtx;
    const size = this.bloodCanvas.width;
    const cx = ((worldX + 10) / 20) * size;
    const cy = ((worldZ + 10) / 20) * size;
    const baseAngle = Math.atan2(dirZ, dirX);

    // 1. Deep, dark wet arterial pool (only on substantial/lethal cuts; grazing cuts leave just small drops)
    if (intensity >= 0.7) {
      const poolR = (16 + Math.random() * 14) * intensity;
      const grad = ctx.createRadialGradient(cx, cy, poolR * 0.08, cx, cy, poolR);
      grad.addColorStop(0, `rgba(42, 2, 4, ${Math.min(0.95, 0.82 * intensity)})`);
      grad.addColorStop(0.55, `rgba(72, 4, 7, ${Math.min(0.88, 0.68 * intensity)})`);
      grad.addColorStop(1, 'rgba(48, 2, 5, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, poolR, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Crisp dark-crimson directional spray streaks & fine droplets (never washed-out pink)
    const drops = Math.floor(6 + 18 * intensity);
    for (let i = 0; i < drops; i++) {
      const spread = (Math.random() - 0.5) * 1.25;
      const a = baseAngle + spread;
      const dist = (6 + Math.random() * 78) * intensity;
      const dx = cx + Math.cos(a) * dist;
      const dy = cy + Math.sin(a) * dist;
      const rx = (1.6 + Math.random() * 4.4) * Math.sqrt(intensity);
      const ry = rx * (0.32 + Math.random() * 0.42);
      const dark = Math.random() < 0.55;

      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(a);
      ctx.fillStyle = dark
        ? `rgba(44, 2, 5, ${0.72 + Math.random() * 0.24})`
        : `rgba(86, 5, 9, ${0.65 + Math.random() * 0.25})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.bloodTex.needsUpdate = true;
  }

  clearEnemyScars(enemyId = null) {
    const rig = (enemyId != null && this.enemyRigMap?.get(enemyId)?.rig) || null;
    if (!rig || !rig.smoke) return;
    for (const p of rig.smoke.particles) {
      p.ox = p.oy = p.oz = 0;
      p.vx = p.vy = p.vz = 0;
      p.crimson = 0;
    }
  }

  addGlanceScar(slashAngle, heavy = false, enemyId = null) {
    const rig = (enemyId != null && this.enemyRigMap?.get(enemyId)?.rig) || this.enemyRig;
    if (!rig || !rig.smoke) return;
    // Localized wound: narrow band on a graze; deeper, wider crimson parting on a boss vital-break
    const dx = Math.cos(slashAngle);
    const dy = -Math.sin(slashAngle);
    const nx = -dy;
    const ny = dx;
    const pos = rig.smoke.geo.attributes.position.array;
    const band = heavy ? 0.30 : 0.20;
    const force = heavy ? 2.4 : 1.4;
    const stain = heavy ? 0.92 : 0.55;

    for (let i = 0; i < rig.smoke.particles.length; i++) {
      const p = rig.smoke.particles[i];
      const px = pos[i * 3];
      const py = pos[i * 3 + 1] - 1.06;
      const perpDist = Math.abs(px * nx + py * ny);
      if (perpDist < band) {
        const proximity = 1 - perpDist / band;
        const side = (px * nx + py * ny) >= 0 ? 1 : -1;
        p.vx += (side * nx * force - dx * 0.9) * proximity;
        p.vy += (side * ny * force + dy * 0.6) * proximity;
        p.vz += (Math.random() - 0.5) * (heavy ? 1.4 : 0.9) * proximity;
        p.crimson = Math.max(p.crimson, stain * proximity);
      }
    }
  }

  spawnSlicedMantle(worldX, worldZ, yaw, slashAngle, enemyId = null) {
    // Pixel-exact surgical slice through the swirling smoke using opposing WebGL clipping planes!
    // Even soft smoke puffs are sliced razor-straight along your exact cut line as if solid.
    const rig = (enemyId != null && this.enemyRigMap?.get(enemyId)?.rig) || null;
    const cached = (enemyId != null && this._enemySmokeCache?.get(enemyId)) || null;

    // On kill, detach all remaining intact/cracked ō-yoroi plates so they fall, clatter onto the gravel & vanish!
    if (rig?.yoroi?.plates) {
      rig.root.updateMatrixWorld(true);
      const cutPushX = -Math.sin(yaw);
      const cutPushZ = -Math.cos(yaw);
      for (const id of Object.keys(rig.yoroi.plates)) {
        const pl = rig.yoroi.plates[id];
        if (!pl || !pl.group || !pl.group.visible) continue;
        // Preserve exact world transform when detaching from the dying rig
        this.scene.attach(pl.group);
        pl.anchor.getWorldPosition(this._tmpTrans);
        let outX = this._tmpTrans.x - worldX;
        let outZ = this._tmpTrans.z - worldZ;
        const outLen = Math.hypot(outX, outZ);
        if (outLen > 0.02) {
          outX /= outLen;
          outZ /= outLen;
        } else {
          const randA = Math.random() * Math.PI * 2;
          outX = Math.cos(randA);
          outZ = Math.sin(randA);
        }
        const pushSpd = 0.55 + Math.random() * 0.75;
        const floorY = id.startsWith('sode') ? 0.16 : id.startsWith('do') ? 0.14 : 0.11;
        this.fallenArmor.push({
          group: pl.group,
          mat: pl.mat,
          vx: outX * pushSpd + cutPushX * 0.45 + (Math.random() - 0.5) * 0.35,
          vy: 0.25 + Math.random() * 0.45,
          vz: outZ * pushSpd + cutPushZ * 0.45 + (Math.random() - 0.5) * 0.35,
          rx: (Math.random() - 0.5) * 4.2,
          ry: (Math.random() - 0.5) * 3.4,
          rz: (Math.random() - 0.5) * 4.2,
          floorY,
          bounces: 0,
          age: 0,
          maxAge: 1.65 + Math.random() * 0.25
        });
      }
    }
    const camRight = new THREE.Vector3();
    const camUp = new THREE.Vector3();
    const camFwd = new THREE.Vector3();

    if (this.replayActive) {
      // In out-of-body replay, align the cut plane to the PLAYER'S attack direction (yaw faces enemy -> player),
      // NOT the orbiting 3rd-person camera!
      camFwd.set(-Math.sin(yaw), 0, -Math.cos(yaw)).normalize();
      camUp.set(0, 1, 0);
      camRight.set(Math.cos(yaw), 0, -Math.sin(yaw)).normalize();
    } else {
      const activeCam = this.isXRPresenting() ? this.renderer.xr.getCamera() : this.camera;
      activeCam.matrixWorld.extractBasis(camRight, camUp, camFwd);
      camFwd.negate();
    }

    const dx = Math.cos(slashAngle);
    const dy = -Math.sin(slashAngle);
    const cutDir = new THREE.Vector3()
      .addScaledVector(camRight, dx)
      .addScaledVector(camUp, dy)
      .normalize();
    const cutNormal = new THREE.Vector3().crossVectors(cutDir, camFwd).normalize();
    if (cutNormal.y < 0) cutNormal.negate();

    const cutOrigin = new THREE.Vector3(worldX, 1.06, worldZ);
    const upperPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(cutNormal, cutOrigin);
    const lowerPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(cutNormal.clone().negate(), cutOrigin);

    const srcArr = rig?.smoke?.geo?.attributes?.position?.array || cached?.positions || null;
    const count = srcArr ? Math.floor(srcArr.length / 3) : 260;
    const sScale = rig?.smoke?.points?.scale || cached?.scale || { x: 1, y: 1, z: 1 };
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const [tr, tg, tb] = rig?.smoke?.tint || cached?.tint || [0.15, 0.17, 0.26];

    // Partition smoke puffs cleanly into upper & lower halves while preserving exact world-space humanoid silhouette
    const upperParticles = [];
    const lowerParticles = [];
    for (let i = 0; i < count; i++) {
      let lx, ly, lz;
      if (srcArr) {
        lx = srcArr[i * 3] * sScale.x;
        ly = srcArr[i * 3 + 1] * sScale.y;
        lz = srcArr[i * 3 + 2] * sScale.z;
      } else {
        // Tapered humanoid fallback silhouette (hakama base -> waist -> shoulders -> head), never a hollow cylinder!
        const t = i / count;
        const a = i * 2.39996;
        let r;
        if (t < 0.45) {
          ly = 0.08 + (t / 0.45) * 0.80;
          r = (0.30 - (t / 0.45) * 0.12) * Math.sqrt(Math.random());
        } else if (t < 0.85) {
          const u = (t - 0.45) / 0.40;
          ly = 0.88 + u * 0.54;
          r = (0.18 + u * 0.10) * Math.sqrt(Math.random());
        } else {
          const u = (t - 0.85) / 0.15;
          ly = 1.44 + u * 0.24;
          r = 0.12 * Math.sin(u * Math.PI) * Math.sqrt(Math.random());
        }
        lx = Math.cos(a) * r;
        lz = Math.sin(a) * r * 0.82;
      }
      const wx = worldX + lx * cosY + lz * sinY;
      const wy = ly;
      const wz = worldZ - lx * sinY + lz * cosY;

      const signedD = (wx - cutOrigin.x) * cutNormal.x + (wy - cutOrigin.y) * cutNormal.y + (wz - cutOrigin.z) * cutNormal.z;
      const absD = Math.abs(signedD);
      const seamProx = Math.max(0, 1 - absD / 0.26);
      const radialD = Math.hypot(lx, lz);
      const outX = radialD > 0.01 ? (wx - worldX) / radialD : Math.cos(i * 2.399);
      const outZ = radialD > 0.01 ? (wz - worldZ) / radialD : Math.sin(i * 2.399);

      // Edge-first collapse timing: cut rim & outer silhouette deflate first, dense core slumps a beat later
      const edgeFactor = Math.max(seamProx, Math.min(1, radialD / 0.30));
      const collapseDelay = 0.28 + (1 - edgeFactor) * 0.34 + Math.random() * 0.14;

      const seamHot = absD < 0.14 ? 0.55 : 0;
      const colR = (tr + 0.07) + seamHot * 0.65;
      const colG = (tg + 0.07) * (1 - seamHot * 0.5);
      const colB = (tb + 0.08) * (1 - seamHot * 0.5);

      const pObj = {
        x: wx, y: wy, z: wz,
        vx: 0, vy: 0, vz: 0,
        outX, outZ,
        seamProx,
        edgeFactor,
        collapseDelay,
        swirlPhase: Math.random() * Math.PI * 2,
        swirlDir: Math.random() < 0.5 ? 1 : -1,
        r: colR, g: colG, b: colB
      };
      if (signedD >= 0) upperParticles.push(pObj);
      else lowerParticles.push(pObj);
    }

    const buildHalf = (list, clipPlane) => {
      const pos = new Float32Array(list.length * 3);
      const col = new Float32Array(list.length * 3);
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        pos[i * 3] = p.x;
        pos[i * 3 + 1] = p.y;
        pos[i * 3 + 2] = p.z;
        col[i * 3] = p.r;
        col[i * 3 + 1] = p.g;
        col[i * 3 + 2] = p.b;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({
        size: 0.24,
        map: getSmokePuffTexture(),
        vertexColors: true,
        transparent: true,
        opacity: 0.80,
        depthWrite: false,
        clippingPlanes: [clipPlane]
      });
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      return { list, geo, mat, pts, plane: clipPlane };
    };

    const upper = buildHalf(upperParticles, upperPlane);
    const lower = buildHalf(lowerParticles, lowerPlane);

    const root = new THREE.Group();
    root.add(upper.pts, lower.pts);
    this.scene.add(root);

    // Phase 2 rigid cohesive slide along the exact cut plane before balloon-like deflation & edge collapse!
    const upperVel = cutDir.clone().multiplyScalar(0.88).addScaledVector(cutNormal, 0.72);
    const lowerVel = cutNormal.clone().multiplyScalar(-0.32).addScaledVector(cutDir, -0.16);

    this.slicedRemains.push({
      root,
      upper,
      lower,
      cutDir: cutDir.clone(),
      cutNormal: cutNormal.clone(),
      upperVel,
      lowerVel,
      unsealed: false,
      age: 0,
      maxAge: 2.15
    });
  }

  _updateSlicedRemains(dt) {
    const simDt = Math.min(dt, 0.05);
    for (let i = this.slicedRemains.length - 1; i >= 0; i--) {
      const s = this.slicedRemains[i];
      s.age += simDt;
      if (s.age >= s.maxAge) {
        this.scene.remove(s.root);
        disposeObject3D(s.root);
        this.slicedRemains.splice(i, 1);
        continue;
      }

      // Phase 1 (0 -> 0.13s): Kurosawa zanshin stillness holding the razor-clean cut seam
      // Phase 2 (0.13s+): Clean cohesive slide apart along the exact cut plane
      if (s.age > 0.13) {
        const damp = Math.pow(0.28, simDt);
        const ux = s.upperVel.x * simDt;
        const uy = s.upperVel.y * simDt;
        const uz = s.upperVel.z * simDt;
        s.upper.pts.position.x += ux;
        s.upper.pts.position.y += uy;
        s.upper.pts.position.z += uz;
        this._tmpTrans.set(ux, uy, uz);
        s.upper.plane.translate(this._tmpTrans);
        s.upperVel.multiplyScalar(damp);

        const lx = s.lowerVel.x * simDt;
        const ly = s.lowerVel.y * simDt;
        const lz = s.lowerVel.z * simDt;
        s.lower.pts.position.x += lx;
        s.lower.pts.position.y += ly;
        s.lower.pts.position.z += lz;
        this._tmpTrans.set(lx, ly, lz);
        s.lower.plane.translate(this._tmpTrans);
        s.lowerVel.multiplyScalar(damp);
      }

      // Around 0.48s, unseal the razor clipping planes so the cut rim blooms open and deflates naturally
      if (!s.unsealed && s.age >= 0.48) {
        s.unsealed = true;
        s.upper.mat.clippingPlanes = [];
        s.lower.mat.clippingPlanes = [];
      }

      // Phase 3 (0.28s+): Balloon-like smoke deflation — edges & cut rim vent and collapse downward first,
      // then the inner core slumps and spreads outward across the courtyard gravel!
      if (s.age > 0.26) {
        const airDrag = Math.pow(0.24, simDt);
        const updateHalf = (half, isUpper) => {
          const pos = half.geo.attributes.position.array;
          const offY = half.pts.position.y;
          const list = half.list;
          for (let k = 0; k < list.length; k++) {
            const p = list[k];
            const elapsed = s.age - p.collapseDelay;
            if (elapsed <= 0) continue;

            // Smooth ramp-in of deflation so each puff peels off the solid silhouette organically
            const ramp = Math.min(1, elapsed / 0.28);

            // 1. Venting outward from the sliced seam & outer edges (like a punctured smoke balloon)
            const vent = (0.35 + p.seamProx * 1.15 + p.edgeFactor * 0.55) * ramp * (1 - Math.min(0.85, elapsed * 0.55));
            const swirl = elapsed * 2.2 + p.swirlPhase;
            const tangX = -p.outZ * p.swirlDir;
            const tangZ = p.outX * p.swirlDir;

            p.vx += (p.outX * vent + tangX * 0.35 * ramp + Math.cos(swirl) * 0.22 * ramp) * simDt;
            p.vz += (p.outZ * vent + tangZ * 0.35 * ramp + Math.sin(swirl) * 0.22 * ramp) * simDt;

            // 2. Deflating downward collapse (outer edges & upper half lose buoyancy and slump toward the gravel)
            const worldY = p.y + offY;
            if (worldY > 0.14) {
              const grav = (isUpper ? 1.85 : 1.25) * (0.55 + p.edgeFactor * 0.65) * ramp;
              p.vy -= grav * simDt;
            } else {
              // 3. Heavy floor spill: hitting the courtyard gravel converts downward slump into outward mist crawl!
              p.vy *= Math.pow(0.04, simDt);
              const floorSpill = 1.65 * ramp;
              p.vx += (p.outX * floorSpill + tangX * 0.45) * simDt;
              p.vz += (p.outZ * floorSpill + tangZ * 0.45) * simDt;
            }

            p.vx *= airDrag;
            p.vz *= airDrag;
            p.x += p.vx * simDt;
            p.y += p.vy * simDt;
            p.z += p.vz * simDt;

            // Rest softly just above the gravel as spreading mist
            const minLocalY = 0.055 - offY;
            if (p.y < minLocalY) {
              p.y = minLocalY;
              p.vy = Math.max(0, p.vy);
            }

            const idx = k * 3;
            pos[idx] = p.x;
            pos[idx + 1] = p.y;
            pos[idx + 2] = p.z;
          }
          half.geo.attributes.position.needsUpdate = true;
        };

        updateHalf(s.upper, true);
        updateHalf(s.lower, false);
      }

      // Softly billow puff size outward as the dense ink collapses into thin spreading floor mist
      const expandT = Math.max(0, Math.min(1, (s.age - 0.42) / (s.maxAge - 0.42)));
      const puffSize = 0.24 + expandT * 0.24;
      s.upper.mat.size = puffSize;
      s.lower.mat.size = puffSize;

      // Hold rich ink opacity through the crisp cut & early slump, then dissolve smoothly into night air
      const fade = s.age < 0.85 ? 1.0 : Math.pow(Math.max(0, 1 - (s.age - 0.85) / (s.maxAge - 0.85)), 1.35);
      s.upper.mat.opacity = fade * 0.80;
      s.lower.mat.opacity = fade * 0.80;
    }
  }

  _buildWaitingFigure(archetype = 'ronin', phase = 0) {
    const vis = getArchetypeVisual(archetype);
    const g = new THREE.Group();
    const smoke = buildSmokeBody(110, true, vis.smokeTint);
    g.add(smoke.points);

    if (archetype === 'yari') {
      const y = buildYari({ accentColor: vis.accentColor, bladeColor: 0xcbd6e6, wrapColor: vis.wrapColor });
      y.group.scale.setScalar(0.96);
      y.group.position.set(-0.28, 1.02, 0.22);
      y.group.rotation.set(0.22, -0.05, 0.12);
      g.add(y.group);
    } else if (archetype === 'odachi') {
      const o = buildOdachi({ accentColor: vis.accentColor, bladeColor: 0xcbd6e6, wrapColor: vis.wrapColor });
      o.group.scale.setScalar(0.96);
      o.group.position.set(0.06, 1.52, 0.26);
      o.group.rotation.set(-0.22, 0, 0.08);
      g.add(o.group);
    } else if (archetype === 'niten') {
      const k = buildKatana({ accentColor: vis.accentColor, bladeColor: 0xcbd6e6, wrapColor: vis.wrapColor });
      k.group.scale.setScalar(1.0);
      k.group.position.set(-0.28, 1.28, 0.30);
      k.group.rotation.set(0.40, 0.10, -0.25);
      g.add(k.group);

      const w = buildWakizashi({ accentColor: vis.accentColor, bladeColor: 0xcbd6e6, wrapColor: vis.wrapColor });
      w.group.scale.setScalar(1.0);
      w.group.position.set(0.32, 1.04, 0.32);
      w.group.rotation.set(0.60, -0.10, 0.38);
      g.add(w.group);
    } else if (archetype === 'iaido') {
      const k = buildKatana({ accentColor: vis.accentColor, bladeColor: 0xcbd6e6, wrapColor: vis.wrapColor });
      k.group.scale.setScalar(1.02);
      k.group.position.set(0.32, 0.86, 0.20);
      k.group.rotation.set(1.15, -0.32, 1.25);
      g.add(k.group);
    } else {
      const k = buildKatana({ accentColor: vis.accentColor, bladeColor: 0xcbd6e6, wrapColor: vis.wrapColor });
      k.group.scale.setScalar(1.02);
      k.group.position.set(0.12, 1.18, 0.34);
      k.group.rotation.set(0.55, -0.06, -0.08);
      g.add(k.group);
    }

    return { group: g, smoke, archetype, phase };
  }

  _syncLineVisuals(state) {
    // Sync waiting line of samurai behind the active challenger (matching each warrior's weapon archetype!)
    const want = state.waitingLine ? state.waitingLine.length : 0;
    let needsRebuild = this.waitingMeshes.length !== want;
    if (!needsRebuild) {
      for (let i = 0; i < want; i++) {
        if (this.waitingMeshes[i].archetype !== (state.waitingLine[i].archetype || 'ronin')) {
          needsRebuild = true;
          break;
        }
      }
    }
    if (needsRebuild) {
      while (this.waitingLineGroup.children.length > 0) {
        const ch = this.waitingLineGroup.children[0];
        this.waitingLineGroup.remove(ch);
        disposeObject3D(ch);
      }
      this.waitingMeshes = [];
      for (let i = 0; i < want; i++) {
        const arch = state.waitingLine[i].archetype || 'ronin';
        const fig = this._buildWaitingFigure(arch, i * 1.3);
        this.waitingLineGroup.add(fig.group);
        this.waitingMeshes.push(fig);
      }
    }

    const updateBgSmoke = (this._frameCount & 1) === 0;
    for (let i = 0; i < want; i++) {
      const w = state.waitingLine[i];
      const m = this.waitingMeshes[i];
      m.group.position.set(w.x, Math.sin(this.time * 2.1 + m.phase) * 0.035, w.z);
      m.group.rotation.y = Math.atan2(state.player.x - w.x, state.player.z - w.z);
      if (m.smoke && updateBgSmoke) updateSmokeBody(m.smoke, 0.032, this.time + m.phase);
    }

    // Animate ethereal Fresnel shimmer on all translucent fallen enemy weapons
    if (_fallenGhostBladeMat) _fallenGhostBladeMat.uniforms.uTime.value = this.time;
    if (_fallenGhostHiltMat) _fallenGhostHiltMat.uniforms.uTime.value = this.time;

    // Sync fallen weapons embedded in the courtyard gravel (accumulating battlefield of translucent phantom weapons!)
    const fallen = state.fallenBlades || [];
    while (this.fallenCount < fallen.length) {
      const f = fallen[this.fallenCount];
      const arch = f.archetype || 'ronin';
      const vis = getArchetypeVisual(arch);
      const tilt = (Math.random() - 0.5) * 0.24;

      if (f.isPlayer) {
        // Player's own dropped sword lying flat on the gravel where they fell
        const k = arch === 'nodachi'
          ? buildOdachi({ accentColor: 0xe3b154, bladeColor: 0xf4f8ff, wrapColor: 0x161922 })
          : arch === 'wakizashi'
            ? buildWakizashi({ accentColor: 0xe3b154, bladeColor: 0xf4f8ff, wrapColor: 0x161922 })
            : arch === 'bokken'
              ? buildBokken({ isPlayer: true })
              : buildKatana({
                accentColor: arch === 'muramasa' ? 0xb8221a : 0xe3b154,
                bladeColor: arch === 'muramasa' ? 0xc42026 : 0xf4f8ff,
                wrapColor: arch === 'muramasa' ? 0x1a080a : 0x161922
              });
        if (arch === 'muramasa' && k.bladeMat) {
          k.bladeMat.emissive.setHex(0x8e1018);
          k.bladeMat.emissiveIntensity = 0.42;
        }
        k.group.position.set(f.x, 0.045, f.z);
        k.group.rotation.set(Math.PI * 0.5, f.yaw + 0.45, 0.35);
        this.fallenGroup.add(k.group);
      } else if (arch === 'yari') {
        const y = buildYari({ accentColor: vis.accentColor, bladeColor: 0xaab4c4, wrapColor: vis.wrapColor });
        applyFallenGhostMaterial(y);
        y.group.position.set(f.x, 1.34, f.z);
        y.group.rotation.set(Math.PI - 0.14 + tilt * 0.6, f.yaw, 0.12 + tilt * 0.5);
        this.fallenGroup.add(y.group);
      } else if (arch === 'odachi') {
        const o = buildOdachi({ accentColor: vis.accentColor, bladeColor: 0xaab4c4, wrapColor: vis.wrapColor });
        applyFallenGhostMaterial(o);
        o.group.position.set(f.x, 1.12, f.z);
        o.group.rotation.set(Math.PI - 0.16 + tilt, f.yaw, 0.12 + tilt * 0.5);
        this.fallenGroup.add(o.group);
      } else if (arch === 'niten') {
        const pair = new THREE.Group();
        const k = buildKatana({ accentColor: vis.accentColor, bladeColor: 0xaab4c4, wrapColor: vis.wrapColor });
        applyFallenGhostMaterial(k);
        k.group.position.set(-0.08, 0.72, 0);
        k.group.rotation.set(Math.PI - 0.18 + tilt, 0, 0.22);
        const w = buildWakizashi({ accentColor: vis.accentColor, bladeColor: 0xaab4c4, wrapColor: vis.wrapColor });
        applyFallenGhostMaterial(w);
        w.group.position.set(0.10, 0.48, 0.04);
        w.group.rotation.set(Math.PI - 0.14 - tilt, 0.3, -0.24);
        pair.add(k.group, w.group);
        pair.position.set(f.x, 0, f.z);
        pair.rotation.y = f.yaw;
        this.fallenGroup.add(pair);
      } else {
        const k = buildKatana({ accentColor: vis.accentColor, bladeColor: 0xaab4c4, wrapColor: vis.wrapColor });
        applyFallenGhostMaterial(k);
        k.group.position.set(f.x, 0.72, f.z);
        k.group.rotation.set(Math.PI - 0.16 + tilt, f.yaw, 0.14 + tilt * 0.5);
        this.fallenGroup.add(k.group);
      }
      this.fallenCount++;
    }
  }

  _syncProjectiles(state) {
    if (!this.projectileGroup || !this.projectileMeshes) return;
    const list = state.projectiles || [];
    const aliveIds = new Set();

    for (const pr of list) {
      aliveIds.add(pr.id);
      let entry = this.projectileMeshes.get(pr.id);
      if (!entry) {
        entry = buildKunai();
        this.projectileGroup.add(entry.group);
        this.projectileMeshes.set(pr.id, entry);
      }
      entry.group.position.set(pr.x, pr.y, pr.z);
      const yaw = Math.atan2(pr.vx, pr.vz);
      entry.group.rotation.set(pr.deflected ? pr.spin : 0, yaw, pr.spin);
      entry.glint.material.opacity = pr.deflected ? 0.25 : 0.78;
    }

    for (const [id, entry] of this.projectileMeshes.entries()) {
      if (!aliveIds.has(id)) {
        this.projectileGroup.remove(entry.group);
        disposeObject3D(entry.group);
        this.projectileMeshes.delete(id);
      }
    }
  }

  updateVisuals(dt, state) {
    this.time += dt;
    this._frameCount++;

    // Dynamic dusk -> blood-moon night progression as kills climb
    const duskT = Math.min(1, (state.kills || 0) / 14);
    this.scene.background.lerpColors(this._cBgDusk, this._cBgBlood, duskT);
    this.scene.fog.color.lerpColors(this._cFogDusk, this._cFogBlood, duskT);
    this.moonMat.color.lerpColors(this._cMoonDusk, this._cMoonBlood, duskT);
    this.haloMoonMat.opacity = 0.22 + duskT * 0.16;
    this.moonLight.color.lerpColors(this._cLightDusk, this._cLightBlood, duskT);

    // Blood sheen on standard steel; Muramasa keeps crimson-forged glow; Bokken stays warm carved oak!
    const blood = Math.min(1, state.player.bladeBlood || 0);
    if (this.playerBladeId === 'muramasa') {
      this.playerKatana.bladeMat.color.lerpColors(this._cMuramasaBase, this._cMuramasaFresh, blood * 0.75);
      this.playerKatana.bladeMat.emissive.copy(this._cMuramasaEmissive);
      this.playerKatana.bladeMat.emissiveIntensity = 0.44 + Math.sin(this.time * 3.4) * 0.10 + blood * 0.22;
    } else if (this.playerBladeId === 'bokken') {
      this.playerKatana.bladeMat.color.lerpColors(this._cBokkenBase, this._cBokkenScuff, blood * 0.45);
      this.playerKatana.bladeMat.emissive.copy(this._cBokkenEmissive);
      this.playerKatana.bladeMat.emissiveIntensity = 0.24;
    } else {
      this.playerKatana.bladeMat.color.lerpColors(this._cBladeClean, this._cBladeBlood, blood * 0.65);
      this.playerKatana.bladeMat.emissive.lerpColors(this._cEmissiveClean, this._cEmissiveBlood, blood * 0.7);
      this.playerKatana.bladeMat.emissiveIntensity = 0.22 + blood * 0.18;
    }

    // Maai Ring gravel reach overlays (only visible when player owns Maai Ring kata)
    const showMaai = Boolean(state.active && !state.finished && state.player.build?.passives?.includes('maai_ring'));
    if (this.playerMaaiRing && this.enemyMaaiRing && this.yariDeadRing) {
      if (showMaai) {
        const pBlade = state.player.build?.blade || 'katana';
        const pReach = pBlade === 'nodachi' ? 3.06 : pBlade === 'wakizashi' ? 2.08 : pBlade === 'bokken' ? 2.58 : pBlade === 'muramasa' ? 2.58 : pBlade === 'niten' ? 2.46 : 2.52;
        this.playerMaaiRing.visible = true;
        this.playerMaaiRing.position.set(state.player.x, 0.018, state.player.z);
        this.playerMaaiRing.scale.setScalar(pReach);

        const eAlive = state.enemy && state.enemy.state !== 'defeated';
        this.enemyMaaiRing.visible = eAlive;
        if (eAlive) {
          const eArch = state.enemy.archetype || 'ronin';
          const eReach = eArch === 'yari' ? 3.55 : eArch === 'odachi' ? 3.15 : eArch === 'iaido' ? 2.78 : eArch === 'niten' ? 2.48 : 2.55;
          this.enemyMaaiRing.position.set(state.enemy.x, 0.018, state.enemy.z);
          this.enemyMaaiRing.scale.setScalar(eReach);

          this.yariDeadRing.visible = eArch === 'yari';
          if (eArch === 'yari') {
            this.yariDeadRing.position.set(state.enemy.x, 0.019, state.enemy.z);
            this.yariDeadRing.scale.setScalar(1.92);
          }
        } else {
          this.yariDeadRing.visible = false;
        }
      } else {
        this.playerMaaiRing.visible = false;
        this.enemyMaaiRing.visible = false;
        this.yariDeadRing.visible = false;
      }
    }

    // Flicker cheap lantern glow sprites & sway instanced bamboo grove (1 draw call)
    for (const l of this.lanternHalos) {
      const flick = Math.sin(this.time * 5.2 + l.phase) * 0.07 + Math.sin(this.time * 13.7 + l.phase) * 0.03;
      l.mat.opacity = 0.74 + flick;
      const s = 2.55 + flick * 1.4;
      l.sprite.scale.set(s, s, 1);
    }
    if (this.bambooMesh) {
      this.bambooMesh.rotation.z = Math.sin(this.time * 0.85) * 0.012;
    }

    // Update camera position (or comfort-safe XR Rig in WebXR!)
    const p = state.player;
    const e = state.enemy;
    const inXR = this.isXRPresenting();
    const activeEnemies = Array.isArray(state.enemies) && state.enemies.length > 0
      ? state.enemies
      : (state.enemy ? [state.enemy] : []);

    if (inXR) {
      // Comfort-safe WebXR rig: ZERO camera shake, ZERO FOV kicks, ZERO death head-roll!
      // Align rig so real physical headset position matches (p.x, p.z) in courtyard world space.
      const rigYaw = this.xrRig.rotation.y;
      const cosR = Math.cos(rigYaw);
      const sinR = Math.sin(rigYaw);
      const lx = this.camera.position.x;
      const lz = this.camera.position.z;
      const worldHeadOffX = lx * cosR + lz * sinR;
      const worldHeadOffZ = -lx * sinR + lz * cosR;
      this.xrRig.position.set(p.x - worldHeadOffX, 0, p.z - worldHeadOffZ);
      this.scene.fog.density = state.finished ? 0.032 : 0.048;
      this.lookYaw = state.xrHeadYaw ?? this.lookYaw;
      this._updateXRPhysicalBlades(dt);
    } else {
      const moveMag = Math.hypot(p.vx, p.vz);
      const bob = state.finished ? 0 : Math.sin(this.time * 10.5) * Math.min(moveMag, 3.5) * 0.014;
      const shakeX = (Math.random() - 0.5) * state.cameraShake * 0.12;
      const shakeY = (Math.random() - 0.5) * state.cameraShake * 0.12;

      const targetAlive = Boolean(e && e.state !== 'defeated');
      let desiredYaw = this.cameraInitialized ? this.lookYaw : 0;
      let desiredPitch = Math.atan2(1.32 - 1.56, 2.6);
      if (targetAlive) {
        const dxLook = e.x - p.x;
        const dzLook = e.z - p.z;
        const horizDist = Math.max(0.01, Math.hypot(dxLook, dzLook));
        desiredYaw = Math.atan2(dxLook, dzLook);
        // Clamp horizontal distance for pitch so close quarters never dip the camera toward the gravel
        desiredPitch = Math.atan2(1.32 - 1.56, Math.max(1.25, horizDist));
      } else if (!this.cameraInitialized && e) {
        desiredYaw = Math.atan2(e.x - p.x, e.z - p.z);
      }

      // Soft dual-framing in 2v1: gently lean toward the second rival, strictly capped to <= 28%
      // of the real horizontal half-FOV so your locked rival NEVER drifts out of sword alignment!
      const aliveList = Array.isArray(state.enemies)
        ? state.enemies.filter((en) => en && en.state !== 'defeated')
        : [];
      const hasDuo = aliveList.length > 1;
      if (ENABLE_DUO_CAMERA_LEAN && hasDuo && !state.finished) {
        const other = aliveList.find((en) => en !== e);
        if (other) {
          const otherYaw = Math.atan2(other.x - p.x, other.z - p.z);
          let sep = otherYaw - desiredYaw;
          while (sep > Math.PI) sep -= Math.PI * 2;
          while (sep < -Math.PI) sep += Math.PI * 2;
          const absSep = Math.abs(sep);
          if (absSep < 1.35) {
            const vHalfRad = THREE.MathUtils.degToRad(this.camera.fov * 0.5);
            const hHalfRad = Math.atan(Math.tan(vHalfRad) * this.camera.aspect);
            const maxLean = hHalfRad * 0.28;
            const fade = Math.max(0, 1 - Math.max(0, absSep - 0.85) / 0.50);
            const lean = Math.min(absSep * 0.18, maxLean) * fade;
            desiredYaw += Math.sign(sep) * lean;
          }
        }
      }

      if (!this.cameraInitialized) {
        this.lookYaw = desiredYaw;
        this.lookPitch = desiredPitch;
        this.cameraInitialized = true;
      } else {
        // Shortest angular delta so the camera spins smoothly around to the next opponent
        let dYaw = desiredYaw - this.lookYaw;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;

        // Tight tracking during active movement/circling so sword never lags behind the rival;
        // crisp turn on manual pivot, smooth acquire on wave transitions.
        const turnSpeed = state.pivotTimer > 0 ? 15.0 : state.targetSwitchTimer > 0 ? 4.5 : 24.0;
        const alpha = 1 - Math.exp(-turnSpeed * dt);
        this.lookYaw += dYaw * alpha;
        this.lookPitch += (desiredPitch - this.lookPitch) * alpha;
      }

      const lookDirX = Math.sin(this.lookYaw) * Math.cos(this.lookPitch);
      const lookDirY = Math.sin(this.lookPitch);
      const lookDirZ = Math.cos(this.lookYaw) * Math.cos(this.lookPitch);

      if (state.finished && p.hp <= 0) {
        // Phase 1: Collapse viewport to the gravel as if really slain (gravity drop + side roll + thud settle)
        const t = Math.min(1, state.deathT || 0);
        let fall;
        if (t < 0.76) {
          const u = t / 0.76;
          fall = u * u * (2.2 - 1.2 * u);
        } else {
          const u = (t - 0.76) / 0.24;
          fall = 1.0 - Math.sin(u * Math.PI) * 0.045;
        }
        const side = state.deathSide || 1;
        const floorX = p.x + shakeX + side * fall * 0.24;
        const floorY = 1.56 * (1 - fall) + 0.16 * fall + shakeY;
        const floorZ = p.z;
        const floorLookX = floorX + lookDirX * 3;
        const floorLookY = floorY + (lookDirY + fall * 0.18) * 3;
        const floorLookZ = floorZ + lookDirZ * 3;

        // Phase 2: Spirit floats gently upward above the courtyard to look down over all the bloodspill & fallen blades
        const spRaw = Math.max(0, Math.min(1, state.spiritT || 0));
        const s = spRaw * spRaw * (3 - 2 * spRaw); // smooth cubic ease-in-out

        if (s > 0.001) {
          // Ease fog slightly so the crimson pools & planted weapons read vividly from above
          this.scene.fog.density = 0.048 - s * 0.022;

          // Center the slow spirit orbit cleanly over the blood-soaked courtyard
          const focusX = p.x * 0.28;
          const focusZ = p.z * 0.28;
          const driftTime = Math.max(0, (state.deathElapsed || 0) - 1.15);
          const orbitAngle = this.lookYaw + Math.PI + driftTime * 0.09;
          const orbitRad = 4.2;

          const aerialX = focusX + Math.sin(orbitAngle) * orbitRad;
          const aerialY = 9.8;
          const aerialZ = focusZ + Math.cos(orbitAngle) * orbitRad;

          const camX = floorX + (aerialX - floorX) * s;
          const camY = floorY + (aerialY - floorY) * s;
          const camZ = floorZ + (aerialZ - floorZ) * s;

          const lx = floorLookX + (focusX - floorLookX) * s;
          const ly = floorLookY + (0.04 - floorLookY) * s;
          const lz = floorLookZ + (focusZ - floorLookZ) * s;

          this.camera.position.set(camX, camY, camZ);
          this.camera.lookAt(lx, ly, lz);
          this.camera.rotateZ(side * fall * 1.18 * (1 - s));
        } else {
          this.scene.fog.density = 0.048;
          this.camera.position.set(floorX, floorY, floorZ);
          this.camera.lookAt(floorLookX, floorLookY, floorLookZ);
          this.camera.rotateZ(side * fall * 1.18);
        }
      } else {
        this.scene.fog.density = 0.048;
        // Subtle whole-body torso torque & dip when driving a katana cut
        let bodyDip = 0;
        let bodyRoll = 0;
        if (p.action === 'slash') {
          const drive = Math.sin(Math.max(0, (p.actionT - 0.18) / 0.82) * Math.PI);
          bodyDip = -drive * 0.048;
          bodyRoll = -Math.cos(p.slashAngle) * drive * 0.055;
        }
        const camX = p.x + shakeX;
        const camY = 1.56 + bob + bodyDip + shakeY;
        const camZ = p.z;
        this.camera.position.set(camX, camY, camZ);
        this.camera.lookAt(camX + lookDirX * 3, camY + lookDirY * 3, camZ + lookDirZ * 3);
        if (bodyRoll !== 0) this.camera.rotateZ(bodyRoll);
      }

      // Dynamic FOV kick on charge/lunge + subtle +5.5 deg width in 2v1 so both rivals breathe in portrait view
      const duoFovBoost = hasDuo && !state.finished ? 5.5 : 0;
      const targetFov = this.baseFov + duoFovBoost + p.lungeBoost * 8.0 - state.parryZoom * 5.0;
      if (Math.abs(targetFov - this.camera.fov) > 0.02) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 12);
        this.camera.updateProjectionMatrix();
      }

      // Project every alive rival's real 3D torso/neck spine to 2D screen coordinates for honest screen-space slashing
      this.camera.updateMatrixWorld(true);
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      for (const en of activeEnemies) {
        if (!en || en.state === 'defeated') continue;
        const entry = this.enemyRigMap.get(en.id ?? 0);
        const lean = entry?.rig?.pose ? Math.max(0, entry.rig.pose.torsoLean) * 0.45 : 0;
        const toPX = p.x - en.x;
        const toPZ = p.z - en.z;
        const toPD = Math.hypot(toPX, toPZ) || 1;
        const fwdX = toPX / toPD;
        const fwdZ = toPZ / toPD;

        // Upper chest / neck (tracks subtle forward lunge lean & Oni mask zone)
        this._tmpProj.set(en.x + fwdX * lean, 1.52, en.z + fwdZ * lean).project(this.camera);
        const topX = (this._tmpProj.x * 0.5 + 0.5) * vw;
        const topY = (-this._tmpProj.y * 0.5 + 0.5) * vh;
        const topInFront = this._tmpProj.z > -1 && this._tmpProj.z < 1;

        // Lower torso / waist
        this._tmpProj.set(en.x, 0.94, en.z).project(this.camera);
        const botX = (this._tmpProj.x * 0.5 + 0.5) * vw;
        const botY = (-this._tmpProj.y * 0.5 + 0.5) * vh;

        // Mid torso (keeps telegraphs & focus center anchored cleanly)
        const sx = (topX + botX) * 0.5;
        const sy = (topY + botY) * 0.5;
        en._screenX = sx;
        en._screenY = sy;
        en._screenTopX = topX;
        en._screenTopY = topY;
        en._screenBotX = botX;
        en._screenBotY = botY;
        en._onScreen = topInFront &&
          sx >= -56 && sx <= vw + 56 && sy >= -56 && sy <= vh + 56;
      }

      // Update First-Person Player Katana (in XR, the real Quest controller drives the katana directly)
      this._updatePlayerKatana(dt, state);
    }

    // Sync & update all active Rival Samurai Rigs (1v1 or 2v1 duo), Waiting Line, Projectiles & Sliced Remains
    this._syncActiveEnemyRigs(state);
    for (const en of activeEnemies) {
      if (!en || en.state === 'defeated') continue;
      const entry = this.enemyRigMap.get(en.id ?? 0);
      if (entry) this._updateEnemyRig(entry.rig, en, dt, state);
    }
    this._syncLineVisuals(state);
    this._syncProjectiles(state);
    this._updateSlicedRemains(dt);
    this._updateArmorShards(dt);
    this._updateFallenArmor(dt);

    // Project real 3D floating ō-yoroi plate centers to 2D screen coordinates for exact left/right armor targeting
    if (!inXR) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      for (const en of activeEnemies) {
        if (!en || en.state === 'defeated' || !en.armor) continue;
        const entry = this.enemyRigMap.get(en.id ?? 0);
        const yoroi = entry?.rig?.yoroi;
        if (!yoroi) continue;
        entry.rig.root.updateMatrixWorld(true);
        if (!en._armorScreen) en._armorScreen = {};
        for (const id of Object.keys(yoroi.plates)) {
          const pl = yoroi.plates[id];
          pl.anchor.getWorldPosition(this._tmpProj);
          this._tmpProj.project(this.camera);
          const valid = this._tmpProj.z > -1 && this._tmpProj.z < 1;
          const x = (this._tmpProj.x * 0.5 + 0.5) * vw;
          const y = (-this._tmpProj.y * 0.5 + 0.5) * vh;
          let x2 = x;
          let y2 = y;
          if (pl.anchor2) {
            pl.anchor2.getWorldPosition(this._tmpProj);
            this._tmpProj.project(this.camera);
            if (this._tmpProj.z > -1 && this._tmpProj.z < 1) {
              x2 = (this._tmpProj.x * 0.5 + 0.5) * vw;
              y2 = (-this._tmpProj.y * 0.5 + 0.5) * vh;
            }
          }
          en._armorScreen[id] = { x, y, x2, y2, valid };
        }
      }
    }

    // Update 3D Sparks, Volumetric Blood Splatter & Ethereal Player Ghost Hands
    if (!this._tmpBufSize) this._tmpBufSize = new THREE.Vector2();
    const bufH = this.renderer.getDrawingBufferSize(this._tmpBufSize).y || window.innerHeight || 900;
    this.sparks.update(dt, bufH);
    this._updateGhostHands(dt, state);

    // Update Slash Ribbons (reuse pre-allocated vectors to avoid per-frame GC)
    this.playerKatana.baseAnchor.getWorldPosition(this._tmpPBase);
    this.playerKatana.tipAnchor.getWorldPosition(this._tmpPTip);
    const pSlashing = inXR
      ? Boolean(this.xrInput?.blades?.primary?.swinging)
      : (p.action === 'slash' && p.actionT >= (p.chamberFrac || 0.2) && p.actionT < 0.94);
    const ribbonColor = p.flowActive
      ? 0xf5c85c
      : this.playerBladeId === 'muramasa'
        ? (p.lungeBoost > 0.25 ? 0xff5436 : 0xe8242c)
        : this.playerBladeId === 'bokken'
          ? (p.lungeBoost > 0.25 ? 0xf5d18e : 0xdcb474)
          : (p.lungeBoost > 0.25 ? 0xffd37a : 0xeaf4ff);
    this.playerRibbon.sample(this._tmpPBase, this._tmpPTip, pSlashing, ribbonColor);

    if (inXR && this.playerBladeId === 'niten' && this.playerOffhandWeapon) {
      this.playerOffhandWeapon.baseAnchor.getWorldPosition(this._tmpOBase);
      this.playerOffhandWeapon.tipAnchor.getWorldPosition(this._tmpOTip);
      const oSlashing = Boolean(this.xrInput?.blades?.offhand?.swinging);
      this.playerOffhandRibbon.sample(this._tmpOBase, this._tmpOTip, oSlashing, 0xeaf4ff);
    } else if (this.playerOffhandRibbon) {
      this.playerOffhandRibbon.clear();
    }

    for (const en of activeEnemies) {
      if (!en || en.state === 'defeated') continue;
      const entry = this.enemyRigMap.get(en.id ?? 0);
      if (!entry) continue;
      const activeEnemyWeapon = (en.currentAttack?.offhand && entry.rig.offhandWeapon)
        ? entry.rig.offhandWeapon
        : entry.rig.katana;
      activeEnemyWeapon.baseAnchor.getWorldPosition(this._tmpEBase);
      activeEnemyWeapon.tipAnchor.getWorldPosition(this._tmpETip);
      const eSlashing = en.state === 'strike';
      const eRibbonColor = en.archetype === 'odachi' ? 0xffa65c : en.archetype === 'yari' ? 0xd0e4ff : en.archetype === 'iaido' ? 0xffe49c : 0xff7b5c;
      entry.ribbon.sample(this._tmpEBase, this._tmpETip, eSlashing, eRibbonColor);
    }

    this.renderer.render(this.scene, this.camera);
  }

  _updateGhostHands(dt, state) {
    const p = state.player;
    const isDead = Boolean(state.finished && p.hp <= 0);
    // Smoothly evaporate ghostly hands into wisps over the first ~0.72s when slain
    const evap = isDead ? Math.min(1, Math.max(0, (state.deathElapsed || 0) / 0.72)) : 0;
    const slashing = p.action === 'slash' || p.action === 'thrust';
    const baseOpacity = slashing ? 0.84 : p.guardActive ? 0.80 : 0.68;

    const updateOne = (gh) => {
      if (!gh) return;
      if (evap >= 0.99) {
        gh.group.visible = false;
        return;
      }
      gh.group.visible = true;
      for (const m of [gh.mat, gh.sleeveMat]) {
        if (!m) continue;
        m.uniforms.uTime.value = this.time;
        m.uniforms.uEvaporate.value = evap;
        m.uniforms.uOpacity.value = baseOpacity;
      }

      // Animate tiny ethereal mist wisps curling off the knuckles & flaring upward as you evaporate!
      const pos = gh.wispGeo.attributes.position.array;
      const evapLift = evap * evap * 0.42;
      const evapSpread = 1 + evap * 2.8;
      for (let i = 0; i < gh.wispData.length; i++) {
        const w = gh.wispData[i];
        w.rise += dt * w.speed * (isDead ? 2.4 : 0.75);
        if (!isDead && w.rise > 1) w.rise -= 1;
        const a = w.ang + this.time * (1.2 + w.speed * 0.6) + w.phase;
        const r = w.rad * (0.75 + w.rise * 0.6) * evapSpread;
        const idx = i * 3;
        pos[idx] = Math.cos(a) * r;
        pos[idx + 1] = w.baseY + w.rise * 0.14 + evapLift;
        pos[idx + 2] = Math.sin(a) * r;
      }
      gh.wispGeo.attributes.position.needsUpdate = true;
      gh.wispMat.opacity = isDead
        ? Math.max(0, (1 - evap) * (0.48 + evap * 0.35))
        : (slashing ? 0.40 : 0.26);
      gh.wispMat.size = isDead ? (0.075 + evap * 0.11) : 0.072;
    };

    updateOne(this.playerGhostHands);
    updateOne(this.playerOffhandGhostHand);
  }

  _updatePlayerKatana(dt, state) {
    const p = state.player;
    const anchor = this.playerWeaponAnchor;
    const k = this.playerKatana.group;

    const bloodLoss = Math.max(0, 1 - (p.maxStamina ?? 100) / 100);
    const exhaustion = Math.max(0, 1 - (p.stamina ?? 100) / 45);
    const strain = Math.min(1, exhaustion * 0.6 + bloodLoss * 0.65);
    const idleSway = Math.sin(this.time * (2.2 + strain * 1.4)) * (0.012 + strain * 0.016);

    if (state.finished && p.hp <= 0) {
      // Hide first-person held blades once the spirit floats away from the fallen body
      const departed = (state.spiritT || 0) > 0.14;
      anchor.visible = !departed;
      if (this.playerOffhandAnchor) {
        this.playerOffhandAnchor.visible = !departed && this.playerBladeId === 'niten';
      }
      if (departed) return;

      const drop = Math.min(1, (state.deathT || 0) * 1.35);
      const tx = 0.25 + drop * 0.3;
      const ty = -0.64 - drop * 0.55;
      const tz = -0.34 - drop * 0.2;
      const targetQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.44 - drop * 0.9, 0.08, 0.1 + drop * 1.1));
      const rate = Math.min(1, dt * 8);
      anchor.position.x += (tx - anchor.position.x) * rate;
      anchor.position.y += (ty - anchor.position.y) * rate;
      anchor.position.z += (tz - anchor.position.z) * rate;
      k.quaternion.slerp(targetQuat, rate);
      if (this.playerOffhandAnchor?.visible) {
        this.playerOffhandAnchor.position.y += ((-0.75 - drop * 0.6) - this.playerOffhandAnchor.position.y) * rate;
      }
      return;
    }
    anchor.visible = true;

    const tip = p.tip || { x: 0.08, y: 0.16 };
    const planeZ = -0.82 - p.lungeBoost * 0.10;
    const halfH = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * Math.abs(planeZ);
    const halfW = halfH * this.camera.aspect;

    let hiltX, hiltY, hiltZ, bladeDir;

    if (p.action === 'slash') {
      // Full 143° visible katana arc in the exact swipe direction (dx, dy):
      // Top -> Bottom: blade lifts straight UP overhead and chops 143° all the way DOWN!
      // Top-Left -> Bottom-Right: blade lifts UP-LEFT and cleaves 143° all the way DOWN-RIGHT!
      const dx = Math.cos(p.slashAngle);
      const dy = -Math.sin(p.slashAngle); // 3D +Y is up
      const cf = p.chamberFrac || 0.22;

      let s;
      if (p.actionT < cf) {
        // Chamber: lift/draw blade cleanly to the start side (-1.0)
        const u = Math.min(1, p.actionT / cf);
        s = -0.55 - Math.sin(u * Math.PI * 0.5) * 0.45; // -> -1.0
      } else {
        // Cleave: accelerate through 143° from start (-1.0) -> end (+1.0)
        const u = Math.min(1, (p.actionT - cf) / Math.max(0.01, 1 - cf));
        const ease = 1 - Math.pow(1 - u, 2.3);
        s = -1.0 + ease * 2.0; // -1.0 -> +1.0
      }

      const swingAngle = s * 1.25; // -72° -> +72° (143° total sweep)
      const sinA = Math.sin(swingAngle);
      const cosA = Math.cos(swingAngle);

      // Keep pivot cleanly inside the frustum at z ~ -0.78 so the entire overhead/diagonal arc is unmistakable
      hiltX = dx * s * halfW * 0.52;
      hiltY = dy * s * halfH * 0.52 - 0.08;
      hiltZ = -0.74 - cosA * 0.14;

      bladeDir = new THREE.Vector3(dx * sinA, dy * sinA, -cosA).normalize();
    } else if (p.action === 'thrust') {
      const t = Math.min(1, p.actionT);
      // Instant straight dart forward (minimal 8% coil, snappy full extension, crisp return)
      const poke = t < 0.08
        ? -(t / 0.08) * 0.05
        : Math.sin(Math.pow((t - 0.08) / 0.92, 0.58) * Math.PI);
      hiltX = 0.04;
      hiltY = -halfH * 0.50 + poke * 0.16;
      hiltZ = -0.50 - poke * 0.54;
      bladeDir = new THREE.Vector3(-0.04, 0.20, -0.98).normalize();
    } else if (p.action === 'parryRecoil') {
      const bounce = Math.sin(Math.min(1, p.actionT) * Math.PI);
      hiltX = 0.08;
      hiltY = -halfH * 0.54 + bounce * 0.14;
      hiltZ = -0.50 + bounce * 0.08;
      bladeDir = new THREE.Vector3(tip.x * 0.45, 0.48 + bounce * 0.25, -0.78).normalize();
    } else if (p.guardActive) {
      // Visible defensive guard: upright vertical steel on left/right/center, horizontal overhead at top
      const gx = p.guardOffsetX || 0;
      const gy = p.guardOffsetY || 0;
      if (Math.abs(p.guardBladeAngle) > 1.0) {
        // Horizontal overhead guard (against Shomen)
        hiltX = -0.34;
        hiltY = 0.20;
        hiltZ = -0.62;
        bladeDir = new THREE.Vector3(0.95, 0.08, -0.28).normalize();
      } else {
        // Upright defensive steel positioned on the side you're guarding (blocks Yoko side swipes!)
        hiltX = gx * halfW * 0.55;
        hiltY = -halfH * 0.54 + gy * 0.14;
        hiltZ = -0.58;
        bladeDir = new THREE.Vector3(-Math.sin(p.guardBladeAngle) * 0.55, 0.92, -0.32).normalize();
      }
    } else {
      // Chudan / Brush rest: natural forward blade angle with upper ghost hand & tsuba visible in lower foreground
      hiltX = -tip.x * 0.06;
      hiltY = -halfH * 0.68 - strain * 0.04;
      hiltZ = -0.44;
      const tipX = tip.x * halfW * 0.95;
      const tipY = tip.y * halfH * 0.85 + idleSway - strain * 0.08;
      bladeDir = new THREE.Vector3(tipX - hiltX, tipY - hiltY, (planeZ - 0.12) - hiltZ).normalize();
    }

    const targetQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), bladeDir);
    const baseRate = p.action === 'slash' ? 34 : p.action === 'thrust' ? 38 : 10;
    const rate = Math.min(1, dt * baseRate * (1 - strain * 0.24));

    anchor.position.x += (hiltX - anchor.position.x) * rate;
    anchor.position.y += (hiltY - anchor.position.y) * rate;
    anchor.position.z += (hiltZ - anchor.position.z) * rate;
    k.quaternion.slerp(targetQuat, rate);

    // Actively animate Twin Blades off-hand Wakizashi so it moves naturally with stance, guard & cuts
    if (this.playerOffhandAnchor?.visible && this.playerOffhandWeapon) {
      const offAnchor = this.playerOffhandAnchor;
      const offGroup = this.playerOffhandWeapon.group;
      let ox, oy, oz, offDir;

      if (p.guardActive) {
        // Crossed twin-blade guard!
        ox = -halfW * 0.52;
        oy = -halfH * 0.56;
        oz = -0.58;
        offDir = new THREE.Vector3(0.55, 0.78, -0.30).normalize();
      } else if (p.action === 'slash') {
        // Dynamic counter-balance tucked low-left as main blade cleaves
        const drive = Math.sin(Math.min(1, p.actionT) * Math.PI);
        ox = -halfW * 0.86 - drive * 0.08;
        oy = -halfH * 0.86 + drive * 0.14;
        oz = -0.52 + drive * 0.06;
        offDir = new THREE.Vector3(0.32 + drive * 0.28, 0.65 - drive * 0.18, -0.68).normalize();
      } else {
        // Low-left breathing stance tucked cleanly out of center vision
        ox = -halfW * 0.84 - tip.x * 0.04;
        oy = -halfH * 0.92 - 0.04 + idleSway * 1.1 - strain * 0.04;
        oz = -0.46;
        offDir = new THREE.Vector3(0.36, 0.62 + idleSway * 1.4, -0.70).normalize();
      }

      const offQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), offDir);
      const oRate = Math.min(1, dt * (p.guardActive ? 18 : 12));
      offAnchor.position.x += (ox - offAnchor.position.x) * oRate;
      offAnchor.position.y += (oy - offAnchor.position.y) * oRate;
      offAnchor.position.z += (oz - offAnchor.position.z) * oRate;
      offGroup.quaternion.slerp(offQuat, oRate);
    }
  }

  _updateEnemyRig(rig, e, dt, state) {
    const p = state.player;
    if (!rig || !e) return;

    // Hide active rig once defeated so it doesn't overlap the planted blade in fallenGroup
    rig.root.visible = e.state !== 'defeated';
    if (!rig.root.visible) return;

    rig.root.position.set(e.x, 0, e.z);
    // Face player (+Z points toward player, +X points to player's screen right, +Y points up)
    const yaw = Math.atan2(p.x - e.x, p.z - e.z);
    rig.root.rotation.y = yaw;

    // Phase offset for organic smoke swirl (updated right after weapon IK grip positions below!)
    const phaseOff = ((e.id || 0) * 1.73) % 6.28;
    const hover = Math.sin(this.time * 2.4 + phaseOff) * 0.04;

    // Target floating primary weapon transform in rival local space
    const arch = e.archetype || 'ronin';
    let sx = 0.06;
    let sy = 1.24 + hover;
    let sz = 0.38;
    let rx = 0.52;
    let ry = -0.18;
    let rz = -0.24;
    let glintOpacity = 0;

    // Off-hand Wakizashi target transform (for Niten twin-blade archetype)
    let ox = 0.38;
    let oy = 1.08 + hover;
    let oz = 0.16;
    let orx = 0.62;
    let ory = 0.14;
    let orz = 0.40;

    const atk = e.currentAttack;
    // Screen cut travels (+cos(angle), +sin(angle)) with +X=right, +Y=down;
    // in rival 3D local space (+X=screen right, +Y=up), the cut's origin/chamber side is (-cos, +sin).
    const dirX = atk ? -Math.cos(atk.angle) : -1;
    const dirY = atk ? Math.sin(atk.angle) : 0.6;
    const bladeRz = Math.atan2(-dirX, dirY);
    const isOffhandAtk = Boolean(atk && atk.offhand && rig.offhandPivot);

    if (e.state === 'defeated') {
      sx = 0.0;
      sy = 0.72;
      sz = 0.1;
      rx = Math.PI - 0.18;
      ry = 0.3;
      rz = 0.12;
    } else if (e.state === 'parried' || e.state === 'stagger') {
      // Weighted knock-aside along deflection direction, then smooth recovery — no cartoon jitter
      const t = Math.min(1, e.stateT);
      const knock = Math.sin(Math.pow(t, 0.65) * Math.PI);
      const side = e.parryDir || -1;
      const amp = e.state === 'parried' ? 1.0 : 0.62;
      sx = side * 0.56 * amp * knock;
      sy = 1.26 + 0.18 * amp * knock;
      sz = 0.14 - 0.32 * amp * knock;
      rx = 0.45 - 0.68 * amp * knock;
      ry = -side * 0.48 * amp * knock;
      rz = side * 0.92 * amp * knock;

      ox = -side * 0.50 * amp * knock;
      oy = 1.12 + 0.12 * amp * knock;
      oz = 0.05 - 0.22 * amp * knock;
      orx = 0.42 - 0.5 * amp * knock;
      ory = side * 0.4 * amp * knock;
      orz = -side * 0.75 * amp * knock;
    } else if (e.state === 'windup' && atk) {
      const t = Math.min(1, e.stateT);
      const ease = 1 - Math.pow(1 - t, 2);

      if (isOffhandAtk) {
        // Main katana holds steady flank guard while off-hand wakizashi chambers
        sx = -0.46;
        sy = 1.38 + hover;
        sz = 0.04;
        rx = 0.26;
        ry = 0.22;
        rz = -0.34;

        ox = dirX * 0.54 * ease;
        oy = 1.22 + dirY * 0.36 * ease;
        oz = -0.14 * ease;
        orx = 0.30 - dirY * 0.38 * ease;
        ory = dirX * 0.42 * ease;
        orz = bladeRz * ease;
      } else if (arch === 'yari') {
        if (atk.isThrust) {
          // Draw the long spear shaft straight back, silver tip dead-center
          sx = -0.06 * (1 - ease);
          sy = 1.24;
          sz = -0.82 * ease;
          rx = Math.PI * 0.5;
          ry = 0;
          rz = 0;
        } else {
          // Wide horizontal spear sweep chambered to the flank
          sx = dirX * 0.42 * ease;
          sy = 1.18;
          sz = -0.32 * ease;
          rx = Math.PI * 0.48;
          ry = dirX * 0.98 * ease;
          rz = 0;
        }
      } else if (arch === 'odachi') {
        // Heavy towering heave far behind the shoulder
        sx = dirX * 0.72 * ease;
        sy = 1.46 + dirY * 0.52 * ease;
        sz = -0.26 * ease;
        rx = 0.12 - dirY * 0.55 * ease;
        ry = dirX * 0.48 * ease;
        rz = bladeRz * ease;
      } else if (atk.isThrust) {
        // Drawn straight back, tip aimed directly at player
        sx = 0.0;
        sy = 1.34;
        sz = -0.34 * ease;
        rx = Math.PI * 0.5;
        ry = 0;
        rz = 0;
      } else {
        // Pull cleanly to the exact origin side of the cut line
        sx = dirX * 0.58 * ease;
        sy = 1.32 + dirY * 0.44 * ease;
        sz = -0.18 * ease;
        rx = 0.25 - dirY * 0.45 * ease;
        ry = dirX * 0.45 * ease;
        rz = bladeRz * ease;
      }
    } else if (e.state === 'strike' && atk) {
      const t = Math.min(1, e.stateT);
      const ease = 1 - Math.pow(1 - t, 3);
      const sweep = 1 - ease * 2; // +1 -> -1

      if (isOffhandAtk) {
        sx = -0.44;
        sy = 1.36;
        sz = 0.06;
        rx = 0.30;
        ry = 0.20;
        rz = -0.32;

        ox = dirX * 0.60 * sweep;
        oy = 1.24 + dirY * 0.40 * sweep;
        oz = 0.18 + Math.sin(t * Math.PI) * 0.46;
        orx = 0.96 + Math.sin(t * Math.PI) * 0.38;
        ory = dirX * 0.48 * sweep;
        orz = bladeRz + (1 - sweep) * 0.32;
      } else if (arch === 'yari') {
        if (atk.isThrust) {
          const poke = Math.sin(t * Math.PI);
          sx = 0;
          sy = 1.24;
          sz = -0.68 + poke * 1.42;
          rx = Math.PI * 0.5;
          ry = 0;
          rz = 0;
        } else {
          sx = dirX * 0.44 * sweep;
          sy = 1.18;
          sz = -0.18 + Math.sin(t * Math.PI) * 0.42;
          rx = Math.PI * 0.48;
          ry = dirX * 1.05 * sweep;
          rz = 0;
        }
      } else if (arch === 'odachi') {
        sx = dirX * 0.74 * sweep;
        sy = 1.36 + dirY * 0.54 * sweep;
        sz = 0.16 + Math.sin(t * Math.PI) * 0.56;
        rx = 1.02 + Math.sin(t * Math.PI) * 0.46;
        ry = dirX * 0.55 * sweep;
        rz = bladeRz + (1 - sweep) * 0.38;
      } else if (atk.isThrust) {
        const poke = Math.sin(t * Math.PI);
        sx = 0;
        sy = 1.34;
        sz = -0.25 + poke * 1.05;
        rx = Math.PI * 0.5;
        ry = 0;
        rz = 0;
      } else {
        // Whip across the 3D cut plane from origin to end
        sx = dirX * 0.62 * sweep;
        sy = 1.32 + dirY * 0.46 * sweep;
        sz = 0.14 + Math.sin(t * Math.PI) * 0.48;
        rx = 0.95 + Math.sin(t * Math.PI) * 0.42;
        ry = dirX * 0.5 * sweep;
        rz = bladeRz + (1 - sweep) * 0.35;
      }
    } else if (e.state === 'deflect') {
      // Physically snap the floating weapon across the player's cut line to intercept steel!
      const t = Math.min(1, e.stateT);
      const kick = Math.sin(t * Math.PI);
      sx = 0.0;
      sy = 1.32 + kick * 0.06;
      sz = 0.42 - kick * 0.14;
      rx = arch === 'yari' ? 0.68 : 0.22;
      ry = 0.0;
      rz = (Math.PI * 0.5 - e.deflectAngle) - kick * 0.18;
      glintOpacity = 0;
    } else if (e.state === 'recover') {
      if (arch === 'yari') {
        sx = -0.26;
        sy = 0.94;
        sz = 0.14;
        rx = 1.62;
        ry = 0.24;
        rz = -0.28;
      } else if (arch === 'odachi') {
        sx = -0.34;
        sy = 0.86;
        sz = 0.24;
        rx = 1.28;
        ry = 0.26;
        rz = -0.52;
      } else if (arch === 'iaido') {
        // Brief zanshin follow-through held wide after the flash draw
        sx = -0.46;
        sy = 1.10;
        sz = 0.28;
        rx = 1.02;
        ry = 0.38;
        rz = -0.64;
      } else {
        sx = -0.28;
        sy = 1.05;
        sz = 0.22;
        rx = 0.92;
        ry = 0.2;
        rz = -0.45;
      }
    } else {
      // Classic kenjutsu & archetype guard stances expressed purely through the floating weapon(s)
      if (e.stance === 'yari') {
        sx = -0.28;
        sy = 1.08 + hover;
        sz = -0.14;
        rx = 1.26;
        ry = -0.14;
        rz = 0.06;
      } else if (e.stance === 'niten') {
        sx = -0.36;
        sy = 1.44 + hover;
        sz = 0.08;
        rx = 0.34;
        ry = 0.16;
        rz = -0.28;
      } else if (e.stance === 'iaido') {
        // Low-tucked hip posture — eerie stillness
        sx = 0.36;
        sy = 0.86 + hover * 0.35;
        sz = 0.02;
        rx = 1.12;
        ry = -0.32;
        rz = 1.32;
      } else if (e.stance === 'jodan') {
        sx = 0.0;
        sy = (arch === 'odachi' ? 1.80 : 1.72) + hover;
        sz = -0.04;
        rx = arch === 'odachi' ? -0.38 : -0.32;
        ry = 0;
        rz = 0.08;
      } else if (e.stance === 'hasso') {
        sx = -0.42;
        sy = 1.48 + hover;
        sz = 0.02;
        rx = 0.14;
        ry = 0.22;
        rz = -0.35;
      } else if (e.stance === 'waki') {
        sx = 0.44;
        sy = 1.06 + hover;
        sz = -0.1;
        rx = 0.85;
        ry = -0.3;
        rz = 0.72;
      } else {
        // Chudan (center point aimed at your throat)
        sx = 0.04;
        sy = 1.24 + hover;
        sz = 0.18;
        rx = 0.68;
        ry = -0.06;
        rz = -0.08;
      }
    }

    const rate = Math.min(1, dt * (e.state === 'strike' || e.state === 'deflect' ? 32 : 14));
    const sp = rig.swordPivot;
    sp.position.x += (sx - sp.position.x) * rate;
    sp.position.y += (sy - sp.position.y) * rate;
    sp.position.z += ((sz + 0.24) - sp.position.z) * rate;
    sp.rotation.x += (rx - sp.rotation.x) * rate;
    sp.rotation.y += (ry - sp.rotation.y) * rate;
    sp.rotation.z += (rz - sp.rotation.z) * rate;

    if (rig.offhandPivot) {
      const op = rig.offhandPivot;
      op.position.x += (ox - op.position.x) * rate;
      op.position.y += (oy - op.position.y) * rate;
      op.position.z += ((oz + 0.24) - op.position.z) * rate;
      op.rotation.x += (orx - op.rotation.x) * rate;
      op.rotation.y += (ory - op.rotation.y) * rate;
      op.rotation.z += (orz - op.rotation.z) * rate;
    }

    // Solve human-like 2-bone arm IK & torso twist/lean so smoky arms actually grip and slash the weapon!
    if (rig.smoke && rig.pose) {
      sp.updateMatrix();
      rig.katana.group.updateMatrix();
      const sScale = rig.smoke.points.scale;
      const invSx = 1 / (sScale.x || 1);
      const invSy = 1 / (sScale.y || 1);
      const invSz = 1 / (sScale.z || 1);

      // Transform exact weapon hilt grip points into smoke-body local space
      rig.pose.rightHand.copy(rig.rightGripLocal)
        .applyMatrix4(rig.katana.group.matrix)
        .applyMatrix4(sp.matrix);
      rig.pose.rightHand.set(
        rig.pose.rightHand.x * invSx,
        rig.pose.rightHand.y * invSy,
        rig.pose.rightHand.z * invSz
      );

      if (rig.offhandPivot && rig.offhandWeapon) {
        rig.offhandPivot.updateMatrix();
        rig.offhandWeapon.group.updateMatrix();
        rig.pose.leftHand.copy(rig.leftGripLocal)
          .applyMatrix4(rig.offhandWeapon.group.matrix)
          .applyMatrix4(rig.offhandPivot.matrix);
      } else {
        rig.pose.leftHand.copy(rig.leftGripLocal)
          .applyMatrix4(rig.katana.group.matrix)
          .applyMatrix4(sp.matrix);
      }
      rig.pose.leftHand.set(
        rig.pose.leftHand.x * invSx,
        rig.pose.leftHand.y * invSy,
        rig.pose.leftHand.z * invSz
      );

      // Natural human torso twist & forward lunge lean driven by hands & combat state
      const midX = (rig.pose.rightHand.x + rig.pose.leftHand.x) * 0.5;
      const midZ = (rig.pose.rightHand.z + rig.pose.leftHand.z) * 0.5;
      let targetYaw = Math.max(-0.54, Math.min(0.54, midX * 0.85));
      let targetLean = Math.max(-0.14, Math.min(0.24, (midZ - 0.30) * 0.42));
      if (e.state === 'strike') {
        targetLean += 0.10;
      } else if (e.state === 'parried' || e.state === 'stagger') {
        targetLean = -0.14;
        targetYaw += (e.parryDir || -1) * 0.22;
      }
      const poseRate = Math.min(1, dt * 14);
      rig.pose.torsoYaw += (targetYaw - rig.pose.torsoYaw) * poseRate;
      rig.pose.torsoLean += (targetLean - rig.pose.torsoLean) * poseRate;

      const cTY = Math.cos(rig.pose.torsoYaw);
      const sTY = Math.sin(rig.pose.torsoYaw);
      const shY = 1.38 + hover * 0.5 - Math.abs(rig.pose.torsoLean) * 0.12;
      const shLeanZ = rig.pose.torsoLean * 0.72;
      // Right shoulder (-X) and Left shoulder (+X) rotated with torso twist
      rig.pose.rightShoulder.set(-0.24 * cTY - 0.02 * sTY, shY, 0.24 * sTY - 0.02 * cTY + shLeanZ);
      rig.pose.leftShoulder.set(0.24 * cTY - 0.02 * sTY, shY, -0.24 * sTY - 0.02 * cTY + shLeanZ);

      solveArmIK(rig.pose.rightShoulder, rig.pose.rightHand, 0.32, 0.31, -1, rig.pose.rightElbow);
      solveArmIK(rig.pose.leftShoulder, rig.pose.leftHand, 0.32, 0.31, 1, rig.pose.leftElbow);

      updateSmokeBody(rig.smoke, dt, this.time + phaseOff, rig.pose);
      // Cache exact humanoid smoke positions by enemyId so replay bisections NEVER fall back to a cylinder
      if (e.id != null) {
        if (!this._enemySmokeCache) this._enemySmokeCache = new Map();
        const src = rig.smoke.geo.attributes.position.array;
        let entry = this._enemySmokeCache.get(e.id);
        if (!entry || entry.positions.length !== src.length) {
          entry = {
            positions: new Float32Array(src.length),
            scale: { x: rig.smoke.points.scale.x, y: rig.smoke.points.scale.y, z: rig.smoke.points.scale.z },
            tint: rig.smoke.tint ? [...rig.smoke.tint] : [0.15, 0.17, 0.26]
          };
          this._enemySmokeCache.set(e.id, entry);
          if (this._enemySmokeCache.size > 16) {
            const oldestKey = this._enemySmokeCache.keys().next().value;
            this._enemySmokeCache.delete(oldestKey);
          }
        }
        entry.positions.set(src);
      }
    }

    // Gently track head smoke sway & sharpen the Oni visage (awakened war-demon glare in Shura mode!)
    if (rig.oniMask) {
      const m = rig.oniMask.mesh;
      const mat = rig.oniMask.mat;
      const lean = rig.pose ? rig.pose.torsoLean : 0;
      const tYaw = rig.pose ? rig.pose.torsoYaw : 0;
      const baseY = rig.isBoss ? 1.68 : 1.56;
      const baseZ = rig.armored ? (rig.isBoss ? 0.205 : 0.185) : (rig.isBoss ? 0.18 : 0.16);
      m.position.x = Math.sin(this.time * 1.2 + phaseOff) * (rig.armored ? 0.018 : 0.032);
      m.position.y = baseY + hover * 0.65 - Math.abs(lean) * 0.10;
      m.position.z = baseZ + lean * 0.62;
      m.rotation.y = tYaw * 0.45;
      mat.uniforms.uTime.value = this.time + phaseOff;
      const attacking = e.state === 'windup' || e.state === 'strike';
      const baseOp = rig.armored
        ? (rig.isBoss ? (attacking ? 0.86 : 0.64) : (attacking ? 0.78 : 0.56))
        : (rig.isBoss ? (attacking ? 0.29 : 0.21) : (attacking ? 0.25 : 0.18));
      const breath = (rig.armored ? 0.82 : 0.72) + (rig.armored ? 0.18 : 0.28) * Math.sin(this.time * (rig.armored ? 2.1 : 1.35) + phaseOff);
      const targetOp = baseOp * breath;
      mat.uniforms.uOpacity.value += (targetOp - mat.uniforms.uOpacity.value) * Math.min(1, dt * 7);
    }

    // Animate floating luminous ō-yoroi armor (6 left/right breakable assemblies)
    if (rig.yoroi && e.armor) {
      const lean = rig.pose ? rig.pose.torsoLean : 0;
      const tYaw = rig.pose ? rig.pose.torsoYaw : 0;
      rig.yoroi.root.rotation.y = tYaw * 0.52;
      rig.yoroi.root.position.z = lean * 0.55;

      const crackedPlates = [];
      for (const id of Object.keys(rig.yoroi.plates)) {
        const pl = rig.yoroi.plates[id];
        const st = e.armor[id];
        const hp = st ? st.hp : 0;
        const maxHp = st ? (st.maxHp || 2) : 2;
        const intact = hp > 0;
        pl.group.visible = intact;
        if (!intact) {
          pl.lastHp = 0;
          continue;
        }
        // Trigger brief glow pulse if plate just took damage or reformed
        if (pl.lastHp !== -1 && hp !== pl.lastHp) {
          pl.hitFlash = hp < pl.lastHp ? 1.0 : 0.7;
        }
        pl.lastHp = hp;

        const targetDmg = maxHp > 1 ? Math.max(0, Math.min(1, (maxHp - hp) / (maxHp - 1))) : 0;
        pl.curDamage += (targetDmg - pl.curDamage) * Math.min(1, dt * 12);
        pl.hitFlash = Math.max(0, pl.hitFlash - dt * 4.2);

        // Smooth ethereal levitation bob (rock-steady with zero wobble even when cracked!)
        const bob = Math.sin(this.time * 2.8 + phaseOff + pl.phase) * 0.018;
        const driftX = Math.cos(this.time * 1.9 + phaseOff + pl.phase) * 0.008;
        pl.group.position.set(pl.baseX + driftX, pl.baseY + bob, pl.baseZ);
        pl.group.rotation.z = 0;

        pl.mat.uniforms.uTime.value = this.time + phaseOff;
        pl.mat.uniforms.uDamage.value = pl.curDamage;
        pl.mat.uniforms.uHitFlash.value = pl.hitFlash;

        if (hp < maxHp) {
          crackedPlates.push({ pl, dmg: Math.max(0.45, pl.curDamage) });
        }
      }

      // Organic world-space leaking spirit-vapor & stray sparks that trail real fighter movement & night wind!
      const y = rig.yoroi;
      if (crackedPlates.length > 0 && dt > 0) {
        const moveSpeed = Math.hypot(e.vx || 0, e.vz || 0);
        // Erratic breathing/gusting modulation so standing still exhales soft irregular tendrils,
        // while lunging, strafing, or staggering shakes loose a trailing ribbon of luminous vapor!
        const gust = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(this.time * 3.7 + phaseOff * 2.1 + Math.sin(this.time * 1.3) * 1.4), 2.0);
        const motionBoost = 1.0 + Math.min(2.6, moveSpeed * 0.75) + (e.state === 'strike' || e.state === 'stagger' ? 1.1 : 0);
        const wispRate = (7.5 + crackedPlates.length * 4.2) * gust * motionBoost;
        y.mistAcc += dt * wispRate;
        if (y.mistAcc >= 1) {
          rig.root.updateMatrixWorld(true);
          let emitted = 0;
          while (y.mistAcc >= 1 && emitted < 4) {
            y.mistAcc -= 1;
            emitted++;
            const pick = crackedPlates[Math.floor(Math.random() * crackedPlates.length)];
            pick.pl.anchor.getWorldPosition(this._tmpTrans);
            this.sparks.emitSpiritWisp(this._tmpTrans, e.vx || 0, e.vz || 0, y.isBoss, pick.dmg);
          }
          if (y.mistAcc > 2) y.mistAcc = 0;
        }

        // Sporadic stray hot sparks spitting out of cracked armor fissures (also trail movement!)
        y.sparkAcc += dt * (4.5 + crackedPlates.length * 3.5) * (0.5 + 0.5 * gust) * Math.min(2.0, motionBoost);
        if (y.sparkAcc >= 1) {
          y.sparkAcc = 0;
          const pick = crackedPlates[Math.floor(Math.random() * crackedPlates.length)];
          rig.root.updateMatrixWorld(true);
          pick.pl.anchor.getWorldPosition(this._tmpTrans);
          this.sparks.emitCrackEmber(this._tmpTrans, y.isBoss, e.vx || 0, e.vz || 0);
        }
      }
    }

    rig.katana.glint.material.opacity = glintOpacity;
    if (rig.offhandWeapon) {
      rig.offhandWeapon.glint.material.opacity = 0;
    }
  }

  spawnArmorHit(enemyId, zoneId, kind = 'crack', isBoss = false, fallbackOrigin = null) {
    const entry = this.enemyRigMap.get(enemyId ?? 0);
    const pl = entry?.rig?.yoroi?.plates?.[zoneId];
    let origin;
    if (pl) {
      entry.rig.root.updateMatrixWorld(true);
      origin = new THREE.Vector3();
      pl.anchor.getWorldPosition(origin);
      pl.hitFlash = 1.0;
    } else if (fallbackOrigin) {
      origin = fallbackOrigin.clone ? fallbackOrigin.clone() : new THREE.Vector3(fallbackOrigin.x || 0, fallbackOrigin.y || 1.25, fallbackOrigin.z || 0);
    } else if (entry?.rig?.root) {
      origin = entry.rig.root.position.clone().add(new THREE.Vector3(0, 1.25, 0));
    } else {
      return;
    }

    const isShatter = kind === 'shatter';
    // Massive fiery molten swordfight spark shower (3x–5x denser & wider than normal blade parries!)
    this.sparks.burst(origin, isShatter ? 265 : 155, isShatter ? 'armor_shatter' : 'armor_crack');
    // Release a world-space puff of curling spirit-vapor that drifts away in the courtyard breeze
    const wispBurst = isShatter ? 14 : 6;
    for (let w = 0; w < wispBurst; w++) {
      this.sparks.emitSpiritWisp(origin, (Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 2.2, isBoss, isShatter ? 1.0 : 0.75);
    }

    // Spawn tumbling luminous obsidian & spirit-light shards exploding outward from the struck plate!
    const count = isShatter ? 26 : 9;
    const group = new THREE.Group();
    const glowHex = isBoss ? 0xffd268 : 0x7ceeff;
    const bodyHex = isBoss ? 0x3b1218 : 0x101c34;
    const matBody = new THREE.MeshBasicMaterial({
      color: bodyHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide
    });
    const matGlow = new THREE.MeshBasicMaterial({
      color: glowHex,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });

    const shards = [];
    for (let i = 0; i < count; i++) {
      const sz = isShatter ? (0.032 + Math.random() * 0.062) : (0.018 + Math.random() * 0.030);
      const geo = new THREE.BufferGeometry();
      // Jagged angular plate fragment (irregular triangle/quad shard)
      const verts = new Float32Array([
        -sz * 0.65, -sz * 0.45, 0,
        sz * (0.55 + Math.random() * 0.4), -sz * 0.2, 0,
        sz * (Math.random() - 0.5) * 0.6, sz * (0.65 + Math.random() * 0.4), 0
      ]);
      geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
      const useGlow = (i % 2 === 0) || !isShatter;
      const mesh = new THREE.Mesh(geo, useGlow ? matGlow : matBody);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 0.14,
        origin.y + (Math.random() - 0.5) * 0.14,
        origin.z + (Math.random() - 0.5) * 0.12
      );
      mesh.rotation.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
      group.add(mesh);

      const ang = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.25) * 1.3;
      const spd = (isShatter ? 2.1 : 1.5) + Math.random() * (isShatter ? 3.8 : 2.2);
      shards.push({
        mesh,
        vx: Math.cos(ang) * Math.cos(elev) * spd,
        vy: Math.sin(elev) * spd + (isShatter ? 1.6 : 1.0),
        vz: Math.sin(ang) * Math.cos(elev) * spd,
        rx: (Math.random() - 0.5) * 16,
        ry: (Math.random() - 0.5) * 16,
        rz: (Math.random() - 0.5) * 16
      });
    }

    this.scene.add(group);
    this.armorShards.push({
      group,
      matBody,
      matGlow,
      shards,
      age: 0,
      maxAge: isShatter ? 0.92 : 0.52
    });
  }

  _updateArmorShards(dt) {
    if (!this.armorShards || this.armorShards.length === 0) return;
    for (let i = this.armorShards.length - 1; i >= 0; i--) {
      const b = this.armorShards[i];
      b.age += dt;
      if (b.age >= b.maxAge) {
        this.scene.remove(b.group);
        disposeObject3D(b.group);
        this.armorShards.splice(i, 1);
        continue;
      }
      const t = b.age / b.maxAge;
      const fade = Math.pow(1 - t, 1.35);
      b.matBody.opacity = fade * 0.90;
      b.matGlow.opacity = fade * 0.96;

      for (const s of b.shards) {
        s.vy -= 7.8 * dt;
        s.vx *= Math.pow(0.42, dt);
        s.vz *= Math.pow(0.42, dt);
        s.mesh.position.x += s.vx * dt;
        s.mesh.position.y += s.vy * dt;
        s.mesh.position.z += s.vz * dt;
        if (s.mesh.position.y < 0.03) {
          s.mesh.position.y = 0.03;
          s.vy = Math.abs(s.vy) * 0.34;
          s.vx *= 0.65;
          s.vz *= 0.65;
        }
        s.mesh.rotation.x += s.rx * dt;
        s.mesh.rotation.y += s.ry * dt;
        s.mesh.rotation.z += s.rz * dt;
        const sc = 1 - t * 0.45;
        s.mesh.scale.setScalar(sc);
      }
    }
  }

  _updateFallenArmor(dt) {
    if (!this.fallenArmor || this.fallenArmor.length === 0) return;
    for (let i = this.fallenArmor.length - 1; i >= 0; i--) {
      const f = this.fallenArmor[i];
      f.age += dt;
      if (f.age >= f.maxAge) {
        this.scene.remove(f.group);
        disposeObject3D(f.group);
        this.fallenArmor.splice(i, 1);
        continue;
      }

      // Physical drop, gravel clatter bounce, then settle
      if (f.bounces < 2 || f.group.position.y > f.floorY + 0.005 || Math.abs(f.vy) > 0.05) {
        f.vy -= 10.4 * dt;
        const airDrag = Math.pow(0.45, dt);
        f.vx *= airDrag;
        f.vz *= airDrag;
        f.group.position.x += f.vx * dt;
        f.group.position.y += f.vy * dt;
        f.group.position.z += f.vz * dt;
        f.group.rotation.x += f.rx * dt;
        f.group.rotation.y += f.ry * dt;
        f.group.rotation.z += f.rz * dt;

        if (f.group.position.y <= f.floorY) {
          f.group.position.y = f.floorY;
          f.bounces += 1;
          if (Math.abs(f.vy) > 0.55 && f.bounces <= 2) {
            f.vy = Math.abs(f.vy) * 0.24;
            f.vx *= 0.52;
            f.vz *= 0.52;
            f.rx *= 0.38;
            f.ry *= 0.38;
            f.rz *= 0.38;
          } else {
            f.vy = 0;
            f.vx *= 0.25;
            f.vz *= 0.25;
            f.rx = 0;
            f.ry = 0;
            f.rz = 0;
          }
        }
      }

      // Hold solid through the drop & clatter (~0.85s), then smoothly vanish into night air
      const fadeStart = f.maxAge * 0.50;
      const fade = f.age <= fadeStart
        ? 1.0
        : Math.max(0, 1 - (f.age - fadeStart) / Math.max(0.1, f.maxAge - fadeStart));
      if (f.mat?.uniforms) {
        f.mat.uniforms.uTime.value = this.time;
        f.mat.uniforms.uFade.value = fade * fade;
      }
    }
  }

  getClashPoint(state) {
    // Midpoint in front of camera between player and rival
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    return this.camera.position.clone().addScaledVector(dir, Math.min(1.25, state.distance * 0.52)).add(new THREE.Vector3(0, -0.12, 0));
  }

  // --- Out-of-Body Cinematic Highlight Replay Mode ---
  setReplayMode(enabled, clip = null) {
    this.replayActive = Boolean(enabled);
    if (enabled) {
      this._savedFogDensity = this.scene.fog.density;
      this.playerWeaponAnchor.visible = false;
      if (this.playerOffhandAnchor) this.playerOffhandAnchor.visible = false;
      if (this.playerMaaiRing) this.playerMaaiRing.visible = false;
      if (this.enemyMaaiRing) this.enemyMaaiRing.visible = false;
      if (this.yariDeadRing) this.yariDeadRing.visible = false;
      if (this.playerRibbon) this.playerRibbon.clear();
      if (this.playerOffhandRibbon) this.playerOffhandRibbon.clear();
      this._replayCamFocus = null;
      this._replayCamPos = null;
      if (clip) this.resetReplayStage(clip);
    } else {
      if (this.replayGhostRig) {
        this.replayGhostRig.root.visible = false;
      }
      if (this.replayRibbon) this.replayRibbon.clear();
      this.playerWeaponAnchor.visible = true;
      if (this.playerOffhandAnchor) {
        this.playerOffhandAnchor.visible = this.playerBladeId === 'niten';
      }
      this.camera.fov = this.baseFov;
      this.camera.updateProjectionMatrix();
      this.scene.fog.density = this._savedFogDensity ?? 0.048;
      this.cameraInitialized = false;
    }
  }

  resetReplayStage(clip) {
    this._clearEnemyRigs();
    // Clear previous sliced remains & fallen armor
    for (const s of this.slicedRemains) {
      this.scene.remove(s.root);
      disposeObject3D(s.root);
    }
    this.slicedRemains = [];
    for (const fa of this.fallenArmor) {
      this.scene.remove(fa.group);
      disposeObject3D(fa.group);
    }
    this.fallenArmor = [];

    // Reset fallen blades so they plant chronologically during the highlight
    if (this.fallenGroup) {
      while (this.fallenGroup.children.length > 0) {
        const ch = this.fallenGroup.children[0];
        this.fallenGroup.remove(ch);
        disposeObject3D(ch);
      }
    }
    this.fallenCount = 0;

    // Reset gravel blood and pre-paint any blood spilled before the highlight started
    this.clearBlood();
    if (clip && Array.isArray(clip.initialBlood)) {
      const pre = clip.initialBlood.slice(-45);
      for (const b of pre) {
        this.addBloodSplatter(b.x, b.z, b.dirX || 0, b.dirZ || 1, b.intensity || 0.9);
      }
    }

    if (this.replayRibbon) this.replayRibbon.clear();
    if (this.replayGhostRig) {
      this.replayGhostRig.deathFall = 0;
      this.replayGhostRig.poseInitialized = false;
    }
  }

  _ensureReplayGhostRig(bladeId = 'katana') {
    if (this.replayGhostRig && this.replayGhostRig.bladeId === bladeId) {
      this.replayGhostRig.root.visible = true;
      return this.replayGhostRig;
    }
    if (this.replayGhostRig) {
      this.scene.remove(this.replayGhostRig.root);
      disposeObject3D(this.replayGhostRig.root);
      this.replayGhostRig = null;
    }
    this.replayGhostRig = buildGhostPlayerRig(bladeId);
    this.scene.add(this.replayGhostRig.root);
    if (!this.replayRibbon) {
      this.replayRibbon = new SlashRibbon(this.scene, 0xeaf4ff, 26);
    }
    return this.replayGhostRig;
  }

  _updateGhostPlayerRig(dt, state, realDt = dt) {
    const p = state.player;
    const bladeId = p.build?.blade || 'katana';
    const rig = this._ensureReplayGhostRig(bladeId);

    rig.root.position.set(p.x, 0, p.z);
    rig.root.rotation.y = p.yaw || 0;

    // Color shift: pale moonlit spirit-blue normally, burnished kintsugi gold in Flow State, crimson with Muramasa
    const isFlow = Boolean(p.flowActive);
    const isMuramasa = bladeId === 'muramasa';
    const coreHex = isFlow ? 0xa07524 : (isMuramasa ? 0x7c2a38 : 0x6c96be);
    const rimHex = isFlow ? 0xffe896 : (isMuramasa ? 0xffb0bc : 0xe4f3ff);
    const evap = p.hp <= 0 ? Math.min(1, rig.deathFall * 1.1) : 0;

    for (const gh of [rig.ghostHands, rig.offhandGhostHand]) {
      if (!gh) continue;
      for (const m of [gh.mat, gh.sleeveMat]) {
        if (!m) continue;
        m.uniforms.uTime.value = this.time;
        m.uniforms.uColorCore.value.setHex(coreHex);
        m.uniforms.uColorRim.value.setHex(rimHex);
        m.uniforms.uEvaporate.value = evap;
        m.uniforms.uOpacity.value = 0.84;
      }
      const wPos = gh.wispGeo.attributes.position.array;
      for (let i = 0; i < gh.wispData.length; i++) {
        const w = gh.wispData[i];
        w.rise += dt * w.speed * 0.75;
        if (w.rise > 1) w.rise -= 1;
        const a = w.ang + this.time * (1.2 + w.speed * 0.6) + w.phase;
        const r = w.rad * (0.75 + w.rise * 0.6);
        const idx = i * 3;
        wPos[idx] = Math.cos(a) * r;
        wPos[idx + 1] = w.baseY + w.rise * 0.14;
        wPos[idx + 2] = Math.sin(a) * r;
      }
      gh.wispGeo.attributes.position.needsUpdate = true;
      gh.wispMat.color.setHex(isFlow ? 0xffe28a : (isMuramasa ? 0xf2a6b6 : 0xcce6ff));
    }
    rig.wispMat.color.setHex(isFlow ? 0xffe28a : (isMuramasa ? 0xf2a6b6 : 0xcce6ff));

    const cosY = Math.cos(p.yaw || 0);
    const sinY = Math.sin(p.yaw || 0);
    const fwdSpd = (p.vx || 0) * sinY + (p.vz || 0) * cosY;
    const latSpd = (p.vx || 0) * cosY - (p.vz || 0) * sinY;
    const moveSpd = Math.hypot(p.vx || 0, p.vz || 0);

    // Real stride-driven walking bob & subtle hip sway so the floating grip feels carried by a stalking swordsman
    if (rig.walkPhase === undefined) rig.walkPhase = 0;
    const isMoving = p.hp > 0 && moveSpd > 0.22 && !(p.dashTimer > 0);
    if (isMoving) {
      rig.walkPhase += Math.min(moveSpd, 4.2) * dt * 2.7;
    }
    const targetWalkAmp = isMoving ? Math.min(1, moveSpd / 2.4) : 0;
    rig.walkAmp = (rig.walkAmp || 0) + (targetWalkAmp - (rig.walkAmp || 0)) * Math.min(1, dt * 10);
    const walkWeight = (p.action === 'slash' || p.action === 'thrust') ? 0.18 : 1.0;
    const wAmp = rig.walkAmp * walkWeight;
    // Double-bounce vertical footstep lift (2 steps per full left-right hip cycle) + gentle lateral stride sway
    const stepBobY = (Math.abs(Math.sin(rig.walkPhase)) - 0.5) * 0.088 * wAmp;
    const stepSwayX = Math.sin(rig.walkPhase) * 0.036 * wAmp;
    const stepPitch = Math.cos(rig.walkPhase * 2) * 0.042 * wAmp;
    const stepRoll = Math.sin(rig.walkPhase) * 0.055 * wAmp;

    // Exact 1:1 3rd-person mirror of _updatePlayerKatana (+Z forward, -X viewer-right, +Y up)
    // using setFromUnitVectors((0,1,0), bladeDir) + real step-in reach so the blade physically passes through the enemy!
    const tipX = p.tip ? p.tip.x : 0.08;
    const tipY = p.tip ? p.tip.y : 0.16;
    const sp = rig.swordPivot;
    let isSlashing = false;
    let followRate = 22;

    // Measure distance to closest active rival and LATCH it across the entire slash so the blade
    // keeps driving cleanly through the kill point even after the enemy dies mid-cleave!
    let liveDist = null;
    const aliveList = state.enemies || [];
    if (aliveList.length > 0) {
      let bestD = Infinity;
      for (const en of aliveList) {
        const d = Math.hypot(en.x - p.x, en.z - p.z);
        if (d < bestD) bestD = d;
      }
      if (bestD < 3.8) liveDist = bestD;
    }
    const inAttack = p.action === 'slash' || p.action === 'thrust';
    if (!inAttack) {
      rig.slashTargetDist = liveDist ?? rig.slashTargetDist ?? 2.15;
    } else if (liveDist !== null && (!rig.wasInAttack || (p.actionT || 0) < 0.30)) {
      rig.slashTargetDist = liveDist;
    }
    rig.wasInAttack = inAttack;
    const distToTarget = rig.slashTargetDist ?? liveDist ?? 2.15;
    const peakReach = Math.min(2.15, Math.max(0.80, distToTarget - 0.48));
    const bladeDir = this._tmpReplayDir || (this._tmpReplayDir = new THREE.Vector3(0, 0, 1));
    const upAxis = this._tmpReplayUp || (this._tmpReplayUp = new THREE.Vector3(0, 1, 0));

    if (p.hp <= 0) {
      rig.deathFall = Math.min(1, rig.deathFall + dt * 1.5);
      rig.targetPos.set(-0.18 - rig.deathFall * 0.25, 1.15 * (1 - rig.deathFall) + 0.08, 0.34);
      bladeDir.set(-0.25 - rig.deathFall * 0.55, Math.max(-0.92, 0.45 - rig.deathFall * 1.2), 0.45).normalize();
      followRate = 10;
    } else if (p.action === 'slash') {
      const cf = p.chamberFrac || 0.22;
      const dx = Math.cos(p.slashAngle || 0);
      const dy = -Math.sin(p.slashAngle || 0); // 3D +Y is up
      const cleave = p.actionT >= cf;

      let s;
      let reachWeight = 0;
      if (!cleave) {
        // Hold & deepen the coiled windup cleanly from the 0.22s anticipation draw (-0.92 -> -1.06)
        const u = Math.min(1, (p.actionT || 0) / Math.max(0.04, cf));
        s = -0.92 - Math.sin(u * Math.PI * 0.5) * 0.14;
      } else {
        // Wide, flowing 165° samurai cleave sweeping all the way through the rival's torso!
        const u = Math.min(1, (p.actionT - cf) / Math.max(0.04, 1 - cf));
        const ease = 1 - Math.pow(1 - u, 2.2);
        s = -1.06 + ease * 2.12; // -1.06 -> +1.06
        isSlashing = u >= 0.05 && u < 0.90;
        reachWeight = Math.sin(Math.min(1, u) * Math.PI);
      }

      const swingAngle = s * 1.44; // -82° -> +82° (full 165° sweeping arc!)
      const sinA = Math.sin(swingAngle);
      const cosA = Math.cos(swingAngle);

      const stepIn = reachWeight * Math.max(0.32, peakReach - 0.44);
      rig.targetPos.set(
        -dx * s * 0.54,
        1.26 + dy * s * 0.48,
        0.44 + stepIn - (cleave ? 0 : 0.10)
      );
      bladeDir.set(-dx * sinA, dy * sinA, Math.max(-0.22, cosA)).normalize();
      followRate = cleave ? 52 : 34;
    } else if (p.action === 'thrust') {
      const t = Math.min(1, p.actionT || 0);
      const poke = t < 0.08
        ? -(t / 0.08) * 0.08
        : Math.sin(Math.pow((t - 0.08) / 0.92, 0.58) * Math.PI);
      isSlashing = t >= 0.08 && t <= 0.70;
      const thrustReach = Math.min(2.15, Math.max(0.88, distToTarget - 0.52));
      rig.targetPos.set(-0.04, 1.22 + poke * 0.06, 0.40 + poke * Math.max(0.45, thrustReach - 0.40));
      bladeDir.set(0.03, 0.14, 0.99).normalize();
      followRate = 44;
    } else if (p.action === 'parryRecoil') {
      const bounce = Math.sin(Math.min(1, p.actionT || 0) * Math.PI);
      rig.targetPos.set(-0.08, 1.18 + bounce * 0.12, 0.42 - bounce * 0.08);
      bladeDir.set(-tipX * 0.45, 0.52 + bounce * 0.22, 0.78).normalize();
      followRate = 28;
    } else if (p.guardActive) {
      const ga = p.guardBladeAngle || 0;
      if (Math.abs(ga) > 1.0) {
        rig.targetPos.set(0.32, 1.48, 0.54);
        bladeDir.set(-0.95, 0.08, 0.28).normalize();
      } else {
        rig.targetPos.set(-tipX * 0.34, 1.14 + tipY * 0.14, 0.52);
        bladeDir.set(Math.sin(ga) * 0.55, 0.92, 0.32).normalize();
      }
      followRate = 24;
    } else if (p.anticipation) {
      // Flowing pre-slash anticipation windup (0.22s look-ahead): visibly draws & raises the katana
      // along the start of the upcoming cut, chaining directly out of any previous follow-through!
      const ant = p.anticipation;
      const ease = ant.progress * ant.progress * (3 - 2 * ant.progress);
      if (ant.type === 'thrust') {
        rig.targetPos.set(-0.06, 1.16, 0.42 - ease * 0.18);
        bladeDir.set(0.04, 0.24 - ease * 0.10, 0.96).normalize();
      } else {
        const dx = Math.cos(ant.angle || 0);
        const dy = -Math.sin(ant.angle || 0);
        const s = -0.25 - ease * 0.70; // draws smoothly back -> -0.95!
        const swingAngle = s * 1.44;
        const sinA = Math.sin(swingAngle);
        const cosA = Math.cos(swingAngle);
        rig.targetPos.set(-dx * s * 0.52, 1.26 + dy * s * 0.46, 0.44 - ease * 0.12);
        bladeDir.set(-dx * sinA, dy * sinA, Math.max(-0.15, cosA)).normalize();
      }
      followRate = 22;
    } else if (p.followThrough) {
      // Flowing zanshin follow-through (0.22s): blade settles naturally through the finish of the cut
      const ft = p.followThrough;
      const dx = Math.cos(ft.angle || 0);
      const dy = -Math.sin(ft.angle || 0);
      const settle = 1 - ft.progress;
      const s = 0.55 + settle * 0.55; // holds near +1.10 then eases smoothly toward neutral
      const swingAngle = s * 1.32;
      const sinA = Math.sin(swingAngle);
      const cosA = Math.cos(swingAngle);
      rig.targetPos.set(-dx * s * 0.48, 1.24 + dy * s * 0.42, 0.44 + settle * 0.14);
      bladeDir.set(-dx * sinA, dy * sinA, Math.max(0.12, cosA)).normalize();
      followRate = 16;
    } else {
      // Natural Chudan ready stance (exact mirror of 1st-person resting katana!)
      const sway = Math.sin(this.time * 2.2) * 0.016;
      rig.targetPos.set(tipX * 0.06 - 0.08, 1.12 + sway, 0.44);
      bladeDir.set(-tipX * 0.45 + 0.05, 0.55 + tipY * 0.38, 0.80).normalize();
      followRate = 12;
    }

    if (p.hp > 0) {
      rig.targetPos.x += stepSwayX;
      rig.targetPos.y += stepBobY;
      bladeDir.x += stepRoll;
      bladeDir.y += stepPitch;
      bladeDir.normalize();
    }

    rig.targetQuat.setFromUnitVectors(upAxis, bladeDir);
    if (!rig.poseInitialized) {
      rig.curPos.copy(rig.targetPos);
      rig.curQuat.copy(rig.targetQuat);
      rig.poseInitialized = true;
    } else {
      // Use real wall-clock dt during active slashes/thrusts so slow-mo NEVER causes the blade to lag behind the cut!
      const trackDt = (p.action === 'slash' || p.action === 'thrust') ? realDt : dt;
      const blend = 1 - Math.exp(-followRate * Math.max(0.004, trackDt));
      rig.curPos.lerp(rig.targetPos, blend);
      rig.curQuat.slerp(rig.targetQuat, blend);
    }

    sp.position.copy(rig.curPos);
    sp.quaternion.copy(rig.curQuat);
    rig.weapon.group.rotation.set(0, 0, 0);

    // Clear ribbon cleanly between separate slashes so consecutive cuts never form spiderweb triangles!
    if (isSlashing && (!rig.wasSlashing || (p.actionT || 0) < (rig.lastSlashT || 0) - 0.15)) {
      this.replayRibbon.clear();
    }
    rig.wasSlashing = isSlashing;
    rig.lastSlashT = isSlashing ? (p.actionT || 0) : 0;

    // Animate drifting pale spirit-mist wisps trailing behind the floating sword & dashes
    const pos = rig.wispGeo.attributes.position.array;
    for (let i = 0; i < rig.wispData.length; i++) {
      const w = rig.wispData[i];
      w.rise += dt * w.speed * 0.55;
      if (w.rise > 1) w.rise -= 1;
      const a = w.ang + this.time * (0.9 + w.speed * 0.4) + w.phase;
      const r = w.rad * (0.75 + w.rise * 0.55);
      const idx = i * 3;
      pos[idx] = sp.position.x * 0.4 + Math.cos(a) * r - latSpd * w.rise * 0.08;
      pos[idx + 1] = w.yBase + w.rise * 0.28;
      pos[idx + 2] = sp.position.z * 0.35 + Math.sin(a) * r - fwdSpd * w.rise * 0.10;
    }
    rig.wispGeo.attributes.position.needsUpdate = true;
    rig.wispMat.opacity = isFlow ? 0.36 : 0.22;

    // Sample distance-gated 3rd-person blade slash ribbon so slow-mo arcs stay crisp & full!
    rig.root.updateMatrixWorld(true);
    rig.weapon.baseAnchor.getWorldPosition(this._tmpPBase);
    rig.weapon.tipAnchor.getWorldPosition(this._tmpPTip);
    const rCol = isFlow ? 0xf5c85c : (isMuramasa ? 0xe8242c : (bladeId === 'bokken' ? 0xdcb474 : 0xeaf4ff));
    const decay = dt > 0.01 ? 1 : 0;
    this.replayRibbon.sample(this._tmpPBase, this._tmpPTip, isSlashing, rCol, 0.028, decay);
  }

  updateReplayVisuals(dt, state) {
    const scale = state.replayMeta?.timeScale ?? 1.0;
    const simDt = dt * scale;
    this.time += simDt;
    this._frameCount = (this._frameCount + 1) | 0;

    // Lantern flicker & gentle bamboo sway
    for (const l of this.lanternHalos) {
      const flick = Math.sin(this.time * 5.2 + l.phase) * 0.07 + Math.sin(this.time * 13.7 + l.phase) * 0.03;
      l.mat.opacity = 0.74 + flick;
      l.sprite.scale.set(2.55 + flick * 1.4, 2.55 + flick * 1.4, 1);
    }
    if (this.bambooMesh) {
      this.bambooMesh.rotation.z = Math.sin(this.time * 0.85) * 0.012;
    }

    // Update 3rd-person ghost player rig + all active dark-smoke Oni enemy rigs
    this._updateGhostPlayerRig(simDt, state, dt);
    this._syncActiveEnemyRigs(state);
    const activeEnemies = state.enemies || [];
    for (const en of activeEnemies) {
      if (!en || en.state === 'defeated') continue;
      const entry = this.enemyRigMap.get(en.id ?? 0);
      if (entry) this._updateEnemyRig(entry.rig, en, simDt, state);
    }
    this._syncLineVisuals(state);
    this._updateSlicedRemains(simDt);
    this._updateArmorShards(simDt);
    this._updateFallenArmor(simDt);

    // Update 3D sparks, arterial blood spray & enemy ribbons in slow-mo-synced time
    if (!this._tmpBufSize) this._tmpBufSize = new THREE.Vector2();
    const bufH = this.renderer.getDrawingBufferSize(this._tmpBufSize).y || window.innerHeight || 900;
    this.sparks.update(simDt, bufH);

    for (const en of activeEnemies) {
      if (!en || en.state === 'defeated') continue;
      const entry = this.enemyRigMap.get(en.id ?? 0);
      if (!entry) continue;
      const activeEnemyWeapon = (en.currentAttack?.offhand && entry.rig.offhandWeapon)
        ? entry.rig.offhandWeapon
        : entry.rig.katana;
      activeEnemyWeapon.baseAnchor.getWorldPosition(this._tmpEBase);
      activeEnemyWeapon.tipAnchor.getWorldPosition(this._tmpETip);
      const eSlashing = en.state === 'strike';
      const eRibbonColor = en.archetype === 'odachi' ? 0xffa65c : en.archetype === 'yari' ? 0xd0e4ff : en.archetype === 'iaido' ? 0xffe49c : 0xff7b5c;
      entry.ribbon.sample(this._tmpEBase, this._tmpETip, eSlashing, eRibbonColor, 0.025, simDt > 0.01 ? 1 : 0);
    }

    // Cinematic out-of-body camera orbiting the live duel centroid (auto-frames all fighters cleanly on portrait mobile!)
    const p = state.player;
    let focusX = p.x;
    let focusZ = p.z;
    let spread = 0;
    if (activeEnemies.length > 0) {
      let sumX = p.x * 1.4;
      let sumZ = p.z * 1.4;
      let wSum = 1.4;
      for (const en of activeEnemies) {
        const d = Math.hypot(en.x - p.x, en.z - p.z);
        const w = d < 5.5 ? 1.0 : 0.35;
        sumX += en.x * w;
        sumZ += en.z * w;
        wSum += w;
      }
      focusX = sumX / wSum;
      focusZ = sumZ / wSum;

      // Measure horizontal spread from centroid so 2v1 rivals never get cropped off narrow portrait edges!
      spread = Math.hypot(p.x - focusX, p.z - focusZ);
      for (const en of activeEnemies) {
        const d = Math.hypot(en.x - focusX, en.z - focusZ);
        if (d < 4.5 && d > spread) spread = d;
      }
    }

    if (!this._replayCamFocus) {
      this._replayCamFocus = new THREE.Vector3(focusX, 1.18, focusZ);
    } else {
      const fAlpha = 1 - Math.exp(-4.2 * dt);
      this._replayCamFocus.x += (focusX - this._replayCamFocus.x) * fAlpha;
      this._replayCamFocus.z += (focusZ - this._replayCamFocus.z) * fAlpha;
    }

    const mode = state.replayMeta?.cameraMode || 'orbit';
    const orb = state.replayMeta?.orbitAngle || 0.55;
    const aspect = Math.max(0.42, this.camera.aspect || 1);
    const isPortrait = aspect < 0.85;
    // Portrait phones have ~1/3 the horizontal FOV of landscape desktop — pull camera back & widen vFOV cleanly
    const portraitPull = isPortrait ? Math.min(1.88, 0.92 / aspect) : 1.0;
    const spreadPull = Math.max(0, spread - 1.0) * (isPortrait ? 0.95 : 0.42);
    let camRad, camH, lookY, targetFov;
    if (mode === 'low') {
      camRad = 4.35 * portraitPull + spreadPull;
      camH = isPortrait ? 1.65 : 1.08;
      lookY = 1.24;
      targetFov = isPortrait ? 60 : 52;
    } else if (mode === 'overhead') {
      camRad = 4.65 * Math.min(1.45, portraitPull) + spreadPull * 0.65;
      camH = isPortrait ? 8.2 : 6.10;
      lookY = 0.65;
      targetFov = isPortrait ? 58 : 50;
    } else {
      camRad = 5.10 * portraitPull + spreadPull;
      camH = (isPortrait ? 3.55 : 2.55) + spreadPull * 0.25;
      lookY = 1.10;
      targetFov = isPortrait ? 60 : 50;
    }

    const shake = (state.cameraShake || 0) * 0.09;
    const desiredCamX = this._replayCamFocus.x + Math.sin(orb) * camRad + (Math.random() - 0.5) * shake;
    const desiredCamY = camH + (Math.random() - 0.5) * shake;
    const desiredCamZ = this._replayCamFocus.z + Math.cos(orb) * camRad;

    if (!this._replayCamPos) {
      this._replayCamPos = new THREE.Vector3(desiredCamX, desiredCamY, desiredCamZ);
    } else {
      const cAlpha = 1 - Math.exp(-5.0 * dt);
      this._replayCamPos.x += (desiredCamX - this._replayCamPos.x) * cAlpha;
      this._replayCamPos.y += (desiredCamY - this._replayCamPos.y) * cAlpha;
      this._replayCamPos.z += (desiredCamZ - this._replayCamPos.z) * cAlpha;
    }

    this.scene.fog.density = mode === 'overhead' ? 0.014 : 0.019;
    if (Math.abs(targetFov - this.camera.fov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 6);
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.copy(this._replayCamPos);
    this.camera.lookAt(this._replayCamFocus.x, lookY, this._replayCamFocus.z);

    this.renderer.render(this.scene, this.camera);
  }
}
