// Skier character: rigged human (Mixamo X Bot body) dressed in procedural ski clothing
// plus modelled helmet, goggles, gaiter, boots, skis and poles.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const OUTFITS = {
  red:    { jacket: 0xd8322a, accent: 0xf4f1ea, pants: 0x1c2333, gaiter: 0x23262e, helmet: 0xf3f3f3, lens: 0xff7a1a, ski: ['#0b0f1a', '#00d2ff', '#ff3b6b'] },
  green:  { jacket: 0x15a374, accent: 0x0f2a3a, pants: 0x2a2d33, gaiter: 0x1b1d22, helmet: 0x1a1c20, lens: 0x2fd0ff, ski: ['#f5f5f5', '#15a374', '#111111'] },
  yellow: { jacket: 0xffc21a, accent: 0x2b145a, pants: 0x3a1a5e, gaiter: 0x14141a, helmet: 0x2b145a, lens: 0xc04dff, ski: ['#120a26', '#ffc21a', '#c04dff'] },
};

const B = n => 'mixamorig' + n;

// ---------- clothing material ----------
function clothingMaterial(o, L) {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.6, sheen: 0.5, sheenRoughness: 0.6, sheenColor: new THREE.Color(0x777777), clearcoat: 0.12, clearcoatRoughness: 0.5 });
  const U = {
    cJacket: { value: new THREE.Color(o.jacket) }, cAccent: { value: new THREE.Color(o.accent) },
    cPants: { value: new THREE.Color(o.pants) }, cGaiter: { value: new THREE.Color(o.gaiter) },
    cGlove: { value: new THREE.Color(0x15161a) },
    L0: { value: new THREE.Vector4(L.wristX, L.armX, L.hipY, L.kneeY) },
    L1: { value: new THREE.Vector4(L.ankleY, L.neckY, L.chestY, L.legX) },
    L2: { value: new THREE.Vector4(L.gaiterTop, L.eyeY, 0, L.hasMap ? 1 : 0) },
    cSkin: { value: new THREE.Color(L.skin || 0xc99a7e) },
  };
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 restPos; attribute vec3 restNrm; varying vec3 vRest; varying vec3 vRestN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = restPos; vRestN = restNrm;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform vec3 cJacket,cAccent,cPants,cGaiter,cGlove,cSkin; uniform vec4 L0,L1,L2; varying vec3 vRest; varying vec3 vRestN;
float hsh(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
float vn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(hsh(i),hsh(i+vec3(1,0,0)),f.x),mix(hsh(i+vec3(0,1,0)),hsh(i+vec3(1,1,0)),f.x),f.y),
            mix(mix(hsh(i+vec3(0,0,1)),hsh(i+vec3(1,0,1)),f.x),mix(hsh(i+vec3(0,1,1)),hsh(i+vec3(1,1,1)),f.x),f.y),f.z);}
vec3 perturbN(vec3 sp, vec3 sn, float h){vec3 sx=dFdx(sp),sy=dFdy(sp);vec3 r1=cross(sy,sn),r2=cross(sn,sx);float d=dot(sx,r1);
 vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);vec3 o=abs(d)*sn-g;float l=length(o);return l>1e-12?o/l:sn;}
// region ids: 0 jacket 1 sleeve 2 glove 3 pants 4 gaiter 5 boot 6 head(skin/face)
float region(vec3 p){float ax=abs(p.x);
 if(ax>L0.x-1.5) return 2.; if(p.y>L2.x && ax<30.) return 6.; if(p.y>L1.y-6. && ax<14.) return 4.; if(ax>L0.y+3. && p.y>L1.z-25.) return 1.;
 if(p.y>L0.z-13.) return 0.; if(p.y<L1.x+9.) return 5.; return 3.;}
