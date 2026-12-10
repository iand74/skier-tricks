// World builder: terrain, piste, kickers, forests, rocks, mountains, chairlift, sky, weather.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// ---------- noise ----------
function makeNoise(seed = 1) {
  const p = new Uint8Array(512); let s = seed * 9301 + 49297;
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const perm = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const g = (h, x, y) => { const a = (h & 7) * Math.PI / 4; return Math.cos(a) * x + Math.sin(a) * y; };
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  const n2 = (x, y) => { const X = Math.floor(x) & 255, Y = Math.floor(y) & 255; x -= Math.floor(x); y -= Math.floor(y);
    const u = f(x), v = f(y), A = p[X] + Y, B = p[X + 1] + Y;
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(g(p[A], x, y), g(p[B], x - 1, y), u), THREE.MathUtils.lerp(g(p[A + 1], x, y - 1), g(p[B + 1], x - 1, y - 1), u), v); };
  const fbm = (x, y, o = 5) => { let a = 0, amp = 1, fr = 1, t = 0; for (let i = 0; i < o; i++) { a += n2(x * fr, y * fr) * amp; t += amp; amp *= 0.5; fr *= 2.02; } return a / t; };
  const ridge = (x, y, o = 6) => { let a = 0, amp = 1, fr = 1, t = 0, w = 1; for (let i = 0; i < o; i++) { let n = 1 - Math.abs(n2(x * fr, y * fr)); n *= n * w; w = Math.min(1, n * 2); a += n * amp; t += amp; amp *= 0.5; fr *= 2.05; } return a / t; };
  return { n2, fbm, ridge, r };
}

export const RUNS = {
  1: { name: 'Sunrise Meadows', grade: 'BLUE', badge: '#2f7fe0', weather: 'Clear · -4°C',
    sky: [0x2f7fe8, 0xffe2c4], sunCol: 0xfff0d6, sunI: 3.0, hemi: [0xcfe6ff, 0xfff4e8, 0.85], fog: [0xe9eef7, 0.0014], exposure: 1.0,
    sunDir: [-0.45, 0.32, -0.85], slope: 0.24, width: 22, wiggle: [22, 0.010, 7, 0.027], trees: 0.75, snow: 0, clouds: 0.5, outfit: 'red' },
  2: { name: 'Blizzard Gully', grade: 'RED', badge: '#d8322a', weather: 'Heavy snow · -11°C',
    sky: [0xaab6c2, 0xdfe5ea], sunCol: 0xffffff, sunI: 1.2, hemi: [0xe6eef5, 0xffffff, 1.5], fog: [0xd3dbe2, 0.011], exposure: 1.0,
    sunDir: [0.3, 0.8, -0.4], slope: 0.34, width: 13, wiggle: [16, 0.016, 9, 0.04], trees: 1.0, snow: 12000, clouds: 0, outfit: 'green' },
  3: { name: 'Aurora Couloir', grade: 'BLACK', badge: '#111', weather: 'Night · Aurora · -17°C',
    sky: [0x030616, 0x14224d], sunCol: 0x9fb8ff, sunI: 0.6, hemi: [0x5566aa, 0x223355, 0.4], fog: [0x0a1230, 0.0035], exposure: 1.25,
    sunDir: [0.5, 0.7, -0.5], slope: 0.42, width: 16, wiggle: [26, 0.009, 12, 0.023], trees: 0.6, snow: 2500, night: true, clouds: 0, outfit: 'yellow' },
};

