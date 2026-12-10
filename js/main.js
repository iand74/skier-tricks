// Skier Tricks — main game: menus, physics, controls, tricks, camera, effects.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RUNS, buildWorld } from './world.js?v=6';
import { loadSkier, poseSkier, POSES, OUTFITS, blendPose } from './character.js?v=6';
import { SkiAudio } from './audio.js?v=6';

const $ = s => document.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TAU = Math.PI * 2;
const isTouch = matchMedia('(pointer: coarse)').matches;
const store = { get(k, d) { try { const v = localStorage.getItem('skt_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('skt_' + k, JSON.stringify(v)); } catch { } } };

// ---------------------------------------------------------------- settings
const cfg = { run: 1, gender: store.get('gender', 'm'), outfit: store.get('outfit', 'red'), weather: store.get('weather', 'auto'),
  quality: store.get('quality', isTouch ? 'low' : 'high') };

// ---------------------------------------------------------------- renderer
const canvas = $('#game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const camera = new THREE.PerspectiveCamera(62, 1, 0.2, 6000);
let scene, world, sk, pivot, composer, bloom, R;
const audio = new SkiAudio();

function resize() {
  const w = innerWidth, h = innerHeight, low = cfg.quality === 'low';
  renderer.setPixelRatio(Math.min(devicePixelRatio, low ? 1.5 : 2));
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = w < h ? 78 : 62; camera.updateProjectionMatrix();
  if (composer) { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(w, h); }
  if (spray) spray.pts.material.uniforms.scale.value = h * renderer.getPixelRatio() * 0.5;
}
addEventListener('resize', resize);

// ---------------------------------------------------------------- effects: spray + ski trails
let spray, trails;
function makeSpray() {
  const N = 1600, g = new THREE.BufferGeometry();
  const pos = new Float32Array(N * 3), alpha = new Float32Array(N), size = new Float32Array(N);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('alpha', new THREE.BufferAttribute(alpha, 1)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { map: { value: new THREE.CanvasTexture(c) }, scale: { value: 400 }, tint: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: `attribute float alpha; attribute float size; uniform float scale; varying float vA;
      void main(){ vA=alpha; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*scale/max(-mv.z,0.1); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D map; uniform vec3 tint; varying float vA;
      void main(){ float a=texture2D(map,gl_PointCoord).a*vA; if(a<0.01) discard; gl_FragColor=vec4(tint,a); }` });
  const pts = new THREE.Points(g, mat); pts.frustumCulled = false;
  const P = { pts, N, pos, alpha, size, vel: new Float32Array(N * 3), life: new Float32Array(N), max: new Float32Array(N), next: 0 };
  P.emit = (p, v, s, life) => { const i = P.next; P.next = (i + 1) % N; pos.set([p.x, p.y, p.z], i * 3); P.vel.set([v.x, v.y, v.z], i * 3); P.life[i] = P.max[i] = life; size[i] = s; };
  P.update = dt => { for (let i = 0; i < N; i++) { if (P.life[i] <= 0) { alpha[i] = 0; continue; } P.life[i] -= dt; const k = i * 3;
      P.vel[k + 1] -= 6 * dt; const drag = Math.exp(-2.2 * dt); P.vel[k] *= drag; P.vel[k + 2] *= drag;
      pos[k] += P.vel[k] * dt; pos[k + 1] += P.vel[k + 1] * dt; pos[k + 2] += P.vel[k + 2] * dt;
      const t = P.life[i] / P.max[i]; alpha[i] = Math.min(1, t * 2) * 0.85; size[i] *= 1 + dt * 0.9; }
    g.attributes.position.needsUpdate = g.attributes.alpha.needsUpdate = g.attributes.size.needsUpdate = true; };
  return P;
}
function makeTrails() {
  const MAX = 260, mk = () => { const g = new THREE.BufferGeometry(); const pos = new Float32Array(MAX * 2 * 3); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const idx = []; for (let i = 0; i < MAX - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx); g.setDrawRange(0, 0);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: R.night ? 0x6d7ba8 : 0xaebfdc, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, side: THREE.DoubleSide }));
    m.frustumCulled = false; return { m, g, pos, n: 0, last: null }; };
  const T = { L: mk(), R: mk(), MAX };
  T.add = (tr, p, side, w) => { const { pos } = tr; if (tr.n >= MAX) { pos.copyWithin(0, 6); tr.n = MAX - 1; }
    const i = tr.n * 6; pos.set([p.x - side.x * w, p.y + 0.03, p.z - side.z * w, p.x + side.x * w, p.y + 0.03, p.z + side.z * w], i); tr.n++;
    tr.g.attributes.position.needsUpdate = true; tr.g.setDrawRange(0, Math.max(0, (tr.n - 1) * 6)); };
  T.reset = () => { for (const tr of [T.L, T.R]) { tr.n = 0; tr.g.setDrawRange(0, 0); tr.last = null; } };
  return T;
}

// ---------------------------------------------------------------- build a run
async function buildRun() {
  setLoading('Building the mountain…');
  if (scene) dispose(scene);
  R = RUNS[cfg.run];
  scene = new THREE.Scene();
  renderer.toneMappingExposure = R.exposure;
  await frame();
  world = buildWorld(scene, renderer, R, cfg.run, { low: cfg.quality === 'low' });
  renderer.shadowMap.enabled = true;
  world.sun.shadow.mapSize.set(cfg.quality === 'low' ? 1024 : 2048, cfg.quality === 'low' ? 1024 : 2048);
  setLoading('Dressing your skier…'); await frame();
  const fem = cfg.gender === 'f';
  sk = await loadSkier(fem ? 'models/michelle.js' : 'models/xbot.js', OUTFITS[cfg.outfit], world.env, { female: fem });
  poseSkier(sk, POSES.carve({ crouch: 0.4 }));
  pivot = new THREE.Group(); pivot.rotation.order = 'YXZ'; sk.root.position.y = -0.9; pivot.add(sk.root); scene.add(pivot);
  if (R.night) { const sp = new THREE.SpotLight(0xfff2dd, 160, 50, 0.45, 0.5, 1.5); sp.castShadow = true; sp.shadow.mapSize.set(512, 512); scene.add(sp, sp.target); world.follow = sp; }
  spray = makeSpray(); scene.add(spray.pts); spray.pts.material.uniforms.tint.value.set(R.night ? 0xc8d4ff : 0xffffff);
  trails = makeTrails(); scene.add(trails.L.m, trails.R.m);
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  // scrub any NaN/Inf pixels before bloom so one bad pixel can never flood the screen
  composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform sampler2D tDiffuse;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);bool bad=any(isnan(c.rgb))||any(isinf(c.rgb));gl_FragColor=bad?vec4(0.,0.,0.,1.):vec4(min(c.rgb,vec3(16.)),c.a);}' }));
  bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), R.night ? 0.45 : 0.18, 0.5, R.night ? 0.85 : 0.95);
  composer.addPass(bloom); composer.addPass(new OutputPass());
  resize();
  // compile shaders up front so the first seconds don't stutter
  setLoading('Waxing skis…'); await frame();
  resetPlayer(0); updateCamera(1, true); renderer.compile(scene, camera); render();
}
function dispose(sc) { sc.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { for (const k in m) if (m[k] && m[k].isTexture) m[k].dispose(); m.dispose(); }); }); }
const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