float gH; float gR; vec3 cloth(vec3 p, vec3 n){
 float r=region(p); float ax=abs(p.x); gR=0.55; gH=0.; float fine=vn(p*2.2)*0.15+vn(p*6.)*0.08;
 vec3 c;
 if(r<0.5){ // jacket body: puffer baffles + chest stripe + zip + hem
   c=cJacket; float b=abs(sin(p.y*3.14159/7.)); gH=pow(b,0.35)*1.0+fine;
   if(p.y>L1.z+4. && p.y<L1.z+9.) c=cAccent;
   if(p.y>L1.z+9. && p.y<L1.z+10.2) c=c*0.55;
   if(p.z>0. && ax<0.7) {c=vec3(0.06); gH=0.3+0.2*step(0.5,fract(p.y*1.5)); gR=0.3;}
   if(p.y<L0.z-9.) {c*=0.55; gH=fine;}
   gR=0.42;
 } else if(r<1.5){ // sleeve
   c=cJacket; float b=abs(sin(ax*3.14159/7.)); gH=pow(b,0.35)+fine; gR=0.42;
   if(ax<L0.y+16. && abs(p.y-(L1.z+6.5))<2.5) c=cAccent;
   if(ax>L0.x-10.) {c=cJacket*0.45; gH=0.3*sin(ax*6.)+fine; gR=0.7;}
 } else if(r<2.5){ c=cGlove; gH=fine*2.+0.4*smoothstep(0.6,1.,abs(sin(ax*1.4))); gR=0.5;
 } else if(r<3.5){ // pants: knee panels, side stripe, seams
   c=cPants; gH=fine*1.5; gR=0.62;
   if(abs(p.y-L0.w)<8. && p.z>0.) { c*=0.7; gH+=0.4*abs(sin((p.y-L0.w)*1.2)); }
   
 } else if(r<4.5){ c=cGaiter; gH=fine*1.2+0.25*sin(p.y*4.); gR=0.8;
 } else if(r>5.5){ c=L2.w>0.5?vec3(-1.):cSkin; gR=0.6; gH=0.;
 } else { c=cPants*0.8; gR=0.6; }
 return c;}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n { vec3 cc = cloth(vRest, vRestN); if(cc.r>=0.) diffuseColor.rgb = cc; }')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = gR;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = perturbN(-vViewPosition, normal, gH*0.0045);');
  };
  return m;
}

function regionJS(p, L) {
  const ax = Math.abs(p.x);
  if (ax > L.wristX - 1.5) return 2; if (p.y > L.gaiterTop && ax < 30) return 6; if (p.y > L.neckY - 6 && ax < 14) return 4; if (ax > L.armX + 3 && p.y > L.chestY - 25) return 1;
  if (p.y > L.hipY - 13) return 0; if (p.y < L.ankleY + 9) return 5; return 3;
}