export function buildWorld(scene, renderer, R, runId, QL = {}) {
  const FIN = 1100, LEN = 1260, D0 = 60; // course length, terrain length, terrain start before d=0
  const N = makeNoise(runId * 7 + 3);
  const [A1, F1, A2, F2] = R.wiggle;
  const pathX = d => A1 * Math.sin(d * F1) + A2 * Math.sin(d * F2 + 1.3);
  const JUMPS = []; { const [hMin, hMax] = { BLUE: [1.6, 2.8], RED: [2.2, 3.6], BLACK: [2.8, 4.6] }[R.grade];
    for (let d = 70; d < FIN - 60; d += 75 + N.r() * 50) { const h = hMin + N.r() * (hMax - hMin); JUMPS.push({ d, h, l: 5 + h * 2.6 }); } }

  // ---- the fall line: pitch varies down the run (steep walls, run-outs, park-style landings) ----
  const g1 = N.r() * 6, g2 = N.r() * 6, steep = { BLUE: 0.55, RED: 0.8, BLACK: 0.95 }[R.grade];
  const WALLS = []; // steep pitches placed between the jumps
  for (let i = 0; i < JUMPS.length; i++) { const a = JUMPS[i].d + JUMPS[i].l + 3 + 24 + JUMPS[i].h * 7 + 22, b = (JUMPS[i + 1] ? JUMPS[i + 1].d : FIN) - 25;
    if (b - a > 25 && N.r() < 0.75) WALLS.push({ c: (a + b) / 2, w: Math.min(30, (b - a) / 2.5), k: steep * (0.6 + N.r() * 0.6) }); }
  const KNOLLS = []; for (let d = 40; d < FIN; d += 25 + N.r() * 40) { if (!JUMPS.some(j => d > j.d - 30 && d < j.d + j.l + 45)) KNOLLS.push({ d, h: 0.5 + N.r() * (R.grade === 'BLUE' ? 0.6 : 1.1), w: 4 + N.r() * 4 }); }
  function pitch(d) { // tan of the slope along the run
    let p = R.slope * (1 + 0.28 * Math.sin(d * 0.011 + g1) + 0.18 * Math.sin(d * 0.029 + g2));
    for (const w of WALLS) { const t = (d - w.c) / w.w; if (Math.abs(t) < 3) p += R.slope * w.k * Math.exp(-t * t); }
    for (const j of JUMPS) { // calmer approach + table, then a steep landing that eases into the run-out
      const u = d - j.d, L0 = j.l + 3, LL = 24 + j.h * 7;
      if (u > -30 && u < L0) p *= 0.55;
      else if (u >= L0 && u < L0 + LL) { const t = (u - L0) / LL; p += (0.38 + j.h * 0.06) * Math.sin(Math.PI * Math.min(1, t * 1.6 + 0.0)) ** 2 * (1 - t * 0.3); }
    }
    return Math.min(0.78, Math.max(0.06, p));
  }
  const STEP = 0.5, PROF = new Float32Array(Math.ceil((LEN + D0 + 40) / STEP) + 2);
  for (let i = 1; i < PROF.length; i++) { const d = -D0 - 20 + i * STEP; PROF[i] = PROF[i - 1] - pitch(d - STEP / 2) * STEP; }
  const prof = d => { const f = (d + D0 + 20) / STEP, i = Math.max(0, Math.min(PROF.length - 2, Math.floor(f))), t = f - i; return PROF[i] + (PROF[i + 1] - PROF[i]) * t; };
  const y0 = prof(0); const fall = d => prof(d) - y0;
  // piste width breathes: wide bowls, narrow chokes (narrowest on the black run)
  const widthAt = d => Math.max(9, R.width * (0.85 + 0.25 * Math.sin(d * 0.013 + g2) + 0.12 * Math.sin(d * 0.041 + g1)) * (WALLS.some(w => Math.abs(d - w.c) < w.w) && R.grade === 'BLACK' ? 0.72 : 1));
  function groundY(x, d) {
    const px = pathX(d), dx = Math.abs(x - px), w = widthAt(d);
    let y = fall(d);
    y += 0.35 * N.fbm(x * 0.04, d * 0.04, 3) + 0.06 * N.n2(x * 0.5, d * 0.5);
    for (const k of KNOLLS) { const t = (d - k.d) / k.w; if (Math.abs(t) < 3) y += k.h * Math.exp(-t * t) * (1 - Math.min(1, Math.max(0, (dx - w) / 6))); }
    const out = Math.max(0, dx - w);
    if (out > 0) {
      // rugged banks: steepening walls, ridged rock spurs and stepped cliff bands
      const side = Math.sign(x - px), r = N.ridge(x * 0.018 + side * 3, d * 0.018, 5);
      y += Math.pow(out, 1.3) * 0.24 + out * 0.35 * N.fbm(x * 0.03 + 5, d * 0.03, 4) * 3;
      y += r * Math.min(out, 40) * 0.55;
      const band = out / 9 + N.fbm(x * 0.02, d * 0.02, 3) * 1.4, fr = band - Math.floor(band);
      y += (Math.floor(band) + THREE.MathUtils.smoothstep(fr, 0.55, 0.75)) * 2.2 * Math.min(1, out / 10);
    }
    if (runId === 3 && dx < w) y += 0.32 * Math.sin(x * 0.62 + Math.sin(d * 0.2)) * Math.sin(d * 0.52);
    return y;
  }

  // ground plus kicker ramps: kickers are tilted planes following the slope, shaped by the same bezier as their mesh
  function kickH(j, u) {
    const l = j.l, h = j.h;
    if (u < 0) return 0;
    if (u < l) { const t = (1.3 - Math.sqrt(Math.max(0, 1.69 - 1.2 * u / l))) / 0.6; return 0.1 * t * (1 - t) + h * t * t; }
    if (u < l + 1.4) return h;
    if (u < l + 3.2) { const k = (u - l - 1.4) / 1.8; return h * (1 - k * k); }
    return 0;
  }
  function surfaceY(x, d) {
    const g = groundY(x, d); let best = g;
    for (const j of JUMPS) { const u = d - j.d; if (u < -1 || u > j.l + 3.5) continue;
      const lat = Math.abs(x - pathX(j.d)); if (lat > 4.1) continue;
      const fall = lat > 3.5 ? 1 - (lat - 3.5) / 0.6 : 1;
      const base = groundY(pathX(j.d), j.d) - 0.45 - u * j.tilt;
      best = Math.max(best, base + kickH(j, u) * 1.03 * fall); }
    return best;
  }
  for (const j of JUMPS) j.tilt = (fall(j.d) - fall(j.d + j.l)) / j.l;
  // ---------- sky ----------
  const sunDir = new THREE.Vector3(...R.sunDir).normalize();
  const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
    uniforms: { top: { value: new THREE.Color(R.sky[0]) }, bot: { value: new THREE.Color(R.sky[1]) }, night: { value: R.night ? 1 : 0 }, sunDir: { value: sunDir }, clouds: { value: R.clouds } },
    vertexShader: `varying vec3 vP;void main(){vP=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform vec3 top,bot,sunDir;uniform float night,clouds;varying vec3 vP;
     float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
     float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
     float fbm(vec2 p){float a=0.,m=.5;for(int i=0;i<5;i++){a+=vn(p)*m;p*=2.03;m*=.5;}return a;}
     void main(){vec3 d=normalize(vP);float t=clamp(d.y*2.6+0.04,0.,1.);vec3 c=mix(bot,top,pow(t,0.65));
      float sd=max(dot(d,sunDir),0.);
      if(night<0.5){c+=vec3(1.,.85,.6)*pow(sd,8.)*0.35+vec3(1.,.95,.85)*pow(sd,900.)*6.;
        if(clouds>0.&&d.y>0.){vec2 uv=d.xz/(d.y+0.15)*1.6;float cl=smoothstep(0.5,0.85,fbm(uv+vec2(3.,1.)));c=mix(c,mix(vec3(1.,.93,.85),vec3(1.),t)*1.05+pow(sd,4.)*0.3,cl*clouds*smoothstep(0.,0.2,d.y));}}
      else{vec2 g=floor(d.xz/max(d.y,0.05)*240.);float s=step(0.997,h(g))*smoothstep(0.02,0.3,d.y)*(0.5+0.5*h(g+1.));c+=vec3(s);
        float a=fbm(vec2(d.x*4.+sin(d.z*3.)*1.5,d.z*1.2))*1.6;float band=smoothstep(0.02,0.18,d.y)*(1.-smoothstep(0.35,0.85,d.y));
        float curtain=pow(abs(sin(d.x*7.+fbm(d.xz*3.)*4.)),3.);
        c+=mix(vec3(0.1,1.,0.5),vec3(0.6,0.2,1.),smoothstep(0.15,0.5,d.y))*a*band*curtain*1.2;}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
     }` });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 48, 24), skyMat); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  // env map from sky for reflections
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat));
  envScene.add(new THREE.Mesh(new THREE.CircleGeometry(100, 32).rotateX(-Math.PI / 2).translate(0, -5, 0), new THREE.MeshBasicMaterial({ color: R.night ? 0x334477 : 0xf0f4ff })));
  const pm = new THREE.PMREMGenerator(renderer); const env = pm.fromScene(envScene, 0.02).texture; scene.environment = env; scene.environmentIntensity = R.night ? 0.35 : 0.6;
  scene.fog = new THREE.FogExp2(R.fog[0], R.fog[1]);

  // ---------- lights ----------
  scene.add(new THREE.HemisphereLight(R.hemi[0], R.hemi[1], R.hemi[2]));
  const sun = new THREE.DirectionalLight(R.sunCol, R.sunI); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, far: 400 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);

  // ---------- terrain ----------
  const WID = 300, SX = QL.low ? 130 : 200, SZ = QL.low ? 560 : 880;
  const tg = new THREE.PlaneGeometry(WID, LEN, SX, SZ); tg.rotateX(-Math.PI / 2);
  const pos = tg.attributes.position, col = new Float32Array(pos.count * 3);
  const cP = new THREE.Color(R.night ? 0xe6edff : 0xffffff), cOff = new THREE.Color(R.night ? 0xc4d0f2 : 0xeef3fb), cRock = new THREE.Color(0x585d66), cShade = new THREE.Color(0xd5def0);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), d = -pos.getZ(i) + LEN / 2 - D0;
    pos.setZ(i, -d); const y = groundY(x, d); pos.setY(i, y);
    const dx = Math.abs(x - pathX(d)), wd = widthAt(d); const t = THREE.MathUtils.smoothstep(dx, wd - 1.5, wd + 3);
    const c = cP.clone().lerp(cOff, t);
    const wind = N.fbm(x * 0.05, d * 0.05, 3); if (t > 0.5) c.lerp(cShade, Math.max(0, wind) * 0.8);
    col.set([c.r, c.g, c.b], i * 3);
  }
  tg.setAttribute('color', new THREE.BufferAttribute(col, 3)); tg.computeVertexNormals();
  // rock on steep faces
  const nrm = tg.attributes.normal;
  for (let i = 0; i < pos.count; i++) { const st = 1 - nrm.getY(i); if (st > 0.3) { const k = THREE.MathUtils.smoothstep(st + N.n2(pos.getX(i) * 0.2, pos.getZ(i) * 0.2) * 0.15, 0.32, 0.45); const c = new THREE.Color().fromArray(col, i * 3).lerp(cRock, k); col.set([c.r, c.g, c.b], i * 3); } }

  const snowTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 512; i += 4) { g.fillStyle = `rgba(165,185,215,${0.1 + 0.06 * Math.random()})`; g.fillRect(0, i + Math.random(), 512, 1.6); }
    for (let i = 0; i < 12000; i++) { const v = 205 + Math.random() * 50; g.fillStyle = `rgba(${v - 18},${v - 6},${v},0.3)`; g.fillRect(Math.random() * 512, Math.random() * 512, 1.5, 1.5); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(50, 210); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  // tracks from other skiers baked into a canvas spanning the terrain
  const trackTex = (() => { const c = document.createElement('canvas'); c.width = 1024; c.height = QL.low ? 4096 : 8192; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    const toPx = (x, d) => [(x + WID / 2) / WID * c.width, (d + D0) / LEN * c.height];
    for (let k = 0; k < 44; k++) { const off = (N.r() * 2 - 1) * R.width * 0.7, amp = 3 + N.r() * 6, fr = 0.05 + N.r() * 0.08, ph = N.r() * 6, d0 = N.r() * (FIN + 20);
      for (const sep of [-0.12, 0.12]) { g.beginPath(); for (let d = d0; d < d0 + 160; d += 0.5) { const x = pathX(d) + off + Math.sin(d * fr + ph) * amp + sep; const [px, py] = toPx(x, d); d === d0 ? g.moveTo(px, py) : g.lineTo(px, py); }
        g.strokeStyle = 'rgba(150,170,205,0.55)'; g.lineWidth = 1.6; g.stroke(); } }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
  const tmat = new THREE.MeshStandardMaterial({ vertexColors: true, map: snowTex, roughness: 0.78, metalness: 0 });
  tmat.onBeforeCompile = sh => {
    sh.uniforms.tracks = { value: trackTex }; sh.uniforms.sunD = { value: sunDir };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTUv; varying vec3 vWP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTUv = vec2(uv.x, 1.0-uv.y); vWP = (modelMatrix*vec4(position,1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tracks; uniform vec3 sunD; varying vec2 vTUv; varying vec3 vWP;\nfloat hs(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}')
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= texture2D(tracks, vTUv).rgb;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        { vec3 cell=floor(vWP*55.); float g=hs(cell); vec3 V=normalize(cameraPosition-vWP); vec3 fn=normalize(vec3(0,1,0)+(vec3(hs(cell+1.),1.,hs(cell+2.))-.5)*0.6); float spec=pow(clamp(dot(reflect(-sunD,fn),V),1e-4,1.),40.);
          float dist=length(cameraPosition-vWP); totalEmissiveRadiance += vec3(1.,.98,.95)*step(0.993,g)*spec*2.5*(1.-smoothstep(5.,40.,dist)); }`);
  };
  const terrain = new THREE.Mesh(tg, tmat); terrain.receiveShadow = true; scene.add(terrain);

  // ---------- distant mountains ----------
  {
    const S = 5200, n = QL.low ? 180 : 260; const mg = new THREE.PlaneGeometry(S, S, n, n); mg.rotateX(-Math.PI / 2);
    const p = mg.attributes.position, c = new Float32Array(p.count * 3);
    const cx = 0, cz = -350, base = fall(600) - 60;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + cx, z = p.getZ(i) + cz * 1.7; p.setX(i, x); p.setZ(i, z);
      const dCorr = Math.hypot(x / 1.3, (z - cz * 1.7) / 1.9);
      const mask = THREE.MathUtils.smoothstep(dCorr, 420, 900);
      const h = N.ridge(x * 0.0011, z * 0.0011, 7) * 900 * mask + N.fbm(x * 0.004, z * 0.004, 4) * 60 - 100;
      p.setY(i, base + h + (runId === 3 ? -120 : 0));
    }
    mg.computeVertexNormals(); const nn = mg.attributes.normal;
    const rock = new THREE.Color(R.night ? 0x2a3358 : 0x6b7280), snow = new THREE.Color(R.night ? 0xb8c6f0 : 0xffffff), dark = new THREE.Color(R.night ? 0x1a2240 : 0x4a5262);
    for (let i = 0; i < p.count; i++) {
      const ny = nn.getY(i), y = p.getY(i); const k = THREE.MathUtils.smoothstep(ny + N.n2(p.getX(i) * 0.02, p.getZ(i) * 0.02) * 0.12, 0.72, 0.85);
      const cc = rock.clone().lerp(dark, THREE.MathUtils.smoothstep(-y, 0, 400) * 0.5).lerp(snow, k); c.set([cc.r, cc.g, cc.b], i * 3);
    }
    mg.setAttribute('color', new THREE.BufferAttribute(c, 3));
    const m = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }));
    m.material.fog = true; scene.add(m);
  }

  // ---------- trees ----------
  const treeVariants = [0, 1, 2].map(v => {
    const parts = [];
    const trunk = new THREE.CylinderGeometry(0.12, 0.22, 2.2, 7); trunk.translate(0, 1.1, 0); paint(trunk, () => [0.27, 0.18, 0.12]); parts.push(trunk);
    const tiers = 7 + v;
    for (let k = 0; k < tiers; k++) {
      const t = k / tiers, r = 2.3 * (1 - t) + 0.25, h = 1.5 - t * 0.5, y = 1.0 + k * (6.5 + v) / tiers;
      const cg = new THREE.ConeGeometry(r, h, 11, 2, true); cg.translate(0, y + h / 2, 0);
      const cp = cg.attributes.position;
      for (let i = 0; i < cp.count; i++) { const px = cp.getX(i), pz = cp.getZ(i), py = cp.getY(i); const rr = Math.hypot(px, pz); if (rr > 0.2) { const a = Math.atan2(pz, px); const jag = 1 + 0.18 * Math.sin(a * 11 + k * 1.7) + (N.r() - 0.5) * 0.15; cp.setXYZ(i, px * jag, py - (rr / r) * 0.35 * (k % 2 ? 1 : 0.7), pz * jag); } }
      cg.computeVertexNormals();
      paint(cg, (x, y2, z, n) => { const snowy = (y2 - y) > h * 0.3 && N.n2(x * 2.5 + k * 3, z * 2.5 + y2) > 0.05; return snowy ? (R.night ? [0.75, 0.8, 0.95] : [0.95, 0.97, 1.0]) : (R.night ? [0.06, 0.15, 0.13] : [0.1 + N.r() * 0.03, 0.26 + N.r() * 0.05, 0.17]); });
      parts.push(cg);
    }
    return mergeGeometries(parts.map(g => g.toNonIndexed()));
  });
  function paint(g, fn) { const p = g.attributes.position, n = g.attributes.normal, c = new Float32Array(p.count * 3), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(n, i); c.set(fn(p.getX(i), p.getY(i), p.getZ(i), v), i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
  const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
  const counts = [0, 0, 0], mats = [[], [], []];
  const TREES = Math.floor(5200 * R.trees * (QL.low ? 0.5 : 1)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const treeSpots = [];
  for (let i = 0; i < TREES; i++) {
    const d = -40 + N.r() * (FIN + 120); const px = pathX(d); let x = (N.r() * 2 - 1) * 140;
    const cl = N.fbm(x * 0.02, d * 0.02, 2); if (cl < -0.15 && N.r() < 0.6) continue; // clearings
    if (Math.abs(x - px) < widthAt(d) + 3) x = px + Math.sign(x - px || 1) * (widthAt(d) + 4 + N.r() * 25);
    { const gy = groundY(x, d); if (Math.abs(groundY(x + 1.5, d) - gy) > 1.6 || Math.abs(groundY(x, d + 1.5) - gy) > 2.4) continue; } // no trees on cliffs
    const s = 0.7 + N.r() * 0.9, v = Math.floor(N.r() * 3);
    M.compose(V.set(x, groundY(x, d) - 0.2, -d), Q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), N.r() * 6), S.set(s, s * (0.9 + N.r() * 0.3), s));
    mats[v].push(M.clone()); treeSpots.push([x, d]);
  }
  treeVariants.forEach((g, v) => { const im = new THREE.InstancedMesh(g, treeMat, mats[v].length); mats[v].forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.receiveShadow = true; scene.add(im); });

  // ---------- rocks ----------
  const rockSpots = [];
  {
    const rg = new THREE.IcosahedronGeometry(1, 3); const p = rg.attributes.position;
    for (let i = 0; i < p.count; i++) { V.fromBufferAttribute(p, i); const k = 1 + N.fbm(V.x * 1.3 + 3, V.z * 1.3 + V.y, 4) * 0.55; V.multiplyScalar(k); V.y *= 0.7; p.setXYZ(i, V.x, V.y, V.z); }
    rg.computeVertexNormals(); paint(rg, (x, y, z, n) => n.y > 0.55 + N.n2(x * 3, z * 3) * 0.2 ? (R.night ? [0.78, 0.83, 0.98] : [0.96, 0.97, 1]) : [0.33, 0.34, 0.37]);
    const NR = 520, NO = 90, rm = new THREE.InstancedMesh(rg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }), NR + NO);
    for (let i = 0; i < NR + NO; i++) { const d = N.r() * (FIN + 100); const side = N.r() < 0.5 ? -1 : 1; const big = i >= NR;
      // boulders scattered off-piste, plus big outcrops jutting from the banks
      const x = pathX(d) + side * (widthAt(d) + (big ? 6 + N.r() * 30 : 2.5 + N.r() * 60)); const s = big ? 3.5 + N.r() * 6 : 0.5 + N.r() * N.r() * 3.5;
      M.compose(V.set(x, groundY(x, d) - s * (big ? 0.15 : 0.25), -d), Q.setFromEuler(new THREE.Euler(N.r() * 0.6, N.r() * 6, N.r() * 0.5)), S.set(s * (big ? 0.8 : 1), s * (big ? 1.4 : 1), s)); rm.setMatrixAt(i, M);
      rockSpots.push([x, d, s * 0.85]); }
    rm.castShadow = rm.receiveShadow = true; scene.add(rm);
  }

  // ---------- piste markers ----------
  const poleCol = R.grade === 'BLUE' ? 0x2f7fe0 : R.grade === 'RED' ? 0xd8322a : 0x111111;
  const pmMat = new THREE.MeshStandardMaterial({ color: poleCol, roughness: 0.4 }), tipMat = new THREE.MeshStandardMaterial({ color: 0xff8a00, emissive: R.night ? 0x552200 : 0 });
  for (let d = 10; d < FIN + 60; d += 16) for (const s of [-1, 1]) { const x = pathX(d) + s * (widthAt(d) + 0.6), y = groundY(x, d);
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 8), pmMat); m.position.set(x, y + 0.85, -d); m.castShadow = true; scene.add(m);
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 8), tipMat); t.position.set(x, y + 1.55, -d); scene.add(t); }

  // ---------- kickers + B-net fences ----------
  const kickMat = new THREE.MeshStandardMaterial({ color: R.night ? 0xe6edff : 0xffffff, map: snowTex, roughness: 0.7 });
  const netTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.strokeStyle = '#ff6a00'; g.lineWidth = 3;
    for (let i = -128; i < 256; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); }
    g.fillStyle = '#ff6a00'; g.fillRect(0, 0, 128, 8); const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; })();
  for (const j of JUMPS) {
    const sh = new THREE.Shape(); sh.moveTo(0, 0); sh.quadraticCurveTo(j.l * 0.65, 0.05, j.l, j.h); sh.lineTo(j.l + 1.4, j.h - 0.05); sh.quadraticCurveTo(j.l + 2.4, j.h * 0.5, j.l + 3.2, 0); sh.lineTo(j.l + 4.5, -6); sh.lineTo(-0.5, -3); sh.lineTo(0, 0); // base sunk into the snow so it never floats
    const g = new THREE.ExtrudeGeometry(sh, { depth: 7, bevelEnabled: true, bevelSize: 0.5, bevelThickness: 0.8, bevelSegments: 4, curveSegments: 16 }); g.translate(0, 0, -3.5);
    const m = new THREE.Mesh(g, kickMat); m.castShadow = m.receiveShadow = true; m.rotation.y = Math.PI / 2;
    const grp = new THREE.Group(); grp.add(m); const x = pathX(j.d); grp.position.set(x, groundY(x, j.d) - 0.45, -j.d); grp.rotation.x = -Math.atan(j.tilt); scene.add(grp);
    // lip dye line
    const lip = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.02, 0.25), new THREE.MeshBasicMaterial({ color: 0x1e88ff })); lip.position.set(0, j.h + 0.03, -j.l + 0.1); grp.add(lip);
    for (const s of [-1, 1]) { const fx = x + s * 4.8, fd = j.d + j.l;
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.8, 6), new THREE.MeshStandardMaterial({ color: 0xeeeeee })); pole.position.set(fx, groundY(fx, fd) + j.h * 0.4 + 1.4, -fd); scene.add(pole);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7, 6, 1), new THREE.MeshStandardMaterial({ color: s < 0 ? 0xff3b6b : 0x24d6ff, side: THREE.DoubleSide, emissive: R.night ? (s < 0 ? 0x551122 : 0x114455) : 0 }));
      const fp = fl.geometry.attributes.position; for (let i = 0; i < fp.count; i++) fp.setZ(i, Math.sin(fp.getX(i) * 4) * 0.08);
      fl.position.set(fx + s * 0.55, groundY(fx, fd) + j.h * 0.4 + 2.45, -fd); scene.add(fl);
      // safety net along landing
      const net = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.6), new THREE.MeshStandardMaterial({ map: netTex, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide }));
      netTex.repeat.set(20, 1); const nx = pathX(j.d + j.l + 14) + s * (widthAt(j.d + j.l + 14) + 1.5); net.position.set(nx, groundY(nx, j.d + j.l + 14) + 0.8, -(j.d + j.l + 14)); net.rotation.y = Math.PI / 2; net.rotation.z = -Math.atan(pitch(j.d + j.l + 14)); scene.add(net);
    }
  }

  // ---------- chairlift ----------
  {
    const metal = new THREE.MeshStandardMaterial({ color: 0x9aa1ab, metalness: 0.7, roughness: 0.35 });
    const chairMat = new THREE.MeshStandardMaterial({ color: R.grade === 'RED' ? 0x2266cc : 0xcc2233, roughness: 0.5 });
    const side = runId === 2 ? 1 : -1; const tops = [];
    for (let d = -10; d < FIN + 100; d += 55) { const x = pathX(d) * 0.4 + side * (widthAt(d) + 38), y = groundY(x, d);
      const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 14, 10), metal); tw.position.set(x, y + 7, -d); tw.castShadow = true; scene.add(tw);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(6, 0.35, 0.5), metal); bar.position.set(x, y + 14, -d); scene.add(bar);
      tops.push(new THREE.Vector3(x, y + 14, -d)); }
    for (const off of [-2.6, 2.6]) {
      const pts = []; for (let i = 0; i < tops.length - 1; i++) for (let t = 0; t < 1; t += 0.1) { const p = tops[i].clone().lerp(tops[i + 1], t); p.x += off; p.y -= Math.sin(t * Math.PI) * 1.2 + 0.3; pts.push(p); }
      const cable = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, 0.04, 5), new THREE.MeshStandardMaterial({ color: 0x222222 })); scene.add(cable);
      for (let i = 3; i < pts.length - 3; i += 7) { const c = new THREE.Group(); const p = pts[i];
        const hang = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 5), metal); hang.position.y = -1.3; c.add(hang);
        const seat = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.15, 0.6, 2, 0.05), chairMat); seat.position.y = -2.6; c.add(seat);
        const back = new THREE.Mesh(new RoundedBoxGeometry(1.8, 0.7, 0.1, 2, 0.04), chairMat); back.position.set(0, -2.25, 0.28); c.add(back);
        const rail = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.03, 5, 16, Math.PI), metal); rail.position.set(0, -2.1, -0.1); rail.rotation.x = -Math.PI / 2 + 0.3; c.add(rail);
        c.position.copy(p); c.rotation.y = Math.PI / 2; scene.add(c); }
    }
  }

  // ---------- run-specific dressing ----------
  if (runId === 1) {
    const wood = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.8 }), roofM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
    const win = new THREE.MeshStandardMaterial({ color: 0xffc66b, emissive: 0xffa030, emissiveIntensity: 1.2 });
    for (const [d, off, rot] of [[150, 16, -0.4], [205, 14, 0.3], [222, -17, 0.5]]) {
      const ch = new THREE.Group(); const b = new THREE.Mesh(new THREE.BoxGeometry(10, 5, 8), wood); b.position.y = 2.5; b.castShadow = true; ch.add(b);
      // log lines
      for (let y = 0.4; y < 5; y += 0.5) { const l = new THREE.Mesh(new THREE.BoxGeometry(10.1, 0.06, 8.1), new THREE.MeshStandardMaterial({ color: 0x4a2c18 })); l.position.y = y; ch.add(l); }
      const rs = new THREE.Shape(); rs.moveTo(-6, 0); rs.lineTo(0, 3.6); rs.lineTo(6, 0); rs.lineTo(-6, 0);
      const roof = new THREE.Mesh(new THREE.ExtrudeGeometry(rs, { depth: 9.4, bevelEnabled: false }), roofM); roof.position.set(0, 5, -4.7); roof.castShadow = true; ch.add(roof);
      for (const wx of [-2.8, 0, 2.8]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), win); w.position.set(wx, 2.6, 4.01); ch.add(w); }
      const chim = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2, 0.8), new THREE.MeshStandardMaterial({ color: 0x6d6d6d })); chim.position.set(2.5, 7, 0); ch.add(chim);
      const x = pathX(d) + Math.sign(off) * (widthAt(d) + Math.abs(off)); ch.position.set(x, groundY(x, d) - 0.3, -d); ch.rotation.y = rot; scene.add(ch);
    }
  }
  if (runId === 3) {
    const poolTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,226,176,0.9)'); gr.addColorStop(0.5, 'rgba(255,214,160,0.35)'); gr.addColorStop(1, 'rgba(255,200,140,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
    const poolMat = new THREE.MeshBasicMaterial({ map: poolTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4 });
    for (let d = 40; d < FIN + 40; d += 34) { const s = (Math.floor(d / 34)) % 2 ? 1 : -1; const x = pathX(d) + s * (widthAt(d) + 3);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 12, 8), new THREE.MeshStandardMaterial({ color: 0x2a2a2a })); pole.position.set(x, groundY(x, d) + 6, -d); scene.add(pole);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 0.7), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff0d0, emissiveIntensity: 2.5 })); lamp.position.set(x - s * 0.5, groundY(x, d) + 12.2, -d); scene.add(lamp);
      const pd = d + 6, pxx = pathX(pd) + s * R.width * 0.35; const pg = new THREE.PlaneGeometry(30, 30, 12, 12); pg.rotateX(-Math.PI / 2);
      const pp = pg.attributes.position; for (let i = 0; i < pp.count; i++) { const wx = pp.getX(i) + pxx, wd = -(pp.getZ(i)) + pd; pp.setY(i, surfaceY(wx, wd) + 0.06); pp.setX(i, wx); pp.setZ(i, -wd); }
      scene.add(new THREE.Mesh(pg, poolMat));
    }
  }

  // ---------- falling snow ----------
  let snow = null; const SNOWMAX = QL.low ? 5000 : 12000;
  {
    const n = SNOWMAX, g = new THREE.BufferGeometry(), p = new Float32Array(n * 3); for (let i = 0; i < n; i++) p.set([(N.r() * 2 - 1) * 40, N.r() * 30 - 6, (N.r() * 2 - 1) * 40], i * 3);
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.4, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    snow = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.16, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); snow.frustumCulled = false; scene.add(snow);
  }

  // ---------- start / finish arches ----------
  function banner(text, col) { const c = document.createElement('canvas'); c.width = 1024; c.height = 160; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 1024, 160);
    g.fillStyle = '#fff'; g.font = 'italic 900 110px Trebuchet MS, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 512, 84);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  for (const [d, text, col] of [[2, 'SKIER TRICKS', '#1e6fe0'], [FIN, 'FINISH', '#d8322a']]) {
    const x = pathX(d), y = groundY(x, d), w = widthAt(d) * 2 + 2;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
    for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.6, 7, 0.6), mat); p.position.set(x + s * w / 2, y + 3.5, -d); p.castShadow = true; scene.add(p); }
    const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.6, 1.6, 0.3), [mat, mat, mat, mat, new THREE.MeshStandardMaterial({ map: banner(text, col), emissive: R.night ? 0x333333 : 0, emissiveMap: banner(text, col) }), new THREE.MeshStandardMaterial({ map: banner(text, col) })]);
    b.position.set(x, y + 6.6, -d); b.castShadow = true; scene.add(b);
  }
  // ---------- star rings over the jumps ----------
  const rings = [];
  { const rm = new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xffb300, emissiveIntensity: 1.4, metalness: 0.6, roughness: 0.25 });
    const rg = new THREE.TorusGeometry(1.3, 0.12, 10, 40);
    for (const j of JUMPS) { const d = j.d + j.l + 4 + j.h * 1.6, x = pathX(d); const m = new THREE.Mesh(rg, rm); m.position.set(x, groundY(x, d) + j.h + 3.2, -d); scene.add(m); rings.push({ m, d, x, y: m.position.y, got: false }); } }

  // ---------- dynamic weather ----------
  const W = { snow: 0, fog: R.fog[1], wind: 0 };
  function setWeather(w) { Object.assign(W, w); scene.fog.density = W.fog; snow.geometry.setDrawRange(0, Math.floor(SNOWMAX * Math.min(1, W.snow))); snow.material.size = 0.12 + 0.08 * W.snow; }
  setWeather({ snow: R.snow ? R.snow / 12000 : 0 });
  const sp = snow.geometry.attributes.position.array;
  function update(dt, cam, focus, t) {
    // snow box follows the camera; flakes fall and drift with the wind
    const n = Math.floor(SNOWMAX * Math.min(1, W.snow)), fall = 2.2 + W.wind * 0.8, gust = Math.sin(t * 0.7) * W.wind;
    const cx = cam.x, cy = cam.y, cz = cam.z;
    for (let i = 0; i < n; i++) { const k = i * 3; sp[k + 1] -= fall * dt * (0.7 + (i % 7) * 0.08); sp[k] += (gust + Math.sin(t * 2 + i) * 0.3) * dt; sp[k + 2] += W.wind * 0.6 * dt;
      // flakes live in world space and wrap inside an 80 m box centred on the camera
      if (sp[k] - cx > 40) sp[k] -= 80; else if (sp[k] - cx < -40) sp[k] += 80;
      if (sp[k + 2] - cz > 40) sp[k + 2] -= 80; else if (sp[k + 2] - cz < -40) sp[k + 2] += 80;
      if (sp[k + 1] - cy < -10) sp[k + 1] += 32; else if (sp[k + 1] - cy > 22) sp[k + 1] -= 32; }
    snow.geometry.attributes.position.needsUpdate = true;
    sun.position.copy(focus).addScaledVector(sunDir, 150); sun.target.position.copy(focus);
    for (const r of rings) if (!r.got) r.m.rotation.y = t * 2;
  }
  return { pathX, groundY, surfaceY, widthAt, pitch, rockSpots, sun, sunDir, JUMPS, snow, env, treeSpots, rings, FIN, setWeather, update, W };
}
