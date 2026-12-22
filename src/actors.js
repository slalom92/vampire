import * as THREE from 'three';

const box = new THREE.BoxGeometry(1, 1, 1);
/* 캐릭터 공용 재질: 꼭짓점 색 + 발광 + 달빛 테두리(어두운 옷도 배경과 구분되게) */
export const actorMat = new THREE.MeshLambertMaterial({ vertexColors: true });
export const rim = { value: new THREE.Color('#5f74c8') };
actorMat.onBeforeCompile = (s) => {
  s.uniforms.rimC = rim;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float glow; varying float vG; varying vec3 vRn; varying vec3 vRv;').replace('#include <project_vertex>', '#include <project_vertex>\nvG=glow; vRn=normalize(normalMatrix*normal); vRv=-mvPosition.xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimC; varying float vG; varying vec3 vRn; varying vec3 vRv;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rf=pow(1.-abs(dot(normalize(vRn),normalize(vRv))),2.5); totalEmissiveRadiance+=vColor.rgb*vG+rimC*rf*.3*(.5+.5*normalize(vRn).y);');
};

// 작은 상자들을 한 메시로 합친다 → 상자를 많이 써도 가볍다
class Part extends THREE.Group {
  constructor(parent, x = 0, y = 0, z = 0) { super(); this.position.set(x, y, z); this.q = []; parent?.add(this); }
  b(w, h, d, x, y, z, color, glow = 0) { this.q.push([w, h, d, x, y, z, color, glow]); return this; }
  bake() {
    const P = [], N = [], C = [], G = [], c = new THREE.Color(), bp = box.attributes.position, bn = box.attributes.normal, ix = box.index.array;
    for (const [w, h, d, x, y, z, color, glow] of this.q) { c.set(color); for (const i of ix) { const py = bp.getY(i); P.push(bp.getX(i) * w + x, py * h + y, bp.getZ(i) * d + z); N.push(bn.getX(i), bn.getY(i), bn.getZ(i)); const k = glow ? 1 : 0.88 + (py + 0.5) * 0.16; C.push(c.r * k, c.g * k, c.b * k); G.push(glow); } }
    if (P.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('glow', new THREE.Float32BufferAttribute(G, 1)); const m = new THREE.Mesh(g, actorMat); m.castShadow = true; m.userData.own = true; this.add(m); }
    this.q = []; for (const k of this.children) if (k instanceof Part) k.bake(); return this;
  }
}