// ---------- equipment geometry ----------
function skiTexture(cols) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 1024; const g = c.getContext('2d');
  g.fillStyle = cols[0]; g.fillRect(0, 0, 64, 1024);
  const gr = g.createLinearGradient(0, 0, 0, 1024); gr.addColorStop(0, cols[1]); gr.addColorStop(0.35, cols[0]); gr.addColorStop(0.7, cols[0]); gr.addColorStop(1, cols[2]);
  g.fillStyle = gr; g.fillRect(0, 0, 64, 1024);
  g.fillStyle = cols[1]; for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, 120 + i * 26); g.lineTo(64, 90 + i * 26); g.lineTo(64, 100 + i * 26); g.lineTo(0, 130 + i * 26); g.fill(); }
  g.fillStyle = cols[2]; g.fillRect(28, 420, 8, 240);
  g.save(); g.translate(40, 760); g.rotate(-Math.PI / 2); g.font = 'bold italic 34px sans-serif'; g.fillStyle = '#ffffff'; g.fillText('SUMMIT', 0, 0); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function makeSki(cols) {
  const len = 1.66, segs = 80;
  const geo = new THREE.BoxGeometry(1, 1, 1, 1, 1, segs);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const t = p.getZ(i) + 0.5; // 0 tail..1 tip  (tip at -z)
    const z = -(t - 0.42) * len;
    const sidecut = 0.098 + 0.03 * Math.pow(Math.abs(t - 0.45) / 0.5, 2) * (t > 0.45 ? 1 : 0.8);
    const tipT = Math.max(0, (t - 0.84) / 0.16), tailT = Math.max(0, (0.06 - t) / 0.06);
    const rise = 0.075 * tipT * tipT + 0.03 * tailT * tailT;
    const narrowing = t > 0.93 ? 1 - Math.pow((t - 0.93) / 0.07, 2) * 0.55 : 1;
    const thick = 0.006 + 0.008 * Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
    p.setXYZ(i, p.getX(i) * sidecut * narrowing, p.getY(i) * thick * 2 + rise + thick, z - rise * 0.4 * (t > 0.5 ? 1 : -1));
  }
  geo.computeVertexNormals();
  const top = new THREE.MeshPhysicalMaterial({ map: skiTexture(cols), roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 });
  const side = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5, metalness: 0.4 });
  // Box face groups: +x,-x,+y,-y,+z,-z
  const ski = new THREE.Mesh(geo, [side, side, top, side, side, side]);
  ski.castShadow = true;
  const g = new THREE.Group(); g.add(ski);
  // binding
  const red = new THREE.MeshPhysicalMaterial({ color: 0xd52b2b, roughness: 0.3, clearcoat: 0.6 });
  const grey = new THREE.MeshStandardMaterial({ color: 0x8a8f99, roughness: 0.35, metalness: 0.8 });
  const blk = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5 });
  const plate = new THREE.Mesh(new RoundedBoxGeometry(0.075, 0.016, 0.42, 2, 0.006), blk); plate.position.set(0, 0.026, 0.03); g.add(plate);
  const toe = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.045, 0.08, 3, 0.015), red); toe.position.set(0, 0.05, -0.15); g.add(toe);
  const toeCap = new THREE.Mesh(new RoundedBoxGeometry(0.06, 0.02, 0.05, 2, 0.008), grey); toeCap.position.set(0, 0.078, -0.155); g.add(toeCap);
  const heel = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.06, 0.11, 3, 0.018), red); heel.position.set(0, 0.058, 0.2); g.add(heel);
  const lever = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.015, 0.1, 2, 0.006), grey); lever.position.set(0, 0.07, 0.26); lever.rotation.x = -0.35; g.add(lever);
  for (const s of [-1, 1]) { const br = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.008, 0.08), grey); br.position.set(s * 0.05, 0.03, 0.2); g.add(br); }
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function makePole() {
  const g = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({ color: 0xc9ccd2, roughness: 0.25, metalness: 0.9 });
  const blk = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.7 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.006, 1.16, 10), shaftMat); shaft.position.y = -0.58; g.add(shaft);
  const gripGeo = new THREE.LatheGeometry([...Array(14)].map((_, i) => { const y = i / 13 * 0.17; return new THREE.Vector2(0.017 + 0.003 * Math.sin(i * 1.8) + (i > 11 ? 0.006 : 0), y); }), 14);
  const grip = new THREE.Mesh(gripGeo, blk); grip.position.y = -0.1; g.add(grip);
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 6, 20, Math.PI * 1.4), new THREE.MeshStandardMaterial({ color: 0xff3b6b, roughness: 0.6 })); strap.position.set(0, 0.07, 0.02); strap.rotation.set(0, Math.PI / 2, 0.4); g.add(strap);
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.012, 16), blk); basket.position.y = -1.08; g.add(basket);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.004, 6, 20), new THREE.MeshStandardMaterial({ color: 0xff3b6b })); ring.rotation.x = Math.PI / 2; ring.position.y = -1.08; g.add(ring);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.04, 8), shaftMat); tip.rotation.x = Math.PI; tip.position.y = -1.18; g.add(tip);
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
function makeHelmet(o, envMap) {
  const g = new THREE.Group();
  const shellMat = new THREE.MeshPhysicalMaterial({ color: o.helmet, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 });
  const blk = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.6 });
  // shell: squashed sphere cap, longer front-back
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.135, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.56), shellMat);
  shell.scale.set(1, 0.98, 1.14); shell.position.y = 0.02; g.add(shell);
  // rim
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.133, 0.008, 8, 48), blk); rim.rotation.x = Math.PI / 2; rim.scale.set(1, 1.14, 1); rim.position.y = 0.0; g.add(rim);
  // vents (front-to-back ridges)
  for (const [x, z] of [[-0.035, -0.06], [0.035, -0.06], [-0.04, 0.02], [0.04, 0.02], [0, 0.07]]) {
    const v = new THREE.Mesh(new RoundedBoxGeometry(0.014, 0.01, 0.05, 2, 0.004), blk);
    const y = Math.sqrt(Math.max(0, 0.135 * 0.135 - x * x - (z / 1.14) ** 2)) * 0.98 + 0.02;
    v.position.set(x, y - 0.002, z); v.lookAt(x * 3, y * 3, z * 3 / 1.14); v.rotateX(Math.PI / 2); g.add(v);
  }
  // ear pads
  for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 12), blk); e.scale.set(0.35, 1, 1.1); e.position.set(s * 0.125, -0.04, 0.01); g.add(e); }
  // goggles: curved frame + mirrored lens (front is -z)
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x0d0d0d, roughness: 0.4 });
  const lensMat = new THREE.MeshPhysicalMaterial({ color: o.lens, metalness: 1, roughness: 0.04, iridescence: 1, iridescenceIOR: 1.6, envMap, envMapIntensity: 1.6 });
  const fr = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.14, 0.095, 40, 1, true, Math.PI * 0.6, Math.PI * 0.8), frameMat); const gog = new THREE.Group(); gog.position.set(0, -0.07, -0.04); g.add(gog); g.userData.goggles = gog; gog.add(fr);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.156, 0.146, 0.08, 40, 1, true, Math.PI * 0.62, Math.PI * 0.76), lensMat); gog.add(lens);
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.035, 40, 1, true, -Math.PI * 0.4, Math.PI * 0.8), new THREE.MeshStandardMaterial({ color: new THREE.Color(o.lens).multiplyScalar(0.7), roughness: 0.7, side: THREE.DoubleSide }));
  strap.position.set(0, -0.055, 0.0); strap.scale.set(1.03, 1, 1.16); g.add(strap);
  g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  return g;
}
function makeBoot(o) {
  const g = new THREE.Group();
  const shell = new THREE.MeshPhysicalMaterial({ color: 0x1b1e24, roughness: 0.25, clearcoat: 0.8, clearcoatRoughness: 0.2 });
  const acc = new THREE.MeshPhysicalMaterial({ color: o.jacket, roughness: 0.3, clearcoat: 0.8 });
  const metal = new THREE.MeshStandardMaterial({ color: 0xb8bcc4, metalness: 0.9, roughness: 0.25 });
  const sole = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.9 });
  // lower shell along -z (toe forward)
  const low = new THREE.Mesh(new RoundedBoxGeometry(0.115, 0.1, 0.31, 4, 0.04), shell); low.position.set(0, 0.06, -0.035); g.add(low);
  const toe = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), shell); toe.scale.set(0.95, 0.8, 1.1); toe.position.set(0, 0.06, -0.16); g.add(toe);
  const so = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.025, 0.32, 2, 0.01), sole); so.position.set(0, 0.012, -0.035); g.add(so);
  // cuff
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.072, 0.2, 24), shell); cuff.position.set(0, 0.19, 0.03); cuff.rotation.x = -0.25; g.add(cuff);
  const tongue = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.2, 0.04, 3, 0.015), acc); tongue.position.set(0, 0.17, -0.03); tongue.rotation.x = -0.35; g.add(tongue);
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.035, 24, 1, true), sole); strap.position.set(0, 0.275, 0.055); strap.rotation.x = -0.25; g.add(strap);
  // buckles on outer side (both sides for symmetry simplicity)
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new RoundedBoxGeometry(0.012, 0.016, 0.05, 2, 0.004), metal);
    const y = [0.08, 0.12, 0.18, 0.235][i], z = [-0.09, -0.03, 0.0, 0.02][i];
    b.position.set(s * (i < 2 ? 0.06 : 0.072), y, z); b.rotation.x = -0.4; g.add(b);
  }
  g.traverse(m => { if (m.isMesh) m.castShadow = true; });
  return g;
}

