import * as THREE from 'three';
import { T } from './textures.js';
import { hash } from './util.js';

/* 블록을 모아 두었다가 한 번에 굽는다: 접촉 그림자(AO), 가로등 그림자, 달빛·햇빛 그림자 */
export const MOON_DIR = new THREE.Vector3(-0.46, 0.72, 0.52).normalize();
export const SUN_DIR = new THREE.Vector3(0.84, 0.41, -0.356).normalize();
const FACES = [{ a: 0, s: 1, u: 2, v: 1 }, { a: 0, s: -1, u: 2, v: 1 }, { a: 1, s: 1, u: 0, v: 2 }, { a: 1, s: -1, u: 0, v: 2 }, { a: 2, s: 1, u: 0, v: 1 }, { a: 2, s: -1, u: 0, v: 1 }];
const CH = 32;

export class BlockMesh {
  constructor(col, lamps) { this.col = col; this.lamps = lamps; this.spill = []; this.q = []; }
  box(x0, y0, z0, x1, y1, z1, color, o = {}) { this.q.push([[x0, y0, z0], [x1, y1, z1], color, o]); }

  prepare() {
    this.near = this.lamps.map((L) => this.col.all.filter((b) => {
      if (L.x > b.x0 - 0.5 && L.x < b.x1 + 0.5 && L.z > b.z0 - 0.5 && L.z < b.z1 + 0.5) return false; // 자기 기둥 제외
      const dx = Math.max(b.x0 - L.x, 0, L.x - b.x1), dz = Math.max(b.z0 - L.z, 0, L.z - b.z1); return dx * dx + dz * dz < 144;
    }));
    this.sp = new Map(); for (const s of this.spill) { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = (Math.floor(s.x / 5) + i) * 1000 + Math.floor(s.z / 5) + j; if (!this.sp.has(k)) this.sp.set(k, []); this.sp.get(k).push(s); } }
  }
  lamp(x, y, z, n, s) {
    let r = 0;
    for (let i = 0; i < this.lamps.length; i++) {
      const L = this.lamps[i], dx = L.x - x, dy = L.y - y, dz = L.z - z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > 144) continue;
      const d = Math.sqrt(d2) || 1, f = (n === 0 ? dx : n === 1 ? dy : dz) * s / d; if (f < -0.25) continue;
      if (this.near[i].some((b) => seg(b, x, y, z, dx, dy, dz, 1))) continue;
      const k = 1 - d / 12; r += k * k * (0.2 + 0.8 * Math.max(0, f)) * 3.6;
    }
    const list = this.sp.get(Math.floor(x / 5) * 1000 + Math.floor(z / 5));
    if (list) for (const p of list) { const dx = p.x - x, dy = p.y - y, dz = p.z - z, d = Math.hypot(dx, dy, dz); if (d < 4.6) { const k = 1 - d / 4.6; r += k * k * 0.75 * Math.max(0.15, (n === 0 ? dx : n === 1 ? dy : dz) * s / (d || 1)); } }
    return r;
  }
  ao(p, f) {
    let o = 0;
    for (const [d, w] of [[0.32, 0.16], [0.95, 0.09]]) for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const q = [p[0], p[1], p[2]]; q[f.a] += f.s * d * 0.8; q[f.u] += i * d; q[f.v] += j * d; if (this.col.solidAt(q[0], q[1], q[2])) o += w;
    }
    return 1 - Math.min(0.82, o);
  }
  build(material) {
    this.prepare();
    const chunks = new Map(), get = (x, z) => { const k = Math.floor(x / CH) + ',' + Math.floor(z / CH); if (!chunks.has(k)) chunks.set(k, { p: [], n: [], uv: [], c: [], m: [], l: [], i: [], k: 0 }); return chunks.get(k); };
    const base = new THREE.Color(), top = new THREE.Color(), M = MOON_DIR, S = SUN_DIR;
    for (const [lo, hi, color, o] of this.q) {
      const { glow = 0, vary = 0.07, tex = T.NOISE, topTex = tex, fit = false, skip = '', cell = 1 } = o;
      base.set(color); o.top ? top.set(o.top) : top.copy(base);
      const G = get((lo[0] + hi[0]) / 2, (lo[2] + hi[2]) / 2);
      for (let fi = 0; fi < 6; fi++) {
        const f = FACES[fi]; if (skip.includes(fi)) continue;
        if (fi === 3 && lo[1] <= 0.01) continue;
        const { a, u, v, s } = f, nu = fit ? 1 : Math.max(1, Math.round((hi[u] - lo[u]) / cell)), nv = fit ? 1 : Math.max(1, Math.round((hi[v] - lo[v]) / cell));
        const du = (hi[u] - lo[u]) / nu, dv = (hi[v] - lo[v]) / nv, c = fi === 2 ? top : base, layer = fi === 2 ? topTex : tex, flip = (a === 2) !== (s > 0), n = [0, 0, 0]; n[a] = s;
        const nm = M.x * n[0] + M.y * n[1] + M.z * n[2], ns = S.x * n[0] + S.y * n[1] + S.z * n[2];
        for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
          const k = 1 + (hash(lo[u] + i, lo[v] + j, lo[a] * 3 + a) - 0.5) * 2 * vary, br = [];
          for (const [q, r] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
            const p = [0, 0, 0]; p[a] = s > 0 ? hi[a] : lo[a]; p[u] = lo[u] + (i + q) * du; p[v] = lo[v] + (j + r) * dv;
            const t = [p[0] + n[0] * 0.03, p[1] + n[1] * 0.03, p[2] + n[2] * 0.03]; t[u] += (0.5 - q) * du * 0.08; t[v] += (0.5 - r) * dv * 0.08; // 모서리 오차 방지
            const ao = glow ? 1 : this.ao(t, f), lm = glow ? 0 : Math.min(4, this.lamp(t[0], t[1], t[2], a, s));
            const mo = nm > 0 && !glow && !this.col.blocked(t[0], t[1], t[2], M) ? nm : 0, su = ns > 0 && !glow && !this.col.blocked(t[0], t[1], t[2], S) ? ns : 0;
            G.p.push(p[0], p[1], p[2]); G.n.push(n[0] * 127, n[1] * 127, n[2] * 127); G.uv.push(fit ? q : p[u], fit ? r : p[v]);
            G.c.push(c.r * k, c.g * k, c.b * k); G.m.push(layer, glow); G.l.push(ao * 255, lm / 4 * 255, mo * 255, su * 255); br.push(ao + lm + mo);
          }
          const w = G.k; G.k += 4;
          // 명암이 매끄럽게 이어지도록 대각선 방향을 고른다
          const id = br[0] + br[2] >= br[1] + br[3] ? [0, 1, 2, 0, 2, 3] : [1, 2, 3, 1, 3, 0]; if (flip) id.reverse(); for (const e of id) G.i.push(w + e);
        }
      }
    }
    const group = new THREE.Group();
    for (const G of chunks.values()) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(G.n), 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(G.uv, 2));
      g.setAttribute('col', new THREE.Float32BufferAttribute(G.c, 3)); g.setAttribute('mt', new THREE.Float32BufferAttribute(G.m, 2)); g.setAttribute('lit', new THREE.BufferAttribute(new Uint8Array(G.l), 4, true));
      g.setIndex(G.i); const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
    }
    return group;
  }
}