// 사람 모형. 정면은 -Z. 팔다리는 두 마디라 무릎과 팔꿈치가 굽는다.
export function person(o) {
  const { skin = '#e0ae8c', coat = '#7a6a58', trim = '#4a3d33', pants = '#45434f', hair = '#3a2a22', boots = '#2c2527', shirt = '#d8cfc0', eyes = '#2a2230', eyeGlow = 0, robe } = o;
  const g = new THREE.Group(), b = new Part(g);
  const leg = (s) => { const l = new Part(b, s * 0.145, 0.76, 0); l.b(0.24, 0.4, 0.26, 0, -0.19, 0, robe || pants); const k = l.low = new Part(l, 0, -0.38, 0); k.b(0.22, 0.2, 0.24, 0, -0.08, 0, robe || pants).b(0.26, 0.22, 0.29, 0, -0.26, 0, boots).b(0.26, 0.1, 0.38, 0, -0.33, -0.05, boots).b(0.28, 0.05, 0.31, 0, -0.15, 0, trim); return l; };
  const arm = (s) => { const a = new Part(b, s * 0.4, 1.43, 0); a.b(0.22, 0.36, 0.25, 0, -0.14, 0, coat).b(0.25, 0.1, 0.28, 0, 0.03, 0, trim); const k = a.low = new Part(a, 0, -0.32, 0); k.b(0.19, 0.28, 0.22, 0, -0.12, 0, coat).b(0.22, 0.08, 0.25, 0, -0.24, 0, trim).b(0.16, 0.14, 0.18, 0, -0.34, 0, skin); return a; };
  const legL = leg(-1), legR = leg(1), armL = arm(-1), armR = arm(1);
  b.b(0.56, 0.42, 0.32, 0, 1.24, 0, coat).b(0.5, 0.3, 0.3, 0, 0.92, 0, coat).b(0.18, 0.4, 0.02, 0, 1.24, -0.165, shirt).b(0.05, 0.62, 0.025, -0.1, 1.12, -0.17, trim).b(0.05, 0.62, 0.025, 0.1, 1.12, -0.17, trim).b(0.54, 0.08, 0.34, 0, 0.84, 0, trim).b(0.1, 0.09, 0.03, 0, 0.84, -0.18, '#c9a552').b(0.2, 0.08, 0.2, 0, 1.48, 0, skin);
  if (robe) b.b(0.62, 0.3, 0.42, 0, 0.72, 0, robe).b(0.68, 0.32, 0.48, 0, 0.42, 0, robe).b(0.7, 0.06, 0.5, 0, 0.27, 0, '#b8923f'); else b.b(0.56, 0.2, 0.34, 0, 0.72, 0.01, coat);
  const head = new Part(b, 0, 1.5, 0);
  head.b(0.42, 0.4, 0.4, 0, 0.21, 0, skin).b(0.3, 0.06, 0.34, 0, 0.02, -0.02, skin).b(0.07, 0.09, 0.05, 0, 0.17, -0.215, skin).b(0.05, 0.1, 0.09, -0.225, 0.2, 0.01, skin).b(0.05, 0.1, 0.09, 0.225, 0.2, 0.01, skin).b(0.14, 0.025, 0.01, 0, 0.075, -0.204, '#8a4a44');
  head.b(0.47, 0.13, 0.46, 0, 0.43, 0.01, hair).b(0.46, 0.3, 0.12, 0, 0.3, 0.19, hair).b(0.05, 0.2, 0.26, -0.225, 0.33, 0.09, hair).b(0.05, 0.2, 0.26, 0.225, 0.33, 0.09, hair).b(0.3, 0.07, 0.05, -0.06, 0.385, -0.21, hair);
  for (const s of [-1, 1]) { if (!eyeGlow) head.b(0.1, 0.07, 0.012, s * 0.1, 0.23, -0.202, '#f3eee6'); head.b(0.055, 0.065, 0.016, s * 0.095, 0.23, -0.205, eyes, eyeGlow).b(0.12, 0.025, 0.02, s * 0.1, 0.3, -0.205, hair); }
  return { g, b, legL, legR, armL, armR, head, cape: null };
}
const done = (p) => { p.b.bake(); return p; };