// ---------- posing ----------
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
function aim(bone, child, dir) {
  bone.updateWorldMatrix(true, true);
  bone.getWorldPosition(_v1); child.getWorldPosition(_v2);
  const cur = _v2.sub(_v1).normalize();
  _q.setFromUnitVectors(cur, dir.clone().normalize());
  const bw = bone.getWorldQuaternion(new THREE.Quaternion());
  const pw = bone.parent.getWorldQuaternion(_q2);
  bone.quaternion.copy(pw.invert().multiply(_q).multiply(bw));
  bone.updateWorldMatrix(false, true);
}

export const POSES = {
  // directions in world space; character faces -z; character's left = -x
  carve(k = {}) {
    const lean = k.lean || 0, crouch = k.crouch ?? 0.5;
    const sp = 0.32 + crouch * 0.22;
    return {
      Hips: [lean * 0.15, Math.cos(sp * 0.75), -Math.sin(sp * 0.75)],
      Spine: [lean * 0.25, Math.cos(sp), -Math.sin(sp)], Spine1: [lean * 0.3, Math.cos(sp + 0.05), -Math.sin(sp + 0.05)], Spine2: [lean * 0.3, Math.cos(sp - 0.1), -Math.sin(sp - 0.1)],
      Neck: [0, 0.94, -0.33], Head: [0, 0.99, -0.12],
      LeftUpLeg: [-0.07, -0.86 + crouch * 0.12, -0.45 - crouch * 0.18], RightUpLeg: [0.07, -0.86 + crouch * 0.12, -0.45 - crouch * 0.18],
      LeftLeg: [-0.03, -0.86, 0.45 + crouch * 0.15], RightLeg: [0.03, -0.86, 0.45 + crouch * 0.15],
      LeftFoot: [0, -0.35, -1], RightFoot: [0, -0.35, -1],
      LeftArm: [-0.42, -0.72, -0.5], RightArm: [0.42, -0.72, -0.5],
      LeftForeArm: [-0.12, -0.3, -0.95], RightForeArm: [0.12, -0.3, -0.95],
      LeftHand: [-0.05, -0.45, -0.9], RightHand: [0.05, -0.45, -0.9],
    };
  },
  air() { // neutral airborne: compact, arms out for balance
    return { Hips: [0, 0.85, -0.52], Spine: [0, 0.8, -0.6], Spine1: [0, 0.82, -0.57], Spine2: [0, 0.88, -0.47], Neck: [0, 0.94, -0.33], Head: [0, 0.99, -0.12],
      LeftUpLeg: [-0.03, -0.6, -0.8], RightUpLeg: [0.03, -0.6, -0.8], LeftLeg: [0, -0.9, 0.42], RightLeg: [0, -0.9, 0.42], LeftFoot: [0, -0.3, -1], RightFoot: [0, -0.3, -1],
      LeftArm: [-0.75, -0.45, -0.45], RightArm: [0.75, -0.45, -0.45], LeftForeArm: [-0.5, -0.2, -0.85], RightForeArm: [0.5, -0.2, -0.85], LeftHand: [-0.3, -0.3, -0.9], RightHand: [0.3, -0.3, -0.9] };
  },
  crash() { // arms flung out, legs splayed
    return { Spine: [0.2, 0.7, 0.4], Spine1: [0.2, 0.75, 0.4], Spine2: [0.1, 0.8, 0.4], Neck: [0, 0.9, 0.3], Head: [0, 0.9, 0.4],
      LeftUpLeg: [-0.4, -0.7, -0.5], RightUpLeg: [0.3, -0.85, 0.2], LeftLeg: [-0.2, -0.6, 0.7], RightLeg: [0.1, -0.9, 0.4], LeftFoot: [0, -0.3, -1], RightFoot: [0, -0.3, -1],
      LeftArm: [-0.9, 0.4, 0.1], RightArm: [0.9, 0.5, -0.1], LeftForeArm: [-0.7, 0.7, 0.2], RightForeArm: [0.6, 0.8, -0.2], LeftHand: [-0.6, 0.8, 0], RightHand: [0.6, 0.8, 0] };
  },
  grab() { // tuck with one hand grabbing ski
    return {
      Hips: [0, 0.7, -0.7], Spine: [0, 0.6, -0.8], Spine1: [0, 0.65, -0.76], Spine2: [0, 0.75, -0.66], Neck: [0, 0.9, -0.4], Head: [0, 0.97, -0.2],
      LeftUpLeg: [-0.12, -0.1, -0.99], RightUpLeg: [0.12, -0.05, -0.99],
      LeftLeg: [-0.05, -0.98, 0.2], RightLeg: [0.05, -0.98, 0.2],
      LeftFoot: [0, -0.2, -1], RightFoot: [0, -0.2, -1],
      LeftArm: [-0.2, -0.85, -0.45], RightArm: [0.75, 0.35, 0.2],
      LeftForeArm: [-0.1, -0.95, 0.2], RightForeArm: [0.6, 0.75, 0.1],
      LeftHand: [0, -1, 0.1], RightHand: [0.5, 0.85, 0],
    };
  },
};
const CHAIN = [['Hips', 'Spine'], ['Spine', 'Spine1'], ['Spine1', 'Spine2'], ['Spine2', 'Neck'], ['Neck', 'Head'], ['Head', 'HeadTop_End'],
  ['LeftUpLeg', 'LeftLeg'], ['LeftLeg', 'LeftFoot'], ['LeftFoot', 'LeftToeBase'], ['RightUpLeg', 'RightLeg'], ['RightLeg', 'RightFoot'], ['RightFoot', 'RightToeBase'],
  ['LeftArm', 'LeftForeArm'], ['LeftForeArm', 'LeftHand'], ['LeftHand', 'LeftHandMiddle1'], ['RightArm', 'RightForeArm'], ['RightForeArm', 'RightHand'], ['RightHand', 'RightHandMiddle1']];

