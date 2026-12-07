/* =====================================================================
   AVATAR — a rigged, animated 3D character for Sudhanva's World.
   ---------------------------------------------------------------------
   Model: Quaternius "Universal Base Characters" male (realistic face,
   eyes, skin textures) with the simple-parted hair, beard and eyebrows,
   animated with the "Universal Animation Library" 1 & 2. All CC0 1.0
   (quaternius.com), packed into js/avatar-model.js. No photo is used:
   the look is set here in code: dark hair and beard, clear rectangular
   glasses, dusty-pink oxford shirt, charcoal trousers, brown shoes.

   createPortfolioAvatar(THREE, opts) -> Promise<avatar>
     avatar.root            Group to place in the world (feet at y = 0, faces +Z)
     avatar.hitbox          invisible mesh for click / tap picking
     avatar.update(dt, s)   s = { speed, air, vy, sitting, talking }
     avatar.gesture(name)   'wave' | 'interact' | 'yes' | 'dance' | 'foldArms' | 'phone'
     avatar.seatHeight      hip-to-seat height used to place him on a stool
     avatar.onStep          callback(kind) for 'foot' and 'land' (dust puffs)
   ===================================================================== */
(() => {
  'use strict';

  const COL = {
    shirt: '#d2adb1', shirtD: '#bb969c', button: '#f1ece6', pants: '#2b2f36', shoe: '#4a2e20',
    skinTint: '#c9a089', hair: '#2a221d'
  };
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  function bufferFromBase64(b64) {
    const bin = atob(b64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }

  /* ---------- clothing over the textured body, painted by region in the bind pose ---------- */
  function dressBody(T, m) {
    const u = {};
    for (const k of Object.keys(COL)) u['c_' + k] = { value: new T.Color(COL[k]) };
    m.envMapIntensity = 0.6;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, u);
      sh.vertexShader = 'varying vec3 vRest;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vRest = position;');
      sh.fragmentShader = 'varying vec3 vRest;\nuniform vec3 ' + Object.keys(COL).map((k) => 'c_' + k).join(', ') + ';\n' +
        'float avHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n' +
        sh.fragmentShader
          .replace('#include <color_fragment>', `#include <color_fragment>
  vec3 Rp = vRest; float ax = abs(Rp.x);
  float cloth = 0.0; float rough = 0.85; vec3 col = diffuseColor.rgb * c_skinTint;
  float neckline = mix(1.556, 1.585, smoothstep(0.06, 0.085, ax)) - 0.085 * smoothstep(0.03, 0.1, Rp.z) * (1.0 - smoothstep(0.012, 0.05, ax));
  if (Rp.y < 0.118) { col = c_shoe * (Rp.y < 0.024 ? 0.42 : 1.0); cloth = 1.0; rough = 0.36; }
  else if (Rp.y > 1.3 && ax > 0.652) { }                                                      // hands: skin
  else if (Rp.y > 1.3 && ax > 0.19) { col = ax > 0.615 ? c_shirtD : c_shirt; cloth = 1.0; }  // sleeves + cuffs
  else if (Rp.y < 0.9) { col = c_pants; cloth = 1.0; rough = 0.8; }                            // trousers
  else if (Rp.y < neckline) {                                                                 // shirt body
    col = c_shirt; cloth = 1.0;
    if (Rp.z > 0.03 && ax < 0.009) col = c_shirtD;
    if (Rp.z > 0.03 && ax < 0.011 && Rp.y < 1.44 && abs(fract((Rp.y - 0.93) / 0.085) - 0.5) < 0.08) col = c_button;
    if (Rp.z > 0.03 && Rp.x > 0.04 && Rp.x < 0.105 && Rp.y > 1.25 && Rp.y < 1.34 &&
        (abs(Rp.x - 0.04) < 0.003 || abs(Rp.x - 0.105) < 0.003 || abs(Rp.y - 1.25) < 0.003)) col = c_shirtD;
    if (Rp.y > neckline - 0.03) col = mix(col, c_shirt * 1.08, 0.7);                             // collar band
    if (Rp.y < 0.925) col = c_shirtD;                                                          // hem
  }
  if (cloth > 0.5) col *= 0.95 + 0.1 * avHash(floor(Rp * 650.0));
  diffuseColor.rgb = col;`)
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n  if (cloth > 0.5) normal = normalize(mix(normal, nonPerturbedNormal, 0.85));')
          .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n  if (cloth > 0.5) roughnessFactor = rough;');
    };
    m.customProgramCacheKey = () => 'portfolio-avatar-body';
    return m;
  }

  /* ---------- glasses: clear champagne rims, navy temples (head-bone space) ---------- */
  function glasses(T) {
    const g = new T.Group();
    const add = (geo, mat, pos, rot) => { const m = new T.Mesh(geo, mat); m.position.set(...pos); if (rot) m.rotation.set(...rot); g.add(m); return m; };
    const rim = new T.MeshStandardMaterial({ color: '#c9b48e', roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.85 });
    const navy = new T.MeshStandardMaterial({ color: '#1f2c48', roughness: 0.35, metalness: 0.2 });
    const lens = new T.MeshStandardMaterial({ color: '#ffffff', roughness: 0.02, metalness: 0.6, transparent: true, opacity: 0.14, envMapIntensity: 1.6 });
    const box = (w, h, d) => new T.BoxGeometry(w, h, d);
    const gz = 0.1, gy = 1.7;
    for (const s of [-1, 1]) {
      const cx = s * 0.032, lw = 0.046, lh = 0.027, t = 0.0032;
      add(box(lw, t, t), rim, [cx, gy + lh / 2, gz]); add(box(lw, t, t), rim, [cx, gy - lh / 2, gz]);
      add(box(t, lh, t), rim, [cx - lw / 2, gy, gz]); add(box(t, lh, t), rim, [cx + lw / 2, gy, gz]);
      add(new T.PlaneGeometry(lw, lh), lens, [cx, gy, gz + 0.001]);
      add(box(0.016, 0.0035, 0.0035), navy, [s * 0.061, gy + 0.008, gz - 0.006], [0, s * 0.7, 0]);
      add(box(0.0035, 0.0035, 0.095), navy, [s * 0.069, gy + 0.008, gz - 0.058], [0, s * 0.06, 0]);
    }
    add(box(0.017, 0.004, 0.004), rim, [0, gy + 0.004, gz]);
    add(new T.TorusGeometry(0.006, 0.0024, 6, 14), new T.MeshStandardMaterial({ color: '#d4a64a', metalness: 1, roughness: 0.25 }), [0.081, 1.668, -0.004], [0, Math.PI / 2, 0]);
    return g;
  }

  /* ---------- build ---------- */
  function build(T, gltf, cfg) {
    const model = gltf.scene;
    const skinned = [];
    model.traverse((o) => { if (o.isSkinnedMesh) skinned.push(o); });
    skinned.forEach((m) => {
      m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      const mt = m.material;
      if (mt.name === 'M_Body') dressBody(T, mt);
      else if (mt.name === 'M_Hair') { mt.color.set(COL.hair); mt.roughness = 0.7; mt.envMapIntensity = 0.5; }
      else if (mt.name === 'M_Eyes') { mt.envMapIntensity = 1.2; }
    });
    const sk = skinned.find((m) => m.material.name === 'M_Body').skeleton;
    const bone = (n) => sk.bones.find((b) => b.name === n || b.name === T.PropertyBinding.sanitizeNodeName(n));

    // glasses ride on the head bone, placed in bind-pose space
    const head = bone('Head');
    const ibm = sk.boneInverses[sk.bones.indexOf(head)];
    const gl = glasses(T);
    for (const m of [...gl.children]) { m.updateMatrix(); m.applyMatrix4(ibm); m.castShadow = true; head.add(m); }

    const root = new T.Group();
    root.add(model);
    const hitbox = new T.Mesh(new T.CylinderGeometry(0.32, 0.32, 1.9, 10), new T.MeshBasicMaterial({ visible: false }));
    hitbox.position.y = 0.95; root.add(hitbox);

    const mixer = new T.AnimationMixer(model);
    const A = {};
    gltf.animations.forEach((c) => { A[c.name] = mixer.clipAction(c); });
    const LOCO = ['walk', 'jog', 'sprint'];
    for (const n of Object.keys(A)) { A[n].play(); A[n].setEffectiveWeight(0); }
    LOCO.forEach((n) => { A[n].timeScale = 0; });
    const ONCE = ['jumpStart', 'jumpLand', 'sitEnter', 'sitExit', 'interact', 'yes'];
    ONCE.forEach((n) => { if (A[n]) { A[n].setLoop(T.LoopOnce, 1); A[n].clampWhenFinished = true; } });
    const dur = (n) => (A[n] ? A[n].getClip().duration : 1);

    // measure how high the hips sit in the seated clip -> seat height for stools
    const hips = bone('pelvis');
    const v = new T.Vector3();
    const measure = (n) => { for (const k of Object.keys(A)) A[k].setEffectiveWeight(k === n ? 1 : 0); A[n].time = 0.3; mixer.update(0); model.updateMatrixWorld(true); return hips.getWorldPosition(v).y; };
    const hipStand = measure('idle'), hipSit = measure('sitIdle');

    const W = {};                       // current overlay weights
    Object.keys(A).forEach((n) => { W[n] = 0; });
    let phase = 0, acc = 0, lastStep = -1, lastHalf = 0;
    let g = null;                       // current gesture { name, t, len }
    let sit = 'no', sitT = 0, landT = 0, wasAir = false;
    let wave = 0, waveT = 0;
    const fps = cfg.fps || 12;
    const api = { root, hitbox, seatHeight: hipSit - 0.1, hipDrop: hipStand - hipSit, onStep: null, clock: 0 };

    const upperR = bone('upperarm_r'), foreR = bone('lowerarm_r'), handR = bone('hand_r');
    const qTmp = new T.Quaternion(), qAim = new T.Quaternion(), vA = new T.Vector3(), vB = new T.Vector3(), mInv = new T.Matrix4();
    /** Rotate a bone (in its parent's frame) so its +Y axis points along worldDir, blended by k. */
    function aim(b, worldDir, k) {
      b.updateWorldMatrix(true, false);
      vA.set(0, 1, 0).applyQuaternion(b.getWorldQuaternion(qTmp)).normalize();
      qAim.setFromUnitVectors(vA, vB.copy(worldDir).normalize());
      const pq = b.parent.getWorldQuaternion(new T.Quaternion());
      const target = pq.clone().invert().multiply(qAim).multiply(qTmp);   // new local = parent^-1 * aim * world
      b.quaternion.slerp(target, k);
      b.updateMatrixWorld(true);
    }
    const tmpDir = new T.Vector3();
    function applyWave(k, t) {
      if (k <= 0.001) return;
      root.updateWorldMatrix(true, true);
      const rq = root.getWorldQuaternion(new T.Quaternion());
      aim(upperR, tmpDir.set(-0.55, 0.82, 0.12).applyQuaternion(rq), k);
      const wig = Math.sin(t * 9) * 0.35;
      aim(foreR, tmpDir.set(-0.12 + wig, 0.96, 0.22).applyQuaternion(rq), k);
      aim(handR, tmpDir.set(-0.05 + wig * 0.6, 1, 0.1).applyQuaternion(rq), k * 0.9);
    }

    api.gesture = (name) => {
      if (cfg.reduce) return;
      if (name === 'wave') { wave = 1; waveT = 0; return; }
      if (!A[name]) return;
      const len = name === 'dance' ? 4.2 : name === 'foldArms' ? 4.5 : name === 'phone' ? 5.5 : dur(name);
      g = { name, t: 0, len };
      if (ONCE.includes(name)) A[name].reset().play();
    };
    api.busy = () => !!g || wave > 0;

    api.update = (dt, s) => {
      api.clock += dt;
      const sp = s.speed;
      // ---- sitting state machine ----
      if (s.sitting && (sit === 'no' || sit === 'exit')) { sit = 'enter'; sitT = 0; A.sitEnter.reset().play(); g = null; }
      if (!s.sitting && (sit === 'enter' || sit === 'idle')) { sit = 'exit'; sitT = 0; A.sitExit.reset().play(); }
      sitT += dt;
      if (sit === 'enter' && sitT > dur('sitEnter') - 0.15) sit = 'idle';
      if (sit === 'exit' && sitT > dur('sitExit') - 0.2) sit = 'no';
      // ---- jumping ----
      const air = s.air > 0.001;
      if (air && !wasAir) { A.jumpStart.reset().play(); landT = 0; }
      if (!air && wasAir) { A.jumpLand.reset().play(); landT = dur('jumpLand'); if (api.onStep) api.onStep('land'); }
      wasAir = air; landT = Math.max(0, landT - dt);
      // ---- gestures ----
      if (g) { g.t += dt; if (g.t > g.len || sp > 0.8 || air) g = null; }
      if (wave > 0) { waveT += dt; if (waveT > 2.2 || sp > 0.8) wave = 0; }

      const target = {};
      Object.keys(A).forEach((n) => { target[n] = 0; });
      if (sit !== 'no') {
        if (sit === 'enter') target.sitEnter = 1;
        else if (sit === 'exit') target.sitExit = 1;
        else if (s.talking) target.sitTalk = 1;
        else target.sitIdle = 1;
      } else if (air) {
        target[s.vy > 1.5 ? 'jumpStart' : 'jumpLoop'] = 1;
      } else if (landT > 0) {
        target.jumpLand = 1;
      } else if (g && g.t < g.len - 0.3) {
        target[g.name] = 1;
      } else if (s.talking && sp < 0.6) {
        target.talk = 1;
      }
      // ---- locomotion blend (feet follow the real distance covered) ----
      const wWalk = smooth(0.25, 1.4, sp) * (1 - smooth(2.6, 4.0, sp));
      const wJog = smooth(2.6, 4.0, sp) * (1 - smooth(7.0, 8.4, sp));
      const wSprint = smooth(7.0, 8.4, sp);
      const wIdle = 1 - smooth(0.25, 1.4, sp);
      const cyc = (wWalk * 1.45 + wJog * 2.6 + wSprint * 4.3 + wIdle * 1.45) / Math.max(1e-3, wWalk + wJog + wSprint + wIdle);
      phase = (phase + (dt * sp) / cyc) % 1;

      let over = 0;
      for (const n of Object.keys(W)) {
        const tgt = target[n] || 0;
        const rate = tgt > W[n] ? 5 : 3.5;
        W[n] += Math.max(-dt * rate, Math.min(dt * rate, tgt - W[n]));
        if (!LOCO.includes(n) && n !== 'idle') over += W[n];
      }
      const ov = Math.min(1, over), scale = over > 1 ? 1 / over : 1;
      const loco = { idle: wIdle, walk: wWalk, jog: wJog, sprint: wSprint };
      for (const n of Object.keys(A)) {
        const w = n in loco ? loco[n] * (1 - ov) : W[n] * scale;
        A[n].setEffectiveWeight(w);
      }

      // footfall events (sprinting) for dust
      const half = phase < 0.5 ? 0 : 1;
      if (half !== lastHalf && wSprint > 0.5 && !air && api.onStep) api.onStep('foot');
      lastHalf = half;

      // ---- pose on twos: the mixer only advances twelve times a second ----
      acc += dt;
      const step = Math.floor(api.clock * fps);
      if (cfg.onTwos && step === lastStep) return false;
      lastStep = step;
      LOCO.forEach((n) => { A[n].time = phase * dur(n); });
      mixer.update(acc);
      acc = 0;
      applyWave(wave > 0 ? smooth(0, 0.25, waveT) * (1 - smooth(1.9, 2.2, waveT)) : 0, api.clock);
      return true;
    };
    api.seated = () => sit === 'idle' || sit === 'enter';
    return api;
  }

  window.createPortfolioAvatar = function (T, cfg = {}) {
    return new Promise((resolve, reject) => {
      if (!T.GLTFLoader || !window.PORTFOLIO_AVATAR_GLB) { reject(new Error('avatar model missing')); return; }
      new T.GLTFLoader().parse(bufferFromBase64(window.PORTFOLIO_AVATAR_GLB), '', (gltf) => {
        try { resolve(build(T, gltf, cfg)); } catch (e) { reject(e); }
      }, reject);
    });
  };
})();