// ---------------------------------------------------------------- player state
const P = { pos: new THREE.Vector3(), vel: new THREE.Vector3(), psi: 0, grounded: true, crouch: 0, charge: 0, n: new THREE.Vector3(0, 1, 0),
  air: null, crash: 0, carve: 0, steer: 0, lean: 0, time: 0, score: 0, combo: 0, comboT: 0, stars: 0, finished: false, lastLand: -9, grabSm: 0 };
function resetPlayer(d, keepScore) {
  const x = world.pathX(d); P.pos.set(x, world.surfaceY(x, d), -d);
  const dx = world.pathX(d + 2) - x; P.psi = Math.atan2(-dx, 2);
  P.vel.set(-Math.sin(P.psi), 0, -Math.cos(P.psi)).multiplyScalar(d === 0 ? 3 : 7);
  Object.assign(P, { grounded: true, crouch: 0, charge: 0, air: null, crash: 0, carve: 0, steer: 0, lean: 0 });
  if (!keepScore) Object.assign(P, { time: 0, score: 0, combo: 0, comboT: 0, stars: 0, finished: false });
  if (!keepScore) world.rings.forEach(r => { r.got = false; r.m.visible = true; });
  trails && trails.reset();
}

// ---------------------------------------------------------------- input
const input = { steer: 0, hold: false, grab: false, keys: {}, queue: [] }; // queue: 'back','front','spinL','spinR'
const ptrs = new Map(); let lastTap = { t: 0, x: 0, y: 0 }, anchorX = 0;
canvas.addEventListener('pointerdown', e => {
  canvas.setPointerCapture(e.pointerId); audio.unlock();
  const now = performance.now();
  ptrs.set(e.pointerId, { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t0: now, swiped: false });
  if (ptrs.size === 1) {
    anchorX = e.clientX;
    if (now - lastTap.t < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 70) { input.queue.push('back'); lastTap.t = 0; }
    else lastTap = { t: now, x: e.clientX, y: e.clientY };
  }
});
canvas.addEventListener('pointermove', e => {
  const p = ptrs.get(e.pointerId); if (!p) return; p.x = e.clientX; p.y = e.clientY;
  const first = ptrs.keys().next().value; if (e.pointerId !== first) return;
  const span = Math.max(60, innerWidth * 0.12);
  // re-anchor so reversing direction responds immediately
  if (e.clientX - anchorX > span) anchorX = e.clientX - span; if (e.clientX - anchorX < -span) anchorX = e.clientX + span;
  input.steer = clamp((e.clientX - anchorX) / span, -1, 1);
  // swipes in the air: quick flicks queue spins / flips
  const dt = performance.now() - p.t0, dx = p.x - p.x0, dy = p.y - p.y0;
  if (!P.grounded && !p.swiped && dt < 320) {
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.3) { input.queue.push(dx < 0 ? 'spinL' : 'spinR'); p.swiped = true; }
    else if (Math.abs(dy) > 70 && Math.abs(dy) > Math.abs(dx) * 1.3) { input.queue.push(dy < 0 ? 'back' : 'front'); p.swiped = true; }
  }
});
const endPtr = e => { ptrs.delete(e.pointerId); if (ptrs.size === 0) input.steer = 0; };
canvas.addEventListener('pointerup', endPtr); canvas.addEventListener('pointercancel', endPtr);
addEventListener('keydown', e => {
  if (e.repeat) return; audio.unlock(); input.keys[e.code] = true;
  if (!P.grounded) {
    if (e.code === 'ArrowUp' || e.code === 'KeyW') input.queue.push('back');
    if (e.code === 'ArrowDown' || e.code === 'KeyS') input.queue.push('front');
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.queue.push('spinL');
    if (e.code === 'ArrowRight' || e.code === 'KeyD') input.queue.push('spinR');
  }
  if (e.code === 'Escape' || e.code === 'KeyP') togglePause();
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
});
addEventListener('keyup', e => { input.keys[e.code] = false; });
function readInput() {
  const k = input.keys;
  const kSteer = (k.ArrowRight || k.KeyD ? 1 : 0) - (k.ArrowLeft || k.KeyA ? 1 : 0);
  const touchHold = ptrs.size > 0;
  // a single finger resting still in the air for a moment, or two fingers, = grab
  let still = false; for (const p of ptrs.values()) if (performance.now() - p.t0 > 260 && Math.hypot(p.x - p.x0, p.y - p.y0) < 25) still = true;
  return { steer: kSteer || input.steer, hold: touchHold || !!k.Space, grab: ptrs.size >= 2 || (!P.grounded && still) || !!(k.ShiftLeft || k.ShiftRight || k.KeyG || k.KeyE) };
}