// ---------- main ----------
export async function loadSkier(url, outfit, envMap, opts = {}) {
  let gltf;
  if (url.endsWith('.js')) { // model packed as a base64 module (works on hosts that won't serve .glb)
    const b64 = (await import(new URL(url, document.baseURI).href)).default;
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    gltf = await new GLTFLoader().parseAsync(bin.buffer, '');
  } else gltf = await new GLTFLoader().loadAsync(url);
  const model = gltf.scene;
  const bones = {}; model.traverse(o => { if (o.isBone) bones[o.name.replace(/^mixamorig:?/, '')] = o; });
  model.updateWorldMatrix(true, true);
  // landmarks in cm, rest pose
  const P = n => bones[n].getWorldPosition(new THREE.Vector3()).multiplyScalar(100);
  const L = { wristX: Math.abs(P('LeftHand').x), armX: Math.abs(P('LeftArm').x), hipY: P('Hips').y, kneeY: P('LeftLeg').y,
    ankleY: P('LeftFoot').y, neckY: P('Neck').y, chestY: P('Spine2').y, legX: Math.abs(P('LeftUpLeg').x), topY: P('HeadTop_End').y };
  const HH = L.topY - L.neckY; L.eyeY = L.neckY + HH * 0.52;
  L.gaiterTop = opts.female ? L.neckY + HH * 0.2 : L.eyeY - HH * 0.14;
  L.headZ = P('Head').z; L.hipZ = P('Hips').z; L.skin = opts.skin;
  // mesh units -> cm from the skeleton's bind pose (robust to hair etc.)
  let toCm = 1, origMap = null;
  model.traverse(o => { if (o.isSkinnedMesh && toCm === 1) { const i = o.skeleton.bones.findIndex(b => b.name.endsWith('Hips'));
    const m = o.skeleton.boneInverses[i].clone().invert(); toCm = L.hipY / new THREE.Vector3().setFromMatrixPosition(m).y;
    if (o.material.map) origMap = o.material.map; } });
  L.hasMap = !!(opts.female && origMap);
  const mat = clothingMaterial(outfit, L);
  if (L.hasMap) mat.map = origMap;
  const PUFF = [2.0, 1.6, 0.9, 0.55, 0.7, 0.6, 0];
  // ---- measure the rest-pose body (cm) so clothes can hang like fabric rather than cling
  const M = { a: 0, zmax: -1e9, zmin: 1e9, legs: {} };
  model.traverse(o => { if (!o.isSkinnedMesh || /Joints/i.test(o.name)) return; const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) * toCm, y = p.getY(i) * toCm, z = p.getZ(i) * toCm;
      if (Math.abs(y - L.chestY) < 3 && Math.abs(x) < L.armX) { M.a = Math.max(M.a, Math.abs(x)); M.zmax = Math.max(M.zmax, z); M.zmin = Math.min(M.zmin, z); }
      if (y < L.hipY - 12 && y > L.ankleY) { const key = (x < 0 ? 'L' : 'R') + Math.round(y / 2); const b = M.legs[key] || (M.legs[key] = { sx: 0, sz: 0, n: 0, pts: [] }); b.sx += x; b.sz += z; b.n++; b.pts.push([x, z]); } } });
  for (const b of Object.values(M.legs)) { b.cx = b.sx / b.n; b.cz = b.sz / b.n; b.r = Math.max(...b.pts.map(([x, z]) => Math.hypot(x - b.cx, z - b.cz))); delete b.pts; }
  const kneeBin = s2 => M.legs[s2 + Math.round(L.kneeY / 2)] || { r: 6 };
  const ea = M.a * 1.04, zc = (M.zmax + M.zmin) / 2, eb = (M.zmax - M.zmin) / 2 * 1.06;
  model.traverse(o => {
    if (!o.isSkinnedMesh) return;
    const g = o.geometry, p = g.attributes.position, n = g.attributes.normal;
    const rp = p.clone(); for (let i = 0; i < rp.count; i++) rp.setXYZ(i, rp.getX(i) * toCm, rp.getY(i) * toCm, rp.getZ(i) * toCm);
    g.setAttribute('restPos', rp); g.setAttribute('restNrm', n.clone());
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(rp, i); const r = regionJS(v, L); let k = PUFF[r] / toCm;
      if (r === 6 || (r === 4 && v.y > L.neckY + 2)) { // keep head (and hair) inside the helmet
        const c = new THREE.Vector3(0, L.neckY + HH * 0.55, L.headZ); const off = v.clone().sub(c); const maxR = HH * 0.44;
        if (off.y > -HH * 0.1 && off.length() > maxR) { off.setLength(maxR + (off.length() - maxR) * 0.08); const nv = c.clone().add(off).divideScalar(toCm); p.setXYZ(i, nv.x, nv.y, nv.z); continue; }
        if (Math.abs(v.y - L.eyeY) < 2.5 && Math.abs(v.x) < 4) L.faceZ = Math.max(L.faceZ ?? -1e9, v.z);
      }
      const ry = v.y, rz = v.z, rx = v.x;
      v.fromBufferAttribute(p, i);
      const S = THREE.MathUtils.smoothstep;
      let nx = v.x, nz = v.z; // new rest position in mesh units
      if (r === 0 && ry < L.chestY && Math.abs(rx) < L.armX) {
        // jacket: an oval tube from chest to hem (fills the waist, hides the hips), slight flare at the hem
        const w = S(L.chestY - ry, 0, 14);
        const ex = rx / ea, ez = (rz - zc) / eb, rho = Math.hypot(ex, ez) || 1;
        const target = 1 + 0.05 * S(L.hipY - ry, -4, 12);
        const f = 1 + (target / rho - 1) * w;
        nx = rx * f / toCm; nz = (zc + (rz - zc) * f) / toCm; k = (0.6 + 1.4 * (1 - w)) / toCm;
      } else if ((r === 3 || r === 5) && !opts.female) {
        // pants: straight, loose legs - lower leg widens to fall over the boot
        const side = rx < 0 ? 'L' : 'R', bin = M.legs[side + Math.round(ry / 2)];
        if (bin) { const rk = kneeBin(side).r; const below = THREE.MathUtils.clamp((L.kneeY - ry) / (L.kneeY - L.ankleY), 0, 1);
          const rT = ry < L.kneeY ? rk * (1.08 + 0.3 * below) : bin.r * 1.02; const w = S(L.hipY - 16 - ry, 0, 12);
          const dx = rx - bin.cx, dz = rz - bin.cz, rr = Math.hypot(dx, dz) || 1, f = 1 + (Math.max(rr, rT) / rr - 1) * w;
          nx = (bin.cx + dx * f) / toCm; nz = (bin.cz + dz * f) / toCm; k = 0.5 / toCm; }
      }
      v.x = nx; v.z = nz;
      if (r === 0 && rp.getY(i) > L.neckY - 14) k *= 1.2; // collar bulk
      p.setXYZ(i, v.x + n.getX(i) * k, v.y + n.getY(i) * k, v.z + n.getZ(i) * k);
    }
    p.needsUpdate = true; g.computeBoundingSphere();
    o.material = mat; o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
  });
  const root = new THREE.Group(); root.add(model);
  model.rotation.y = Math.PI; // face -z
  const s = 1.78 / ((P('HeadTop_End').y) / 100); model.scale.multiplyScalar(s);
  L.faceDepth = ((L.faceZ ?? (L.headZ + 9)) - L.headZ) / 100 * s;
  const sk = { root, model, bones, outfit, envMap, L };
  sk.restQuats = Object.fromEntries(Object.entries(bones).map(([k, b]) => [k, b.quaternion.clone()]));
  sk.equipped = false;
  return sk;
}

