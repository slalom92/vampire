import * as THREE from 'three';

export const QUALITY = {
  low: { ratio: 1, post: false, shadow: false, msaa: 0, plants: 0.25 },
  mid: { ratio: 1.4, post: true, shadow: true, msaa: 2, plants: 0.6 },
  high: { ratio: 2, post: true, shadow: true, msaa: 4, plants: 1 },
};
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';

// 빛 번짐(블룸) + 영화 톤 색보정 + 비네트. 폰에서도 가볍도록 1/4, 1/8 해상도에서만 흐린다.
export class Post {
  constructor(r) {
    this.r = r; this.scene = new THREE.Scene(); this.cam = new THREE.Camera();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false; this.scene.add(this.quad);
    const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    this.bright = mk(`uniform sampler2D t; uniform vec2 px; varying vec2 v; void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.)*px; c+=min(texture2D(t,v+o).rgb,vec3(6.)); } c*=.25; float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.55,1.5,l),1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    this.blur = mk(`uniform sampler2D t; uniform vec2 d; varying vec2 v; void main(){ vec3 c=texture2D(t,v).rgb*.227; c+=(texture2D(t,v+d*1.385).rgb+texture2D(t,v-d*1.385).rgb)*.316; c+=(texture2D(t,v+d*3.231).rgb+texture2D(t,v-d*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }`, { t: { value: null }, d: { value: new THREE.Vector2() } });
    this.mix = mk(`uniform sampler2D t,a,b; uniform float time,day,asp; varying vec2 v;
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec3 c=texture2D(t,v).rgb+texture2D(a,v).rgb*.55+texture2D(b,v).rgb*.75; c=aces(c*1.18);
        float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.04); c+=mix(vec3(.004,.005,.013),vec3(.01,.004,0.),day)*(1.-l);
        vec2 p=(v-.5)*vec2(mix(1.,asp,.35),1.); c*=1.-dot(p,p)*.62;
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
        gl_FragColor.rgb+=(fract(sin(dot(gl_FragCoord.xy+fract(time)*61.,vec2(12.9898,78.233)))*43758.5)-.5)*.014; }`, { t: { value: null }, a: { value: null }, b: { value: null }, time: { value: 0 }, day: { value: 0 }, asp: { value: 1 } });
  }
  static ok(r) { const g = r.getContext(); return !!(g.getExtension('EXT_color_buffer_float') || g.getExtension('EXT_color_buffer_half_float')); }
  size(w, h, msaa) {
    this.dispose(); const o = (d) => ({ type: THREE.HalfFloatType, depthBuffer: d, samples: d ? msaa : 0 }), q = (n) => [Math.max(2, Math.ceil(w / n)), Math.max(2, Math.ceil(h / n))];
    this.main = new THREE.WebGLRenderTarget(w, h, o(true)); this.a = [0, 1].map(() => new THREE.WebGLRenderTarget(...q(4), o(false))); this.b = [0, 1].map(() => new THREE.WebGLRenderTarget(...q(10), o(false))); this.mix.uniforms.asp.value = w / h;
  }
  dispose() { for (const t of [this.main, ...(this.a || []), ...(this.b || [])]) t?.dispose(); }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  soft(src, pair, k) { const u = this.blur.uniforms; let s = src; for (let i = 0; i < k; i++) for (const ax of [0, 1]) { u.t.value = s.texture; u.d.value.set(ax ? 0 : 1 / pair[0].width, ax ? 1 / pair[0].height : 0); this.pass(this.blur, pair[ax]); s = pair[ax]; } return s; }
  render(scene, cam, time, day) {
    const r = this.r, au = r.autoClear; r.setRenderTarget(this.main); r.render(scene, cam);
    this.bright.uniforms.t.value = this.main.texture; this.bright.uniforms.px.value.set(1 / this.main.width, 1 / this.main.height); this.pass(this.bright, this.a[1]);
    const a = this.soft(this.a[1], this.a, 1), b = this.soft(a, this.b, 2), u = this.mix.uniforms; u.t.value = this.main.texture; u.a.value = a.texture; u.b.value = b.texture; u.time.value = time; u.day.value = day;
    this.pass(this.mix, null); r.autoClear = au;
  }
}

/* 블록 구름과 먼 산. 하늘 그룹에 붙어 카메라를 따라다닌다. */
export function makeClouds(R) {
  const parts = []; for (let i = 0; i < 20; i++) { const a = R() * 6.28, d = 90 + R() * 130, y = 66 + R() * 34, w = 14 + R() * 18; for (let k = 0; k < 4; k++) parts.push([Math.cos(a) * d + (R() - 0.5) * w * 1.5, y + (k ? 2 : 0), Math.sin(a) * d + (R() - 0.5) * w, w * (0.5 + R() * 0.7), 2.4, w * (0.35 + R() * 0.4)]); }
  const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.38, fog: false }), parts.length), o = new THREE.Object3D();
  parts.forEach((p, i) => { o.position.set(p[0], p[1], p[2]); o.scale.set(p[3], p[4], p[5]); o.updateMatrix(); m.setMatrixAt(i, o.matrix); }); m.frustumCulled = false; m.renderOrder = -1; return m;
}
export function makeHills(R) {
  const mk = (d, h, n) => { const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ fog: false, depthWrite: false }), n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, k = Math.max(0.15, 0.55 + 0.3 * Math.sin(a * 3 + d) + 0.25 * Math.sin(a * 7 + d * 2) + (R() - 0.5) * 0.16); o.position.set(Math.cos(a) * d, h * k * 0.5 - 22, Math.sin(a) * d); o.rotation.y = -a; o.scale.set(8, h * k + 8, (d * 6.5) / n); o.updateMatrix(); m.setMatrixAt(i, o.matrix); } m.frustumCulled = false; m.renderOrder = -1; return m; };
  return [mk(262, 78, 120), mk(236, 50, 130)];
}
