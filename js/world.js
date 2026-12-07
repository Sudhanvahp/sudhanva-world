/* =====================================================================
   SUDHANVA'S WORLD — interactive 3D portfolio (Three.js r158, no build)
   ---------------------------------------------------------------------
   A small planet you can walk around. Every building is a chapter of
   the profile in js/content.js. Click a building (or a place in the
   dock) and the avatar runs there, stops at the entrance and the glass
   card opens. The newspaper edition lives on at newspaper.html.
   ===================================================================== */
(() => {
  'use strict';

  const P = window.PORTFOLIO;
  const T = window.THREE;
  const webglOK = () => {
    try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
    catch (e) { return false; }
  };
  if (!T || !P || !T.GLTFLoader || !window.createPortfolioAvatar || !window.PORTFOLIO_AVATAR_GLB || !webglOK()) { location.replace('newspaper.html'); return; }

  /* ------------------------------------------------------------------
     Utilities
     ------------------------------------------------------------------ */
  const $ = (s) => document.querySelector(s);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const glsl = (n) => Number(n).toFixed(4);

  function mulberry(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const rand = mulberry(20261201);
  const rr = (a, b) => a + (b - a) * rand();
  const pick = (arr) => arr[Math.floor(rand() * arr.length)];

  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  const Y = V(0, 1, 0);
  const Z = V(0, 0, 1);
  const POLE = V(0, 1, 0);
  const angBetween = (a, b) => Math.acos(clamp(a.dot(b), -1, 1));
  const dirFrom = (theta, phi) => V(Math.sin(theta) * Math.sin(phi), Math.cos(theta), Math.sin(theta) * Math.cos(phi));
  const azimuth = (d) => Math.atan2(d.x, d.z);
  function toward(a, b, d) {
    const axis = V().crossVectors(a, b);
    if (axis.lengthSq() < 1e-12) return a.clone();
    return a.clone().applyAxisAngle(axis.normalize(), d);
  }
  function tangentTo(dir, target) {
    const t = target.clone().sub(dir.clone().multiplyScalar(dir.dot(target)));
    if (t.lengthSq() < 1e-12) return V(1, 0, 0).sub(dir.clone().multiplyScalar(dir.x)).normalize();
    return t.normalize();
  }
  function offsetDir(dir, t) {
    const len = t.length();
    if (len < 1e-9) return dir.clone();
    const axis = V().crossVectors(dir, t).normalize();
    return dir.clone().applyAxisAngle(axis, len / R);
  }
  function frameQ(dir, target) {
    const z = tangentTo(dir, target);
    const x = V().crossVectors(dir, z);
    return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, dir, z));
  }

  /* ------------------------------------------------------------------
     World constants + places
     ------------------------------------------------------------------ */
  const R = 24;
  const PLAZA_A = 0.19;
  const PLAZA_H = 0.32;
  const SEA = dirFrom(2.05, 2.75);
  const SEA_R = 0.72;
  const SUN_W = V(0.55, 0.42, 0.72).normalize();
  const RING = 0.115;           // walking ring around the fountain (rad)

  const roles = P.career.roles;
  const projById = Object.fromEntries(P.work.projects.map((p, i) => [p.id || 'p' + i, p]));
  const edu = Object.fromEntries((P.education || []).map((e) => [e.id, e]));
  const group = (n) => (P.bulletin.groups.find((g) => g.name === n) || { items: [] }).items;

  // Order = the tour (prev / next). Inner ring at theta ~0.7, outer at 1.3.
  const STATIONS = [
    { id: 'apms', name: P.company, short: P.company, sub: 'Where I work', color: '#0d6b7a', kind: 'tower',
      theta: 0.66, phi: 0.0, w: 6, d: 5, h: 9.6, front: 0.9, r: 3.9,
      sign: [P.company, [P.role, 'Since Nov 2025']] },
    { id: 'workshop', name: 'The Workshop', short: 'Workshop', sub: 'Vision and robots', color: '#b85a2b', kind: 'workshop',
      theta: 0.7, phi: 0.9, w: 6.6, d: 5, h: 4.8, front: 0.3, r: 3.8,
      sign: ['The Workshop', ['Computer vision at the edge', 'Unitree robots']] },
    { id: 'clinic', name: 'X-ray Lab', short: 'X-ray Lab', sub: 'Pneumonia detection', color: '#c23b4e', kind: 'clinic',
      theta: 1.3, phi: 1.35, w: 6.4, d: 5, h: 5.2, front: 0.6, r: 3.8,
      sign: ['X-ray Lab', ['Pneumonia detection', 'Deep learning']] },
    { id: 'lab', name: 'CIIRC', short: 'CIIRC', sub: 'Research internship', color: '#3f6aa1', kind: 'lab',
      theta: 0.68, phi: 1.8, w: 7, d: 5, h: 6.2, front: 0.3, r: 4.0,
      sign: ['CIIRC', ['Research Intern, Team Lead', 'Sep 2024 – Jan 2025']] },
    { id: 'observatory', name: 'Bellandur Lake', short: 'Bellandur', sub: 'A satellite study', color: '#2b8fb0', kind: 'observatory',
      theta: 1.1, phi: 2.75, w: 4.6, d: 4.6, h: 6.2, front: 0.3, r: 3.0,
      sign: ['Bellandur Lake', ['Water quality from orbit', 'Satellite study']] },
    { id: 'campus', name: 'Education', short: 'Education', sub: 'B.E. Computer Science', color: '#b98a1c', kind: 'campus',
      theta: 0.72, phi: 3.65, w: 8.6, d: 5, h: 5.6, front: 1.7, r: 4.4,
      sign: ['Education', ['B.E. Computer Science', 'Jyothy Institute of Technology']] },
    { id: 'puc', name: 'Pre-university', short: 'PUC', sub: 'PCMC, 2019 – 2020', color: '#3d7d5a', kind: 'college',
      theta: 1.3, phi: 4.1, w: 7.4, d: 4.8, h: 7.4, front: 0.5, r: 4.3,
      sign: ['Pre-university', ['Sri Bhagawan Mahaveer Jain College', 'PCMC · 2019 – 2020']] },
    { id: 'school', name: 'School', short: 'School', sub: 'BBUL Jain Vidyalaya', color: '#c7772b', kind: 'school',
      theta: 1.3, phi: 5.0, w: 7.6, d: 4.8, h: 5.6, front: 0.4, r: 4.3,
      sign: ['School', ['BBUL Jain Vidyalaya', '2007 – 2019']] },
    { id: 'library', name: 'Skills', short: 'Skills', sub: 'What I work with', color: '#5b6b7a', kind: 'library',
      theta: 0.68, phi: 4.55, w: 6.6, d: 4.6, h: 5.8, front: 0.8, r: 3.7,
      sign: ['Skills', ['Flutter · FastAPI · YOLO', 'TensorRT · Jetson']] },
    { id: 'chai', name: 'Chai stall', short: 'Chai stall', sub: 'About me, and how to reach me', color: '#c2563c', kind: 'stall',
      theta: 0.72, phi: 5.45, w: 5, d: 5, h: 3.8, front: 0, r: 2.25,
      sign: ['Chai stall', ['About me', 'Say hello']] }
  ];
  const byId = Object.fromEntries(STATIONS.map((s) => [s.id, s]));

  STATIONS.forEach((st, i) => {
    st.index = i;
    st.num = String(i + 1).padStart(2, '0');
    st.dir = dirFrom(st.theta, st.phi);
    st.out = tangentTo(st.dir, POLE);
    st.side = V().crossVectors(st.dir, st.out);
    st.pad = (Math.max(st.w, st.d) / 2 + 1.0) / R;
    st.rA = st.r / R;
    st.doorDist = st.d / 2 + st.front + 1.7;
    st.door = offsetDir(st.dir, st.out.clone().multiplyScalar(st.doorDist));
  });
  const chai = byId.chai;
  chai.seat = offsetDir(chai.dir, chai.out.clone().multiplyScalar(2.72));
  chai.door = chai.seat;

  /* ------------------------------------------------------------------
     Terrain height field
     ------------------------------------------------------------------ */
  function noise(d) {
    return 0.5 + 0.5 * (
      Math.sin(d.x * 3.1 + d.y * 1.7) * Math.sin(d.z * 2.3 - d.y * 2.9) * 0.6 +
      Math.sin(d.x * 7.3 + d.z * 5.1) * 0.25 +
      Math.sin(d.y * 9.7 - d.z * 6.2) * 0.15);
  }
  function heightAt(d) {
    let h = 0.12 + noise(d) * 0.46;
    const ap = angBetween(d, POLE);
    if (ap < PLAZA_A + 0.08) h = lerp(0.22, h, smooth(PLAZA_A + 0.01, PLAZA_A + 0.08, ap));
    for (let i = 0; i < STATIONS.length; i++) {
      const st = STATIONS[i];
      const a = angBetween(d, st.dir);
      if (a < st.pad + 0.06) h = lerp(0.3, h, smooth(st.pad, st.pad + 0.06, a));
    }
    const as = angBetween(d, SEA);
    h -= (1 - smooth(SEA_R - 0.22, SEA_R + 0.02, as)) * 1.9;
    return h;
  }
  const groundAt = (d) => (angBetween(d, POLE) < PLAZA_A - 0.004 ? PLAZA_H : heightAt(d));

  /* ------------------------------------------------------------------
     Renderer, scene, camera, light
     ------------------------------------------------------------------ */
  const canvas = $('#scene');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.VSMShadowMap;           // soft, blurred shadows, like a lit clay set
  const ANISO = Math.min(16, renderer.capabilities.getMaxAnisotropy());

  const scene = new T.Scene();
  const FOG = new T.Color('#cddfe9');
  scene.fog = new T.Fog(FOG, 60, 140);
  const camera = new T.PerspectiveCamera(36, innerWidth / innerHeight, 0.1, 600);

  // Image-based light: a soft daylight sky baked into a PMREM env map.
  function buildEnvironment() {
    const pm = new T.PMREMGenerator(renderer);
    const es = new T.Scene();
    const m = new T.ShaderMaterial({
      side: T.BackSide, depthWrite: false,
      uniforms: { sun: { value: SUN_W.clone() } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vD; uniform vec3 sun;
        void main(){
          float y = vD.y;
          vec3 zen = vec3(0.30, 0.52, 0.82), hor = vec3(0.86, 0.90, 0.93), gnd = vec3(0.50, 0.53, 0.45);
          vec3 c = y > 0.0 ? mix(hor, zen, pow(y, 0.55)) : mix(hor, gnd, pow(-y, 0.45));
          float s = max(dot(vD, normalize(sun)), 0.0);
          c += vec3(1.0, 0.93, 0.82) * (pow(s, 600.0) * 24.0 + pow(s, 10.0) * 0.35);
          gl_FragColor = vec4(c, 1.0);
        }`
    });
    es.add(new T.Mesh(new T.SphereGeometry(50, 48, 24), m));
    scene.environment = pm.fromScene(es, 0.03).texture;
    pm.dispose();
  }
  buildEnvironment();

  const hemi = new T.HemisphereLight(0xeef4ff, 0x8f7f5c, 0.95);
  scene.add(hemi);
  const sun = new T.DirectionalLight(0xffe9cc, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.radius = 7;
  sun.shadow.blurSamples = 16;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 140;
  scene.add(sun, sun.target);

  /* ------------------------------------------------------------------
     Materials, shader detail, canvas textures
     ------------------------------------------------------------------ */
  const NOISE_GLSL = `
    float dh3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float dvn(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(dh3(i), dh3(i + vec3(1,0,0)), f.x), mix(dh3(i + vec3(0,1,0)), dh3(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(dh3(i + vec3(0,0,1)), dh3(i + vec3(1,0,1)), f.x), mix(dh3(i + vec3(0,1,1)), dh3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    float dfbm(vec3 p){ return dvn(p) * 0.62 + dvn(p * 2.37) * 0.38; }`;
  /** Break up flat colour with world-space noise (large blotches + fine grain). */
  function detail(m, scale = 0.3, amt = 0.35, fine = 4, fineAmt = 0.1) {
    const prev = m.onBeforeCompile;
    const prevKey = m.customProgramCacheKey.bind(m);
    const dP = { value: new T.Vector4(scale, amt * 0.25, fine, 0) };   // clean finish: only a faint tonal drift, no grain
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      sh.uniforms.dP = dP;
      sh.vertexShader = 'varying vec3 vWP;\n' + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
        vec4 dwp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          dwp = instanceMatrix * dwp;
        #endif
        vWP = (modelMatrix * dwp).xyz;`);
      sh.fragmentShader = 'uniform vec4 dP;\nvarying vec3 vWP;\n' + NOISE_GLSL + '\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float dN = dfbm(vWP * dP.x);
        float dF = dvn(vWP * dP.z);
        diffuseColor.rgb *= (1.0 - dP.y * 0.5) + dP.y * dN + dP.w * (dF - 0.5);`);
    };
    m.customProgramCacheKey = () => prevKey() + '|detail';
    return m;
  }

  /* ---------- Claymation ----------
     Every lit surface becomes modelled clay: matte, softly lumpy with a fine
     fingerprint grain, and a gentle glow at grazing angles. The bump lives in
     object space, so it stays stuck to a surface while things move. */
  const CLAY_GLSL = `
    float ch3(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
    float cvn(vec3 x){ vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(mix(ch3(i), ch3(i + vec3(1,0,0)), f.x), mix(ch3(i + vec3(0,1,0)), ch3(i + vec3(1,1,0)), f.x), f.y),
                 mix(mix(ch3(i + vec3(0,0,1)), ch3(i + vec3(1,0,1)), f.x), mix(ch3(i + vec3(0,1,1)), ch3(i + vec3(1,1,1)), f.x), f.y), f.z); }
    vec3 clayBump(vec3 sp, vec3 n, float h, float fd){
      vec3 sx = dFdx(sp), sy = dFdy(sp);
      vec3 r1 = cross(sy, n), r2 = cross(n, sx);
      float det = dot(sx, r1) * fd;
      vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
      return normalize(abs(det) * n - g);
    }`;
  const clayU = { cB: { value: new T.Vector4(0.025, 0.9, 3.0, 0.0) }, cRim: { value: 0.17 } };
  function clay(m) {
    if (!m || !m.isMeshStandardMaterial || m.userData.clay) return m;
    m.userData.clay = true;
    m.metalness = 0; m.metalnessMap = null;                       // clay never mirrors
    if (!m.roughnessMap && m.roughness >= 0.3) m.roughness = Math.max(m.roughness, 0.66);
    m.envMapIntensity = Math.min(m.envMapIntensity, 0.5);
    if (m.normalMap) m.normalScale.multiplyScalar(0.55);
    const prev = m.onBeforeCompile;
    const prevKey = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (sh, r) => {
      if (prev) prev(sh, r);
      Object.assign(sh.uniforms, clayU);
      sh.vertexShader = 'varying vec3 vClayP;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vClayP = position;
        #ifdef USE_INSTANCING
          vClayP += instanceMatrix[3].xyz * 0.37;
        #endif`);
      sh.fragmentShader = 'uniform vec4 cB;\nuniform float cRim;\nvarying vec3 vClayP;\n' + CLAY_GLSL + '\n' + sh.fragmentShader
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float clayH = cvn(vClayP * cB.y) * 0.7 + cvn(vClayP * cB.z) * 0.3;
          normal = clayBump(-vViewPosition, normal, clayH * cB.x, faceDirection);`)
        .replace('#include <opaque_fragment>', `float clayF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4);
          outgoingLight += diffuseColor.rgb * clayF * cRim;
          #include <opaque_fragment>`);
    };
    m.customProgramCacheKey = () => prevKey() + '|clay';
    return m;
  }
  function clayAll(root) {
    root.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      (Array.isArray(o.material) ? o.material : [o.material]).forEach(clay);
    });
  }

  const matCache = new Map();
  function mat(color, o = {}) {
    const key = color + JSON.stringify(o);
    if (!matCache.has(key)) {
      matCache.set(key, new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.82, metalness: 0, envMapIntensity: 0.85 }, o)));
    }
    return matCache.get(key);
  }
  function canvasTex(w, h, draw, color = true) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    draw(g, w, h);
    const t = new T.CanvasTexture(c);
    t.colorSpace = color ? T.SRGBColorSpace : T.NoColorSpace;
    t.anisotropy = ANISO;
    return t;
  }
  function speckle(g, w, h, n, a, rnd, size = 2) {
    return;   // clean surfaces: no grit
    for (let i = 0; i < n; i++) {
      g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a})`;
      g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * size, 1 + rnd() * size);
    }
  }
  function rrect(g, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  /** Clay bricks: soft rounded blocks, each pressed in by hand. */
  function drawBricks(g, w, h, tones, mortar, rows, rnd) {
    g.fillStyle = mortar; g.fillRect(0, 0, w, h);
    const bh = h / rows, bw = bh * 2.5, gap = Math.max(2, bh * 0.12);
    for (let r = 0; r < rows; r++) {
      let col = 0;
      for (let x = (r % 2 ? -bw / 2 : 0); x < w; x += bw, col++) {
        const y = r * bh;
        g.fillStyle = tones[(r + col) % 2];   // tidy two-tone coursing
        rrect(g, x + gap / 2, y + gap / 2, bw - gap, bh - gap, bh * 0.28); g.fill();
        const hl = g.createLinearGradient(0, y, 0, y + bh);
        hl.addColorStop(0, 'rgba(255,255,255,.16)'); hl.addColorStop(0.5, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,.12)');
        g.fillStyle = hl; rrect(g, x + gap / 2, y + gap / 2, bw - gap, bh - gap, bh * 0.28); g.fill();
      }
    }
  }
  /** Soft hand-pressed mottling for flat clay walls. */
  function mottle(g, w, h, rnd, n = 70, a = 0.045) {
    return;   // clean surfaces: no blotches
    for (let i = 0; i < n; i++) {
      const x = rnd() * w, y = rnd() * h, rad = 18 + rnd() * 70;
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, rnd() > 0.5 ? `rgba(255,255,255,${a * rnd()})` : `rgba(0,0,0,${a * rnd()})`);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }

  const glassMat = new T.MeshStandardMaterial({ color: '#2f5f78', roughness: 0.24, metalness: 0, envMapIntensity: 0.6 });
  const steelMat = mat('#8b9298', { roughness: 0.38, metalness: 0.75 });
  const darkMetal = mat('#2d3237', { roughness: 0.45, metalness: 0.6 });
  const concrete = detail(new T.MeshStandardMaterial({ color: '#c8c3b9', roughness: 0.92, envMapIntensity: 0.8 }), 0.9, 0.18, 7, 0.08);
  const roofMat = (() => {
    const t = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#7f878d'; g.fillRect(0, 0, w, h); mottle(g, w, h, mulberry(5), 40, 0.07); });
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(2, 2);
    return new T.MeshStandardMaterial({ map: t, roughness: 0.95, envMapIntensity: 0.7 });
  })();

  /**
   * Facade texture + a matching roughness/metalness mask so the glass
   * reflects the sky and the walls stay matte.
   */
  function facade(o) {
    const { base, glass = ['#2a4250', '#a9c4d2'], frame = '#2f353b', cols, rows, band = true, seed = 1,
      lit = 0.14, winW = 0.62, winH = 0.6, brick = null, grain = 0.05, arch = false, bays = null } = o;
    const cells = [];
    const r0 = mulberry(seed * 31 + 7);
    for (let i = 0; i < cols * rows; i++) { r0(); r0(); r0(); cells.push({ lit: false, blind: false, b: 0 }); }   // every window identical
    const draw = (g, w, h, mask) => {
      const rnd = mulberry(seed);
      const k = w / 512;
      if (mask) { g.fillStyle = 'rgb(0,232,0)'; g.fillRect(0, 0, w, h); }
      else if (brick) drawBricks(g, w, h, brick, '#cdbda6', Math.round(rows * 12), rnd);
      else { g.fillStyle = base; g.fillRect(0, 0, w, h); mottle(g, w, h, rnd); }
      const cw = w / cols, rh = h / rows;
      if (band) {
        for (let r = 1; r < rows; r++) {
          const y = r * rh;
          if (mask) { g.fillStyle = 'rgb(0,215,0)'; g.fillRect(0, y - 5 * k, w, 10 * k); continue; }
          const gr = g.createLinearGradient(0, y - 6 * k, 0, y + 6 * k);
          gr.addColorStop(0, 'rgba(255,255,255,.22)'); gr.addColorStop(0.5, 'rgba(255,255,255,.05)'); gr.addColorStop(1, 'rgba(0,0,0,.14)');
          g.fillStyle = gr; g.fillRect(0, y - 6 * k, w, 12 * k);
        }
      }
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const cell = cells[r * cols + c];
          // door bays: a clean wall where an entrance or panel sits, so nothing overlaps a window
          if (bays && bays.some((b) => r >= rows - b.rows && Math.abs((c + 0.5) / cols - b.c) < b.hw + 0.3 / cols)) continue;
          const ww = cw * winW, hh = rh * winH;
          const x = c * cw + (cw - ww) / 2, y = r * rh + (rh - hh) / 2;
          const rad = Math.min(ww, hh) * 0.2, fr = 7 * k;
          if (mask) {
            g.fillStyle = 'rgb(0,190,0)'; rrect(g, x - fr, y - fr, ww + 2 * fr, hh + 2 * fr, rad + fr); g.fill();
            g.fillStyle = 'rgb(0,64,0)'; rrect(g, x, y, ww, hh, rad); g.fill();
            continue;
          }
          // soft clay shadow under the frame, then the frame, then the glossy glass
          g.fillStyle = 'rgba(0,0,0,.16)'; rrect(g, x - fr, y - fr + 5 * k, ww + 2 * fr, hh + 2 * fr, rad + fr); g.fill();
          g.fillStyle = frame; rrect(g, x - fr, y - fr, ww + 2 * fr, hh + 2 * fr, rad + fr); g.fill();
          const gr = g.createLinearGradient(x, y, x, y + hh);
          gr.addColorStop(0, glass[1]); gr.addColorStop(0.6, glass[0]); gr.addColorStop(1, glass[0]);
          g.fillStyle = gr; rrect(g, x, y, ww, hh, rad); g.fill();
          if (cell.lit) { g.fillStyle = 'rgba(255,214,150,.6)'; rrect(g, x, y + hh * 0.38, ww, hh * 0.62, rad); g.fill(); }
          if (cell.blind) { g.fillStyle = 'rgba(246,240,228,.75)'; rrect(g, x, y, ww, hh * (0.22 + cell.b * 0.35), rad); g.fill(); }
          g.fillStyle = 'rgba(255,255,255,.35)'; rrect(g, x + ww * 0.12, y + hh * 0.1, ww * 0.16, hh * 0.32, ww * 0.08); g.fill();
          g.fillStyle = frame; rrect(g, x + ww / 2 - 4 * k, y, 8 * k, hh, 4 * k); g.fill();
        }
      }
    };
    const map = canvasTex(1024, 1024, (g, w, h) => draw(g, w, h, false));
    const rm = canvasTex(256, 256, (g, w, h) => draw(g, w, h, true), false);
    return new T.MeshStandardMaterial({ map, roughnessMap: rm, roughness: 1, metalness: 0, envMapIntensity: 0.5 });
  }
  function boxFacade(w, h, d, floors, cell, o, top = roofMat) {
    const fm = facade(Object.assign({ cols: Math.max(1, Math.round(w / cell)), rows: floors }, o));
    const sm = facade(Object.assign({ cols: Math.max(1, Math.round(d / cell)), rows: floors }, o, { seed: (o.seed || 1) + 50, bays: null }));
    return [sm, sm, top, top, fm, fm];
  }
  function fitFont(g, text, weight, size, maxW) {
    let s = size;
    do { g.font = `${weight} ${s}px "Schibsted Grotesk", sans-serif`; s -= 2; } while (g.measureText(text).width > maxW && s > 12);
  }
  /** Wayfinding sign in the brand: paper face, ink type, chai chapter number. */
  const BRAND = { paper: '#f4eee2', ink: '#1d1b18', ink2: '#4a443b', chai: '#c14e2a' };
  function signTex(title, lines, num) {
    const w = 768, h = 420;
    return canvasTex(1024, 560, (g) => {
      g.scale(1024 / w, 560 / h);
      g.fillStyle = BRAND.paper; g.fillRect(0, 0, w, h);
      speckle(g, w, h, 2200, 0.025, mulberry(title.length * 13), 2);
      g.fillStyle = BRAND.chai; g.fillRect(0, 0, w, 14);
      g.fillStyle = BRAND.chai; g.font = '500 34px "IBM Plex Mono", monospace';
      g.fillText(num, 56, 86);
      g.fillStyle = BRAND.ink;
      fitFont(g, title, 800, 84, w - 112);
      g.fillText(title, 52, 178);
      g.fillStyle = BRAND.ink2;
      lines.forEach((ln, k) => { fitFont(g, ln, 600, 38, w - 112); g.fillText(ln, 56, 262 + k * 58); });
    });
  }

  /* ------------------------------------------------------------------
     Geometry helpers
     ------------------------------------------------------------------ */
  function mesh(geo, m, cast = true, recv = true) {
    const o = new T.Mesh(geo, m);
    o.castShadow = cast; o.receiveShadow = recv;
    return o;
  }
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };
  /* Rounded geometry: clay never has knife edges. A subdivided box whose
     edge rows are pulled into a quarter-round of radius r (UVs follow, so
     facade textures stay put), and a lathe cylinder with rounded rims. */
  const geoCache = new Map();
  function roundedBoxGeo(w, h, d, r, k = 3) {
    r = Math.max(0.0005, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
    const key = [w, h, d, r, k].map((v) => v.toFixed(4)).join('|');
    if (geoCache.has(key)) return geoCache.get(key);
    const N = 2 * k + 2, L = [w, h, d], b = [w / 2 - r, h / 2 - r, d / 2 - r];
    const g = new T.BoxGeometry(w, h, d, N, N, N);
    const pa = g.attributes.position.array, na = g.attributes.normal.array, ua = g.attributes.uv.array;
    const pos = (idx, len) => (idx <= k ? -len / 2 + (r * idx) / k : idx >= N - k ? len / 2 - (r * (N - idx)) / k : 0);
    const f01 = (t, len) => (pos(Math.round(t * N), len) + len / 2) / len;
    const v = [0, 0, 0];
    for (let i = 0; i < pa.length / 3; i++) {
      for (let a = 0; a < 3; a++) v[a] = pos(Math.round((pa[i * 3 + a] / L[a] + 0.5) * N), L[a]);
      const nx = Math.abs(na[i * 3]), ny = Math.abs(na[i * 3 + 1]);
      const [lu, lv] = nx > 0.5 ? [d, h] : ny > 0.5 ? [w, d] : [w, h];
      ua[i * 2] = f01(ua[i * 2], lu); ua[i * 2 + 1] = f01(ua[i * 2 + 1], lv);
      let dx = 0, dy = 0, dz = 0;
      const cx = Math.max(-b[0], Math.min(b[0], v[0])); dx = v[0] - cx;
      const cy = Math.max(-b[1], Math.min(b[1], v[1])); dy = v[1] - cy;
      const cz = Math.max(-b[2], Math.min(b[2], v[2])); dz = v[2] - cz;
      const len = Math.hypot(dx, dy, dz);
      if (len > 1e-7) {
        dx /= len; dy /= len; dz /= len;
        pa[i * 3] = cx + dx * r; pa[i * 3 + 1] = cy + dy * r; pa[i * 3 + 2] = cz + dz * r;
        na[i * 3] = dx; na[i * 3 + 1] = dy; na[i * 3 + 2] = dz;
      } else { pa[i * 3] = v[0]; pa[i * 3 + 1] = v[1]; pa[i * 3 + 2] = v[2]; }
    }
    g.computeBoundingSphere();
    geoCache.set(key, g);
    return g;
  }
  function roundedCylGeo(rt, rb, h, seg, rr) {
    rr = Math.max(0, Math.min(rr, rt * 0.45, rb * 0.45, h * 0.3));
    const pts = [new T.Vector2(0, -h / 2)];
    const arc = (cx, cy, a0, a1) => { for (let i = 0; i <= 4; i++) { const a = a0 + ((a1 - a0) * i) / 4; pts.push(new T.Vector2(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr)); } };
    if (rr > 0.002) { arc(rb - rr, -h / 2 + rr, -Math.PI / 2, 0); arc(rt - rr, h / 2 - rr, 0, Math.PI / 2); }
    else pts.push(new T.Vector2(rb, -h / 2), new T.Vector2(rt, h / 2));
    pts.push(new T.Vector2(0, h / 2));
    const g = new T.LatheGeometry(pts, Math.max(seg, 18));
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setY(i, (p.getY(i) + h / 2) / h);   // v follows height, like a cylinder
    return g;
  }
  const softR = (w, h, d) => { const mn = Math.min(w, h, d), mx = Math.max(w, h, d); return Math.min(mn * 0.45, Math.max(0.03, Math.min(0.3, mx * 0.04))); };
  const box = (w, h, d, m) => { const mx = Math.max(w, h, d); return mesh(roundedBoxGeo(w, h, d, softR(w, h, d), mx > 2 ? 3 : mx > 0.4 ? 2 : 1), m); };
  const cyl = (rt, rb, h, seg, m) => mesh(roundedCylGeo(rt, rb, h, seg, Math.min(0.16, Math.max(rt, rb) * 0.14, h * 0.25)), m);
  const M4 = () => new T.Matrix4();
  function compose(pos, quat, scale) { return M4().compose(pos, quat || new T.Quaternion(), scale || V(1, 1, 1)); }

  /** Weld duplicate vertices so displaced shapes keep smooth normals. */
  function indexify(src) {
    const p = src.attributes.position;
    const keys = new Map(), verts = [], index = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = (Math.round(x * 1e4) + 40000) * 6.4e9 + (Math.round(y * 1e4) + 40000) * 8e4 + (Math.round(z * 1e4) + 40000);
      let id = keys.get(k);
      if (id === undefined) { id = verts.length / 3; verts.push(x, y, z); keys.set(k, id); }
      index.push(id);
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    const srcIdx = src.index;
    if (srcIdx) out.setIndex(new T.BufferAttribute(Uint32Array.from(srcIdx.array, (i) => index[i]), 1));
    else out.setIndex(new T.BufferAttribute(Uint32Array.from(index), 1));
    return out;
  }
  /** Organic lump: welded icosphere displaced by layered noise. */
  function blob(seed, det = 2, amp = 0.22, freq = 1.8, flatBottom = 0) {
    const g = indexify(new T.IcosahedronGeometry(1, det));
    const p = g.attributes.position;
    const r = mulberry(seed);
    const o = V(r() * 20, r() * 20, r() * 20);
    const v = V(), q = V();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const n1 = noise(q.set(v.x * freq + o.x, v.y * freq + o.y, v.z * freq + o.z));
      const n2 = noise(q.set(v.x * freq * 2.7 + o.y, v.y * freq * 2.7 + o.z, v.z * freq * 2.7 + o.x));
      v.multiplyScalar(1 + amp * ((n1 - 0.5) * 1.6 + (n2 - 0.5) * 0.7));
      if (flatBottom && v.y < -flatBottom) v.y = -flatBottom + (v.y + flatBottom) * 0.25;
      p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
    return g;
  }
  /** Merge [{geo, color, m}] into one vertex-coloured geometry (keeps smooth normals + uvs). */
  function mergeParts(parts, { ao = 0 } = {}) {
    const pos = [], nor = [], col = [], uv = [];
    const hasUv = parts.every((p) => p.geo.attributes.uv);
    const c = new T.Color();
    for (const p of parts) {
      let g = p.geo.clone();
      if (!g.attributes.normal) g.computeVertexNormals();
      if (p.m) g.applyMatrix4(p.m);
      if (g.index) g = g.toNonIndexed();
      const a = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
      c.set(p.color);
      for (let i = 0; i < a.count; i++) {
        pos.push(a.getX(i), a.getY(i), a.getZ(i));
        nor.push(n.getX(i), n.getY(i), n.getZ(i));
        col.push(c.r, c.g, c.b);
        if (hasUv) uv.push(u.getX(i), u.getY(i));
      }
    }
    if (ao) {
      let lo = Infinity, hi = -Infinity;
      for (let i = 1; i < pos.length; i += 3) { lo = Math.min(lo, pos[i]); hi = Math.max(hi, pos[i]); }
      for (let i = 0; i < col.length; i += 3) {
        const k = (1 - ao) + ao * Math.pow((pos[i + 1] - lo) / (hi - lo || 1), 0.8);
        col[i] *= k; col[i + 1] *= k; col[i + 2] *= k;
      }
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    if (hasUv) out.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    return out;
  }
  function surfaceMatrix(dir, lift, yaw, scale) {
    const q = frameQ(dir, POLE);
    if (yaw) q.multiply(new T.Quaternion().setFromAxisAngle(Y, yaw));
    return compose(dir.clone().multiplyScalar(R + heightAt(dir) + lift), q, scale);
  }
  function placeOn(obj, dir, lift = 0, faceTarget = POLE, ground) {
    const h = ground == null ? heightAt(dir) : ground;
    obj.position.copy(dir).multiplyScalar(R + h + lift);
    obj.quaternion.copy(frameQ(dir, faceTarget));
  }
  function extrudeTri(w, h, depth, m) {
    const s = new T.Shape();
    s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
    const bv = Math.min(0.06, depth * 0.2);
    const g = new T.ExtrudeGeometry(s, { depth: depth - 2 * bv, bevelEnabled: true, bevelThickness: bv, bevelSize: bv * 0.8, bevelSegments: 3 });
    g.translate(0, 0, -(depth - 2 * bv) / 2);
    return mesh(g, m);
  }

  const animators = [];
  const timeU = { value: 0 };

  /* ------------------------------------------------------------------
     Buildings (origin at ground centre, entrance faces +Z)
     ------------------------------------------------------------------ */
  function plinth(st, g) {
    g.add(at(box(st.w + 0.7, 0.9, st.d + 0.7, concrete), 0, -0.25, 0));
  }
  function entrance(g, x, z, w = 2, h = 2.4) {
    g.add(at(box(w + 0.24, h + 0.12, 0.22, darkMetal), x, h / 2, z));
    g.add(at(box(w, h, 0.24, glassMat), x, h / 2, z + 0.02));
    g.add(at(box(0.05, h, 0.26, darkMetal), x, h / 2, z + 0.03));
  }

  function buildTower(st) {
    const g = new T.Group();
    const { w, d } = st, H = 9.2;
    plinth(st, g);
    g.add(at(box(w, H, d, boxFacade(w, H, d, 9, 1.0, { base: '#d7d9da', glass: ['#233b49', '#9ab8c8'], winW: 0.82, winH: 0.72, bays: [{ c: 0.65, hw: 0.2, rows: 1 }], seed: 11, lit: 0.2 })), 0, H / 2, 0));
    g.add(at(box(w + 0.2, 0.32, d + 0.2, concrete), 0, H + 0.16, 0));
    const coreMat = facade({ base: '#cfd3d5', glass: ['#244050', '#a4c2d0'], cols: 12, rows: 10, band: true, winW: 0.9, winH: 0.84, seed: 4, lit: 0.1 });
    coreMat.map.wrapS = T.RepeatWrapping;
    g.add(at(cyl(1.35, 1.35, H + 0.7, 32, coreMat), -w / 2 + 0.4, (H + 0.7) / 2, d / 2 - 0.5));
    g.add(at(cyl(1.48, 1.48, 0.28, 32, concrete), -w / 2 + 0.4, H + 0.82, d / 2 - 0.5));
    entrance(g, 0.9, d / 2 + 0.06, 2.2, 2.5);
    g.add(at(box(3.4, 0.16, 1.5, concrete), 0.9, 2.75, d / 2 + 0.7));
    for (const s of [-1, 1]) g.add(at(cyl(0.05, 0.05, 2.7, 8, steelMat), 0.9 + s * 1.5, 1.37, d / 2 + 1.35));
    const logo = canvasTex(512, 128, (c, W, Hh) => {
      c.fillStyle = '#0d6b7a'; c.fillRect(0, 0, W, Hh);
      c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      fitFont(c, P.company, 700, 84, W - 60); c.fillText(P.company, W / 2, Hh / 2 + 4);
    });
    g.add(at(mesh(new T.PlaneGeometry(3.6, 0.9), new T.MeshStandardMaterial({ map: logo, roughness: 0.4, emissive: 0x0d6b7a, emissiveIntensity: 0.12 }), false), 0.9, H - 0.75, d / 2 + 0.02));
    const hvac = mat('#a9adb0', { roughness: 0.5, metalness: 0.5 });
    g.add(at(box(1.2, 0.6, 0.9, hvac), 1.6, H + 0.62, -1));
    g.add(at(box(0.8, 0.5, 0.8, hvac), 0.3, H + 0.57, -1.3));
    g.add(at(cyl(0.03, 0.03, 2.2, 6, steelMat), 2.2, H + 1.4, 1.2));
    return g;
  }

  function buildWorkshop(st) {
    const g = new T.Group();
    const { w, d } = st, H = 3.8;
    plinth(st, g);
    const bricks = ['#8e4a34', '#9a5238', '#844331', '#a35c40', '#7c3f2d'];
    g.add(at(box(w, H, d, boxFacade(w, H, d, 1, 1.5, { brick: bricks, glass: ['#22343c', '#8fa9b4'], frame: '#2b2f33', winW: 0.66, winH: 0.5, bays: [{ c: 0.318, hw: 0.23, rows: 1 }, { c: 0.758, hw: 0.1, rows: 1 }], seed: 21, lit: 0.4 })), 0, H / 2, 0));
    const roof = mat('#6f777d', { roughness: 0.4, metalness: 0.7 });
    for (let i = 0; i < 3; i++) {
      const tooth = extrudeTri(w / 3, 1.05, d + 0.2, roof);
      g.add(at(tooth, -w / 3 + i * (w / 3), H, 0));
    }
    const door = canvasTex(256, 256, (c, W, Hh) => {
      c.fillStyle = '#9aa1a6'; c.fillRect(0, 0, W, Hh);
      for (let y = 0; y < Hh; y += 14) { c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, y, W, 3); c.fillStyle = 'rgba(255,255,255,.18)'; c.fillRect(0, y + 3, W, 2); }
    });
    g.add(at(box(2.8, 2.6, 0.2, new T.MeshStandardMaterial({ map: door, roughness: 0.45, metalness: 0.6 })), -1.2, 1.3, d / 2 + 0.05));
    entrance(g, 1.7, d / 2 + 0.06, 1.0, 2.2);
    const crate = detail(new T.MeshStandardMaterial({ color: '#a27c50', roughness: 0.9 }), 3, 0.25, 12, 0.15);
    const dog = buildDog();
    const pivot = new T.Group();
    pivot.position.set(1.4, 0, d / 2 + 2.0);
    dog.position.set(1.0, 0, 0);
    pivot.add(dog);
    g.add(pivot);
    animators.push((t) => { const ts = stepT(t); pivot.rotation.y = reduce ? 0.6 : ts * 0.45; dog.userData.walk(ts); });
    return g;
  }

  function buildDog() {
    const g = new T.Group();
    const body = mat('#d4d7db', { roughness: 0.35, metalness: 0.4 });
    const dark = mat('#24282e', { roughness: 0.5, metalness: 0.3 });
    const torso = mesh(new T.CapsuleGeometry(0.15, 0.6, 6, 12), body); torso.rotation.x = Math.PI / 2; torso.scale.set(1.15, 1, 0.85);
    g.add(at(torso, 0, 0.62, 0));
    const head = box(0.28, 0.18, 0.28, dark); g.add(at(head, 0, 0.7, 0.52));
    g.add(at(mesh(new T.PlaneGeometry(0.2, 0.06), mat('#5ad0ff', { emissive: 0x2ab8ff, emissiveIntensity: 0.8 }), false), 0, 0.72, 0.665));
    const legs = [];
    [[-0.16, 0.32], [0.16, 0.32], [-0.16, -0.32], [0.16, -0.32]].forEach(([x, z], i) => {
      const hip = new T.Group(); hip.position.set(x, 0.56, z);
      hip.add(at(mesh(new T.CapsuleGeometry(0.045, 0.22, 4, 8), dark), 0, -0.14, 0));
      const knee = new T.Group(); knee.position.y = -0.28; hip.add(knee);
      knee.add(at(mesh(new T.CapsuleGeometry(0.03, 0.22, 4, 8), body), 0, -0.13, 0));
      g.add(hip); legs.push({ hip, knee, ph: i === 0 || i === 3 ? 0 : Math.PI });
    });
    g.userData.walk = (t) => {
      const s = reduce ? 0 : 1;
      legs.forEach((l) => { l.hip.rotation.x = Math.sin(t * 7 + l.ph) * 0.45 * s; l.knee.rotation.x = -Math.max(0, Math.sin(t * 7 + l.ph + 1)) * 0.6 * s; });
      torso.position.y = 0.62 + Math.abs(Math.sin(t * 7)) * 0.02 * s;
      head.rotation.y = Math.sin(t * 0.7) * 0.3 * s;
    };
    g.rotation.y = Math.PI / 2;
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    return g;
  }

  function buildClinic(st) {
    const g = new T.Group();
    const { w, d } = st, H = 4.6;
    plinth(st, g);
    g.add(at(box(w, H, d, boxFacade(w, H, d, 2, 1.0, { base: '#eef0ef', glass: ['#1f4a52', '#9cc8cc'], frame: '#d9dcdc', winW: 0.86, winH: 0.5, bays: [{ c: 0.344, hw: 0.2, rows: 1 }, { c: 0.773, hw: 0.16, rows: 2 }], seed: 71, lit: 0.3 })), 0, H / 2, 0));
    g.add(at(box(w + 0.25, 0.3, d + 0.25, concrete), 0, H + 0.15, 0));
    // canopy over the entrance
    g.add(at(box(3.6, 0.18, 1.8, mat('#f4f5f4', { roughness: 0.6 })), -1.0, 2.75, d / 2 + 0.85));
    for (const s of [-1, 1]) g.add(at(cyl(0.06, 0.06, 2.7, 10, steelMat), -1.0 + s * 1.6, 1.37, d / 2 + 1.6));
    entrance(g, -1.0, d / 2 + 0.06, 2.2, 2.4);
    // illuminated chest X-ray panel, with the model's detection box
    const xr = canvasTex(512, 640, (c, W, Hh) => {
      c.fillStyle = '#05080b'; c.fillRect(0, 0, W, Hh);
      const gr = c.createRadialGradient(W / 2, Hh * 0.5, 40, W / 2, Hh * 0.5, W * 0.62);
      gr.addColorStop(0, 'rgba(120,150,170,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = gr; c.fillRect(0, 0, W, Hh);
      c.fillStyle = 'rgba(220,235,245,.5)'; c.fillRect(W / 2 - 14, 90, 28, 470);
      for (const s of [-1, 1]) {
        c.fillStyle = 'rgba(80,100,115,.55)';
        c.beginPath(); c.ellipse(W / 2 + s * 105, 320, 82, 175, s * 0.08, 0, Math.PI * 2); c.fill();
        c.strokeStyle = 'rgba(225,238,248,.5)'; c.lineCap = 'round';
        for (let i = 0; i < 8; i++) {
          const y = 150 + i * 46, spread = 150 + Math.sin((i / 7) * Math.PI) * 50;
          c.lineWidth = 9 - i * 0.5;
          c.beginPath(); c.moveTo(W / 2 + s * 16, y); c.bezierCurveTo(W / 2 + s * spread * 0.7, y - 28, W / 2 + s * spread * 1.15, y + 4, W / 2 + s * spread * 0.95, y + 52); c.stroke();
        }
        c.lineWidth = 9; c.beginPath(); c.moveTo(W / 2 + s * 18, 118); c.quadraticCurveTo(W / 2 + s * 120, 92, W / 2 + s * 205, 128); c.stroke();
      }
      c.fillStyle = 'rgba(235,240,245,.35)'; c.beginPath(); c.ellipse(W / 2 + 140, 430, 52, 46, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#ff9f43'; c.lineWidth = 6; c.strokeRect(W / 2 + 70, 365, 150, 140);
      c.fillStyle = '#ff9f43'; c.fillRect(W / 2 + 70, 330, 150, 36);
      c.fillStyle = '#1b1208'; c.font = '700 22px "Schibsted Grotesk", sans-serif'; c.fillText('Pneumonia', W / 2 + 82, 356);
      c.fillStyle = 'rgba(255,255,255,.85)'; c.font = '700 30px "Schibsted Grotesk", sans-serif'; c.fillText('AI chest X-ray screening', 34, 50);
      c.fillStyle = 'rgba(255,255,255,.55)'; c.font = '600 22px "Schibsted Grotesk", sans-serif'; c.fillText('Deep learning · CNN', 34, Hh - 30);
    });
    const panel = mesh(new T.PlaneGeometry(1.7, 2.12), new T.MeshStandardMaterial({ map: xr, emissiveMap: xr, emissive: 0xffffff, emissiveIntensity: 0.7, roughness: 0.3 }), false);
    g.add(at(box(1.86, 2.28, 0.1, darkMetal), 1.75, 2.55, d / 2 + 0.03));
    g.add(at(panel, 1.75, 2.55, d / 2 + 0.09));
    // red cross on the roof edge
    const cross = mat('#d8344a', { roughness: 0.5, emissive: 0x8a1022, emissiveIntensity: 0.25 });
    const cg = new T.Group(); cg.position.set(-w / 2 + 1.1, H + 0.95, d / 2 - 0.3);
    cg.add(box(0.9, 0.28, 0.12, cross), box(0.28, 0.9, 0.12, cross));
    g.add(cg);
    return g;
  }

  function buildLab(st) {
    const g = new T.Group();
    const { w, d } = st, H = 4.4;
    plinth(st, g);
    g.add(at(box(w, H, d, boxFacade(w, H, d, 2, 1.15, { base: '#e6e7e4', glass: ['#21384f', '#9db4cc'], frame: '#3b4652', winW: 0.78, winH: 0.62, bays: [{ c: 0.329, hw: 0.16, rows: 1 }], seed: 31 })), 0, H / 2, 0));
    g.add(at(box(w + 0.3, 0.3, d + 0.3, concrete), 0, H + 0.15, 0));
    g.add(at(mesh(new T.SphereGeometry(1.7, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), mat('#e9ecef', { roughness: 0.3, metalness: 0.55 })), 1.6, H + 0.3, -0.5));
    g.add(at(cyl(1.75, 1.75, 0.35, 40, concrete), 1.6, H + 0.45, -0.5));
    g.add(at(cyl(0.03, 0.04, 1.8, 6, steelMat), -2.6, H + 1.2, -1.4));
    const tip = mesh(new T.SphereGeometry(0.07, 10, 8), mat('#ff5a4f', { emissive: 0xff3b30, emissiveIntensity: 0.9 }), false);
    g.add(at(tip, -2.6, H + 2.12, -1.4));
    animators.push((t) => { tip.material.emissiveIntensity = Math.sin(t * 3) > 0.6 ? 1.2 : 0.15; });
    const pv = canvasTex(128, 96, (c, W, Hh) => {
      c.fillStyle = '#16243f'; c.fillRect(0, 0, W, Hh);
      c.strokeStyle = 'rgba(170,190,220,.45)'; c.lineWidth = 1.5;
      for (let x = 0; x <= W; x += W / 6) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, Hh); c.stroke(); }
      for (let y = 0; y <= Hh; y += Hh / 4) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    });
    const pvMat = new T.MeshStandardMaterial({ map: pv, roughness: 0.15, metalness: 0.6 });
    for (let i = 0; i < 3; i++) {
      const p = box(1.0, 0.05, 0.7, [steelMat, steelMat, pvMat, steelMat, steelMat, steelMat]);
      p.rotation.x = -0.45;
      g.add(at(p, -2.4 + i * 1.15, H + 0.55, 1.2));
    }
    entrance(g, -1.2, d / 2 + 0.06, 1.8, 2.3);
    g.add(at(box(2.6, 0.14, 1.0, concrete), -1.2, 2.45, d / 2 + 0.45));
    return g;
  }

  function buildObservatory(st) {
    const g = new T.Group();
    plinth(st, g);
    const H = 3.4;
    const wall = facade({ base: '#eceeee', glass: ['#21455a', '#a9cad8'], cols: 8, rows: 1, seed: 41, winW: 0.4, winH: 0.45 });
    wall.map.wrapS = T.RepeatWrapping;
    g.add(at(cyl(2.2, 2.3, H, 40, wall), 0, H / 2, 0));
    g.add(at(cyl(2.35, 2.35, 0.25, 40, concrete), 0, H + 0.12, 0));
    const domeG = new T.Group(); domeG.position.y = H + 0.25; g.add(domeG);
    domeG.add(mesh(new T.SphereGeometry(2.15, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), mat('#d9dee2', { roughness: 0.22, metalness: 0.85 })));
    const slit = box(0.55, 0.12, 2.2, mat('#1b232b'));
    slit.rotation.x = -0.6; domeG.add(at(slit, 0, 1.6, 0.9));
    animators.push((t) => { domeG.rotation.y = reduce ? 0 : Math.sin(t * 0.15) * 0.8; });
    entrance(g, 0, 2.2, 1.3, 2.2);
    const dish = new T.Group(); dish.position.set(3.1, 0, 0.6); g.add(dish);
    dish.add(at(cyl(0.08, 0.12, 1.6, 10, steelMat), 0, 0.8, 0));
    const head = new T.Group(); head.position.y = 1.7; dish.add(head);
    const bowl = mesh(new T.SphereGeometry(0.95, 32, 12, 0, Math.PI * 2, 0, 0.75), mat('#f2f4f5', { side: T.DoubleSide, roughness: 0.35, metalness: 0.2 }));
    bowl.rotation.x = -Math.PI / 2 - 0.7; head.add(bowl);
    head.add(at(cyl(0.02, 0.02, 0.9, 6, steelMat), 0, 0.3, 0.32));
    animators.push((t) => { head.rotation.y = reduce ? 0.4 : Math.sin(t * 0.3) * 1.2; });
    return g;
  }

  function buildCampus(st) {
    const g = new T.Group();
    const { w, d } = st, H = 4.2;
    plinth(st, g);
    g.add(at(box(w, H, d, boxFacade(w, H, d, 2, 1.2, { base: '#dccaa2', glass: ['#2b4351', '#b2c9d4'], frame: '#f1ebdd', winW: 0.5, winH: 0.62, bays: [{ c: 0.5, hw: 0.12, rows: 1 }], seed: 51, grain: 0.07 })), 0, H / 2, 0));
    const stone = detail(new T.MeshStandardMaterial({ color: '#efe8da', roughness: 0.8, envMapIntensity: 0.8 }), 1.4, 0.12, 9, 0.06);
    g.add(at(box(w + 0.3, 0.35, d + 0.3, stone), 0, H + 0.17, 0));
    for (let i = 0; i < 6; i++) g.add(at(cyl(0.19, 0.22, 3.5, 20, stone), -2.6 + i * 1.04, 1.95, d / 2 + 1.25));
    g.add(at(box(6.4, 0.35, 1.8, stone), 0, 3.85, d / 2 + 0.95));
    g.add(at(extrudeTri(6.6, 1.15, 1.7, stone), 0, 4.02, d / 2 + 0.95));
    for (let i = 0; i < 3; i++) g.add(at(box(6.4 - i * 0.4, 0.2, 0.5, stone), 0, i * 0.2, d / 2 + 2.15 - i * 0.4));
    g.add(at(box(1.6, 2.3, 0.2, mat('#4a3022', { roughness: 0.6 })), 0, 1.15, d / 2 + 0.05));
    g.add(at(cyl(0.04, 0.05, 3.2, 8, steelMat), w / 2 - 0.6, H + 1.9, -1.2));
    const flag = mesh(new T.PlaneGeometry(1.1, 0.65, 10, 1), mat('#b98a1c', { side: T.DoubleSide, roughness: 0.9 }), true, false);
    flag.position.set(w / 2 - 0.6 + 0.55, H + 3.1, -1.2);
    g.add(flag);
    const fp = flag.geometry.attributes.position;
    const fx = Array.from({ length: fp.count }, (_, i) => fp.getX(i));
    animators.push((t) => {
      if (reduce) return;
      const ts = stepT(t); for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin(ts * 4 + fx[i] * 4) * 0.08 * (fx[i] + 0.55));
      fp.needsUpdate = true;
    });
    return g;
  }

  function buildCollege(st) {
    const g = new T.Group();
    const { w, d } = st, H = 5.6;
    plinth(st, g);
    g.add(at(box(w, H, d, boxFacade(w, H, d, 3, 1.1, { base: '#e8dcc2', glass: ['#28404c', '#a9c0ca'], frame: '#6d4f36', winW: 0.56, winH: 0.58, bays: [{ c: 0.5, hw: 0.15, rows: 1 }], seed: 81, grain: 0.07, lit: 0.18 })), 0, H / 2, 0));
    g.add(at(box(w + 0.3, 0.3, d + 0.3, concrete), 0, H + 0.15, 0));
    // corridor balconies with railings
    const rail = mat('#3d7d5a', { roughness: 0.5, metalness: 0.3 });
    for (let f = 1; f < 3; f++) {
      const y = (H / 3) * f;
      g.add(at(box(w - 0.4, 0.14, 0.9, concrete), 0, y, d / 2 + 0.45));
      g.add(at(box(w - 0.4, 0.05, 0.05, rail), 0, y + 0.75, d / 2 + 0.88));
      for (let i = 0; i <= 14; i++) g.add(at(box(0.04, 0.72, 0.04, rail), -w / 2 + 0.2 + i * ((w - 0.4) / 14), y + 0.4, d / 2 + 0.88));
    }
    // clock tower over the entrance
    const tw = 1.9;
    g.add(at(box(tw, 2.2, tw, mat('#efe4cc', { roughness: 0.85 })), 0, H + 1.1, d / 2 - tw / 2));
    const spire = new T.ConeGeometry(1.45, 1.2, 4); spire.rotateY(Math.PI / 4);
    g.add(at(mesh(spire, mat('#7b3b2a', { roughness: 0.7 })), 0, H + 2.8, d / 2 - tw / 2));
    const clock = canvasTex(256, 256, (c, W) => {
      c.fillStyle = '#efe4cc'; c.fillRect(0, 0, W, W);
      c.fillStyle = '#fbf8f0'; c.beginPath(); c.arc(W / 2, W / 2, 108, 0, Math.PI * 2); c.fill();
      c.strokeStyle = '#3b2f25'; c.lineWidth = 8; c.stroke();
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.fillStyle = '#3b2f25'; c.fillRect(W / 2 + Math.sin(a) * 88 - 4, W / 2 - Math.cos(a) * 88 - 4, 8, 8); }
      c.lineCap = 'round'; c.lineWidth = 9; c.beginPath(); c.moveTo(W / 2, W / 2); c.lineTo(W / 2 + 40, W / 2 - 30); c.stroke();
      c.lineWidth = 6; c.beginPath(); c.moveTo(W / 2, W / 2); c.lineTo(W / 2 - 8, W / 2 - 80); c.stroke();
    });
    g.add(at(mesh(new T.PlaneGeometry(1.3, 1.3), new T.MeshStandardMaterial({ map: clock, roughness: 0.6 }), false), 0, H + 1.25, d / 2 + 0.01));
    entrance(g, 0, d / 2 + 0.06, 1.8, 2.3);
    return g;
  }

  function buildSchool(st) {
    const g = new T.Group();
    const { w, d } = st, H = 4.0;
    plinth(st, g);
    g.add(at(box(w, H, d, boxFacade(w, H, d, 2, 1.25, { base: '#e7bf6a', glass: ['#2c3d45', '#b3c6cc'], frame: '#f4efe3', winW: 0.56, winH: 0.6, bays: [{ c: 0.5, hw: 0.14, rows: 1 }], seed: 91, grain: 0.06, lit: 0.1 })), 0, H / 2, 0));
    // red clay tile hip roof
    const tiles = canvasTex(256, 256, (c, W, Hh) => {
      c.fillStyle = '#8f3c26'; c.fillRect(0, 0, W, Hh);
      const rnd = mulberry(9);
      for (let y = 0; y < Hh; y += 16) for (let x = (y / 16) % 2 ? -8 : 0; x < W; x += 16) {
        c.fillStyle = ['#a4482d', '#9a4229', '#b0553a', '#8d3a24'][Math.floor(rnd() * 4)];
        c.beginPath(); c.arc(x + 8, y + 10, 8, 0, Math.PI); c.fill();
      }
    });
    tiles.wrapS = tiles.wrapT = T.RepeatWrapping; tiles.repeat.set(6, 3);
    const roofG = new T.ConeGeometry(1, 1, 4, 1); roofG.rotateY(Math.PI / 4);
    const roof = mesh(roofG, new T.MeshStandardMaterial({ map: tiles, roughness: 0.8 }));
    roof.scale.set((w + 0.9) / Math.SQRT2, 1.7, (d + 0.9) / Math.SQRT2);
    g.add(at(roof, 0, H + 0.85, 0));
    g.add(at(box(w + 0.5, 0.16, d + 0.5, mat('#f4efe3')), 0, H + 0.05, 0));
    entrance(g, 0, d / 2 + 0.06, 1.7, 2.3);
    g.add(at(box(2.4, 0.14, 1.1, mat('#f4efe3')), 0, 2.55, d / 2 + 0.55));
    // basketball hoop in the yard
    const hoop = new T.Group(); hoop.position.set(w / 2 + 0.2, 0, d / 2 + 1.6);
    hoop.add(at(cyl(0.06, 0.07, 3.0, 10, mat('#3a4048', { metalness: 0.5, roughness: 0.4 })), 0, 1.5, 0));
    hoop.add(at(box(1.1, 0.75, 0.05, mat('#f6f6f4', { roughness: 0.4 })), 0, 3.0, 0.25));
    const ring = mesh(new T.TorusGeometry(0.2, 0.02, 8, 24), mat('#e2582b', { metalness: 0.4, roughness: 0.4 }));
    ring.rotation.x = Math.PI / 2; hoop.add(at(ring, 0, 2.78, 0.5));
    hoop.rotation.y = -Math.PI / 2;
    g.add(hoop);
    return g;
  }

  function buildLibrary(st) {
    const g = new T.Group();
    const { w, d } = st, H = 5.4;
    plinth(st, g);
    const bricks = ['#7d4a3a', '#8a5242', '#744334', '#93604c', '#6f3f31'];
    g.add(at(box(w, H, d, boxFacade(w, H, d, 2, 1.3, { brick: bricks, glass: ['#263a44', '#a6bcc6'], frame: '#f2eee6', winW: 0.5, winH: 0.66, bays: [{ c: 0.5, hw: 0.2, rows: 1 }], seed: 61, lit: 0.35 })), 0, H / 2, 0));
    const trim = mat('#f2eee6', { roughness: 0.7 });
    g.add(at(box(w + 0.3, 0.45, d + 0.3, trim), 0, H + 0.22, 0));
    g.add(at(box(w - 0.6, 0.16, 0.9, trim), 0, 2.75, d / 2 + 0.45));
    for (let i = 0; i < 13; i++) g.add(at(box(0.04, 0.6, 0.04, darkMetal), -w / 2 + 0.4 + i * ((w - 0.8) / 12), 3.15, d / 2 + 0.86));
    g.add(at(box(w - 0.6, 0.05, 0.05, darkMetal), 0, 3.45, d / 2 + 0.86));
    const awn = canvasTex(128, 64, (c, W, Hh) => { for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#efe9dc' : '#3f4b57'; c.fillRect((i * W) / 8, 0, W / 8, Hh); } });
    const aw = box(2.6, 0.06, 1.1, new T.MeshStandardMaterial({ map: awn, roughness: 0.95 }));
    aw.rotation.x = 0.35; g.add(at(aw, 0, 2.35, d / 2 + 0.5));
    g.add(at(box(1.5, 2.1, 0.2, mat('#3a2a22', { roughness: 0.6 })), 0, 1.05, d / 2 + 0.05));
    return g;
  }

  function buildStall() {
    const g = new T.Group();
    const plank = canvasTex(256, 64, (c, W, Hh) => {
      c.fillStyle = '#7a4e33'; c.fillRect(0, 0, W, Hh);
      const rnd = mulberry(4);
      for (let x = 0; x < W; x += 16) { c.fillStyle = `rgba(0,0,0,${0.1 + rnd() * 0.15})`; c.fillRect(x, 0, 2, Hh); c.fillStyle = `rgba(255,220,180,${rnd() * 0.08})`; c.fillRect(x + 2, 0, 14, Hh); }
      c.strokeStyle = 'rgba(40,20,10,.12)';
      for (let i = 0; i < 30; i++) { const y = rnd() * Hh; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(W * 0.3, y + 3, W * 0.6, y - 3, W, y); c.stroke(); }
    });
    plank.wrapS = T.RepeatWrapping; plank.repeat.set(4, 1);
    g.add(at(cyl(2.0, 2.0, 1.0, 40, new T.MeshStandardMaterial({ map: plank, roughness: 0.8 })), 0, 0.5, 0));
    g.add(at(cyl(2.15, 2.15, 0.1, 40, mat('#d9cdb8', { roughness: 0.5 })), 0, 1.05, 0));
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      g.add(at(cyl(0.06, 0.06, 2.7, 10, mat('#5b3a26', { roughness: 0.7 })), Math.sin(a) * 1.9, 1.35, Math.cos(a) * 1.9));
    }
    const fabric = canvasTex(512, 64, (c, W, Hh) => {
      for (let i = 0; i < 16; i++) { c.fillStyle = i % 2 ? '#efe6d6' : '#b5503a'; c.fillRect((i * W) / 16, 0, W / 16 + 1, Hh); }
      speckle(c, W, Hh, 900, 0.05, mulberry(2), 1);
    });
    const canopy = mesh(new T.SphereGeometry(2.95, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), new T.MeshStandardMaterial({ map: fabric, roughness: 0.95, side: T.DoubleSide }));
    canopy.scale.set(1, 0.34, 1); g.add(at(canopy, 0, 2.76, 0));
    g.add(at(cyl(0.08, 0.08, 0.3, 10, mat('#5b3a26')), 0, 3.85, 0));
    const valance = canvasTex(512, 32, (c, W, Hh) => { for (let i = 0; i < 32; i++) { c.fillStyle = i % 2 ? '#efe6d6' : '#b5503a'; c.fillRect((i * W) / 32, 0, W / 32 + 1, Hh); } });
    g.add(at(mesh(new T.CylinderGeometry(2.72, 2.72, 0.3, 48, 1, true), new T.MeshStandardMaterial({ map: valance, side: T.DoubleSide, roughness: 0.95 })), 0, 2.62, 0));
    const bulbs = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const b = mesh(new T.SphereGeometry(0.05, 8, 6), mat('#fff1c4', { emissive: 0xffd27a, emissiveIntensity: 1.2 }), false);
      g.add(at(b, Math.sin(a) * 2.74, 2.42, Math.cos(a) * 2.74)); bulbs.push(b);
    }
    const copper = mat('#b8693a', { roughness: 0.3, metalness: 0.85 });
    [[-0.7, -0.6], [0.1, -0.9], [0.8, -0.5]].forEach(([x, z]) => {
      g.add(at(cyl(0.13, 0.19, 0.3, 20, copper), x, 1.25, z));
      g.add(at(cyl(0.06, 0.13, 0.08, 20, copper), x, 1.44, z));
      g.add(at(mesh(new T.SphereGeometry(0.035, 10, 8), darkMetal), x, 1.5, z));
      const sp = cyl(0.02, 0.04, 0.28, 8, copper); sp.rotation.z = -0.9; g.add(at(sp, x + 0.22, 1.31, z));
    });
    const glassCup = new T.MeshStandardMaterial({ color: '#c58a4e', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 5; i++) g.add(at(cyl(0.05, 0.04, 0.11, 12, glassCup), -0.8 + i * 0.4, 1.16, 1.65));
    for (let i = -1; i <= 1; i++) {
      const a = i * 0.55;
      const s = new T.Group(); s.position.set(Math.sin(a) * 2.72, 0, Math.cos(a) * 2.72);
      s.add(at(cyl(0.26, 0.23, 0.08, 20, mat('#6e4630', { roughness: 0.6 })), 0, 0.6, 0));
      s.add(at(cyl(0.04, 0.05, 0.56, 8, darkMetal), 0, 0.28, 0));
      g.add(s);
    }
    const menu = canvasTex(256, 192, (c, W, Hh) => {
      c.fillStyle = '#1f2a24'; c.fillRect(0, 0, W, Hh);
      speckle(c, W, Hh, 600, 0.05, mulberry(8), 2);
      c.strokeStyle = '#7a5434'; c.lineWidth = 10; c.strokeRect(5, 5, W - 10, Hh - 10);
      c.fillStyle = '#f6efe2'; c.font = '700 34px "Schibsted Grotesk", sans-serif'; c.fillText('Chai', 26, 60);
      c.font = '600 24px "Schibsted Grotesk", sans-serif'; c.fillStyle = 'rgba(246,239,226,.85)';
      c.fillText('Cutting chai', 26, 108); c.fillText('Good ideas', 26, 146);
    });
    g.add(at(mesh(new T.PlaneGeometry(0.9, 0.68), new T.MeshStandardMaterial({ map: menu, side: T.DoubleSide, roughness: 0.9 })), -1.2, 1.55, 1.55));
    animators.push((t) => { bulbs.forEach((b, i) => { b.material.emissiveIntensity = 0.9 + 0.3 * Math.sin(t * 2 + i); }); });
    return g;
  }

  const BUILDERS = { tower: buildTower, lab: buildLab, workshop: buildWorkshop, clinic: buildClinic, observatory: buildObservatory,
    campus: buildCampus, college: buildCollege, school: buildSchool, library: buildLibrary, stall: buildStall };

  function buildSign(title, lines, num = '') {
    const g = new T.Group();
    for (const s of [-1, 1]) g.add(at(cyl(0.05, 0.05, 2.3, 10, steelMat), s * 1.25, 1.1, 0));
    const face = new T.MeshStandardMaterial({ map: signTex(title, lines, num), roughness: 0.75, metalness: 0 });
    const b = mesh(roundedBoxGeo(2.8, 1.53, 0.08, 0.035), [darkMetal, darkMetal, darkMetal, darkMetal, face, darkMetal]);
    g.add(at(b, 0, 1.6, 0));
    return g;
  }

  /* ------------------------------------------------------------------
     Planet
     ------------------------------------------------------------------ */
  const world = new T.Group();
  scene.add(world);
  const colliders = [];
  const pathPts = [];

  function buildTerrain() {
    const DETAIL = coarse ? 48 : 56;
    const ico = new T.IcosahedronGeometry(1, DETAIL);
    const geo = indexify(ico);
    ico.dispose();
    const p = geo.attributes.position;
    const n = p.count;
    const col = new Float32Array(n * 3);
    const d = V();
    const g1 = new T.Color('#5c9a3e'), g2 = new T.Color('#77b24d'), dry = new T.Color('#a8b05a'), soil = new T.Color('#9a7a52');
    const sand = new T.Color('#ead39f'), wet = new T.Color('#cdb27e'), deep = new T.Color('#8f8a6c');
    const c = new T.Color();
    for (let i = 0; i < n; i++) {
      d.fromBufferAttribute(p, i).normalize();
      const h = heightAt(d);
      p.setXYZ(i, d.x * (R + h), d.y * (R + h), d.z * (R + h));
      const n1 = noise(V(d.z * 2.2, d.x * 2.2, d.y * 2.2));
      const n2 = 0.5 + 0.5 * Math.sin(d.x * 13 + d.y * 7) * Math.sin(d.z * 11 - d.x * 5);
      c.copy(g1).lerp(g2, n1);
      if (n2 > 0.7) c.lerp(dry, (n2 - 0.7) * 1.8);
      if (n2 < 0.12) c.lerp(soil, (0.12 - n2) * 3);
      const as = angBetween(d, SEA);
      c.lerp(sand, 1 - smooth(SEA_R + 0.07, SEA_R + 0.14, as));
      c.lerp(wet, 1 - smooth(SEA_R - 0.1, SEA_R - 0.02, as));
      c.lerp(deep, 1 - smooth(SEA_R - 0.3, SEA_R - 0.12, as));
      // packed earth around buildings
      for (const st of STATIONS) { const a = angBetween(d, st.dir); if (a < st.pad + 0.05) c.lerp(soil, (1 - smooth(st.pad - 0.02, st.pad + 0.05, a)) * 0.35); }
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new T.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = mesh(geo, detail(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.5 }), 0.32, 0.2, 5, 0.03), false, true);
    m.name = 'terrain';
    world.add(m);
    return m;
  }

  function waterNormals(size = 128) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const g = c.getContext('2d'); const img = g.createImageData(size, size);
    const r = mulberry(99), waves = [];
    for (let i = 0; i < 18; i++) {
      let kx = Math.round((r() - 0.5) * 16), ky = Math.round((r() - 0.5) * 16);
      if (!kx && !ky) kx = 1;
      waves.push({ kx, ky, a: 1 / (1 + Math.hypot(kx, ky) * 0.35), p: r() * 6.283 });
    }
    const k = (2 * Math.PI) / size;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      let dx = 0, dy = 0;
      for (const w of waves) { const cs = Math.cos(k * (w.kx * x + w.ky * y) + w.p) * w.a; dx += cs * w.kx; dy += cs * w.ky; }
      const nx = -dx * 0.09, ny = -dy * 0.09, l = Math.hypot(nx, ny, 1);
      const o = (y * size + x) * 4;
      img.data[o] = (nx / l * 0.5 + 0.5) * 255; img.data[o + 1] = (ny / l * 0.5 + 0.5) * 255; img.data[o + 2] = (1 / l * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.colorSpace = T.NoColorSpace;
    return t;
  }

  function buildSea() {
    const nm = waterNormals();
    nm.repeat.set(40, 20);
    const water = mesh(new T.SphereGeometry(R - 0.28, 128, 80), new T.MeshStandardMaterial({
      color: '#3c9fc2', roughness: 0.16, metalness: 0, normalMap: nm, normalScale: new T.Vector2(0.25, 0.25),
      transparent: true, opacity: 0.94, envMapIntensity: 0.7
    }), false, true);
    world.add(water);
    animators.push((t) => { if (!reduce) { nm.offset.x = t * 0.006; nm.offset.y = t * 0.004; } });
    const foam = mesh(new T.SphereGeometry(R - 0.24, 160, 1, 0, Math.PI * 2, SEA_R - 0.115, 0.03),
      new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false }), false, false);
    foam.quaternion.setFromUnitVectors(Y, SEA);
    world.add(foam);
    animators.push((t) => { foam.material.opacity = 0.22 + 0.18 * Math.sin(t * 1.3); });
  }

  function buildPlaza() {
    const pavers = canvasTex(512, 512, (g, w, h) => {
      g.fillStyle = '#8a8378'; g.fillRect(0, 0, w, h);
      const rnd = mulberry(7);
      const tones = ['#bdb5a8', '#b3ab9e', '#c6bfb3', '#aaa294', '#b8ae9f'];
      const rows = 8, bh = h / rows;
      for (let r = 0; r < rows; r++) {
        const bw = w / (r % 2 ? 3 : 4);
        for (let x = -(r % 2) * bw * 0.5; x < w; x += bw) {
          g.fillStyle = tones[Math.floor(rnd() * tones.length)];
          g.fillRect(x + 2.5, r * bh + 2.5, bw - 5, bh - 5);
        }
      }
      speckle(g, w, h, 9000, 0.06, rnd, 2);
    });
    pavers.wrapS = pavers.wrapT = T.RepeatWrapping;
    pavers.repeat.set(26, 5);
    world.add(mesh(new T.SphereGeometry(R + PLAZA_H, 128, 14, 0, Math.PI * 2, 0, PLAZA_A),
      new T.MeshStandardMaterial({ map: pavers, roughness: 0.85, envMapIntensity: 0.7 }), false, true));
    const curb = mesh(new T.TorusGeometry(R * Math.sin(PLAZA_A) + 0.08, 0.2, 10, 160), concrete, false, true);
    curb.rotation.x = Math.PI / 2;
    curb.position.y = (R + 0.28) * Math.cos(PLAZA_A);
    world.add(curb);

    const f = new T.Group();
    const stone = detail(new T.MeshStandardMaterial({ color: '#d2cbbd', roughness: 0.75 }), 2, 0.14, 10, 0.08);
    f.add(at(cyl(1.5, 1.6, 0.55, 48, stone), 0, 0.27, 0));
    f.add(at(mesh(new T.CylinderGeometry(1.32, 1.32, 0.05, 48), new T.MeshStandardMaterial({ color: '#3b8c96', roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.88 }), false), 0, 0.5, 0));
    f.add(at(cyl(0.18, 0.24, 1.3, 20, stone), 0, 1.1, 0));
    f.add(at(cyl(0.6, 0.3, 0.25, 32, stone), 0, 1.78, 0));
    const jetMat = new T.MeshStandardMaterial({ color: '#dff4f7', transparent: true, opacity: 0.7, roughness: 0.05 });
    const drops = [];
    for (let i = 0; i < 14; i++) {
      const dm = mesh(new T.SphereGeometry(0.05, 8, 6), jetMat, false, false);
      f.add(dm); drops.push({ m: dm, a: (i / 14) * Math.PI * 2, o: i / 14 });
    }
    animators.push((t) => {
      drops.forEach((dp) => {
        const k = (t * 0.6 + dp.o) % 1;
        const r = 0.2 + k * 0.95;
        dp.m.position.set(Math.sin(dp.a) * r, 1.95 + Math.sin(k * Math.PI) * 0.55 - k * 1.3, Math.cos(dp.a) * r);
      });
    });
    placeOn(f, POLE, 0, Z, PLAZA_H);
    world.add(f);
    colliders.push({ dir: POLE.clone(), r: 1.75 / R });

    // lamps sit in the wide gaps between path entrances
    const phis = STATIONS.map((s) => ((s.phi % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)).sort((a, b) => a - b);
    phis.forEach((a, i) => {
      const b = i === phis.length - 1 ? phis[0] + 2 * Math.PI : phis[i + 1];
      if (b - a < 0.8) return;
      const lamp = new T.Group();
      lamp.add(at(cyl(0.03, 0.05, 2.5, 10, darkMetal), 0, 1.25, 0));
      lamp.add(at(cyl(0.14, 0.09, 0.05, 16, darkMetal), 0, 2.5, 0));
      lamp.add(at(mesh(new T.CylinderGeometry(0.09, 0.07, 0.22, 12), mat('#fff3d6', { emissive: 0xffd99a, emissiveIntensity: 0.7, roughness: 0.3 }), false), 0, 2.62, 0));
      placeOn(lamp, dirFrom(PLAZA_A - 0.012, (a + b) / 2), 0, POLE, PLAZA_H);
      world.add(lamp);
    });
    const wood = detail(new T.MeshStandardMaterial({ color: '#7a5638', roughness: 0.75 }), 3, 0.2, 14, 0.12);
    [0.45, 2.27, 3.2].forEach((phi) => {
      const b = new T.Group();
      for (let k = 0; k < 3; k++) b.add(at(box(1.8, 0.05, 0.14, wood), 0, 0.5, -0.17 + k * 0.17));
      for (let k = 0; k < 2; k++) b.add(at(box(1.8, 0.12, 0.04, wood), 0, 0.72 + k * 0.17, -0.25));
      for (const s of [-1, 1]) b.add(at(box(0.05, 0.5, 0.45, darkMetal), s * 0.8, 0.25, 0));
      placeOn(b, dirFrom(RING + 0.04, phi), 0, POLE, PLAZA_H);
      world.add(b);
    });
    const welcome = buildSign(P.name, [`${P.role}, ${P.company}`, 'Ten chapters. Start anywhere.'], 'hello, world');
    placeOn(welcome, dirFrom(PLAZA_A + 0.07, 0.46));
    world.add(welcome);
  }

  function buildPaths() {
    const tex = canvasTex(64, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, 0);
      gr.addColorStop(0, 'rgba(150,128,96,0)');
      gr.addColorStop(0.18, 'rgba(150,128,96,1)');
      gr.addColorStop(0.82, 'rgba(150,128,96,1)');
      gr.addColorStop(1, 'rgba(150,128,96,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const rnd = mulberry(3);
      g.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 700; i++) {
        const v = rnd();
        g.fillStyle = v > 0.66 ? 'rgba(92,76,58,.45)' : v > 0.33 ? 'rgba(196,178,148,.5)' : 'rgba(128,116,100,.5)';
        g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.6 + rnd() * 1.8, 0, 7); g.fill();
      }
    });
    tex.wrapT = T.RepeatWrapping;
    const m = new T.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 1, envMapIntensity: 0.5, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const WIDTH = 2.1;
    STATIONS.forEach((st, si) => {
      const a = toward(POLE, st.dir, PLAZA_A - 0.01);
      const b = offsetDir(st.dir, st.out.clone().multiplyScalar(st.d / 2 + st.front + 0.3));
      const total = angBetween(a, b);
      const N = Math.max(12, Math.round((total * R) / 0.6));
      const wigA = total * R > 18 ? 0.35 : 0.7;
      const pts = [];
      for (let i = 0; i <= N; i++) {
        const t = i / N;
        let p = toward(a, b, total * t);
        const side = V().crossVectors(p, tangentTo(p, b));
        const wig = Math.sin(t * Math.PI) * Math.sin(t * Math.PI * 2 + si * 1.7) * wigA;
        p = offsetDir(p, side.multiplyScalar(wig));
        pts.push(p);
        pathPts.push(p);
      }
      const pos = [], uv = [], idx = [];
      let run = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const nx = pts[Math.min(i + 1, pts.length - 1)], pv = pts[Math.max(i - 1, 0)];
        const tan = nx.clone().sub(pv); tan.sub(p.clone().multiplyScalar(p.dot(tan))).normalize();
        const side = V().crossVectors(p, tan).normalize();
        if (i > 0) run += angBetween(pts[i - 1], p) * R;
        for (const s of [-1, 1]) {
          const q = offsetDir(p, side.clone().multiplyScalar((s * WIDTH) / 2));
          const r = R + Math.max(groundAt(q), heightAt(q)) + 0.05;
          pos.push(q.x * r, q.y * r, q.z * r);
          uv.push(s < 0 ? 0 : 1, run / 4);
        }
        if (i < pts.length - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      const rib = new T.Mesh(g, m);
      rib.receiveShadow = true;
      rib.renderOrder = 1;
      world.add(rib);
    });
  }

  const stationGroups = [];
  function buildStations() {
    STATIONS.forEach((st) => {
      const g = BUILDERS[st.kind](st);
      g.traverse((o) => { if (o.isMesh) o.userData.station = st.id; });
      placeOn(g, st.dir, -0.05, POLE, 0.3);
      world.add(g);
      st.group = g;
      stationGroups.push(g);
      colliders.push({ dir: st.dir.clone(), r: st.rA });
      const sd = offsetDir(st.dir, st.out.clone().multiplyScalar(st.d / 2 + st.front + 1.0).add(st.side.clone().multiplyScalar(-(st.w / 2 + 0.9))));
      const sign = buildSign(st.sign[0], st.sign[1], st.num);
      placeOn(sign, sd);
      sign.traverse((o) => { if (o.isMesh) o.userData.station = st.id; });
      world.add(sign);
      stationGroups.push(sign);
    });
  }

  /* ---------- Nature ---------- */
  // Instanced scatter is split into six regions so frustum culling (camera + shadow) can skip the far side.
  const sectorOf = (d) => { const ax = Math.abs(d.x), ay = Math.abs(d.y), az = Math.abs(d.z); return ax > ay && ax > az ? (d.x > 0 ? 0 : 1) : ay > az ? (d.y > 0 ? 2 : 3) : (d.z > 0 ? 4 : 5); };
  const nearPath = (d, rad) => { for (let i = 0; i < pathPts.length; i++) if (angBetween(d, pathPts[i]) < rad) return true; return false; };
  const nearStation = (d, extra) => STATIONS.some((st) => angBetween(d, st.dir) < st.pad + extra);
  function randomDir() {
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    return V(s * Math.cos(a), u, s * Math.sin(a));
  }

  /** Wind sway for instanced foliage: everything above `base` (local y) drifts. */
  function windify(m, base, amp, key) {
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = timeU;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          float wph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.23 + instanceMatrix[3].y * 0.17;
          float wk = max(0.0, position.y - ${glsl(base)});
          transformed.x += sin(uTime * 1.3 + wph) * ${glsl(amp)} * wk;
          transformed.z += cos(uTime * 0.9 + wph * 1.7) * ${glsl(amp * 0.7)} * wk;
        #endif`);
    };
    m.customProgramCacheKey = () => key;
    return m;
  }

  function treeVariants() {
    const bark = '#7a5232';
    const out = [];
    // broadleaf trees
    [['#4f9a3c', 11], ['#5fae47', 23], ['#78b84a', 37]].forEach(([leaf, seed]) => {
      const r = mulberry(seed);
      const parts = [];
      const trunk = new T.CylinderGeometry(0.11, 0.19, 2.4, 9); trunk.translate(0, 1.2, 0);
      parts.push({ geo: trunk, color: bark });
      for (let k = 0; k < 2; k++) {
        const br = new T.CylinderGeometry(0.04, 0.08, 1.1, 6); br.translate(0, 0.55, 0);
        parts.push({ geo: br, color: bark, m: compose(V(0, 1.6 + k * 0.3, 0), new T.Quaternion().setFromEuler(new T.Euler(0.8 * (k ? 1 : -1), r() * 3, 0.5))) });
      }
      parts.push({ geo: blob(seed, 2, 0.1, 1.4, 0.55), color: leaf, m: compose(V(0, 3.1, 0), null, V(1.45, 1.15, 1.45)) });
      const n = 5 + Math.floor(r() * 2);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + r();
        const s = 0.7 + r() * 0.3;
        parts.push({ geo: blob(seed + k + 1, 1, 0.1, 1.6, 0.5), color: leaf, m: compose(V(Math.sin(a) * 0.95, 2.6 + r() * 0.9, Math.cos(a) * 0.95), null, V(s, s * 0.85, s)) });
      }
      out.push({ geo: mergeParts(parts, { ao: 0.5 }), r: 0.42 });
    });
    // conifer
    {
      const parts = [];
      const trunk = new T.CylinderGeometry(0.08, 0.15, 1.4, 8); trunk.translate(0, 0.7, 0);
      parts.push({ geo: trunk, color: bark });
      for (let i = 0; i < 5; i++) {
        const cg = indexify(new T.ConeGeometry(1.25 - i * 0.22, 1.5 - i * 0.12, 10, 1));
        const p = cg.attributes.position, v = V();
        for (let j = 0; j < p.count; j++) { v.fromBufferAttribute(p, j); const nn = noise(V(v.x * 3 + i, v.y * 3, v.z * 3)); v.x *= 0.88 + nn * 0.24; v.z *= 0.88 + nn * 0.24; p.setXYZ(j, v.x, v.y, v.z); }
        cg.computeVertexNormals();
        parts.push({ geo: cg, color: '#3f8a4a', m: compose(V(0, 1.4 + i * 0.66, 0)) });
      }
      out.push({ geo: mergeParts(parts, { ao: 0.55 }), r: 0.36 });
    }
    return out;
  }

  function palmGeos() {
    const trunkParts = [];
    let top = V(0, 0, 0);
    const segQ = new T.Quaternion();
    for (let i = 0; i < 8; i++) {
      const g = new T.CylinderGeometry(0.12 - i * 0.006, 0.15 - i * 0.006, 0.56, 10);
      segQ.setFromAxisAngle(Z, -i * 0.06);
      const center = top.clone().add(V(0, 0.28, 0).applyQuaternion(segQ));
      trunkParts.push({ geo: g, color: i % 2 ? '#7d6650' : '#6d5743', m: compose(center, segQ.clone()) });
      top = top.clone().add(V(0, 0.54, 0).applyQuaternion(segQ));
    }
    for (let i = 0; i < 3; i++) trunkParts.push({ geo: new T.SphereGeometry(0.11, 10, 8), color: '#4a3a24', m: compose(top.clone().add(V(Math.sin(i * 2.1) * 0.12, -0.1, Math.cos(i * 2.1) * 0.12))) });
    // fronds: bent strips with an alpha-tested leaflet texture
    const fronds = [];
    for (let i = 0; i < 9; i++) {
      const pg = new T.PlaneGeometry(0.9, 1, 1, 12);
      const p = pg.attributes.position;
      const L = 2.2 + (i % 3) * 0.2;
      for (let j = 0; j < p.count; j++) {
        const x = p.getX(j), t = p.getY(j) + 0.5;
        p.setXYZ(j, t * L, 0.55 * t - 1.25 * t * t + Math.abs(x) * 0.3, x * (1 - t * 0.4));
      }
      pg.computeVertexNormals();
      fronds.push({ geo: pg, color: '#ffffff', m: compose(top.clone(), new T.Quaternion().setFromEuler(new T.Euler(0, (i / 9) * Math.PI * 2 + i * 0.2, 0))) });
    }
    return { trunk: mergeParts(trunkParts), fronds: mergeParts(fronds) };
  }
  function frondTex() {
    return canvasTex(128, 512, (c, W, H) => {
      c.clearRect(0, 0, W, H);
      c.lineCap = 'round';
      for (let y = H - 10; y > 14; y -= 7) {
        const t = 1 - y / H;
        const len = Math.sin(Math.min(1, t * 1.2) * Math.PI) * (W / 2 - 4) + 6;
        const shade = 70 + Math.floor(t * 30);
        c.strokeStyle = `rgb(${shade - 25},${shade + 50},${shade - 35})`;
        c.lineWidth = 3.4;
        c.beginPath(); c.moveTo(W / 2, y); c.quadraticCurveTo(W / 2 - len * 0.6, y - 6, W / 2 - len, y - 16); c.stroke();
        c.beginPath(); c.moveTo(W / 2, y); c.quadraticCurveTo(W / 2 + len * 0.6, y - 6, W / 2 + len, y - 16); c.stroke();
      }
      c.strokeStyle = '#6f6a3c'; c.lineWidth = 4; c.beginPath(); c.moveTo(W / 2, H); c.lineTo(W / 2, 8); c.stroke();
    });
  }

  function buildNature() {
    const greensTint = ['#ffffff', '#eef3e2', '#f6f1d8', '#e3ece4', '#dfe7cf'].map((c) => new T.Color(c));
    // --- trees ---
    const variants = treeVariants();
    const spots = [];
    const want = coarse ? 150 : 210;
    for (let tries = 0; tries < 9000 && spots.length < want; tries++) {
      const d = randomDir();
      const ap = angBetween(d, POLE);
      if (ap < PLAZA_A + 0.12) continue;
      if (angBetween(d, SEA) < SEA_R + 0.16) continue;
      if (nearStation(d, 0.06)) continue;
      if (nearPath(d, 2.6 / R)) continue;
      if (rand() > 0.12 + smooth(0.3, 1.3, ap) * 0.88) continue;
      if (spots.some((t) => angBetween(t.d, d) < 1.9 / R)) continue;
      spots.push({ d, s: rr(0.75, 1.2), v: ap > 1.7 && rand() < 0.5 ? 3 : Math.floor(rand() * (rand() < 0.25 ? 4 : 3)) });
    }
    const leafMat = detail(windify(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.5 }), 1.6, 0.035, 'wind-tree'), 1.1, 0.16, 9, 0.03);
    variants.forEach((v, vi) => {
      for (let sec = 0; sec < 6; sec++) {
        const list = spots.filter((s) => s.v === vi && sectorOf(s.d) === sec);
        if (!list.length) continue;
        const im = new T.InstancedMesh(v.geo, leafMat, list.length);
        list.forEach((t, i) => {
          im.setMatrixAt(i, surfaceMatrix(t.d, -0.1, rand() * 6.28, V(t.s, t.s * rr(0.9, 1.2), t.s)));
          im.setColorAt(i, pick(greensTint).clone().multiplyScalar(rr(0.85, 1.05)));
          colliders.push({ dir: t.d, r: (v.r * t.s) / R });
        });
        im.castShadow = true; im.receiveShadow = true;
        if (im.instanceColor) im.instanceColor.needsUpdate = true;
        world.add(im);
      }
    });

    // --- palms around the beach ---
    const pg = palmGeos();
    const palmSpots = [];
    for (let tries = 0; tries < 4000 && palmSpots.length < 22; tries++) {
      const d = randomDir();
      const as = angBetween(d, SEA);
      if (as < SEA_R + 0.02 || as > SEA_R + 0.2) continue;
      if (nearStation(d, 0.02) || nearPath(d, 1.8 / R)) continue;
      if (palmSpots.some((p) => angBetween(p, d) < 1.6 / R)) continue;
      palmSpots.push(d);
    }
    [-1, 1].forEach((s) => palmSpots.push(offsetDir(chai.dir, chai.side.clone().multiplyScalar(s * 3.6).add(chai.out.clone().multiplyScalar(-1.2)))));
    const trunkM = new T.InstancedMesh(pg.trunk, detail(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), 4, 0.2, 18, 0.2), palmSpots.length);
    const frondM = new T.InstancedMesh(pg.fronds, windify(new T.MeshStandardMaterial({ map: frondTex(), alphaTest: 0.45, side: T.DoubleSide, roughness: 0.8, envMapIntensity: 0.6 }), 3.0, 0.07, 'wind-palm'), palmSpots.length);
    palmSpots.forEach((d, i) => {
      const s = rr(0.9, 1.25);
      const m = surfaceMatrix(d, -0.05, rand() * 6.28, V(s, s, s));
      trunkM.setMatrixAt(i, m); frondM.setMatrixAt(i, m);
      colliders.push({ dir: d, r: 0.4 / R });
    });
    [trunkM, frondM].forEach((m) => { m.castShadow = true; m.receiveShadow = true; world.add(m); });

    function scatter(count, ok) {
      const out = [];
      for (let tries = 0; tries < count * 12 && out.length < count; tries++) { const d = randomDir(); if (ok(d)) out.push(d); }
      return out;
    }
    const onGrass = (d, pathR) => angBetween(d, POLE) > PLAZA_A + 0.03 && angBetween(d, SEA) > SEA_R + 0.1 && !nearStation(d, -0.01) && !nearPath(d, pathR / R);

    // --- bushes ---
    const bushD = scatter(coarse ? 90 : 140, (d) => onGrass(d, 1.8));
    const bushes = new T.InstancedMesh(blob(5, 2, 0.28, 2.2, 0.35), detail(new T.MeshStandardMaterial({ roughness: 0.9, envMapIntensity: 0.6 }), 1.5, 0.35, 11, 0.25), bushD.length);
    const bushC = ['#3b5a26', '#45662b', '#4f6e30', '#34502a'].map((c) => new T.Color(c));
    bushD.forEach((d, i) => {
      const s = rr(0.35, 0.7);
      bushes.setMatrixAt(i, surfaceMatrix(d, s * 0.2, rand() * 6, V(s * 1.2, s * 0.85, s)));
      bushes.setColorAt(i, pick(bushC).clone().multiplyScalar(rr(0.85, 1.05)));
    });
    bushes.castShadow = true; bushes.receiveShadow = true; world.add(bushes);

    // --- rocks ---
    const rockD = scatter(34, (d) => onGrass(d, 1.6) || (angBetween(d, SEA) > SEA_R - 0.02 && angBetween(d, SEA) < SEA_R + 0.12));
    const rocks = new T.InstancedMesh(blob(77, 2, 0.38, 1.4, 0.3), detail(new T.MeshStandardMaterial({ roughness: 0.85, envMapIntensity: 0.7 }), 2.5, 0.4, 14, 0.2), rockD.length);
    const rockC = ['#8e8a80', '#7d7a72', '#9a958a', '#857f74'].map((c) => new T.Color(c));
    rockD.forEach((d, i) => { const s = rr(0.2, 0.6); rocks.setMatrixAt(i, surfaceMatrix(d, s * 0.1, rand() * 6, V(s * 1.3, s * 0.75, s))); rocks.setColorAt(i, pick(rockC)); });
    rocks.castShadow = true; rocks.receiveShadow = true; world.add(rocks);

    // --- wildflowers (sparse, muted) ---
    const flowerD = scatter(coarse ? 160 : 260, (d) => onGrass(d, 1.3));
    const flowers = new T.InstancedMesh(new T.SphereGeometry(0.06, 8, 6), new T.MeshStandardMaterial({ roughness: 0.7 }), flowerD.length);
    const petals = ['#f4f1e6', '#e9cf5a', '#d98a9c', '#e3a35b', '#f4f1e6'].map((c) => new T.Color(c));
    flowerD.forEach((d, i) => { flowers.setMatrixAt(i, surfaceMatrix(d, 0.26, 0, V(1, 0.7, 1))); flowers.setColorAt(i, pick(petals)); });
    world.add(flowers);

    // --- grass blades: tapered, curved, darker at the root ---
    const grassD = scatter(coarse ? 1100 : 1800, (d) => onGrass(d, 1.2));
    const bladeGeo = (() => {                // a clay tuft: three rounded spikes pressed together
      const parts = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5, lean = 0.28 + (i % 2) * 0.12, hgt = 0.1 + i * 0.025;
        const sp = new T.SphereGeometry(1, 6, 4); sp.translate(0, 1, 0);
        parts.push({ geo: sp, color: '#ffffff', m: compose(V(Math.sin(a) * 0.045, 0, Math.cos(a) * 0.045), new T.Quaternion().setFromEuler(new T.Euler(Math.cos(a) * lean, 0, -Math.sin(a) * lean)), V(0.055, hgt, 0.055)) });
      }
      return mergeParts(parts, { ao: 0.42 });
    })();
    const grassMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.4 });
    grassMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = timeU;
      sh.vertexShader = 'uniform float uTime;\n' + sh.vertexShader.replace('#include <begin_vertex>',
        `#include <begin_vertex>
         #ifdef USE_INSTANCING
           float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5 + instanceMatrix[3].y * 0.3;
           float sw = sin(uTime * 1.6 + ph) * 0.1 * position.y;
           transformed.x += sw; transformed.z += sw * 0.6;
           // blades right in front of the lens shrink away instead of filling the frame
           vec3 gwp = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
           transformed *= smoothstep(1.4, 3.2, distance(gwp, cameraPosition));
         #endif`);
    };
    grassMat.customProgramCacheKey = () => 'grass-sway';
    const per = 1;
    const gq = new T.Quaternion();
    const grassC = ['#5fa03f', '#6db24a', '#57943a', '#86ba52', '#64a644'].map((c) => new T.Color(c));
    for (let sec = 0; sec < 6; sec++) {
      const list = grassD.filter((d) => sectorOf(d) === sec);
      if (!list.length) continue;
      const grass = new T.InstancedMesh(bladeGeo, grassMat, list.length * per);
      let gi = 0;
      list.forEach((d) => {
        const base = surfaceMatrix(d, -0.03, rand() * 6, V(1, 1, 1));
        const c = pick(grassC).clone().multiplyScalar(rr(0.9, 1.1));
        for (let k = 0; k < per; k++) {
          const s = rr(0.7, 1.2);
          gq.setFromEuler(new T.Euler(rr(-0.3, 0.3), rand() * 6.28, rr(-0.3, 0.3)));
          grass.setMatrixAt(gi, base.clone().multiply(compose(V(rr(-0.22, 0.22), 0, rr(-0.22, 0.22)), gq, V(s, s * rr(0.8, 1.4), s))));
          grass.setColorAt(gi, c);
          gi++;
        }
      });
      grass.receiveShadow = true;
      if (grass.instanceColor) grass.instanceColor.needsUpdate = true;
      world.add(grass);
    }
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
    if (bushes.instanceColor) bushes.instanceColor.needsUpdate = true;
  }

  function buildSky() {
    // puffy clay clouds: a few squashed balls pressed together
    const puff = (seed) => {
      const r = mulberry(seed), parts = [], n = 6;
      for (let k = 0; k < n; k++) {
        const sc = 0.75 + r() * 0.55;
        parts.push({ geo: new T.SphereGeometry(1, 16, 12), color: '#ffffff', m: compose(V((k - (n - 1) / 2) * 0.82 + (r() - 0.5) * 0.3, Math.sin((k / (n - 1)) * Math.PI) * 0.45 + (r() - 0.5) * 0.25, (r() - 0.5) * 0.7), null, V(sc, sc * 0.8, sc)) });
      }
      return mergeParts(parts, { ao: 0.22 });
    };
    const cloudGeos = [puff(3), puff(8), puff(15)];
    const cloudMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, emissive: 0xffffff, emissiveIntensity: 0.2, fog: false });
    const cloudRig = new T.Group();
    world.add(cloudRig);
    for (let i = 0; i < 12; i++) {
      const c = new T.Mesh(cloudGeos[i % 3], cloudMat);
      const d = randomDir();
      if (Math.abs(d.y) > 0.95) d.y *= 0.7;
      d.normalize();
      c.position.copy(d).multiplyScalar(R + rr(12, 16));
      c.quaternion.copy(frameQ(d, POLE));
      c.scale.setScalar(rr(1.1, 1.7));
      cloudRig.add(c);
    }
    animators.push((t, dt) => { if (!reduce) cloudRig.rotation.y += dt * 0.01; });

    const wingGeo = new T.BufferGeometry();
    wingGeo.setAttribute('position', new T.Float32BufferAttribute([0, 0, -0.12, 0, 0, 0.12, 0.55, 0.02, 0.02], 3));
    wingGeo.computeVertexNormals();
    const birdMat = new T.MeshBasicMaterial({ color: '#2b2d33', side: T.DoubleSide });
    for (let f = 0; f < 3; f++) {
      const pivot = new T.Group();
      pivot.quaternion.setFromEuler(new T.Euler(rand() * 6, rand() * 6, rand() * 6));
      world.add(pivot);
      const birds = [];
      for (let b = 0; b < 6; b++) {
        const bird = new T.Group();
        const row = Math.ceil(b / 2), side = b % 2 ? 1 : -1;
        bird.position.set(row * 0.9, R + 12.5 + rr(-0.3, 0.3), b === 0 ? 0 : side * row * 0.8);
        bird.rotation.y = -Math.PI / 2;
        const L = new T.Mesh(wingGeo, birdMat), Rw = new T.Mesh(wingGeo, birdMat);
        Rw.scale.x = -1;
        bird.add(L, Rw);
        pivot.add(bird);
        birds.push({ L, Rw, ph: rand() * 6 });
      }
      const speed = rr(0.05, 0.08);
      const baseQ = pivot.quaternion.clone(), qz = new T.Quaternion();
      animators.push((t) => {
        const ts = stepT(t);
        pivot.quaternion.copy(baseQ).multiply(qz.setFromAxisAngle(Z, ts * speed));
        birds.forEach((b, k) => { const a = reduce ? 0.3 : Math.sin(t * 9 + b.ph + k) * 0.6; b.L.rotation.z = a; b.Rw.rotation.z = -a; });
      });
    }
  }

  function buildHalo() {
    const tex = canvasTex(256, 256, (g, w, h) => {
      const gr = g.createRadialGradient(w / 2, h / 2, w * 0.3, w / 2, h / 2, w / 2);
      gr.addColorStop(0, 'rgba(200,225,245,0.0)');
      gr.addColorStop(0.42, 'rgba(210,232,248,0.6)');
      gr.addColorStop(1, 'rgba(210,232,248,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
    const s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.9, fog: false }));
    s.scale.set(R * 3.1, R * 3.1, 1);
    s.renderOrder = -1;
    scene.add(s);
    return s;
  }

  /* ------------------------------------------------------------------
     Avatar: a rigged 3D character (js/avatar.js + js/avatar-model.js,
     CC0 models and animations by Quaternius, styled in code; no photo).
     All motion is continuous (no stepped / on-twos timing).
     ------------------------------------------------------------------ */
  const stepT = (t) => (reduce ? 0 : t);

  // paper dust puffs (running footfalls, landings)
  const puffs = [];
  function buildPuffs() {
    const tex = canvasTex(128, 128, (c) => {
      for (const [x, y, r] of [[52, 70, 34], [84, 62, 30], [30, 80, 22], [72, 84, 26]]) {
        c.fillStyle = '#fbfaf6'; c.beginPath(); c.arc(x, y, r + 5, 0, 7); c.fill();
      }
      for (const [x, y, r] of [[52, 70, 34], [84, 62, 30], [30, 80, 22], [72, 84, 26]]) {
        c.fillStyle = '#dcd0b6'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
      }
    });
    for (let i = 0; i < 14; i++) {
      const sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sp.visible = false; sp.renderOrder = 30; world.add(sp);
      puffs.push({ sp, age: 9, life: 0.5 });
    }
  }
  function puff(up, n) {
    if (reduce) return;
    const f = fwdOf(player.q), side = V().crossVectors(up, f).normalize();
    for (let i = 0; i < n; i++) {
      const pf = puffs.find((x) => x.age >= x.life);
      if (!pf) return;
      pf.sp.position.copy(up).multiplyScalar(R + groundAt(up) + 0.08)
        .addScaledVector(f, -0.2 + Math.random() * 0.15).addScaledVector(side, (Math.random() - 0.5) * 0.5);
      pf.age = 0; pf.sp.visible = true; pf.sp.scale.set(0.12, 0.11, 1); pf.sp.material.opacity = 1;
    }
  }
  function updatePuffs(dt, stepped) {
    for (const pf of puffs) {
      if (pf.age >= pf.life) { pf.sp.visible = false; continue; }
      pf.age += dt;
      if (stepped) { const k = pf.age / pf.life; const sc = 0.12 + k * 0.32; pf.sp.scale.set(sc, sc * 0.93, 1); pf.sp.material.opacity = 1 - k * k; }
    }
  }

  // paper butterflies, flapping on twos
  const flyers = [];
  function buildButterflies() {
    const wingTex = (fill, spot) => canvasTex(128, 128, (c) => {
      const shape = (pad) => {
        c.beginPath(); c.ellipse(66, 48, 56 + pad, 40 + pad, -0.35, 0, 7); c.fill();
        c.beginPath(); c.ellipse(52, 96, 38 + pad, 26 + pad, 0.45, 0, 7); c.fill();
      };
      c.fillStyle = '#fbfaf6'; shape(7);
      c.fillStyle = fill; shape(0);
      c.fillStyle = spot;
      c.beginPath(); c.ellipse(98, 34, 13, 10, 0, 0, 7); c.fill();
      c.beginPath(); c.ellipse(70, 104, 8, 6, 0, 0, 7); c.fill();
    });
    const texes = [wingTex('#e8902f', '#2c2118'), wingTex('#f2d45c', '#5a4a2a'), wingTex('#7fb6d9', '#1f3446')];
    const wingGeo = new T.PlaneGeometry(0.24, 0.24); wingGeo.rotateX(-Math.PI / 2); wingGeo.translate(0.12, 0, 0);
    const bodyM = mat('#2a2520');
    for (let i = 0; i < 12; i++) {
      let anchor = null;
      for (let tries = 0; tries < 200 && !anchor; tries++) {
        const d = randomDir();
        const ap = angBetween(d, POLE);
        if (ap < PLAZA_A + 0.05 || ap > 1.15 || angBetween(d, SEA) < SEA_R + 0.1 || nearStation(d, 0.02)) continue;
        anchor = d;
      }
      if (!anchor) continue;
      const m = new T.MeshStandardMaterial({ map: texes[i % 3], transparent: true, alphaTest: 0.1, side: T.DoubleSide, roughness: 0.9, emissive: 0xffffff, emissiveMap: texes[i % 3], emissiveIntensity: 0.25 });
      const grp = new T.Group();
      const L = new T.Mesh(wingGeo, m), Rw = new T.Mesh(wingGeo, m);
      Rw.scale.x = -1;
      grp.add(L, Rw, at(mesh(new T.CapsuleGeometry(0.012, 0.09, 3, 6), bodyM, false, false), 0, 0, 0));
      grp.children[2].rotation.x = Math.PI / 2;
      grp.scale.setScalar(0.8);
      world.add(grp);
      const e1 = tangentTo(anchor, POLE), e2 = V().crossVectors(anchor, e1);
      flyers.push({ grp, L, Rw, anchor, e1, e2, ph: rand() * 6.28, sp: rr(0.5, 0.9) });
    }
    const at_ = (f, ts) => {
      const off = f.e1.clone().multiplyScalar(Math.sin(ts * f.sp + f.ph) * 1.6).addScaledVector(f.e2, Math.sin(ts * f.sp * 1.6 + f.ph * 2) * 1.1);
      const d = offsetDir(f.anchor, off);
      return d.multiplyScalar(R + heightAt(d) + 0.75 + 0.35 * Math.sin(ts * 1.7 + f.ph));
    };
    animators.push((t) => {
      const ts = reduce ? 0 : t;
      flyers.forEach((f, k) => {
        const pos = at_(f, ts), nxt = at_(f, ts + 0.15);
        f.grp.position.copy(pos);
        f.grp.quaternion.copy(frameQ(pos.clone().normalize(), nxt));
        const flap = reduce ? 0.5 : 0.62 + 0.55 * Math.sin(t * 24 + k * 1.7);
        f.L.rotation.z = flap; f.Rw.rotation.z = -flap;
      });
    });
  }

  /* ------------------------------------------------------------------
     Build everything (after the brand fonts are ready for canvas text)
     ------------------------------------------------------------------ */
  let avatar, halo, terrainMesh;
  const bootT = {};
  const fontReady = Promise.race([
    Promise.all([document.fonts.load('800 64px "Schibsted Grotesk"'), document.fonts.load('600 34px "Schibsted Grotesk"'), document.fonts.load('500 40px "IBM Plex Mono"')]).catch(() => {}),
    new Promise((r) => setTimeout(r, 1600))
  ]);

  function buildWorld() {
    const steps = [['paths', buildPaths], ['terrain', () => { terrainMesh = buildTerrain(); }], ['sea', buildSea], ['plaza', buildPlaza],
      ['stations', buildStations], ['nature', buildNature], ['sky', buildSky], ['halo', () => { halo = buildHalo(); }], ['life', () => { buildPuffs(); buildButterflies(); }]];
    for (const [k, fn] of steps) { const t = performance.now(); fn(); bootT[k] = Math.round(performance.now() - t); }
  }

  /* ------------------------------------------------------------------
     Player + camera state
     ------------------------------------------------------------------ */
  const player = { q: new T.Quaternion(), speed: 0, phase: 0, sitK: 0, sitting: false, act: null, air: 0, vy: 0, talkUntil: 0, idleT: 0, nextIdle: 9, faceCamAt: Infinity };
  const cam = { q: new T.Quaternion(), dist: coarse ? 8.6 : 7.6, pitch: 0.34 };
  const upOf = (q) => Y.clone().applyQuaternion(q);
  const fwdOf = (q) => Z.clone().applyQuaternion(q);

  function setPlayer(dir, faceTarget) {
    player.q.copy(frameQ(dir, faceTarget));
    cam.q.copy(player.q);
  }
  function yawToward(q, target, maxStep) {
    const up = upOf(q), f = fwdOf(q);
    const d = target.clone().sub(up.clone().multiplyScalar(up.dot(target)));
    if (d.lengthSq() < 1e-12) return 0;
    d.normalize();
    const a = Math.atan2(up.dot(V().crossVectors(f, d)), f.dot(d));
    const s = maxStep == null ? a : clamp(a, -maxStep, maxStep);
    q.premultiply(new T.Quaternion().setFromAxisAngle(up, s));
    return a;
  }
  function rotateBoth(Q) { player.q.premultiply(Q); cam.q.premultiply(Q); }
  function resolveCollisions() {
    const up = upOf(player.q);
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      const a = angBetween(up, c.dir);
      if (a < c.r && a > 1e-6) {
        const nd = toward(c.dir, up, c.r);
        rotateBoth(new T.Quaternion().setFromUnitVectors(up, nd));
        up.copy(nd);
      }
    }
    const as = angBetween(up, SEA);
    const lim = SEA_R - 0.1;
    if (as < lim) rotateBoth(new T.Quaternion().setFromUnitVectors(up, toward(SEA, up, lim)));
  }

  /* ------------------------------------------------------------------
     App state
     ------------------------------------------------------------------ */
  let state = 'intro';
  let viewBlend = 0;
  let introK = 1;
  let focusK = 0;
  let cardSt = null;
  let auto = null;
  let lastDrag = -10;
  let elapsed = 0;
  let hintShown = false;
  const orbit = { dir: dirFrom(0.95, 0.55), zoom: 1 };
  const keys = new Set();
  const joy = { id: null, x: 0, y: 0, cx: 0, cy: 0 };
  const tweens = new Set();

  function tween(dur, fn, done, ease = easeIO) {
    const tw = { t: 0, dur: reduce ? 0.0001 : dur, fn, done, ease, dead: false };
    tweens.add(tw);
    return tw;
  }
  function killTween(tw) { if (tw) { tw.dead = true; tweens.delete(tw); } }

  /* ------------------------------------------------------------------
     DOM: intro, HUD, dock, pins, card
     ------------------------------------------------------------------ */
  const body = document.body;
  $('#introKicker').textContent = `${P.role} at ${P.company} · Bengaluru`;
  $('#introTitle').textContent = `Hi, I'm ${P.firstName}.`;
  $('#introSub').textContent = "I build mobile apps, computer vision systems and software for robots. This small planet is my portfolio. Walk around: every building is a chapter of my work, and the chai stall is where we talk.";
  $('#brandMark').textContent = P.firstName.charAt(0);
  $('#brandName').textContent = P.name;
  $('#brandRole').textContent = `${P.role}, ${P.company}`;

  const dock = $('#dock');
  STATIONS.forEach((st) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.id = st.id;
    b.innerHTML = `<span class="n">${st.num}</span>${esc(st.short)}`;
    b.addEventListener('click', () => visit(st));
    dock.appendChild(b);
    st.dockBtn = b;
  });

  const pins = $('#pins');
  STATIONS.forEach((st) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'pin';
    b.tabIndex = -1;
    b.innerHTML = `<i>${st.num}</i>${esc(st.short)}`;
    b.addEventListener('click', () => visit(st));
    pins.appendChild(b);
    st.pin = b;
  });

  const hint = $('#hint'), prompt = $('#prompt'), card = $('#card'), cardBody = $('#cardBody'), toastEl = $('#toast');
  let toastT;
  function toast(msg) {
    toastEl.textContent = msg; toastEl.classList.add('is-on');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('is-on'), 2200);
  }
  let hintT;
  function showHint() {
    hint.innerHTML = coarse
      ? "Drag on the left side to walk. Tap a building and I'll take you there."
      : "<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> to walk, <kbd>Shift</kbd> to run, <kbd>Space</kbd> to jump. Or just click a building.";
    hint.classList.add('is-on');
    clearTimeout(hintT); hintT = setTimeout(() => hint.classList.remove('is-on'), 7000);
  }

  /* ---------- Card content ----------
     Written in first person, from the facts in content.js. Each card:
     chapter number, title, one honest line, then a few short sections. */
  const tagList = (arr) => `<ul class="c-tags">${arr.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const line = (arr) => `<ul class="c-line">${arr.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const list = (arr) => `<ul class="c-list">${arr.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
  const para = (t) => `<p class="c-p">${esc(t)}</p>`;
  const sec = (t) => `<h3 class="c-h">${esc(t)}</h3>`;
  const dash = (p) => p.replace(/\s*[—–-]\s*/, ' – ');
  const entry = (title, when, text) => `<article class="c-role"><h4>${esc(title)}</h4><span class="when">${esc(when)}</span>${text ? `<p>${esc(text)}</p>` : ''}</article>`;
  const roleBlock = (r) => entry(r.role, dash(r.period), r.summary);
  const head = (st, label, title, sub) =>
    `<p class="c-kicker">${st.num} / ${esc(label)}</p><h2 class="c-title" id="cardTitle" tabindex="-1">${esc(title)}</h2>${sub ? `<p class="c-sub">${esc(sub)}</p>` : ''}`;
  const SKILL_HEAD = { 'Apps & backend': 'Apps and backend', 'AI & vision': 'AI and vision', 'Robotics & research': 'Robotics and research', 'Languages': 'Languages I speak' };

  const steps = (rows) => `<ol class="c-steps">${rows.map(([k, v]) => `<li><b>${esc(k)}</b><span>${esc(v)}</span></li>`).join('')}</ol>`;
  const defs = (rows) => `<dl class="c-defs">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  const refs = (label, ids) => `<p class="c-refs"><span>${esc(label)}</span>${ids.map((id) => `<button type="button" class="c-ref" data-visit="${id}">${byId[id].num} ${esc(byId[id].short)}</button>`).join('')}</p>`;

  const CARDS = {
    apms: (st) => head(st, 'Work', P.company, "I'm an Application Engineer here. I build our mobile apps end to end: the Flutter app, the FastAPI services behind it and the data underneath.") +
      line([P.role, 'Since Nov 2025', 'Bengaluru']) +
      sec('The company') + para('APMS.ai builds an industrial intelligence platform for manufacturing. It connects every machine, camera and controller on a shop floor into one live layer, so problems show up during the shift, not in the report after it.') +
      para('On that layer run machine monitoring, Vision AI quality inspection, an intelligent MES and TARA, an AI agent that explains in plain language what the machines are doing. It is used across automotive, heavy machinery, pharma and metal fabrication, and comes with a mobile app on Google Play and the App Store.') +
      sec('What I build') + para('My part is the mobile side: production apps, each a full stack of its own. The app people hold in their hands, the API it talks to, and the database that keeps its data.') +
      sec('How it fits together') + steps([
        ['App', 'Flutter, written in Dart. One codebase for the screens, the app state and the navigation.'],
        ['API', 'FastAPI services in Python. They expose the endpoints the app calls and hold the business logic.'],
        ['Data', 'Databases behind the API store and serve everything the app reads and writes.']
      ]) +
      sec('How I work') + para('Before I write code, I want to understand the product, the people using it and the problem it has to solve. I use AI and LLMs to cut the repetitive parts of coding, so more of my time goes into design and problem-solving.') +
      sec('Stack') + tagList(['Flutter', 'Dart', 'FastAPI', 'Python', 'APIs', 'Databases']) +
      sec('How I got here') + roleBlock(roles[1]) + roleBlock(roles[0]),

    workshop: (st) => head(st, 'Projects', 'The Workshop', 'Two kinds of builds: vision systems that run on the device itself, and software for Unitree robots.') +
      line(['Industrial vision', 'Edge AI', 'Robotics']) +
      sec('Vision at the edge') + para('I build computer vision systems for real industrial applications. Detection runs on NVIDIA Jetson hardware right next to the camera, not on a server somewhere else.') +
      steps([
        ['Train', 'A YOLO object detection model (YOLOv8 and YOLOv11) learns the objects the application has to find.'],
        ['Optimise', 'The trained model is compiled into a TensorRT engine, tuned for the GPU on the Jetson, so inference is fast.'],
        ['Deploy', 'Camera frames go through the engine on the device, frame by frame, and detections come out on the spot.']
      ]) +
      tagList(['YOLOv8', 'YOLOv11', 'TensorRT', 'NVIDIA Jetson', 'Edge AI']) +
      sec('Robots') + para('On Unitree robots I work where software meets hardware: taking what the robot senses, running perception and AI on it, and turning the result into what the robot does in the physical world.') +
      tagList(['Unitree', 'Perception', 'AI']),

    clinic: (st) => head(st, 'Projects', 'Pneumonia detection', 'A deep learning model that looks at a chest X-ray and classifies it as normal or pneumonia.') +
      line(['Deep learning', 'Image classification', 'Medical imaging']) +
      sec('What I built') + para('An image classifier for chest X-rays. It works as a screening aid: it flags the scans that look like pneumonia, so a clinician can look at those first.') +
      sec('How it works') + steps([
        ['Prepare', 'Each X-ray is resized and normalised into the input shape the network expects.'],
        ['Learn', 'A convolutional neural network (CNN) learns the visual patterns that separate healthy lungs from infected ones, from labelled X-rays.'],
        ['Predict', 'For a new X-ray, the model scores both classes and flags the ones that read as pneumonia, in seconds.']
      ]) +
      sec('Why a CNN') + para('Convolutions look at small patches of the image and build them up into larger patterns, which suits X-rays, where the signs of pneumonia are changes in texture and opacity in the lungs.') +
      sec('Stack') + tagList(['Deep learning', 'CNN', 'Computer vision', 'Medical imaging']),

    lab: (st) => head(st, 'Research', 'CIIRC', 'Research internship at the Centre for Incubation, Innovation, Research and Consultancy, Bengaluru, where I also led the project team.') +
      line(['Sep 2024 – Jan 2025', 'Bengaluru', 'Research Intern, Team Lead']) +
      sec('What I worked on') + list([
        'Water quality at Bellandur Lake: relating satellite imagery to BOD, COD and pH measured on the ground (chapter 05).',
        'Urbanisation around Kanakapura: tracking encroachment on the elephant corridor with satellite images.'
      ]) +
      sec('Published: Fusion-Net-RS') + para('Deep feature fusion for remote sensing image classification, evaluated on PatternNet.') +
      defs([
        ['Feature fusion', 'Deep features (from different networks or layers) are combined into one representation before the classifier sees them, so it gets more to work with than a single feature set.'],
        ['PatternNet', 'A public benchmark of high-resolution remote sensing images: 38 scene classes, 800 images each.'],
        ['The task', 'Look at an aerial or satellite image and say what kind of scene it is.']
      ]) +
      sec('Roles') + roleBlock(roles[3]) + roleBlock(roles[2]),

    observatory: (st) => head(st, 'Research', 'Bellandur Lake', 'Can satellite images measure how polluted a lake is? I worked on that question for Bellandur Lake in Bengaluru.') +
      line(['Remote sensing', 'Water quality', 'CIIRC']) +
      sec('What I built') + para('An analysis that puts two kinds of data side by side: satellite imagery of the lake, and ground-truth measurements of BOD, COD and pH. The goal is a model that estimates water quality from the imagery alone.') +
      sec('How it works') + steps([
        ['Measure', 'Ground-truth BOD, COD and pH give the actual water quality at the lake.'],
        ['Observe', 'Chlorophyll in the water changes how it reflects light in particular spectral bands, which a satellite can see.'],
        ['Model', 'Relate that reflectance to the measured values, working toward estimating BOD from orbit.']
      ]) +
      sec('The terms') + defs([
        ['BOD', 'Biochemical oxygen demand: how much oxygen microbes need to break down the organic matter in the water. Higher means more polluted.'],
        ['COD', 'Chemical oxygen demand: the oxygen needed to oxidise everything in the water, organic and inorganic.'],
        ['pH', 'How acidic or alkaline the water is.']
      ]) +
      sec('Methods') + tagList(['Remote sensing', 'Satellite imagery', 'Spectral analysis', 'Ground truth']),

    campus: (st) => head(st, 'Education', 'B.E. Computer Science', 'Bachelor of Engineering in Computer Science Engineering at Jyothy Institute of Technology, Bengaluru.') +
      line([edu.campus.org, edu.campus.period, 'Bengaluru']) +
      sec('Where the degree led') + list([
        'Final year: research internship at CIIRC, where I also led the project team (Sep 2024 – Jan 2025).',
        'Then APMS.ai: Business Analyst Intern from Aug 2025, Application Engineer from Nov 2025.'
      ]) +
      refs('Go to', ['lab', 'apms']) +
      sec('Certification') + tagList(group('Certification')) +
      sec('Before the degree') + refs('Earlier chapters', ['puc', 'school']),

    puc: (st) => head(st, 'Education', 'Pre-university (PCMC)', `${edu.puc.org}, ${edu.puc.period.replace(' – ', ' to ')}.`) +
      line(['PCMC', edu.puc.period]) +
      sec('The stream') + para('PCMC is physics, chemistry, mathematics and computer science. Mathematics and computer science are the two that carry straight into an engineering degree in computer science.') +
      tagList(['Physics', 'Chemistry', 'Mathematics', 'Computer Science']) +
      sec('Next') + refs('After this', ['campus']) + refs('Before this', ['school']),

    school: (st) => head(st, 'Education', 'School', `${edu.school.org}, ${edu.school.period.replace(' – ', ' to ')}.`) +
      line([edu.school.period, '12 years']) +
      sec('Next') + refs('After this', ['puc', 'campus']),

    library: (st) => head(st, 'Skills', 'Skills, and what I built with them', 'Every group below links to the chapter where I used it.') +
      sec('Apps and backend') + tagList(group('Apps & backend')) + para('Production mobile apps at APMS.ai: a Flutter app on top of FastAPI services and databases.') + refs('Built with it', ['apms']) +
      sec('AI and vision') + tagList(group('AI & vision')) + para('Object detection on NVIDIA Jetson at the edge, and a CNN that screens chest X-rays for pneumonia. LLMs help me cut repetitive coding.') + refs('Built with it', ['workshop', 'clinic']) +
      sec('Robotics and research') + tagList(group('Robotics & research')) + para('Software and perception on Unitree robots, satellite analysis of Bellandur Lake, and remote sensing image classification (Fusion-Net-RS).') + refs('Built with it', ['workshop', 'observatory', 'lab']) +
      sec('Certification') + tagList(group('Certification')) +
      sec('Honours') + tagList(group('Honours')) +
      sec('Languages I speak') + tagList(group('Languages')),

    chai: (st) => {
      const links = P.links.filter((l) => l.url);
      const ps = P.about.paragraphs;
      return head(st, 'About', 'About me', P.hero.tagline) +
        line([P.location, `${P.role}, ${P.company}`]) +
        `<div style="height:8px"></div>` + para(ps[0]) + para(ps[1]) + para(ps[2]) +
        `<blockquote class="c-quote">${esc(P.about.quote)}<cite>${esc(P.name)}</cite></blockquote>` +
        sec('Say hello') + `<div class="c-contact">` +
        `<a class="is-primary" href="mailto:${esc(P.email)}">${esc(P.email)}<span>Email →</span></a>` +
        links.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.label)}<span>Open ↗</span></a>`).join('') +
        `<a href="#" data-copy="${esc(P.email)}">Copy my email<span>Copy</span></a>` +
        `</div>` + sec('Languages I speak') + tagList(group('Languages'));
    }
  };

  cardBody.addEventListener('click', (e) => {
    const v = e.target.closest('[data-visit]');
    if (v && byId[v.dataset.visit]) { visit(byId[v.dataset.visit]); return; }
    const a = e.target.closest('[data-copy]');
    if (!a) return;
    e.preventDefault();
    const text = a.dataset.copy;
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => toast('Email copied')).catch(() => toast(text));
  });

  /* ------------------------------------------------------------------
     Navigation: every visit is a run to the entrance, never a teleport
     ------------------------------------------------------------------ */
  let viewTw = null, focusTw = null, sitTw = null;

  function setState(s) {
    state = s;
    body.classList.toggle('is-playing', s === 'play');
    body.classList.toggle('is-map', s === 'map');
    $('#mapBtn').classList.toggle('is-active', s === 'map');
    if (s !== 'play') { hint.classList.remove('is-on'); prompt.classList.remove('is-on'); }
  }

  function enterPlay(after) {
    if (state === 'play' && viewBlend >= 1) { if (after) after(); return; }
    setState('play');
    killTween(viewTw);
    const from = viewBlend;
    viewTw = tween(2.4 * (1 - from) + 0.4, (k) => { viewBlend = lerp(from, 1, k); }, () => {
      viewBlend = 1;
      if (!hintShown && !after) { hintShown = true; showHint(); wave(); }
      if (after) after();
    });
  }

  function toOrbit(s) {
    closeCard(true);
    auto = null;
    if (state === 'play' || viewBlend > 0) {
      const d = camera.position.clone().normalize();
      d.y = clamp(d.y, -0.55, 0.9);
      orbit.dir.copy(d.normalize());
    }
    setState(s);
    killTween(viewTw);
    const from = viewBlend;
    viewTw = tween(2.0 * from + 0.3, (k) => { viewBlend = lerp(from, 0, k); });
  }

  function visit(st) {
    markDock(st);
    if (state !== 'play' || viewBlend < 1) { enterPlay(() => runTo(st)); return; }
    runTo(st);
  }

  /** Waypoints around the fountain ring so the route never cuts through it. */
  function ringRoute(fromDir, toDir) {
    const a0 = azimuth(fromDir), a1 = azimuth(toDir);
    let da = a1 - a0;
    while (da > Math.PI) da -= 2 * Math.PI;
    while (da < -Math.PI) da += 2 * Math.PI;
    const n = Math.max(1, Math.ceil(Math.abs(da) / 0.7));
    const out = [];
    for (let i = 0; i <= n; i++) out.push(dirFrom(RING, a0 + (da * i) / n));
    return out;
  }

  function runTo(st) {
    closeCard(true);
    if (player.sitting) standUp();
    const up = upOf(player.q);
    const goal = st.door;
    const pts = [];
    if (angBetween(up, goal) > 0.22) {
      pts.push(...ringRoute(up, st.dir));
    }
    pts.push(goal);
    auto = { pts, i: 0, st, best: Infinity, stuck: 0, avoid: 0 };
    markDock(st);
    if (angBetween(up, goal) > 0.05) say(`Heading to ${st.name}.`, 1.8);
  }

  function walkToPoint(dir) {
    closeCard(true);
    auto = { pts: [dir], i: 0, st: null, best: Infinity, stuck: 0, avoid: 0 };
  }

  function openCard(st) {
    auto = null;
    const first = !cardSt;
    cardSt = st;
    cardBody.innerHTML = CARDS[st.id](st);
    cardBody.scrollTop = 0;
    const prev = STATIONS[(st.index + STATIONS.length - 1) % STATIONS.length];
    const next = STATIONS[(st.index + 1) % STATIONS.length];
    $('#cardPrevName').textContent = prev.short;
    $('#cardNextName').textContent = next.short;
    card.hidden = false;
    body.classList.add('has-card');
    hint.classList.remove('is-on');
    requestAnimationFrame(() => card.classList.add('is-on'));
    if (first) {
      const fp = focusPose(st);
      focus.pos.copy(fp.pos); focus.target.copy(fp.target); focus.up.copy(st.dir);
      killTween(focusTw);
      const from = focusK;
      focusTw = tween(1.4, (k) => { focusK = lerp(from, 1, k); });
    }
    if (st.id === 'chai') sitDown(); else standUp();
    greet(st);
    markDock(st);
    prompt.classList.remove('is-on');
    if (document.activeElement && document.activeElement.closest && (document.activeElement.closest('.dock') || document.activeElement.closest('.card'))) {
      const t = $('#cardTitle'); if (t) t.focus({ preventScroll: true });
    }
  }

  function closeCard(instant) {
    if (!cardSt) return;
    cardSt = null;
    body.classList.remove('has-card');
    card.classList.remove('is-on');
    setTimeout(() => { if (!cardSt) card.hidden = true; }, instant ? 0 : 320);
    killTween(focusTw);
    const from = focusK;
    focusTw = tween(instant ? 0.7 : 1.1, (k) => { focusK = lerp(from, 0, k); });
    standUp();
    markDock(null);
  }

  function markDock(st) { STATIONS.forEach((s) => s.dockBtn.classList.toggle('is-active', s === st)); }

  function sitDown() {
    if (player.sitting) return;
    player.sitting = true;
    setPlayer(chai.seat, offsetDir(chai.seat, chai.out.clone().multiplyScalar(4)));
    killTween(sitTw);
    const from = player.sitK;
    sitTw = tween(0.7, (k) => { player.sitK = lerp(from, 1, k); });
  }
  function standUp() {
    if (!player.sitting) return;
    player.sitting = false;
    killTween(sitTw);
    const from = player.sitK;
    sitTw = tween(0.5, (k) => { player.sitK = lerp(from, 0, k); });
  }
  function wave() {
    act('wave');
    say(`Hi, I'm ${P.firstName}. Pick a building and I'll walk you there.`, 4.4);
  }

  /* ---------- speech bubble (paper) ---------- */
  const bubble = $('#bubble'), bubbleText = $('#bubbleText');
  let bubbleT;
  function say(text, dur = 3.2) {
    bubbleText.textContent = text;
    bubble.classList.remove('is-on'); void bubble.offsetWidth; bubble.classList.add('is-on');
    player.talkUntil = elapsed + Math.min(dur - 0.5, 0.4 + text.length * 0.045);
    clearTimeout(bubbleT); bubbleT = setTimeout(() => bubble.classList.remove('is-on'), dur * 1000);
  }
  const LINES = {
    apms: 'This is where I work.', workshop: 'Vision projects and robots live here.', clinic: 'This one reads chest X-rays.',
    lab: 'My research internship.', observatory: 'We tried to read a lake from space.', campus: 'My degree: computer science.',
    puc: 'PCMC, before engineering.', school: 'Where it all started.', library: 'Everything I work with.', chai: 'Pull up a stool. Chai?'
  };
  const HELLOS = [`Hi, I'm ${P.firstName}.`, "Pick any building, I'll take you there.", 'The bar at the bottom has every chapter.', 'Chai later?'];
  function greet(st) {
    if (st.id === 'chai') { say(LINES.chai, 3.4); player.faceCamAt = Infinity; return; }
    act('interact');
    player.faceCamAt = elapsed + 1.3;
    setTimeout(() => { if (cardSt === st) say(LINES[st.id] || st.name, 3.6); }, 900);
  }

  $('#exploreBtn').addEventListener('click', () => enterPlay());
  $('#mapBtn').addEventListener('click', () => (state === 'map' ? enterPlay() : toOrbit('map')));
  $('#brandBtn').addEventListener('click', () => toOrbit('intro'));
  $('#contactBtn').addEventListener('click', () => visit(chai));
  $('#cardClose').addEventListener('click', () => closeCard());
  $('#cardPrev').addEventListener('click', () => visit(STATIONS[(cardSt.index + STATIONS.length - 1) % STATIONS.length]));
  $('#cardNext').addEventListener('click', () => visit(STATIONS[(cardSt.index + 1) % STATIONS.length]));
  prompt.addEventListener('click', () => { const st = nearStation_(); if (st) openCard(st); });

  /* ------------------------------------------------------------------
     Input
     ------------------------------------------------------------------ */
  const MOVE_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
  addEventListener('keydown', (e) => {
    if (e.target.closest && e.target.closest('input, textarea')) return;
    if (e.code === 'Escape') {
      if (cardSt) closeCard(); else if (state === 'map') enterPlay();
      return;
    }
    if (state !== 'play') {
      if ((e.code === 'Enter' || e.code === 'Space') && state === 'intro' && document.activeElement === body) { enterPlay(); e.preventDefault(); }
      return;
    }
    if (e.code === 'KeyM') { toOrbit('map'); return; }
    const inCard = document.activeElement && document.activeElement.closest && document.activeElement.closest('.card');
    if (e.code === 'Space' && !cardSt && (document.activeElement === body || document.activeElement === canvas)) {
      if (!player.sitting && player.air === 0) { player.vy = 4.4; player.air = 0.0001; }
      e.preventDefault(); return;
    }
    if (!cardSt && !inCard && (e.code === 'KeyE' || (e.code === 'Enter' && document.activeElement === body))) {
      const st = nearStation_(); if (st) { openCard(st); e.preventDefault(); }
      return;
    }
    if (MOVE_KEYS.includes(e.code)) {
      if (cardSt && e.code.startsWith('Arrow')) return;
      keys.add(e.code);
      if (!e.code.startsWith('Shift')) { auto = null; if (cardSt) closeCard(); }
      if (e.code.startsWith('Arrow')) e.preventDefault();
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  const joyEl = $('#joy'), knob = joyEl.querySelector('.joy-knob');
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    if (state === 'play' && e.pointerType === 'touch' && joy.id === null && !cardSt && e.clientX < innerWidth * 0.5 && e.clientY > innerHeight * 0.3) {
      joy.id = e.pointerId; joy.cx = e.clientX; joy.cy = e.clientY; joy.x = joy.y = 0;
      joyEl.style.transform = `translate(${e.clientX - 56}px, ${e.clientY - 56}px)`;
      knob.style.transform = '';
      joyEl.classList.add('is-on');
      return;
    }
    if (!drag) drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId === joy.id) {
      let dx = e.clientX - joy.cx, dy = e.clientY - joy.cy;
      const l = Math.hypot(dx, dy), m = 44;
      if (l > m) { dx *= m / l; dy *= m / l; }
      joy.x = dx / m; joy.y = -dy / m;
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      if (Math.hypot(joy.x, joy.y) > 0.15) auto = null;
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.x = e.clientX; drag.y = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved < 4) return;
    lastDrag = elapsed;
    if (viewBlend > 0.5) {
      if (cardSt) return;
      cam.q.premultiply(new T.Quaternion().setFromAxisAngle(upOf(cam.q), -dx * 0.006));
      cam.pitch = clamp(cam.pitch + dy * 0.004, 0.1, 1.15);
    } else {
      orbit.dir.applyAxisAngle(Y, -dx * 0.005);
      const right = V().crossVectors(Y, orbit.dir).normalize();
      const nd = orbit.dir.clone().applyAxisAngle(right, dy * 0.004);
      if (nd.y > -0.6 && nd.y < 0.93) orbit.dir.copy(nd);
    }
  });
  function endPointer(e) {
    if (e.pointerId === joy.id) {
      joy.id = null; joy.x = joy.y = 0; joyEl.classList.remove('is-on');
      return;
    }
    if (!drag || e.pointerId !== drag.id) return;
    const click = drag.moved < 6 && e.type === 'pointerup';
    drag = null;
    if (click) handleClick(e);
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (viewBlend > 0.5) cam.dist = clamp(cam.dist * (1 + e.deltaY * 0.001), 4, 15);
    else orbit.zoom = clamp(orbit.zoom * (1 + e.deltaY * 0.001), 0.75, 1.5);
  }, { passive: false });

  const ray = new T.Raycaster();
  const ndc = new T.Vector2();
  function handleClick(e) {
    if (state === 'intro') return;
    ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    if (state === 'play' && avatar && !player.sitting && ray.intersectObject(avatar.hitbox, false).length) {
      act(['dance', 'wave', 'yes'][Math.floor(Math.random() * 3)]);
      say(HELLOS[Math.floor(Math.random() * HELLOS.length)], 2.6);
      return;
    }
    const hits = ray.intersectObjects(stationGroups.concat(terrainMesh), true);
    if (!hits.length) return;
    const h = hits[0];
    const id = h.object.userData.station;
    if (id) { visit(byId[id]); return; }
    if (state === 'play' && !cardSt && h.object === terrainMesh) {
      const d = h.point.clone().normalize();
      if (angBetween(d, SEA) > SEA_R - 0.08) walkToPoint(d);
    }
  }

  function nearStation_() {
    const up = upOf(player.q);
    let best = null, bd = 0.11;
    STATIONS.forEach((st) => { const a = angBetween(up, st.door); if (a < bd) { bd = a; best = st; } });
    return best;
  }

  /* ------------------------------------------------------------------
     Camera poses
     ------------------------------------------------------------------ */
  const focus = { pos: V(), target: V(), up: V(0, 1, 0) };
  function focusPose(st) {
    const up = st.dir, out = st.out, side = st.side;
    const bc = up.clone().multiplyScalar(R + 0.3);
    if (st.id === 'chai') {
      return {
        pos: bc.clone().add(out.clone().multiplyScalar(camera.aspect < 0.8 ? 11 : 8.5)).add(up.clone().multiplyScalar(3.6)).add(side.clone().multiplyScalar(-2.6)),
        target: bc.clone().add(up.clone().multiplyScalar(1.2)).add(out.clone().multiplyScalar(1.6))
      };
    }
    const fd = (Math.max(st.w, st.h) * 1.15 + 8) * (camera.aspect < 0.8 ? 1.45 : 1);
    return {
      pos: bc.clone().add(out.clone().multiplyScalar(fd)).add(up.clone().multiplyScalar(st.h * 0.45 + 2.2)).add(side.clone().multiplyScalar(-fd * 0.24)),
      target: bc.clone().add(up.clone().multiplyScalar(st.h * 0.4)).add(out.clone().multiplyScalar(1.0))
    };
  }

  const ORBIT_FOV = 34, PLAY_FOV = 50;
  function orbitDistance() {
    const vf = T.MathUtils.degToRad(ORBIT_FOV);
    const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
    const f = Math.min(vf, hf);
    const fill = lerp(0.8, introSide ? 0.72 : 0.86, introK);
    return ((R + 3) / Math.sin(f / 2) / fill) * orbit.zoom;
  }

  const qa = new T.Quaternion(), qb = new T.Quaternion();
  function slerpDir(a, b, t) {
    qa.setFromUnitVectors(a, b);
    qb.identity().slerp(qa, t);
    return a.clone().applyQuaternion(qb);
  }

  /* ------------------------------------------------------------------
     Frame update
     ------------------------------------------------------------------ */
  const playPos = V(), playTarget = V();
  const RUN = 10.5;

  function updatePlayer(dt) {
    let ix = 0, iy = 0, run = false;
    if (state === 'play' && viewBlend > 0.85) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) iy += 1;
      if (keys.has('KeyS') || keys.has('ArrowDown')) iy -= 1;
      if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
      if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
      run = keys.has('ShiftLeft') || keys.has('ShiftRight');
      if (joy.id !== null) { ix += joy.x; iy += joy.y; run = Math.hypot(joy.x, joy.y) > 0.9; }
    }
    const up = upOf(player.q);
    let desired = null;
    let target = 0;
    if (Math.hypot(ix, iy) > 0.12 && !player.sitting) {
      const cf = fwdOf(cam.q), cr = V().crossVectors(cf, up);
      desired = cr.multiplyScalar(ix).add(cf.multiplyScalar(iy)).normalize();
      target = (run ? 9 : 4.6) * Math.min(1, Math.hypot(ix, iy));
      if (cardSt) closeCard();
    } else if (auto && state === 'play' && viewBlend > 0.85) {
      const wp = auto.pts[auto.i];
      const last = auto.i === auto.pts.length - 1;
      const dist = angBetween(up, wp);
      if (dist < (last ? 0.012 : 0.035)) {
        auto.i++; auto.best = Infinity;
        if (auto.i >= auto.pts.length) {
          const st = auto.st; auto = null;
          if (st) { yawToward(player.q, tangentTo(upOf(player.q), st.dir)); openCard(st); }
        }
      } else {
        desired = tangentTo(up, wp);
        if (dist < auto.best - 0.002) { auto.best = dist; auto.stuck = 0; } else auto.stuck += dt;
        if (auto.stuck > 0.6) { auto.avoid = 0.8; auto.stuck = 0; auto.best = Infinity; }
        if (auto.avoid > 0) { auto.avoid -= dt; desired.applyAxisAngle(up, 1.1); }
        // ease into the last metre so he stops at the door instead of skidding
        target = last ? RUN * clamp((dist * R) / 2.2, 0.28, 1) : RUN;
      }
    }
    player.speed = lerp(player.speed, target, 1 - Math.exp(-dt * (target > player.speed ? 6 : 9)));
    if (desired) yawToward(player.q, desired, 10 * dt);
    if (player.speed > 0.02) {
      const f = fwdOf(player.q);
      const k = V().crossVectors(up, f).normalize();
      rotateBoth(new T.Quaternion().setFromAxisAngle(k, (player.speed * dt) / R));
      resolveCollisions();
      if (elapsed - lastDrag > 1.2 && !cardSt) {
        const a = yawToward(cam.q.clone(), fwdOf(player.q));
        cam.q.premultiply(new T.Quaternion().setFromAxisAngle(upOf(cam.q), a * Math.min(1, dt * 1.8) * Math.min(1, player.speed / 5)));
      }
    }
    // stride frequency grows with speed (about 1.4 strides per second walking, 2.6 running)
    player.phase += dt * (2.2 + player.speed * 1.25);
    // with a card open he turns to talk to the viewer
    if (cardSt && !player.sitting && player.speed < 0.3 && elapsed > player.faceCamAt) {
      yawToward(player.q, camera.position.clone().sub(up.clone().multiplyScalar(R)), 3.2 * dt);
    }
  }

  const GESTURE_LEN = { wave: 2.2, interact: 2.2, yes: 1.6, dance: 4.2, foldArms: 4.5, phone: 5.5 };
  function act(name) {
    if (reduce || !avatar) return;
    avatar.gesture(name);
    player.act = { name, until: elapsed + (GESTURE_LEN[name] || 2) };
    player.idleT = 0;
  }
  let stoolTop = 0;
  function updateAvatar(dt, t) {
    if (!avatar) return false;
    const up = upOf(player.q);
    if (player.air > 0 || player.vy > 0) {
      player.vy -= 15 * dt;
      player.air = Math.max(0, player.air + player.vy * dt);
      if (player.air === 0) player.vy = 0;
    }
    if (player.act && elapsed > player.act.until) player.act = null;
    const seat = player.sitK > 0.001 ? Math.max(groundAt(up), 0.3) : groundAt(up);
    const lift = player.sitK * Math.max(0, stoolTop - avatar.seatHeight);
    avatar.root.position.copy(up).multiplyScalar(R + seat + player.air + lift);
    avatar.root.quaternion.copy(player.q);

    // idle moments: arms folded, a glance at the phone, a nod, a wave
    const idle = state === 'play' && player.speed < 0.15 && !auto && player.air === 0 && !player.act && !player.sitting && elapsed > player.talkUntil;
    if (idle) {
      player.idleT += dt;
      if (player.idleT > player.nextIdle) {
        player.idleT = 0; player.nextIdle = 8 + Math.random() * 6;
        act(['foldArms', 'phone', 'yes', 'wave'][Math.floor(Math.random() * 4)]);
      }
    } else player.idleT = 0;

    return avatar.update(dt, { speed: player.speed, air: player.air, vy: player.vy, sitting: player.sitting, talking: t < player.talkUntil });
  }

  function updateCamera(dt) {
    const up = upOf(player.q);
    const pp = up.clone().multiplyScalar(R + groundAt(up));
    const cu = upOf(cam.q), cf = fwdOf(cam.q);
    playTarget.copy(pp).addScaledVector(up, 1.15);
    playPos.copy(pp).addScaledVector(up, 1.1)
      .addScaledVector(cf, -cam.dist * Math.cos(cam.pitch))
      .addScaledVector(cu, cam.dist * Math.sin(cam.pitch));
    const pd = playPos.clone().normalize();
    const minR = R + groundAt(pd) + 0.9;
    if (playPos.length() < minR) playPos.setLength(minR);

    let pos = playPos.clone(), target = playTarget.clone(), cup = up.clone();
    if (focusK > 0.001) {
      if (cardSt) {
        const fp = focusPose(cardSt);
        const k = 1 - Math.exp(-dt * 3.2);
        focus.pos.lerp(fp.pos, k); focus.target.lerp(fp.target, k); focus.up.lerp(cardSt.dir, k).normalize();
      }
      const e = easeIO(focusK);
      pos = slerpDir(pos.clone().normalize(), focus.pos.clone().normalize(), e).multiplyScalar(lerp(pos.length(), focus.pos.length(), e));
      target.lerp(focus.target, e);
      cup.lerp(focus.up, e).normalize();
    }

    if (!reduce && viewBlend < 0.999 && elapsed - lastDrag > 2) orbit.dir.applyAxisAngle(Y, dt * (state === 'intro' ? 0.05 : 0.025));
    const od = orbitDistance();
    const e = easeIO(viewBlend);
    if (e < 0.999) {
      const dirP = pos.clone().normalize();
      pos = slerpDir(orbit.dir.clone().normalize(), dirP, e).multiplyScalar(lerp(od, pos.length(), e));
      target = V().lerp(target, e);
      cup = Y.clone().lerp(cup, e).normalize();
    }
    camera.position.copy(pos);
    camera.up.copy(cup);
    camera.lookAt(target);
    const fov = lerp(ORBIT_FOV, PLAY_FOV, e);
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }

    const W = innerWidth, H = innerHeight;
    const mobile = W <= 720;
    const cardW = card.offsetWidth || 440;
    const cardH = card.offsetHeight || H * 0.6;
    let introShift = 0, introShiftX = 0;
    if (introK > 0.001 && e < 0.999) {
      const vf = T.MathUtils.degToRad(ORBIT_FOV);
      const rpx = (H / 2) * Math.tan(Math.asin(Math.min(0.99, (R + 1.5) / od))) / Math.tan(vf / 2);
      if (introSide) {
        const cx = Math.max(W * 0.66, introRight + rpx * 1.12 + 28);
        introShiftX = -(cx - W / 2);
      } else {
        const centre = Math.min(introBottom + 64 + rpx, H - 120 + rpx);
        introShift = -(centre - H / 2);
      }
    }
    const ox = (mobile ? 0 : ((cardW + 16) / 2) * focusK) + introShiftX * introK * (1 - e);
    const oy = introShift * introK * (1 - e) + (mobile ? (cardH / 2) * focusK : 0);
    if (Math.abs(ox) > 0.5 || Math.abs(oy) > 0.5) camera.setViewOffset(W, H, ox, oy, W, H);
    else if (camera.view && camera.view.enabled) camera.clearViewOffset();

    scene.fog.near = lerp(400, 70, e);
    scene.fog.far = lerp(800, 190, e);
    halo.material.opacity = 0.85 * (1 - e);
    halo.visible = e < 0.98;

    // daylight follows whatever we look at; the hemisphere "sky" is local up
    const focusDir = e > 0.5 ? up : camera.position.clone().normalize();
    hemi.position.copy(focusDir);
    const tSun = SUN_W.clone().sub(focusDir.clone().multiplyScalar(focusDir.dot(SUN_W)));
    if (tSun.lengthSq() < 1e-6) tSun.set(1, 0, 0);
    const sunDir = focusDir.clone().add(tSun.normalize().multiplyScalar(0.7)).normalize();
    const center = e > 0.5 ? pp : V();
    sun.target.position.copy(center);
    sun.position.copy(center).addScaledVector(sunDir, 60);
    const ext = lerp(R + 4, 22, e);
    const sc = sun.shadow.camera;
    if (Math.abs(sc.right - ext) > 0.01) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.updateProjectionMatrix(); }
  }

  const proj3 = V();
  function updatePins() {
    const showMap = state === 'map' && viewBlend < 0.4;
    const playing = state === 'play' && viewBlend > 0.9;
    const up = upOf(player.q);
    const camDir = camera.position.clone().normalize();
    const W = innerWidth, H = innerHeight;
    STATIONS.forEach((st) => {
      let on = false;
      const wp = st.dir.clone().multiplyScalar(R + st.h + 1.6);
      if (showMap) on = st.dir.dot(camDir) > 0.25;
      else if (playing && !cardSt) {
        const toCam = camera.position.clone().sub(wp).normalize();
        on = angBetween(up, st.dir) < 0.75 && st.dir.dot(toCam) > -0.05 && angBetween(up, st.door) > 0.09;
      }
      if (on) {
        proj3.copy(wp).project(camera);
        if (proj3.z > 1 || Math.abs(proj3.x) > 1.1 || Math.abs(proj3.y) > 1.1) on = false;
        else {
          const x = (proj3.x * 0.5 + 0.5) * W, y = (-proj3.y * 0.5 + 0.5) * H;
          const pw = st.pin.offsetWidth; const px = clamp(x - pw / 2, 12, W - pw - 12);
          st.pin.style.transform = `translate(${Math.round(px)}px, ${Math.round(Math.max(64, y - st.pin.offsetHeight - 8))}px)`;
        }
      }
      st.pin.classList.toggle('is-on', on);
      st.pin.tabIndex = on && showMap ? 0 : -1;
    });

    if (bubble.classList.contains('is-on')) {
      proj3.copy(avatar.root.position).addScaledVector(up, 2.0).project(camera);
      const vis = proj3.z < 1 && state === 'play' && viewBlend > 0.9;
      const bx = (proj3.x * 0.5 + 0.5) * W, by = (-proj3.y * 0.5 + 0.5) * H;
      const bw = bubble.offsetWidth, bh = bubble.offsetHeight;
      bubble.style.transform = `translate(${Math.round(clamp(bx - bw * 0.25, 12, W - bw - 12))}px, ${Math.round(clamp(by - bh, 70, H - bh - 90))}px)`;
      bubble.style.visibility = vis ? '' : 'hidden';
    }
    const near = playing && !cardSt && !auto ? nearStation_() : null;
    if (near) {
      if (prompt.dataset.id !== near.id) {
        prompt.dataset.id = near.id;
        prompt.innerHTML = `<span class="key">${coarse ? 'Tap' : 'E'}</span>Open ${near.num} ${esc(near.name)}`;
      }
      prompt.classList.add('is-on');
    } else prompt.classList.remove('is-on');
  }

  /* ------------------------------------------------------------------
     Loop
     ------------------------------------------------------------------ */
  let last = performance.now();
  const BASE_PR = Math.min(window.devicePixelRatio || 1, 2);
  const perf = { pr: BASE_PR, acc: 0, n: 0 };
  function adaptResolution(rawDt) {
    if (document.hidden || rawDt > 0.25) return;
    perf.acc += rawDt; perf.n++;
    if (perf.acc < 1.5) return;
    const fps = perf.n / perf.acc;
    perf.acc = 0; perf.n = 0;
    let pr = perf.pr;
    if (fps < 40) pr = Math.max(Math.min(BASE_PR, 1), BASE_PR * 0.8, pr - 0.1);
    else if (fps > 57) pr = Math.min(BASE_PR, pr + 0.1);
    if (Math.abs(pr - perf.pr) > 0.01) { perf.pr = pr; renderer.setPixelRatio(pr); renderer.setSize(innerWidth, innerHeight, false); }
  }
  function frame(now) {
    const rawDt = (now - last) / 1000;
    const dt = Math.min(0.05, rawDt);
    last = now;
    adaptResolution(rawDt);
    elapsed += dt;
    timeU.value = elapsed;

    for (const tw of Array.from(tweens)) {
      if (tw.dead) continue;
      tw.t += dt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.fn(tw.ease(k));
      if (k >= 1) { tweens.delete(tw); if (tw.done) tw.done(); }
    }
    introK = lerp(introK, state === 'intro' ? 1 : 0, 1 - Math.exp(-dt * 3));

    updatePlayer(dt);
    updateCamera(dt);
    camera.updateMatrixWorld();
    const stepped = updateAvatar(dt, elapsed);
    updatePuffs(dt, true);
    for (let i = 0; i < animators.length; i++) animators[i](elapsed, dt);
    updatePins();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  let introBottom = 0, introRight = 0, introSide = false;
  const introEl = $('#intro');
  function measureIntro() {
    introSide = innerWidth >= 1100 && innerWidth / innerHeight >= 1.1;
    const r = introEl.getBoundingClientRect();
    introBottom = r.bottom; introRight = r.right;
  }
  function resize() {
    measureIntro();
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
  }
  addEventListener('resize', resize);

  /* ------------------------------------------------------------------
     Boot
     ------------------------------------------------------------------ */
  const pctEl = $('#loaderPct');
  pctEl.textContent = '…';
  bootT.script = Math.round(performance.now());
  fontReady.then(() => {
    bootT.fonts = Math.round(performance.now());
    requestAnimationFrame(() => {
      const t0 = performance.now();
      buildWorld();
      bootT.build = Math.round(performance.now() - t0);
      setPlayer(dirFrom(0.13, 2.75), byId.apms.dir);
      cam.q.copy(player.q);
      resize();
      const ta = performance.now();
      window.createPortfolioAvatar(T, { reduce, onTwos: false }).then((av) => {
        avatar = av;
        world.add(av.root);
        av.onStep = () => puff(upOf(player.q), 2);
        // seat height of the chai-stall stools above the stall's pad
        stoolTop = 0.59;
        bootT.avatar = Math.round(performance.now() - ta);
        start();
      }).catch((e) => { console.error('avatar failed to load', e); location.replace('newspaper.html'); });
    });
  });
  function start() {
      clayAll(scene);
      const t1 = performance.now();
      renderer.compile(scene, camera);
      bootT.compile = Math.round(performance.now() - t1);
      last = performance.now();
      requestAnimationFrame((t) => {
        frame(t);
        body.classList.remove('is-loading');
        // Netlify's free plan pins its badge to the bottom-right corner: lift our controls clear of it
        if (/\.netlify\.app$/i.test(location.hostname) || document.querySelector('script[src*="/.netlify/"]')) body.classList.add('on-netlify');
        setTimeout(() => body.classList.add('is-ready'), 150);
        window.__world = {
          ready: true, visit: (id) => visit(byId[id]), enterPlay, toOrbit, state: () => state, player, STATIONS,
          running: () => !!auto, card: () => (cardSt ? cardSt.id : null),
          at: (id) => angBetween(upOf(player.q), byId[id].door) * R,
          view: (id) => { const s = byId[id]; setPlayer(s.door, s.dir); cam.q.copy(player.q); yawToward(cam.q, s.dir); },
          selfie: (d = 3.2, pitch = 0.12) => { cam.q.copy(player.q).premultiply(new T.Quaternion().setFromAxisAngle(upOf(player.q), Math.PI)); cam.dist = d; cam.pitch = pitch; lastDrag = elapsed + 999; },
          info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs.length, gpu: (() => { const gl = renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })() }),
          timing: bootT, pr: () => perf.pr, act: (n) => act(n), say: (x) => say(x), jump: () => { player.vy = 4.4; player.air = 0.0001; }
        };
      });
  }
})();