export function blendPose(a, b, t) {
  const o = {}; for (const k in a) { const p = a[k], q = b[k] || p; o[k] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]; } return o;
}
export function poseSkier(sk, pose) {
  const { bones, root } = sk;
  const parent = root.parent; if (parent) parent.remove(root);
  for (const [k, q] of Object.entries(sk.restQuats)) bones[k].quaternion.copy(q);
  // undo root transform while posing so world directions are character-local
  const saved = { p: root.position.clone(), q: root.quaternion.clone() };
  root.position.set(0, 0, 0); root.quaternion.identity(); root.updateWorldMatrix(true, true);
  for (const [a, b] of CHAIN) if (pose[a]) aim(bones[a], bones[b], new THREE.Vector3(...pose[a]));
  // curl fingers into a fist around the pole
  for (const side of ['Left', 'Right']) for (const f of ['Index', 'Middle', 'Ring', 'Pinky']) for (let j = 1; j <= 3; j++) {
    const b = bones[side + 'Hand' + f + j]; if (b) b.rotateX(1.25);
  }
  for (const side of ['Left', 'Right']) { const t = bones[side + 'HandThumb2']; if (t) t.rotateZ(side === 'Left' ? 0.6 : -0.6); }
  root.updateWorldMatrix(true, true);
  // drop so lowest foot sits on top of the ski + boot sole
  const lf = bones.LeftFoot.getWorldPosition(new THREE.Vector3()), rf = bones.RightFoot.getWorldPosition(new THREE.Vector3());
  sk.model.position.y -= Math.min(lf.y, rf.y) - 0.13;
  // keep the feet over the skis (skis and boots hang off the root, not the feet)
  const mx = (lf.x + rf.x) / 2, mz = (lf.z + rf.z) / 2;
  if (!sk.footRef) sk.footRef = new THREE.Vector2(mx, mz); else { sk.model.position.x -= mx - sk.footRef.x; sk.model.position.z -= mz - sk.footRef.y; }
  root.updateWorldMatrix(true, true);
  if (!sk.equipped) equip(sk, pose);
  root.position.copy(saved.p); root.quaternion.copy(saved.q);
  if (parent) parent.add(root);
  root.updateWorldMatrix(true, true);
}