export const makeVampire = () => {
  const p = person({ skin: '#e6e0f0', coat: '#383048', trim: '#8f1d3a', pants: '#252130', hair: '#17131f', boots: '#15121b', shirt: '#c5274a', eyes: '#ff2440', eyeGlow: 3 }), cp = '#3a2f50', rd = '#c41d44';
  p.head.b(0.13, 0.11, 0.05, 0, 0.38, -0.215, '#17131f').b(0.03, 0.06, 0.015, -0.045, 0.045, -0.208, '#ffffff').b(0.03, 0.06, 0.015, 0.045, 0.045, -0.208, '#ffffff').b(0.05, 0.1, 0.1, -0.245, 0.27, 0.02, '#e6e0f0').b(0.05, 0.1, 0.1, 0.245, 0.27, 0.02, '#e6e0f0');
  for (const s of [-1, 1]) p.b.b(0.06, 0.34, 0.2, s * 0.28, 1.62, 0.12, cp).b(0.03, 0.3, 0.17, s * 0.24, 1.61, 0.11, rd).b(0.28, 0.08, 0.36, s * 0.26, 1.49, 0.04, cp);
  p.b.b(0.56, 0.32, 0.05, 0, 1.6, 0.23, cp).b(0.5, 0.28, 0.03, 0, 1.59, 0.2, rd).b(0.09, 0.09, 0.04, 0, 1.44, -0.19, '#e0b84e').b(0.05, 0.05, 0.05, 0, 1.44, -0.2, '#ff2440', 2);
  const c = p.cape = new Part(p.b, 0, 1.48, 0.21); c.b(0.74, 0.56, 0.05, 0, -0.27, 0.03, cp).b(0.7, 0.55, 0.025, 0, -0.27, 0, rd);
  const l = c.low = new Part(c, 0, -0.54, 0.01); l.b(0.86, 0.5, 0.05, 0, -0.24, 0.03, cp).b(0.82, 0.48, 0.025, 0, -0.24, 0, rd); [0.2, 0.12, 0.24, 0.1, 0.22].forEach((h, i) => l.b(0.165, h, 0.05, -0.345 + i * 0.172, -0.49 - h / 2, 0.03, cp).b(0.155, h * 0.9, 0.025, -0.345 + i * 0.172, -0.49 - h / 2, 0, rd));
  return done(p);
};
export const makeHunter = () => {
  const h = '#5a3a28', p = person({ coat: '#8a5a34', trim: '#4a2e1f', pants: '#4a3f33', hair: '#6d4527', boots: '#33231a', shirt: '#b9a688' });
  p.head.b(0.84, 0.05, 0.84, 0, 0.47, 0, h).b(0.46, 0.25, 0.46, 0, 0.61, 0, h).b(0.48, 0.07, 0.48, 0, 0.53, 0, '#a83a2e').b(0.36, 0.1, 0.08, 0, 0.05, -0.18, '#6d4527');
  p.b.b(0.1, 0.72, 0.03, -0.13, 1.16, -0.185, '#3a251a').b(0.6, 0.5, 0.3, 0, 0.5, 0.05, '#7a4e2c').b(0.14, 0.16, 0.1, 0.22, 0.78, -0.2, '#3a251a').b(0.5, 0.1, 0.4, 0, 1.47, 0, '#a83a2e'); for (let i = 0; i < 4; i++) p.b.b(0.05, 0.13, 0.04, -0.16 + i * 0.035, 1.38 - i * 0.14, -0.21, '#dfe6ef');
  p.armR.low.b(0.09, 0.09, 0.8, 0, -0.36, -0.3, '#b98d5a').b(0.12, 0.12, 0.08, 0, -0.36, -0.2, '#4a2e1f').b(0.06, 0.06, 0.2, 0, -0.36, -0.78, '#e8d6b0').b(0.03, 0.03, 0.12, 0, -0.36, -0.92, '#f4ead2');
  p.armL.low.b(0.05, 0.1, 0.05, 0, -0.44, 0, '#4b4858').b(0.22, 0.04, 0.22, 0, -0.5, 0, '#4b4858').b(0.16, 0.2, 0.16, 0, -0.62, 0, '#ffae4a', 2.6).b(0.22, 0.04, 0.22, 0, -0.74, 0, '#4b4858');
  return done(p);
};
export const makePriest = () => {
  const p = person({ coat: '#efe9da', trim: '#c79f45', robe: '#efe9da', hair: '#b5afa6', skin: '#dcb292', shirt: '#efe9da', boots: '#5a4a3a' });
  p.b.b(0.13, 0.95, 0.03, -0.17, 0.98, -0.2, '#8c2540').b(0.13, 0.95, 0.03, 0.17, 0.98, -0.2, '#8c2540'); p.head.b(0.34, 0.16, 0.08, 0, 0.03, -0.17, '#b5afa6').b(0.4, 0.1, 0.4, 0, 0.52, 0.02, '#efe9da');
  const c = p.cross = new Part(p.b, 0, 1.35, -0.62); c.b(0.12, 0.95, 0.09, 0, 0, 0, '#eaf3ff', 2.2).b(0.56, 0.12, 0.09, 0, 0.18, 0, '#eaf3ff', 2.2).b(0.18, 0.18, 0.12, 0, 0.18, 0, '#ffe9a8', 2.5);
  p.armR.rotation.x = p.armL.rotation.x = 1.1; p.armR.low.rotation.x = p.armL.low.rotation.x = 0.45; p.armR.rotation.z = -0.25; p.armL.rotation.z = 0.25; return done(p);
};
const COATS = [['#5f98a8', '#33525c'], ['#c2775a', '#6b3a2c'], ['#86aa60', '#46592f'], ['#a5749f', '#573a55'], ['#d6ad58', '#7a5a28'], ['#6880b8', '#364466']], HAIRS = ['#4a342a', '#8f6034', '#d8ac62', '#2a242b', '#a8492e'];
export const makeCitizen = (r) => {
  const [coat, trim] = COATS[Math.floor(r() * COATS.length)], t = r(), hair = HAIRS[Math.floor(r() * HAIRS.length)], skin = ['#e8b896', '#c98f6a', '#8d5d43'][Math.floor(r() * 2.6)];
  const p = person({ coat, trim, hair, skin, pants: r() < 0.5 ? '#5a5568' : '#6b5846', robe: t < 0.45 ? coat : undefined });
  if (t < 0.45) { p.head.b(0.48, 0.5, 0.14, 0, 0.12, 0.2, hair); p.b.b(0.4, 0.5, 0.03, 0, 0.62, -0.25, '#e9e2d4'); }
  else if (t < 0.7) p.head.b(0.54, 0.07, 0.6, 0, 0.47, -0.04, trim).b(0.46, 0.12, 0.44, 0, 0.55, 0.02, trim); else p.b.b(0.46, 0.13, 0.4, 0, 1.47, 0, trim).b(0.14, 0.34, 0.05, 0.12, 1.28, -0.2, trim);
  return done(p);
};