// ---------------------------------------------------------------- physics
const G = 9.81, up = new THREE.Vector3(0, 1, 0);
const _f = new THREE.Vector3(), _s = new THREE.Vector3(), _g = new THREE.Vector3(), _t = new THREE.Vector3();
function normalAt(x, d, out) { const e = 0.35, h = world.surfaceY;
  return out.set(h(x - e, d) - h(x + e, d), 2 * e, -(h(x, d - e) - h(x, d + e))).normalize(); }
let holdPrev = false;
function step(dt, inp) {
  const d = -P.pos.z;
  if (P.crash > 0) { // tumbling
    P.crash -= dt; P.vel.multiplyScalar(Math.exp(-2.5 * dt)); P.pos.addScaledVector(P.vel, dt);
    P.pos.y = Math.max(P.pos.y + P.vel.y * dt, world.surfaceY(P.pos.x, -P.pos.z)); P.vel.y -= G * dt;
    if (P.crash <= 0) { // restart on the piste, never on or just below a kicker
      let rd = clamp(-P.pos.z, 0, world.FIN - 5);
      for (const j of world.JUMPS) if (rd > j.d - 25 && rd < j.d + j.l + 8) rd = Math.max(0, j.d - 30);
      resetPlayer(rd, true); P.vel.multiplyScalar(10 / Math.max(1, P.vel.length())); }
    return;
  }
  if (P.grounded) {
    const n = normalAt(P.pos.x, d, P.n);
    // gravity along the surface
    _g.set(0, -G, 0); _g.addScaledVector(n, -_g.dot(n)); P.vel.addScaledVector(_g, dt);
    P.vel.addScaledVector(n, -P.vel.dot(n));
    // steering: rate falls a little with speed; crouching carves tighter
    const v = P.vel.length();
    P.psi -= inp.steer * (1.9 - Math.min(0.7, v * 0.02) + P.crouch * 0.3) * dt;
    // ski frame in the slope plane
    _f.set(-Math.sin(P.psi), 0, -Math.cos(P.psi)); _f.addScaledVector(n, -_f.dot(n)).normalize();
    _s.crossVectors(_f, n).normalize();
    let vf = P.vel.dot(_f), vs = P.vel.dot(_s);
    // edges bite: lateral velocity bleeds away (the faster you are, the more it skids)
    const off = Math.abs(P.pos.x - world.pathX(d)) > world.widthAt(d) + 1.5;
    const grip = (off ? 3 : 7.5) * (1 - Math.min(0.45, Math.abs(vs) * 0.03));
    const vs2 = vs * Math.exp(-grip * dt); P.carve = clamp(Math.abs(vs) * 0.12 + Math.abs(inp.steer) * Math.min(1, v / 10) * 0.6, 0, 1);
    // friction + air drag (tuck reduces drag)
    const mu = off ? 0.22 : 0.03, cd = 0.0042 - P.crouch * 0.0017;
    vf -= Math.sign(vf) * mu * G * n.y * dt; vf -= cd * vf * Math.abs(vf) * dt;
    if (vf < 0.5) vf = 0.5; // never slide backwards uphill
    P.vel.copy(_f).multiplyScalar(vf).addScaledVector(_s, vs2);
    // pop: release after holding to jump (bigger near a kicker lip)
    if (holdPrev && !inp.hold && P.charge > 0.18) {
      let pop = 2.4 + Math.min(P.charge, 0.9) * 2.6; if (nearLip(d)) pop *= 1.35;
      P.vel.addScaledVector(n, pop); P.grounded = false; startAir(8.5); audio.play('swoosh', { vol: 0.25, rate: 1.6, offset: 1.2, dur: 0.7 });
    }
    P.crouch += ((inp.hold ? 1 : 0) - P.crouch) * Math.min(1, dt * 8);
    P.charge = inp.hold ? P.charge + dt : 0;
    // move + follow the surface or launch off it
    const y0 = P.pos.y; P.pos.addScaledVector(P.vel, dt);
    const h = world.surfaceY(P.pos.x, -P.pos.z), pred = y0 + P.vel.y * dt;
    if (P.grounded) {
      if (pred > h + 0.04 && P.vel.y > 0.5) { P.grounded = false; P.pos.y = pred; startAir(nearLip(-P.pos.z) && holdPrev ? 7.5 : 6.5); }
      else P.pos.y = h;
    }
    // trees
    if (hitTree()) return crash('Ouch!');
    // carve spray
    const sprayRate = (P.carve * 0.9 + P.crouch * 0.1) * Math.min(1, v / 8);
    if (sprayRate > 0.12) { const k = Math.floor(sprayRate * 7); for (let i = 0; i < k; i++) {
      const side = Math.sign(vs || inp.steer || 1);
      _t.copy(P.pos).addScaledVector(_f, -0.4 + Math.random() * 0.5).addScaledVector(_s, side * 0.3);
      const out = _s.clone().multiplyScalar(side * (1.5 + Math.random() * 3 * sprayRate)).addScaledVector(n, 1 + Math.random() * 2.5).addScaledVector(P.vel, 0.55);
      spray.emit(_t, out, 0.12 + Math.random() * 0.18, 0.5 + Math.random() * 0.5); } }
    if (Math.abs(inp.steer) > 0.85 && v > 12 && Math.random() < dt * 0.9) audio.play('swoosh', { vol: 0.35 * P.carve, rate: 0.9 + Math.random() * 0.3, offset: 1.0, dur: 1.4 });
  } else {
    // airborne
    P.vel.y -= G * dt; P.vel.multiplyScalar(Math.exp(-0.02 * dt));
    P.vel.x += inp.steer * 1.2 * dt; // a touch of air control
    P.pos.addScaledVector(P.vel, dt);
    const A = P.air; A.t += dt;
    while (input.queue.length) { const q = input.queue.shift();
      if (q === 'back') A.flipT += TAU; if (q === 'front') A.flipT -= TAU; if (q === 'spinL') A.spinT += TAU; if (q === 'spinR') A.spinT -= TAU; }
    const fr = 7.6 * dt, sr = 9.5 * dt;
    A.flip += clamp(A.flipT - A.flip, -fr, fr); A.spin += clamp(A.spinT - A.spin, -sr, sr);
    if (inp.grab) A.grabT += dt;
    const h = world.surfaceY(P.pos.x, -P.pos.z);
    if (P.pos.y <= h) land(h);
  }
  // stars
  for (const r of world.rings) if (!r.got && Math.abs(-P.pos.z - r.d) < 1.4 && Math.hypot(P.pos.x - r.x, P.pos.y + 0.9 - r.y) < 1.9) {
    r.got = true; r.m.visible = false; P.stars++; addScore(250, '★ STAR', true); audio.play('swoosh', { vol: 0.5, rate: 2.2, offset: 1.3, dur: 0.5 }); }
  holdPrev = inp.hold;
}
function nearLip(d) { for (const j of world.JUMPS) { const u = d - j.d; if (u > j.l - 3 && u < j.l + 1.6) return true; } return false; }
function startAir(cap = 8) { P.vel.y = Math.min(P.vel.y, cap); P.air = { t: 0, flip: 0, flipT: 0, spin: 0, spinT: 0, grabT: 0, y0: P.pos.y }; input.queue.length = 0; }
function hitTree() { const d = -P.pos.z; if (Math.abs(P.pos.x - world.pathX(d)) < world.widthAt(d) + 2) return false;
  for (const [x, td] of world.treeSpots) if (Math.abs(td - d) < 0.9 && Math.abs(x - P.pos.x) < 0.9) return true;
  for (const [x, rd, r] of world.rockSpots) if (Math.abs(rd - d) < r && Math.hypot(x - P.pos.x, rd - d) < r) return true; return false; }