function equip(sk, pose) {
  const { bones, root, outfit } = sk; sk.equipped = true;
  const W = b => b.getWorldPosition(new THREE.Vector3());
  // helmet on head
  const head = W(bones.Head), top = W(bones.HeadTop_End);
  const up = top.clone().sub(head).normalize();
  const helmet = makeHelmet(outfit, sk.envMap);
  const fwd = new THREE.Vector3(0, 0, 1); // helmet modelled with goggles at +z after the flip below
  helmet.position.copy(head).addScaledVector(up, head.distanceTo(top) * 0.5).add(new THREE.Vector3(0, 0, 0.004));
  helmet.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), up);
    const hs = head.distanceTo(top) / 0.17; const hsc = Math.max(0.8, Math.min(1.2, hs * 0.84)); helmet.scale.setScalar(hsc);
  const want = (sk.L.faceDepth + 0.018) / hsc; helmet.userData.goggles.scale.z = Math.min(1.12, Math.max(1, (want - 0.04) / 0.152));
  bones.Head.attach(helmet);
  // boots + skis per foot
  for (const side of ['Left', 'Right']) {
    const foot = W(bones[side + 'Foot']), toe = W(bones[side + 'ToeBase']);
    const boot = makeBoot(outfit);
    boot.position.set(foot.x, 0.035, (foot.z + toe.z) / 2 + 0.03);
    root.attach(boot); sk[side + 'Boot'] = boot;
    const ski = makeSki(outfit.ski); ski.position.set(foot.x, 0.0, boot.position.z - 0.03); root.attach(ski); sk[side + 'Ski'] = ski;
  }
  // poles in hands
  for (const side of ['Left', 'Right']) {
    const hand = bones[side + 'Hand'], mid = bones[side + 'HandMiddle1'];
    const hp = W(hand).lerp(W(mid), 0.6);
    const pole = makePole(); pole.position.copy(hp);
    const s = side === 'Left' ? -1 : 1;
    pole.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), new THREE.Vector3(s * 0.12, -0.8, 0.55).normalize());
    hand.attach(pole); sk[side + 'Pole'] = pole;
  }
}