export function makeBat() {
  const g = new Part(null), c = '#4a3d64', m = '#a83e68', d = '#5e4d7c';
  g.b(0.46, 0.42, 0.62, 0, 0, 0, c).b(0.34, 0.2, 0.42, 0, -0.18, -0.06, d).b(0.42, 0.38, 0.36, 0, 0.14, -0.44, d).b(0.18, 0.12, 0.1, 0, 0.05, -0.64, '#6a5580').b(0.04, 0.08, 0.03, -0.05, -0.03, -0.67, '#fff').b(0.04, 0.08, 0.03, 0.05, -0.03, -0.67, '#fff').b(0.1, 0.06, 0.3, -0.1, -0.22, 0.35, c).b(0.1, 0.06, 0.3, 0.1, -0.22, 0.35, c);
  for (const s of [-1, 1]) g.b(0.14, 0.3, 0.07, s * 0.14, 0.44, -0.4, d).b(0.07, 0.2, 0.03, s * 0.14, 0.42, -0.44, m).b(0.1, 0.09, 0.03, s * 0.11, 0.19, -0.625, '#ff2440', 3.5);
  const wing = (s) => {
    const a = new Part(g, s * 0.22, 0.1, 0); a.b(0.8, 0.09, 0.09, s * 0.4, 0, -0.3, c); [0.86, 0.72, 0.8, 0.66].forEach((h, i) => a.b(0.2, 0.035, h, s * (0.1 + i * 0.2), 0, -0.3 + h / 2, m)); a.b(0.05, 0.06, 0.78, s * 0.58, 0.02, 0.08, c);
    const b = new Part(a, s * 0.8, 0, 0); b.b(0.8, 0.07, 0.08, s * 0.4, 0, -0.28, c); [0.72, 0.52, 0.56, 0.32].forEach((h, i) => b.b(0.2, 0.03, h, s * (0.1 + i * 0.2), 0, -0.28 + h / 2, m)); b.b(0.05, 0.05, 0.62, s * 0.2, 0.02, 0.02, c).b(0.05, 0.05, 0.46, s * 0.6, 0.02, -0.06, c).b(0.05, 0.12, 0.12, 0, 0.05, -0.34, '#e6dcc8'); return { a, b };
  };
  const l = wing(-1), r = wing(1); g.bake(); return { g, l, r };
}