function land(h) {
  const A = P.air; P.grounded = true; P.pos.y = h; P.air = null;
  const n = normalAt(P.pos.x, -P.pos.z, P.n);
  const impact = -P.vel.dot(n);
  const flipOff = Math.abs(A.flip - A.flipT) + Math.abs(A.flip - Math.round(A.flip / TAU) * TAU);
  const spinOff = Math.abs(A.spin - A.spinT) + Math.abs(A.spin - Math.round(A.spin / TAU) * TAU);
  P.lastLandInfo = { flipOff: +flipOff.toFixed(2), spinOff: +spinOff.toFixed(2), impact: +impact.toFixed(1), air: +A.t.toFixed(2) };
  if (flipOff > 0.75 || spinOff > 0.9 || impact > 27) { audio.play('land', { vol: 1, rate: 0.7 }); return crash(impact > 27 ? 'Too heavy!' : 'Wipeout!'); }
  if (impact > 15) popup('Heavy landing', '', 'bad');
  P.vel.addScaledVector(n, -P.vel.dot(n)); P.vel.multiplyScalar(1 - Math.min(0.3, Math.max(0, impact - 8) * 0.02));
  // a landed trick comes down clean: skis line up with the direction of travel
  if (P.vel.x * P.vel.x + P.vel.z * P.vel.z > 1) P.psi = Math.atan2(-P.vel.x, -P.vel.z); else P.psi += A.spin;
  audio.play('land', { vol: clamp(0.3 + impact * 0.06, 0.3, 1), rate: 0.9 + Math.random() * 0.2 });
  for (let i = 0; i < 40; i++) spray.emit(P.pos, new THREE.Vector3((Math.random() - 0.5) * 6, 1 + Math.random() * 3, (Math.random() - 0.5) * 6).addScaledVector(P.vel, 0.4), 0.2 + Math.random() * 0.25, 0.7 + Math.random() * 0.5);
  // ---- score the trick
  const flips = Math.round(Math.abs(A.flipT) / TAU), spins = Math.round(Math.abs(A.spinT) / TAU), grab = A.grabT > 0.25;
  let pts = 0; const parts = [];
  if (spins) { parts.push(['360', '720', '1080', '1440'][Math.min(3, spins - 1)]); pts += [500, 1200, 2000, 3000][Math.min(3, spins - 1)]; }
  if (flips) { const dir = A.flipT > 0 ? 'Backflip' : 'Frontflip'; parts.push((flips === 2 ? 'Double ' : flips >= 3 ? 'Triple ' : '') + dir); pts += [1000, 2500, 4500][Math.min(2, flips - 1)]; }
  if (grab) { parts.push(spins || flips ? 'Mute Grab' : 'Mute Grab'); pts += 300 + Math.floor(A.grabT * 400); }
  if (A.t > 0.9) { pts += Math.floor(A.t * 150); if (!parts.length) parts.push(A.t > 1.8 ? 'Huge Air' : 'Big Air'); }
  if (pts > 0) {
    P.combo = P.lastLand > P.time - 7 ? P.combo + 1 : 1; P.lastLand = P.time;
    addScore(pts, parts.join(' '), false);
    if (pts >= 1500) audio.play('cheer', { vol: clamp(pts / 5000, 0.35, 0.9) });
  }
}
function crash(msg) {
  P.lastCrash = msg + ' ' + JSON.stringify(P.lastLandInfo || {});
  P.crash = 1.8; P.grounded = true; P.air = null; P.combo = 0; P.lastLand = -9;
  popup(msg, '', 'bad'); audio.play('crash', { vol: 1 }); audio.play('scrape', { vol: 0.5, rate: 0.8 });
  for (let i = 0; i < 90; i++) spray.emit(P.pos, new THREE.Vector3((Math.random() - 0.5) * 8, 1 + Math.random() * 4, (Math.random() - 0.5) * 8).addScaledVector(P.vel, 0.3), 0.25 + Math.random() * 0.3, 0.8 + Math.random() * 0.6);
  P.crashSpin = new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
}
function addScore(pts, name, quiet) {
  const mult = quiet ? 1 : Math.min(8, Math.max(1, P.combo));
  P.score += pts * mult; popup(name, `+${(pts * mult).toLocaleString()}${mult > 1 ? `  (x${mult})` : ''}`, quiet ? 'star' : '');
}