export function seg(b, x, y, z, dx, dy, dz, max) {
  let t0 = 0, t1 = max, a, c, s;
  if (Math.abs(dx) < 1e-7) { if (x < b.x0 || x > b.x1) return false; } else { a = (b.x0 - x) / dx; c = (b.x1 - x) / dx; if (a > c) { s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return false; }
  if (Math.abs(dy) < 1e-7) { if (y < b.y0 || y > b.y1) return false; } else { a = (b.y0 - y) / dy; c = (b.y1 - y) / dy; if (a > c) { s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return false; }
  if (Math.abs(dz) < 1e-7) { if (z < b.z0 || z > b.z1) return false; } else { a = (b.z0 - z) / dz; c = (b.z1 - z) / dz; if (a > c) { s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return false; }
  return true;
}

export function blockMaterial(texture) {
  const mat = new THREE.ShaderMaterial({
    lights: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.lights, {
      map: { value: null }, sky: { value: new THREE.Color() }, fogC: { value: new THREE.Color() }, fogD: { value: 0.0125 }, moonC: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, inC: { value: new THREE.Color() }, inD: { value: new THREE.Vector3(0, 1, 0) }, time: { value: 0 }, lan: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    }]),
    vertexShader: `attribute vec3 col; attribute vec2 mt; attribute vec4 lit; varying vec3 vC; varying vec4 vL; varying vec2 vU; varying vec3 vW; varying vec3 vN; flat varying vec2 vM;
      #include <common>
      #include <shadowmap_pars_vertex>
      void main(){ vC=col; vL=lit; vU=uv; vM=mt; vN=normal; vec4 worldPosition=modelMatrix*vec4(position,1.); vW=worldPosition.xyz;
        vec4 mvPosition=viewMatrix*worldPosition; gl_Position=projectionMatrix*mvPosition;
        #include <beginnormal_vertex>
        #include <defaultnormal_vertex>
        #include <shadowmap_vertex>
      }`,
    fragmentShader: `precision highp sampler2DArray; uniform sampler2DArray map; uniform vec3 sky,fogC,moonC,sunC,inC,inD; uniform float fogD,time; uniform vec4 lan[3];
      varying vec3 vC; varying vec4 vL; varying vec2 vU; varying vec3 vW; varying vec3 vN; flat varying vec2 vM;
      #include <common>
      #include <packing>
      #include <bsdfs>
      #include <lights_pars_begin>
      #include <shadowmap_pars_fragment>
      #include <shadowmask_pars_fragment>
      void main(){
        vec2 uv=vU; float water=step(9.5,vM.x)*step(vM.x,10.5);
        uv+=water*vec2(sin(time*.7+vW.z*2.)*.12+time*.05,cos(time*.6+vW.x*2.)*.12);
        vec3 t=texture(map,vec3(uv,vM.x)).rgb*1.5, N=normalize(vN), V=cameraPosition-vW; float d=length(V); V/=d;
        float ao=vL.x, sh=getShadowMask(), flick=.95+.05*sin(time*9.+floor(vW.x/24.)*7.+floor(vW.z/24.)*3.);
        vec3 dirL=(moonC*vL.z+sunC*vL.w)*sh, lamp=vec3(1.3,.68,.27)*vL.y*4.*flick;
        for(int i=0;i<3;i++){ vec3 q=lan[i].xyz-vW; float r=length(q), k=max(0.,1.-r/8.5); lamp+=vec3(1.3,.74,.34)*k*k*(.12+.88*max(dot(N,q/max(r,.01)),0.))*lan[i].w*2.4; }
        vec3 L=sky*(.62+.38*N.y)*ao+dirL+lamp*mix(.55,1.,ao);
        vec3 c=vC*t*L;
        // 젖은 돌바닥과 물의 반짝임
        float wet=water+step(.5,vM.x)*step(vM.x,1.5)*step(.5,N.y)*.45; float g=dot(t,vec3(.333));
        if(wet>0.){ vec3 R=reflect(-V,N); float fr=pow(1.-max(dot(N,V),0.),4.); c+=wet*g*(fr*(fogC*.9+lamp*.35)*ao+pow(max(dot(R,inD),0.),26.)*inC*1.6*sh); }
        c=mix(c,vC*t*vM.y*(.96+.04*flick),step(.001,vM.y));
        // 거리 안개 + 바닥에 깔리는 옅은 안개, 달과 해 쪽은 더 밝게
        float low=exp(-max(vW.y,0.)*.22), f=1.-exp(-fogD*fogD*d*d*(1.+low*.9)); vec3 fc=fogC+inC*pow(max(dot(-V,inD),0.),7.)*.15;
        gl_FragColor=vec4(mix(c,fc,clamp(f,0.,1.)),1.);
        #include <colorspace_fragment>
      }`,
  });
  mat.uniforms.map.value = texture;
  return mat;
}