export function makeCoffin() {
  const g = new Part(null), w = '#6b3828', dk = '#4a251b', au = '#d0a550';
  g.b(1.7, 0.62, 3, 0, 0.36, 0, w).b(1.84, 0.12, 3.14, 0, 0.06, 0, dk).b(1.8, 0.08, 3.1, 0, 0.66, 0, dk).b(1.4, 0.06, 2.7, 0, 0.7, 0, '#b01c3c', 0.35).b(1, 0.1, 0.5, 0, 0.76, -1, '#d8c8c8'); for (const s of [-1, 1]) for (const z of [-0.8, 0.8]) g.b(0.06, 0.08, 0.5, s * 0.88, 0.42, z, au);
  const lid = new Part(g, 0, 0.86, 0); lid.b(1.84, 0.16, 3.14, 0, 0, 0, w).b(1.4, 0.1, 2.7, 0, 0.12, 0, '#7a4231').b(0.12, 0.04, 1.7, 0, 0.19, 0, au).b(0.7, 0.04, 0.12, 0, 0.19, -0.4, au); for (const x of [-0.8, 0.8]) for (const z of [-1.45, 1.45]) lid.b(0.14, 0.06, 0.14, x, 0.1, z, au); g.bake();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 60, 20, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 } }, vertexShader: 'varying vec2 v; varying float e; void main(){ v=uv; vec3 n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); e=abs(dot(n,normalize(-p.xyz))); gl_Position=projectionMatrix*p; }', fragmentShader: 'uniform float time; varying vec2 v; varying float e; void main(){ float a=pow(1.-v.y,1.6)*e*e*(.75+.25*sin(v.y*70.-time*5.)); gl_FragColor=vec4(vec3(1.5,.13,.24)*a*.8,1.); }' }));
  beam.position.y = 37; beam.visible = false; g.add(beam); return { g, lid, beam };
}

export function swing(p, t, amt) {
  const s = Math.sin(t) * amt, c = Math.cos(t) * amt;
  p.legL.rotation.x = s; p.legR.rotation.x = -s; p.legL.low.rotation.x = -Math.max(0, c) * 1.15 - 0.04; p.legR.low.rotation.x = -Math.max(0, -c) * 1.15 - 0.04;
  p.armL.rotation.x = -s * 0.85; p.armR.rotation.x = s * 0.85; p.armL.low.rotation.x = 0.22 + amt * 0.55; p.armR.low.rotation.x = 0.22 + amt * 0.55;
  p.b.position.y = Math.abs(Math.cos(t)) * 0.07 * amt; p.b.rotation.y = -s * 0.1;
}

// 관절이 새 자세로 부드럽게 넘어가게 한다. rate가 클수록 빠르다.
const AX = ['x', 'y', 'z'];
export function soften(m, dt, rate = 22) {
  const J = m.joints ||= [m.b, m.head, m.armL, m.armR, m.legL, m.legR, m.cape].flatMap((j) => (j ? [j, j.low] : [])).filter(Boolean), k = 1 - Math.exp(-rate * dt), S = m.soft;
  if (!S) { m.soft = J.map((j) => AX.map((a) => j.rotation[a])); return; }
  J.forEach((j, i) => { for (let a = 0; a < 3; a++) { S[i][a] += (j.rotation[AX[a]] - S[i][a]) * k; j.rotation[AX[a]] = S[i][a]; } });
}

export function makeSlash() {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.9, 2.5, 26, 1, 0.35, 2.4), new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, side: { value: 1 } },
    vertexShader: 'varying vec2 q; void main(){ q=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float k,side; varying vec2 q; void main(){ float a=(atan(q.y,q.x)-.35)/2.4, r=(length(q)-.9)/1.6; if(side<0.) a=1.-a; float head=k*1.5; float t=smoothstep(head-.75,head,a)*step(a,head); float w=smoothstep(0.,.75,r)*smoothstep(1.,.88,r); float claw=.55+.45*step(.35,fract(r*4.)); float i=t*w*claw*(1.-k*k); gl_FragColor=vec4(mix(vec3(1.6,.12,.3),vec3(2.4,1.7,1.9),t*r)*i,1.); }' }));
  m.rotation.order = 'YXZ'; m.visible = false; return m;
}