// ---------------------------------------------------------------- weather
function weatherAt(prog, t) {
  const mode = cfg.weather;
  const base = { snow: 0, fog: R.fog[1], wind: 0.2, storm: 0 };
  if (mode === 'clear') return base;
  if (mode === 'snow') return { snow: 0.45 + 0.1 * Math.sin(t * 0.4), fog: Math.max(R.fog[1], 0.0045), wind: 0.6, storm: 0.1 };
  if (mode === 'blizzard') return { snow: 0.95, fog: 0.011 + 0.004 * Math.sin(t * 0.25), wind: 2 + Math.sin(t * 0.9), storm: 0.75 };
  // auto: each run has its own changing weather
  if (cfg.run === 1) { const k = THREE.MathUtils.smoothstep(prog, 0.45, 0.85); return { snow: k * 0.35, fog: R.fog[1] + k * 0.003, wind: 0.2 + k * 0.6, storm: 0 }; }
  if (cfg.run === 2) { const gust = 0.5 + 0.5 * Math.sin(t * 0.31) * Math.sin(t * 0.17 + 1); return { snow: 0.6 + gust * 0.4, fog: 0.007 + gust * 0.007, wind: 1 + gust * 1.6, storm: 0.35 + gust * 0.45 }; }
  const k = THREE.MathUtils.smoothstep(prog, 0.35, 0.6); return { snow: 0.08 + k * 0.3, fog: R.fog[1] + k * 0.002, wind: 0.3 + k * 0.5, storm: 0 };
}

// ---------------------------------------------------------------- camera + skier visuals
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), _dir = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
function updateCamera(dt, snap) {
  const hv = _dir.set(P.vel.x, 0, P.vel.z); if (hv.lengthSq() < 1) hv.set(-Math.sin(P.psi), 0, -Math.cos(P.psi)); hv.normalize();
  const air = P.grounded ? 0 : Math.min(3, P.pos.y - world.surfaceY(P.pos.x, -P.pos.z));
  const dist = 4.9 + Math.min(1.4, P.vel.length() * 0.04), hgt = 3.8 + air * 0.35;
  // height is measured from the snow under the camera (uphill behind the skier) as well as from the skier
  const want = _t.copy(P.pos).addScaledVector(hv, -dist); want.y = Math.max(P.pos.y + hgt, world.surfaceY(want.x, -want.z) + 3.4);
  const look = new THREE.Vector3().copy(P.pos).addScaledVector(hv, 6).add(new THREE.Vector3(0, 0.2 - air * 0.2, 0));
  if (snap) { camPos.copy(want); camLook.copy(look); }
  const k = 1 - Math.exp(-dt * (P.crash > 0 ? 1.5 : 4.5));
  camPos.lerp(want, k); camLook.lerp(look, 1 - Math.exp(-dt * 8));
  camera.position.copy(camPos); camera.lookAt(camLook);
}
let poseT = 0;
function updateSkier(dt, inp) {
  // pose: carve on the ground, compact in the air, grab when grabbing, flail when crashing
  poseT += dt;
  let pose;
  if (P.crash > 0) pose = POSES.crash();
  else if (P.grounded) pose = POSES.carve({ crouch: 0.25 + P.crouch * 0.7, lean: P.lean * 0.8 });
  else { P.grabSm += ((inp.grab ? 1 : 0) - P.grabSm) * Math.min(1, dt * 12); pose = blendPose(POSES.air(), POSES.grab(), P.grabSm); }
  if (P.grounded) P.grabSm = 0;
  poseSkier(sk, pose);
  // body orientation
  P.lean += ((P.grounded && P.crash <= 0 ? -inp.steer * Math.min(1, P.vel.length() / 12) : 0) - P.lean) * Math.min(1, dt * 6);
  const n = P.grounded ? P.n : up;
  _q.setFromUnitVectors(up, n);
  if (P.crash > 0) { pivot.rotation.x += P.crashSpin.x * dt; pivot.rotation.y += P.crashSpin.y * dt; pivot.rotation.z += P.crashSpin.z * dt; }
  else {
    const A = P.air; _e.set(A ? A.flip : 0, P.psi + (A ? A.spin : 0), P.lean * 0.5, 'YXZ');
    _q2.setFromEuler(_e); pivot.quaternion.copy(_q).multiply(_q2);
  }
  pivot.position.copy(P.pos).addScaledVector(n, 0.9);
  // ski trails
  if (P.grounded && P.crash <= 0) {
    _s.set(Math.cos(P.psi), 0, -Math.sin(P.psi));
    for (const [tr, o] of [[trails.L, -0.14], [trails.R, 0.14]]) {
      const p = _t.copy(P.pos).addScaledVector(_s, o);
      if (!tr.last || tr.last.distanceTo(p) > 0.6) { if (tr.last && tr.last.distanceTo(p) > 3) tr.n = 0; trails.add(tr, p, _s, 0.05 + P.carve * 0.03); tr.last = p.clone(); }
    }
  } else { trails.L.last = trails.R.last = null; }
}