/* 블록 파티클 */
export class Particles {
  constructor(scene, n = 220) {
    this.m = new THREE.InstancedMesh(box, new THREE.MeshLambertMaterial(), n);
    this.m.frustumCulled = false; this.p = Array.from({ length: n }, () => ({ life: 0 })); this.i = 0; this.o = new THREE.Object3D(); this.c = new THREE.Color();
    for (let i = 0; i < n; i++) this.m.setColorAt(i, this.c.set('#fff'));
    scene.add(this.m); this.update(0);
  }
  burst(x, y, z, color, n = 10, speed = 4, size = 0.14, k = 1.6) {
    for (let j = 0; j < n; j++) {
      const i = this.i = (this.i + 1) % this.p.length, a = Math.random() * 6.28;
      Object.assign(this.p[i], { x, y, z, vx: Math.cos(a) * speed * Math.random(), vy: speed * (0.2 + Math.random() * 0.8), vz: Math.sin(a) * speed * Math.random(), life: 0.35 + Math.random() * 0.4, s: size * (0.5 + Math.random()), r: Math.random() * 6 });
      this.m.setColorAt(i, this.c.set(color).multiplyScalar(k * (0.8 + Math.random() * 0.4)));
    }
    this.m.instanceColor.needsUpdate = true;
  }
  update(dt) {
    this.p.forEach((q, i) => {
      if (q.life > 0) { q.life -= dt; q.vy -= 12 * dt; q.x += q.vx * dt; q.y = Math.max(0.05, q.y + q.vy * dt); q.z += q.vz * dt; this.o.position.set(q.x, q.y, q.z); this.o.rotation.set(q.r + q.life * 7, q.r, q.life * 5); this.o.scale.setScalar(q.s * Math.min(1, q.life * 4)); }
      else this.o.scale.setScalar(0);
      this.o.updateMatrix(); this.m.setMatrixAt(i, this.o.matrix);
    });
    this.m.instanceMatrix.needsUpdate = true;
  }
}