// ---------------------------------------------------------------- HUD
const hud = { score: $('#score'), combo: $('#combo'), speed: $('#speed'), time: $('#time'), prog: $('#prog i'), stars: $('#stars'), pop: $('#popups'), charge: $('#charge i'), weather: $('#weather') };
function popup(title, sub, cls) {
  const el = document.createElement('div'); el.className = 'pop ' + (cls || ''); el.innerHTML = `<div class="t1">${title}</div>${sub ? `<div class="t2">${sub}</div>` : ''}`;
  hud.pop.appendChild(el); setTimeout(() => el.remove(), 1700);
}
function updateHud() {
  hud.score.textContent = Math.floor(P.score).toLocaleString();
  hud.combo.textContent = P.combo > 1 ? `COMBO x${Math.min(8, P.combo)}` : '';
  hud.speed.innerHTML = `${Math.round(P.vel.length() * 3.6)}<span> km/h</span>`;
  hud.time.textContent = fmtTime(P.time);
  hud.prog.style.width = `${clamp(-P.pos.z / world.FIN, 0, 1) * 100}%`;
  hud.stars.textContent = `★ ${P.stars}/${world.rings.length}`;
  hud.charge.style.width = `${P.grounded ? Math.min(1, P.charge / 0.9) * 100 : 0}%`;
  const w = world.W; hud.weather.textContent = (w.snow > 0.7 ? 'Blizzard' : w.snow > 0.25 ? 'Snowing' : w.snow > 0.05 ? 'Light snow' : R.night ? 'Clear night' : 'Clear');
}
const fmtTime = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;

// ---------------------------------------------------------------- loop
let state = 'menu', last = 0, clock = 0, paused = false;
function render() { if (cfg.quality === 'low' && !R.night) renderer.render(scene, camera); else composer.render(); }
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
  if (state !== 'play' || paused) { if (state === 'play' || state === 'results') render(); return; }
  clock += dt;
  const inp = readInput(); P.steer = inp.steer;
  const sub = Math.ceil(dt / (1 / 120)), h = dt / sub;
  if (!window.__skt.hold) for (let i = 0; i < sub; i++) step(h, inp);
  if (!P.finished) P.time += dt;
  const prog = clamp(-P.pos.z / world.FIN, 0, 1);
  const w = weatherAt(prog, clock); world.setWeather(w);
  world.sun.intensity = R.sunI * (1 - 0.55 * Math.min(1, w.snow));
  spray.update(dt); updateSkier(dt, inp); updateCamera(dt);
  world.update(dt, camera.position, P.pos, clock);
  if (world.follow) { world.follow.position.set(P.pos.x - 3, P.pos.y + 18, P.pos.z + 10); world.follow.target.position.copy(P.pos); }
  audio.update({ speed: P.vel.length(), carve: P.grounded ? P.carve : 0, grounded: P.grounded && P.crash <= 0, crouch: P.crouch > 0.5, weatherWind: Math.min(1, w.wind / 2), weatherStorm: w.storm });
  if (!P.finished && -P.pos.z > world.FIN) finish();
  if (P.finished) { P.vel.multiplyScalar(Math.exp(-1.2 * dt)); }
  updateHud(); render();
}
requestAnimationFrame(loop);

// ---------------------------------------------------------------- flow: menu → play → results
function finish() {
  P.finished = true; audio.play('cheer', { vol: 0.9 });
  const key = `best${cfg.run}`, best = store.get(key, 0), isBest = P.score > best; if (isBest) store.set(key, Math.floor(P.score));
  const medal = P.score > [9000, 14000, 20000][cfg.run - 1] ? 'gold' : P.score > [4500, 7000, 10000][cfg.run - 1] ? 'silver' : P.score > 1500 ? 'bronze' : '';
  setTimeout(() => {
    $('#res-score').textContent = Math.floor(P.score).toLocaleString();
    $('#res-time').textContent = fmtTime(P.time); $('#res-stars').textContent = `${P.stars}/${world.rings.length}`;
    $('#res-best').textContent = isBest ? 'NEW BEST!' : `Best ${Math.max(best, Math.floor(P.score)).toLocaleString()}`;
    $('#res-medal').className = 'medal ' + medal; $('#res-medal').textContent = medal ? medal.toUpperCase() : 'FINISHED';
    $('#res-next').style.display = cfg.run < 3 ? '' : 'none';
    show('#results'); state = 'results';
  }, 1600);
}
function show(id) { for (const el of document.querySelectorAll('.screen')) el.classList.toggle('on', '#' + el.id === id); $('#hudwrap').classList.toggle('on', id === null); }
function setLoading(t) { $('#loading-text').textContent = t; show('#loading'); }
function togglePause() { if (state !== 'play') return; paused = !paused; $('#pause').classList.toggle('on', paused); }

async function startRun(run) {
  cfg.run = run; await audio.unlock();
  await buildRun();
  resetPlayer(0); clock = 0; state = 'play'; paused = false; show(null);
  updateCamera(1, true);
  const hint = $('#hint'); hint.classList.add('on'); setTimeout(() => hint.classList.remove('on'), 6500);
}
function bestText(r) { const b = store.get(`best${r}`, 0); return b ? `Best ${b.toLocaleString()}` : 'Not yet skied'; }

// menu wiring
function refreshMenu() {
  document.querySelectorAll('[data-gender]').forEach(b => b.classList.toggle('sel', b.dataset.gender === cfg.gender));
  document.querySelectorAll('[data-outfit]').forEach(b => b.classList.toggle('sel', b.dataset.outfit === cfg.outfit));
  document.querySelectorAll('[data-weather]').forEach(b => b.classList.toggle('sel', b.dataset.weather === cfg.weather));
  document.querySelectorAll('[data-quality]').forEach(b => b.classList.toggle('sel', b.dataset.quality === cfg.quality));
  for (let r = 1; r <= 3; r++) $(`#best${r}`).textContent = bestText(r);
}
document.querySelectorAll('[data-gender]').forEach(b => b.onclick = () => { cfg.gender = b.dataset.gender; store.set('gender', cfg.gender); refreshMenu(); });
document.querySelectorAll('[data-outfit]').forEach(b => b.onclick = () => { cfg.outfit = b.dataset.outfit; store.set('outfit', cfg.outfit); refreshMenu(); });
document.querySelectorAll('[data-weather]').forEach(b => b.onclick = () => { cfg.weather = b.dataset.weather; store.set('weather', cfg.weather); refreshMenu(); });
document.querySelectorAll('[data-quality]').forEach(b => b.onclick = () => { cfg.quality = b.dataset.quality; store.set('quality', cfg.quality); refreshMenu(); });
document.querySelectorAll('[data-run]').forEach(b => b.onclick = () => startRun(+b.dataset.run));
$('#res-retry').onclick = () => { resetPlayer(0); clock = 0; state = 'play'; show(null); updateCamera(1, true); };
$('#res-next').onclick = () => startRun(cfg.run + 1);
$('#res-menu').onclick = () => { state = 'menu'; refreshMenu(); show('#menu'); };
$('#btn-pause').onclick = togglePause;
$('#pause-resume').onclick = togglePause;
$('#pause-restart').onclick = () => { togglePause(); resetPlayer(0); clock = 0; updateCamera(1, true); };
$('#pause-menu').onclick = () => { paused = false; $('#pause').classList.remove('on'); state = 'menu'; refreshMenu(); show('#menu'); };
$('#btn-mute').onclick = () => { audio.setMuted(!audio.muted); $('#btn-mute').textContent = audio.muted ? '🔇' : '🔊'; };
refreshMenu(); show('#menu');
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js?v=6').catch(() => { });

// test hooks (used by automated screenshots; harmless in play)
window.__skt = { P, cfg, startRun, input, snap: () => { updateSkier(0.016, { steer: 0, hold: false, grab: !P.grounded }); updateCamera(1, true); }, get world() { return world; }, get state() { return state; }, step: (dt, inp) => step(dt, inp), render };