/* ---------- 사냥꾼 진영 ---------- */
const lampBox = (a, on) => { const q = new Part(a.low, 0, 0, 0); q.b(0.05, 0.1, 0.05, 0, -0.44, 0, '#4b4858').b(0.22, 0.04, 0.22, 0, -0.5, 0, '#4b4858').b(0.16, 0.2, 0.16, 0, -0.62, 0, on ? '#ffae4a' : '#5a5560', on ? 3 : 0).b(0.22, 0.04, 0.22, 0, -0.74, 0, '#4b4858'); return q; };
export const makeHero = (weapon) => {
  const h = '#3c4a5e', p = person({ coat: '#4f6684', trim: '#c08a3c', pants: '#4a4038', hair: '#7a4a2a', boots: '#3a271c', shirt: '#e4d8c0', skin: '#e4b28e' });
  p.head.b(0.86, 0.05, 0.86, 0, 0.47, 0, h).b(0.48, 0.27, 0.48, 0, 0.62, 0, h).b(0.5, 0.07, 0.5, 0, 0.53, 0, '#c08a3c').b(0.06, 0.2, 0.1, 0.24, 0.66, 0.05, '#c4483c');
  p.b.b(0.52, 0.13, 0.42, 0, 1.47, 0, '#c4483c').b(0.17, 0.5, 0.05, 0.14, 1.24, 0.2, '#c4483c').b(0.1, 0.74, 0.03, -0.13, 1.15, -0.185, '#3a251a').b(0.14, 0.17, 0.1, 0.24, 0.78, -0.19, '#5a3a24').b(0.14, 0.17, 0.1, -0.24, 0.78, 0.19, '#5a3a24').b(0.1, 0.72, 0.03, 0.1, 1.15, 0.175, '#3a251a');
  const tail = p.cape = new Part(p.b, 0, 0.84, 0.15); tail.b(0.58, 0.34, 0.07, 0, -0.16, 0.02, '#4f6684'); const l = tail.low = new Part(tail, 0, -0.32, 0); l.b(0.29, 0.3, 0.06, -0.16, -0.14, 0.02, '#46597a').b(0.29, 0.3, 0.06, 0.16, -0.14, 0.02, '#46597a').b(0.64, 0.05, 0.07, 0, -0.3, 0.02, '#c08a3c');
  const w = p.armR.low;
  if (weapon === 'gun') w.b(0.08, 0.2, 0.1, 0, -0.36, 0, '#6d4527').b(0.09, 0.52, 0.09, 0, -0.62, -0.07, '#8f99ac').b(0.05, 0.3, 0.05, 0, -0.98, -0.07, '#cfd8e6').b(0.12, 0.14, 0.13, 0, -0.5, -0.06, '#e0b84e');
  else w.b(0.1, 0.1, 0.95, 0, -0.36, -0.34, '#a87a48').b(0.13, 0.13, 0.1, 0, -0.36, -0.12, '#4a2e1f').b(0.12, 0.12, 0.14, 0, -0.36, -0.72, '#c9d2e0').b(0.07, 0.07, 0.24, 0, -0.36, -0.9, '#eef3fa');
  p.lampOn = lampBox(p.armL, true); p.lampOff = lampBox(p.armL, false); p.lampOff.visible = false; return done(p);
};
export const makeThrall = (r) => {
  const c = ['#6a5a5e', '#5c6a5c', '#6a6450', '#565a70'][Math.floor(r() * 4)], p = person({ skin: '#b9c4b4', coat: c, trim: '#3f3436', pants: '#4a434a', hair: ['#4a4048', '#77706a', '#3a2f34'][Math.floor(r() * 3)], shirt: '#8f3040', eyes: '#ff3a2a', eyeGlow: 2.6 });
  p.head.b(0.16, 0.05, 0.02, 0, 0.075, -0.206, '#5a1420').b(0.03, 0.07, 0.015, -0.05, 0.045, -0.21, '#fff').b(0.03, 0.07, 0.015, 0.05, 0.045, -0.21, '#fff'); p.b.b(0.2, 0.16, 0.02, -0.15, 0.96, -0.165, '#7a1c2e').b(0.14, 0.2, 0.02, 0.2, 1.3, 0.165, '#3f3436');
  for (const a of [p.armL, p.armR]) for (const x of [-0.05, 0, 0.05]) a.low.b(0.03, 0.1, 0.03, x, -0.45, -0.04, '#e8e2d0'); return done(p);
};
export const makeLord = () => {
  const p = makeVampire(), k = new Part(p.head, 0, 0.5, 0); for (const [x, z] of [[-0.2, -0.2], [0, -0.23], [0.2, -0.2], [-0.22, 0.05], [0.22, 0.05], [0, 0.22]]) k.b(0.07, 0.2, 0.07, x, 0.08, z, '#e0b84e', 0.25); k.b(0.52, 0.06, 0.5, 0, 0.01, 0, '#e0b84e', 0.15).b(0.06, 0.07, 0.03, 0, 0.03, -0.26, '#ff2440', 3); k.bake(); return p;
};
export const makeMate = (attr) => {
  const A = { fire: ['#b4532e', '#f0a03c', '#6b2f22'], holy: ['#ece4cf', '#d8ac46', '#b9ad92'], silver: ['#8e9ab0', '#dfe8f4', '#5b657a'], wind: ['#4f8a62', '#d6e08a', '#2f5a44'] }[attr];
  const p = person({ coat: A[0], trim: A[1], pants: A[2], hair: { fire: '#8f3a22', holy: '#d8ac62', silver: '#3a3440', wind: '#6d4527' }[attr], boots: '#3a2c26', shirt: A[1], robe: attr === 'holy' ? A[0] : undefined }), w = p.armR.low;
  if (attr === 'silver') { p.head.b(0.5, 0.26, 0.5, 0, 0.44, 0, '#aab4c6').b(0.08, 0.12, 0.44, 0, 0.62, 0.02, '#c4483c'); p.b.b(0.62, 0.42, 0.38, 0, 1.24, 0, '#aab4c6'); w.b(0.07, 0.03, 0.95, 0, -0.36, -0.55, '#eef6ff', 0.35).b(0.26, 0.07, 0.07, 0, -0.36, -0.12, '#d8ac46'); p.armL.low.b(0.06, 0.56, 0.46, -0.13, -0.2, 0, '#8794ac').b(0.03, 0.3, 0.08, -0.17, -0.2, 0, '#eef6ff').b(0.03, 0.08, 0.26, -0.17, -0.16, 0, '#eef6ff'); }
  else { p.head.b(0.52, 0.24, 0.5, 0, 0.45, 0.04, A[2]).b(0.52, 0.46, 0.14, 0, 0.24, 0.24, A[2]).b(0.08, 0.34, 0.36, -0.25, 0.3, 0.06, A[2]).b(0.08, 0.34, 0.36, 0.25, 0.3, 0.06, A[2]); }
  if (attr === 'fire') w.b(0.08, 0.08, 0.8, 0, -0.36, -0.3, '#6d4527').b(0.17, 0.17, 0.17, 0, -0.36, -0.74, '#ff8a2a', 3.4).b(0.1, 0.18, 0.1, 0, -0.24, -0.76, '#ffd25a', 3.4);
  if (attr === 'holy') w.b(0.06, 0.06, 1.3, 0, -0.36, -0.2, '#d8ac46').b(0.2, 0.2, 0.2, 0, -0.36, -0.9, '#fff2c0', 2.4);
  if (attr === 'wind') { p.armL.low.b(0.05, 0.34, 0.06, 0, -0.2, -0.24, '#8a6240').b(0.05, 0.3, 0.06, 0, 0.1, -0.16, '#8a6240').b(0.05, 0.3, 0.06, 0, -0.5, -0.16, '#8a6240').b(0.015, 0.9, 0.015, 0, -0.2, -0.05, '#f0ead8'); p.b.b(0.2, 0.5, 0.14, 0.14, 1.2, 0.24, '#6d4527').b(0.14, 0.12, 0.08, 0.14, 1.5, 0.24, '#eef6ff'); }
  return done(p);
};
export function makeTrap(kind) {
  const g = new Part(null); g.b(0.7, 0.06, 0.7, 0, 0.02, 0, '#5b4a38').b(0.3, 0.1, 0.24, -0.2, 0.05, 0.2, '#4c6f41').b(0.24, 0.1, 0.3, 0.24, 0.05, -0.18, '#4c6f41');
  if (kind === 'garlic') for (const [x, z] of [[-0.12, -0.1], [0.12, 0.06], [-0.04, 0.16], [0.1, -0.16]]) g.b(0.17, 0.15, 0.17, x, 0.13, z, '#f2ecdc').b(0.05, 0.12, 0.05, x, 0.25, z, '#b9c48a');
  else g.b(0.09, 0.55, 0.07, 0, 0.28, 0, '#eaf3ff', 0.9).b(0.34, 0.09, 0.07, 0, 0.38, 0, '#eaf3ff', 0.9);
  return g.bake();
}
export function makeTomb(color) { const g = new Part(null); return g.b(0.7, 0.14, 0.4, 0, 0.07, 0, '#77737f').b(0.52, 0.8, 0.2, 0, 0.5, 0, '#96929f').b(0.06, 0.34, 0.03, 0, 0.6, -0.11, color, 0.8).b(0.2, 0.06, 0.03, 0, 0.66, -0.11, color, 0.8).b(0.08, 0.16, 0.08, 0.26, 0.2, -0.24, '#e6dcc8').b(0.05, 0.08, 0.05, 0.26, 0.32, -0.24, '#ffb05a', 3).bake(); }
