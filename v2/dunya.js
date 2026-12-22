// Kokpit v2 dünyası: Kuşadası ve çevresinin gerçek kabartma haritası (1 birim = 1 km, yükseklik 2,3 kat abartılı).
// Arazi: AWS Terrain Tiles. Yollar: © OpenStreetMap katkıda bulunanlar. Güneş, Kuşadası'nın gerçek saatine göre durur.
import * as THREE from '../kutuphane/three-0.187.0/three.module.min.js';

const LAT0 = 37.86, LON0 = 27.26, KX = 87.9, KZ = 110.6, ABARTI = 2.3 / 1000;
export const dunyaya = (lat, lon) => [(lon - LON0) * KX, -(lat - LAT0) * KZ];
const V = (h) => { const n = parseInt(h.slice(1), 16); return new THREE.Vector3((n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255); };
const kis = (v, a, b) => Math.min(b, Math.max(a, v)), kar = (a, b, t) => a + (b - a) * t, yum = (a, b, v) => { const t = kis((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rasgele = (s) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

/* ---------- güneş ---------- */
export function gunes(ms) {
  const R = Math.PI / 180, d = ms / 864e5 + 2440587.5 - 2451545, g = (357.529 + .98560028 * d) * R, L = (280.459 + .98564736 * d + 1.915 * Math.sin(g) + .02 * Math.sin(2 * g)) * R, e = 23.439 * R;
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)), dec = Math.asin(Math.sin(e) * Math.sin(L)), H = ((18.697374558 + 24.06570982441908 * d) * 15 + LON0) * R - ra, f = LAT0 * R;
  const alt = Math.asin(Math.sin(f) * Math.sin(dec) + Math.cos(f) * Math.cos(dec) * Math.cos(H)), az = Math.atan2(-Math.sin(H), Math.tan(dec) * Math.cos(f) - Math.sin(f) * Math.cos(H));
  return { yuk: alt / R, yon: [Math.cos(alt) * Math.sin(az), Math.sin(alt), -Math.cos(alt) * Math.cos(az)] };
}
// Güneş yüksekliğine göre renkler: [tepe, ufuk, güneş yönü ufku, güneş ışığı, gök ışığı, yer yansıması]
const PALET = [
  [-14, ['#060b1a', '#14213a', '#1a2947'], [.20, .27, .44], [.17, .22, .37], [.07, .09, .14]],
  [-6, ['#14234a', '#58597f', '#c97a5c'], [.22, .24, .38], [.27, .29, .44], [.11, .11, .16]],
  [0, ['#365a92', '#cfa593', '#ff9a56'], [.95, .52, .28], [.40, .41, .53], [.18, .15, .15]],
  [9, ['#2f74c0', '#c3dbe8', '#ffdca2'], [1.42, 1.08, .70], [.38, .46, .60], [.20, .19, .16]],
  [28, ['#1f72c6', '#b4d8ec', '#e6f2f2'], [1.45, 1.32, 1.08], [.38, .47, .60], [.21, .21, .18]]
].map(([a, r, ...k]) => ({ a, k: [...r.map(V), ...k.map((x) => new THREE.Vector3(...x))] }));

const ORTAK = `
uniform vec3 uGunes,uGunesR,uGok,uZemin,uSisR,uSisG;uniform float uGece,uT,uSis;
vec3 isik(vec3 n,vec3 a,float g){return a*(uGunesR*max(dot(n,uGunes),0.)*g+mix(uZemin,uGok,n.y*.5+.5));}
vec3 sisR(vec3 v){return mix(uSisR,uSisG,pow(max(dot(v,normalize(vec3(uGunes.x,max(uGunes.y*.4,.02),uGunes.z))),0.),5.))+uGunesR*pow(max(dot(v,uGunes),0.),24.)*.16*(1.-uGece);}
vec3 sis(vec3 c,vec3 w){vec3 d=w-cameraPosition;float m=length(d);return mix(c,sisR(d/m),1.-exp(-pow(m*uSis,2.6)));}
`;

/* ---------- renkli parçalardan tek model ---------- */
function model(parcalar) {
  const p = [], n = [], c = [];
  for (const [g0, renk, yer = [0, 0, 0], don = [0, 0, 0], olc = [1, 1, 1], parla = 0] of parcalar) {
    const g = g0.index ? g0.toNonIndexed() : g0; g.scale(...olc); g.rotateX(don[0]); g.rotateY(don[1]); g.rotateZ(don[2]); g.translate(...yer);
    const r = V(renk), P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++) { p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(N.getX(i), N.getY(i), N.getZ(i)); c.push(r.x, r.y, r.z, parla); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('renk', new THREE.Float32BufferAttribute(c, 4));
  return g;
}
const kutu = (a, b, c) => new THREE.BoxGeometry(a, b, c), sil = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);

export async function kur(tuval, { dusuk = false, azHareket = false, sec = () => {} } = {}) {
  const taban = new URL('.', import.meta.url);
  const cizer = new THREE.WebGLRenderer({ canvas: tuval, antialias: !dusuk, powerPreference: 'high-performance' });
  cizer.outputColorSpace = THREE.LinearSRGBColorSpace;   // renkler doğrudan ekran rengi olarak yazılır
  const sahne = new THREE.Scene(), kam = new THREE.PerspectiveCamera(36, 1, .3, 260);
  const [resim, yol] = await Promise.all([
    new Promise((ok, ret) => { const r = new Image(); r.onload = () => ok(r); r.onerror = () => ret(new Error('arazi okunamadı')); r.src = new URL('arazi.png', taban); }),
    fetch(new URL('yollar.json', taban)).then((r) => { if (!r.ok) throw new Error('yollar okunamadı'); return r.json(); })
  ]);

  /* ---------- veri ---------- */
  const W = yol.w, H = yol.h, B = yol.sinir, [X0, Z1] = dunyaya(B.guney, B.bati), [X1, Z0] = dunyaya(B.kuzey, B.dogu), GX = X1 - X0, GZ = Z1 - Z0;
  const kt = document.createElement('canvas'); kt.width = W; kt.height = H;
  const k2 = kt.getContext('2d', { willReadFrequently: true, colorSpace: 'srgb' }); k2.drawImage(resim, 0, 0);
  const ham = k2.getImageData(0, 0, W, H).data, boy = new Float32Array(W * H), kara = new Uint8Array(W * H), yog = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) { kara[i] = ham[i * 4 + 1] & 1; boy[i] = kara[i] ? Math.max(1, (ham[i * 4] * 256 + (ham[i * 4 + 1] & 248)) / 16 - 200) : 0; yog[i] = ham[i * 4 + 2] / 255; }
  const izg = (x, z) => [(x - X0) / GX * (W - 1), (z - Z0) / GZ * (H - 1)];
  function ornek(d, x, z) { const [a, b] = izg(x, z), i = kis(Math.floor(a), 0, W - 2), j = kis(Math.floor(b), 0, H - 2), u = kis(a - i, 0, 1), v = kis(b - j, 0, 1), k = j * W + i; return (d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + W] * (1 - u) + d[k + W + 1] * u) * v; }
  const yer = (x, z) => ornek(boy, x, z) * ABARTI + .012;
  // Kıyıya uzaklık (işaretli, hücre): iki geçişli yaklaşık uzaklık
  const uzk = new Float32Array(W * H).fill(99);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; if ((i < W - 1 && kara[k] !== kara[k + 1]) || (j < H - 1 && kara[k] !== kara[k + W]) || (i && kara[k] !== kara[k - 1]) || (j && kara[k] !== kara[k - W])) uzk[k] = .5; }
  const gec = (k, i, j, di, dj, m) => { if (i + di >= 0 && i + di < W && j + dj >= 0 && j + dj < H) uzk[k] = Math.min(uzk[k], uzk[k + dj * W + di] + m); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = j * W + i; gec(k, i, j, -1, 0, 1); gec(k, i, j, 0, -1, 1); gec(k, i, j, -1, -1, 1.414); gec(k, i, j, 1, -1, 1.414); }
  for (let j = H - 1; j >= 0; j--) for (let i = W - 1; i >= 0; i--) { const k = j * W + i; gec(k, i, j, 1, 0, 1); gec(k, i, j, 0, 1, 1); gec(k, i, j, 1, 1, 1.414); gec(k, i, j, -1, 1, 1.414); }
  const hucre = GX / (W - 1), dv = new Uint8Array(W * H * 4);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, a = boy[k - (i ? 1 : 0)], b = boy[k + (i < W - 1 ? 1 : 0)], c = boy[k - (j ? W : 0)], d = boy[k + (j < H - 1 ? W : 0)];
    let nx = (a - b) * ABARTI / (2 * hucre), nz = (c - d) * ABARTI / (2 * hucre); const m = 1 / Math.hypot(nx, 1, nz); nx *= m; nz *= m;
    dv[k * 4] = (nx * .5 + .5) * 255; dv[k * 4 + 1] = (nz * .5 + .5) * 255; dv[k * 4 + 2] = yog[k] * 255; dv[k * 4 + 3] = kis(.5 + (kara[k] ? 1 : -1) * uzk[k] / 64, 0, 1) * 255;
  }
  const doku = (d, w, h, bicim, yakin) => { const t = new THREE.DataTexture(d, w, h, bicim); t.magFilter = t.minFilter = yakin ? THREE.NearestFilter : THREE.LinearFilter; t.needsUpdate = true; return t; };
  const tV = doku(dv, W, H, THREE.RGBAFormat);
  // Yollar: uzaklık alanı (yakınlaşınca da keskin kalır)
  const YW = W * 2, YH = H * 2, ys = new Uint8Array(YW * YH * 2), YR = 7;
  const kenarlar = yol.kenar.map((e) => { let x = e[3], y = e[4]; const p = [[x / yol.q, y / yol.q]]; for (let i = 5; i < e.length; i += 2) { x += e[i]; y += e[i + 1]; p.push([x / yol.q, y / yol.q]); } return { s: e[0], a: e[1], b: e[2], p }; });
  for (const e of kenarlar) for (let q = 0; q < e.p.length - 1; q++) {
    const [ax, ay] = e.p[q].map((v) => v * 2), [bx, by] = e.p[q + 1].map((v) => v * 2), dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1, kn = e.s < 3 ? 0 : 1;
    for (let y = Math.max(0, Math.floor(Math.min(ay, by) - YR)); y <= Math.min(YH - 1, Math.max(ay, by) + YR); y++) for (let x = Math.max(0, Math.floor(Math.min(ax, bx) - YR)); x <= Math.min(YW - 1, Math.max(ax, bx) + YR); x++) {
      const t = kis(((x - ax) * dx + (y - ay) * dy) / L, 0, 1), v = 255 * (1 - Math.hypot(x - ax - dx * t, y - ay - dy * t) / YR), i = (y * YW + x) * 2 + kn; if (v > ys[i]) ys[i] = v;
    }
  }
  const tY = doku(ys, YW, YH, THREE.RGFormat); tY.unpackAlignment = 1;
  const rg = rasgele(7), nd = new Uint8Array(256 * 256 * 4);
  { // döşenebilir yumuşak gürültü, 4 kanal
    for (let c = 0; c < 4; c++) { const f = new Float32Array(65536); for (let o = 0, ad = 8; o < 5; o++, ad *= 2) { const g = Float32Array.from({ length: ad * ad }, rg); for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) { const u = x / 256 * ad, v = y / 256 * ad, i = u | 0, j = v | 0, s = yum(0, 1, u - i), t = yum(0, 1, v - j), q = (a, b) => g[(b % ad) * ad + a % ad]; f[y * 256 + x] += kar(kar(q(i, j), q(i + 1, j), s), kar(q(i, j + 1), q(i + 1, j + 1), s), t) / 2 ** o; } } for (let i = 0; i < 65536; i++) nd[i * 4 + c] = kis((f[i] - .45) / 1.05, 0, 1) * 255; }
  }
  const tN = doku(nd, 256, 256, THREE.RGBAFormat); tN.wrapS = tN.wrapT = THREE.RepeatWrapping; tN.generateMipmaps = true; tN.minFilter = THREE.LinearMipmapLinearFilter;
  // Dağ gölgeleri: güneş yönünde süpürme (düşük çözünürlük yeter, yumuşak durur)
  const SW = W >> 1, SH = H >> 1, gd = new Uint8Array(SW * SH).fill(255), gh = new Float32Array(SW * SH), tG = doku(gd, SW, SH, THREE.RedFormat); tG.unpackAlignment = 1; tG.needsUpdate = true;
  function golgeHesapla(yn) {
    let sx = -yn[0], sz = -yn[2]; const y = Math.max(yn[1], .05), hz = Math.hypot(sx, sz) || 1e-6, b = Math.max(Math.abs(sx), Math.abs(sz)) || 1; sx /= b; sz /= b;   // bir adımda bir hücre
    const dus = y / hz * Math.hypot(sx, sz) * hucre * 2 / ABARTI, xe = Math.abs(sx) >= Math.abs(sz), i0 = sx > 0 ? 0 : SW - 1, j0 = sz > 0 ? 0 : SH - 1, di = sx > 0 ? 1 : -1, dj = sz > 0 ? 1 : -1;
    const bak = (i, j) => { if (xe) { const pi = i - di, pj = j - sz, a = Math.floor(pj), u = pj - a; if (pi < 0 || pi >= SW || a < 0 || a + 1 >= SH) return -1e9; return gh[a * SW + pi] * (1 - u) + gh[(a + 1) * SW + pi] * u; } const pj = j - dj, pi = i - sx, a = Math.floor(pi), u = pi - a; if (pj < 0 || pj >= SH || a < 0 || a + 1 >= SW) return -1e9; return gh[pj * SW + a] * (1 - u) + gh[pj * SW + a + 1] * u; };
    const hesap = (i, j) => { const h = boy[(j * 2) * W + i * 2], g = bak(i, j) - dus; gh[j * SW + i] = Math.max(h, g); gd[j * SW + i] = 255 * (1 - yum(0, 40, g - h)); };
    if (xe) for (let a = 0, i = i0; a < SW; a++, i += di) for (let j = 0; j < SH; j++) hesap(i, j); else for (let a = 0, j = j0; a < SH; a++, j += dj) for (let i = 0; i < SW; i++) hesap(i, j);
    tG.needsUpdate = true;
  }

  /* ---------- malzemeler ---------- */
  const U = { uGunes: { value: new THREE.Vector3(0, 1, 0) }, uGunesR: { value: new THREE.Vector3() }, uGok: { value: new THREE.Vector3() }, uZemin: { value: new THREE.Vector3() }, uSisR: { value: new THREE.Vector3() }, uSisG: { value: new THREE.Vector3() }, uTepe: { value: new THREE.Vector3() }, uGece: { value: 0 }, uSis: { value: .02 }, uT: { value: 0 }, tV: { value: tV }, tY: { value: tY }, tN: { value: tN }, tG: { value: tG }, uOlc: { value: new THREE.Vector4(X0, Z0, GX, GZ) } };
  const mal = (vs, fs, ek = {}, uni = {}) => new THREE.ShaderMaterial({ uniforms: Object.assign({}, U, uni), vertexShader: vs, fragmentShader: ORTAK + fs, ...ek });

  // Gökyüzü
  const gok = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 20), mal('varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}', `
    varying vec3 v;uniform vec3 uTepe;
    float yz(vec3 p){vec3 i=floor(p);return fract(sin(dot(i,vec3(12.9,78.2,37.7)))*43758.5);}
    void main(){vec3 d=normalize(v);float y=max(d.y,0.);vec3 c=mix(sisR(d),uTepe,1.-exp(-y*4.2));
    float g=max(dot(d,uGunes),0.);c+=uGunesR*pow(g,900.)*2.*(1.-uGece);
    c+=uGece*vec3(.95,.97,1.)*smoothstep(.9994,.9997,dot(d,normalize(vec3(-.45,.42,.55))));
    vec3 q=d*150.;float s=yz(q);vec3 f=fract(q)-.5;c+=uGece*step(.9965,s)*smoothstep(.32,.0,length(f))*(.5+.5*sin(uT*2.+s*900.))*smoothstep(.02,.3,y);
    gl_FragColor=vec4(c,1.);}`, { side: THREE.BackSide, depthWrite: false }));
  gok.renderOrder = -10; gok.frustumCulled = false; sahne.add(gok);

  // Deniz
  const deniz = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), mal('varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', `
    varying vec3 w;uniform sampler2D tV,tN;uniform vec4 uOlc;uniform vec3 uTepe;
    void main(){vec2 u=(w.xz-uOlc.xy)/uOlc.zw;vec2 k=step(vec2(0.),u)*step(u,vec2(1.));float A=mix(0.,texture2D(tV,u).a,k.x*k.y);
    float d=clamp((.5-A)*2.,0.,1.);float m=length(w-cameraPosition),yk=exp(-m*.045);
    vec4 n1=texture2D(tN,w.xz*.11+vec2(uT*.006,uT*.004)),n2=texture2D(tN,w.xz*.37-vec2(uT*.011,-uT*.007)),n3=texture2D(tN,w.xz*.018+uT*.0006);
    vec3 N=normalize(vec3((n1.x-.5)*.16+(n2.x-.5)*.2*yk,1.,(n1.y-.5)*.16+(n2.y-.5)*.2*yk));
    vec3 s=mix(vec3(.36,.86,.76),vec3(.05,.55,.65),smoothstep(0.,.15,d));s=mix(s,vec3(.01,.25,.45),smoothstep(.08,.9,d));
    s*=.86+.3*n3.x;
    vec3 c=s*(uGunesR*max(uGunes.y,.12)*1.25+uGok*1.05);
    vec3 V=normalize(cameraPosition-w);float F=.03+.75*pow(1.-max(dot(V,N),0.),4.5);c=mix(c,mix(sisR(-V),uTepe,.35),F);
    vec3 R=reflect(-V,N);float g=max(dot(R,uGunes),0.);c+=uGunesR*(pow(g,260.)*1.6+pow(g,30.)*.16);
    c+=uGece*vec3(.55,.62,.78)*pow(max(dot(R,normalize(vec3(-.45,.42,.55))),0.),60.)*.35;
    float dal=sin((.5-A)*330.+uT*1.1+n1.z*9.);float kop=smoothstep(.055,.0,.5-A)*smoothstep(.15,.9,dal)*k.x*k.y+smoothstep(.012,.0,.5-A)*k.x*k.y;
    c=mix(c,(uGunesR*max(uGunes.y,.2)+uGok)*vec3(.98),kop*.55*n2.z*1.4);
    float ds=max(u.x-1.,max(-u.y,u.y-1.));gl_FragColor=vec4(mix(sis(c,w),sisR(-V),smoothstep(-.05,0.,ds)),1.);}`, { depthWrite: false }));
  deniz.renderOrder = -5; deniz.frustumCulled = false; sahne.add(deniz);

  // Arazi
  const TX = dusuk ? 176 : 352, TZ = dusuk ? 208 : 416, tp = new Float32Array(TX * TZ * 3), ti = [];
  for (let j = 0; j < TZ; j++) for (let i = 0; i < TX; i++) { const x = X0 + GX * i / (TX - 1), z = Z0 + GZ * j / (TZ - 1); tp.set([x, ornek(boy, x, z) * ABARTI + .012, z], (j * TX + i) * 3); }
  const karaVar = (i, j) => { const a = Math.floor(i * (W - 1) / (TX - 1)), b = Math.floor(j * (H - 1) / (TZ - 1)), s = Math.ceil(W / TX) + 1; for (let y = b; y <= Math.min(H - 1, b + s); y++) for (let x = a; x <= Math.min(W - 1, a + s); x++) if (kara[y * W + x]) return true; return false; };
  for (let j = 0; j < TZ - 1; j++) for (let i = 0; i < TX - 1; i++) if (karaVar(i, j)) { const k = j * TX + i; ti.push(k, k + TX, k + 1, k + 1, k + TX, k + TX + 1); }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.BufferAttribute(tp, 3)); tg.setIndex(ti);
  const arazi = new THREE.Mesh(tg, mal('varying vec3 w;void main(){w=position;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}', `
    varying vec3 w;uniform sampler2D tV,tY,tN,tG;uniform vec4 uOlc;
    void main(){vec2 u=(w.xz-uOlc.xy)/uOlc.zw;vec4 v=texture2D(tV,u);if(v.a<.503)discard;
    vec3 n=vec3(v.r*2.-1.,0.,v.g*2.-1.);n.y=sqrt(max(.05,1.-dot(n.xz,n.xz)));float h=(w.y-.012)/${ABARTI},eg=1.-n.y;
    vec4 n1=texture2D(tN,w.xz*.045),n2=texture2D(tN,w.xz*.31);float px=length(fwidth(w.xz));
    vec3 c=mix(vec3(.62,.66,.34),vec3(.31,.47,.20),smoothstep(20.,260.,h+n1.x*160.-80.));
    c=mix(c,vec3(.17,.33,.16),smoothstep(.02,.12,eg)*.7);
    c=mix(c,vec3(.74,.69,.56),smoothstep(560.,1080.,h+n1.y*420.-210.)*.85);
    c=mix(c,vec3(.66,.56,.42),smoothstep(.16,.34,eg)*.6);
    float ova=(1.-smoothstep(25.,75.,h))*(1.-smoothstep(.004,.02,eg));
    vec2 q=mat2(.82,.57,-.57,.82)*w.xz*vec2(2.1,3.4);vec4 tr=texture2D(tN,(floor(q)+.5)/256.*37.);
    vec3 tar=mix(vec3(.80,.71,.36),vec3(.38,.60,.20),smoothstep(.35,.65,tr.x));tar=mix(tar,vec3(.55,.43,.30),step(.66,tr.y)*.8);
    c=mix(c,tar,ova*.8);
    c*=.80+.40*n2.x;c=mix(c,vec3(.80,.76,.69),v.b*.62);
    c=mix(c,vec3(.86,.80,.62),(1.-smoothstep(.503,.522,v.a))*(1.-smoothstep(12.,45.,h)));
    float es=h/100.,ec=abs(fract(es-.5)-.5)/max(fwidth(es),1e-4);c*=1.-.17*(1.-smoothstep(.4,1.4,ec))*(1.-smoothstep(.05,.14,px));
    float bl=smoothstep(.50,.72,texture2D(tN,w.xz*.0115+vec2(uT*.0011,uT*.0004)).z);
    float g=mix(1.,texture2D(tG,u).r,.92)*(1.-bl*.42);
    vec3 r=isik(n,c,g);
    vec2 y=texture2D(tY,u).rg;float d1=(1.-y.x)*.35,d2=(1.-y.y)*.35,g1=max(.045,px*1.25),g2=max(.028,px*.7);
    float a1=(1.-smoothstep(g1*.6,g1*1.15,d1))*step(.01,y.x),a2=(1.-smoothstep(g2*.6,g2*1.2,d2))*step(.01,y.y)*.75;
    float k1=(1.-smoothstep(g1*1.3,g1*2.1,d1))*step(.01,y.x);
    vec3 yi=uGunesR*max(uGunes.y,.15)*g+uGok;
    r=mix(r,r*.62,k1*(1.-uGece));r=mix(r,vec3(.97,.93,.84)*yi,max(a1,a2)*(1.-uGece*.55));
    r+=uGece*vec3(1.,.62,.27)*(exp(-d1*20.)*.85*step(.01,y.x)+exp(-d2*34.)*.40*step(.01,y.y)+v.b*.85*(.25+1.1*n2.y));
    vec2 kn=min(u,1.-u);r=sis(r,w);r=mix(r,sisR(normalize(w-cameraPosition)),1.-smoothstep(0.,.075,min(kn.x,kn.y)));
    gl_FragColor=vec4(r,1.);}`, {}));
  arazi.frustumCulled = false; sahne.add(arazi);

  // Nesneler (evler, araçlar, gemiler) için ortak malzeme
  const nesneVS = `attribute vec4 renk;varying vec3 w,n;varying vec4 r;varying float tek;void main(){mat4 m=modelMatrix;
    #ifdef USE_INSTANCING
    m=m*instanceMatrix;tek=fract(instanceMatrix[3].x*7.31+instanceMatrix[3].z*3.17);
    #else
    tek=.5;
    #endif
    w=(m*vec4(position,1.)).xyz;n=normalize(mat3(m)*normal);r=renk;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}`;
  const nesne = mal(nesneVS, 'varying vec3 w,n;varying vec4 r;varying float tek;void main(){vec3 N=normalize(n);vec3 a=r.rgb*(.90+.16*tek);vec3 c=isik(N,a,1.);float l=r.a*uGece*(r.a>.9?1.:step(.35,fract(tek*13.7)));c=mix(c,vec3(1.,.74,.38)*(.75+.5*tek),l*.9);gl_FragColor=vec4(sis(c,w),1.);}', { side: THREE.DoubleSide });

  // Evler: yerleşim yoğunluğuna göre
  { const ist = dusuk ? 1100 : 3600, ev = model([[kutu(1, .8, 1), '#f3efe6', [0, .4, 0], [0, 0, 0], [1, 1, 1], .55], [new THREE.ConeGeometry(.80, .42, 4), '#b5593a', [0, 1, 0], [0, Math.PI / 4, 0], [1, 1, 1], .34]]);
    const aday = []; for (let i = 0; i < W * H; i++) if (kara[i] && uzk[i] > 1 && yog[i] > .12) aday.push(i);
    const M = new THREE.InstancedMesh(ev, nesne, ist), o = new THREE.Object3D(); let s = 0;
    for (let d = 0; d < ist * 30 && s < ist && aday.length; d++) { const k = aday[rg() * aday.length | 0]; if (yog[k] < rg() * .9) continue; const i = k % W, j = k / W | 0, x = X0 + GX * (i + rg() - .5) / (W - 1), z = Z0 + GZ * (j + rg() - .5) / (H - 1), b = .055 + rg() * .055 + yog[k] * .02; o.position.set(x, yer(x, z) - .008, z); o.rotation.y = Math.round(rg() * 3) * .5 + i * .01; o.scale.set(b * (.8 + rg() * .6), b * (.7 + rg() * (yog[k] > .7 ? 1.5 : .5)), b); o.updateMatrix(); M.setMatrixAt(s++, o.matrix); }
    M.count = s; M.frustumCulled = false; sahne.add(M); }

  // Güvercinada: kale ve köprü yolu
  { const [x, z] = dunyaya(37.8648, 27.2487), g = model([[sil(.30, .36, .12, 9), '#8d8a6a', [0, .05, 0]], [sil(.21, .22, .10, 8), '#d8c9a4', [0, .14, 0], [0, 0, 0], [1, 1, 1], .3], [sil(.065, .075, .26, 8), '#e2d3ad', [.02, .26, 0], [0, 0, 0], [1, 1, 1], .95], [kutu(.50, .03, .05), '#cfc3a4', [.42, .03, .10], [0, .25, 0]]]);
    const m = new THREE.Mesh(g, nesne); m.position.set(x, 0, z); m.scale.setScalar(1.25); sahne.add(m); }

  // Gemiler, yelkenliler, uçak, martılar
  const gemi = new THREE.Mesh(model([[kutu(.92, .10, .17), '#f7f7f4', [0, .06, 0], [0, 0, 0], [1, 1, 1], .4], [kutu(.92, .035, .172), '#17324d', [0, .02, 0]], [kutu(.70, .07, .14), '#ffffff', [-.02, .145, 0], [0, 0, 0], [1, 1, 1], .95], [kutu(.52, .05, .12), '#fdfdfb', [-.05, .20, 0], [0, 0, 0], [1, 1, 1], .95], [kutu(.10, .09, .07), '#0f7a3a', [-.20, .26, 0]], [new THREE.ConeGeometry(.085, .22, 4), '#f7f7f4', [.55, .06, 0], [0, 0, -Math.PI / 2]]]), nesne);
  { const [x, z] = dunyaya(37.8668, 27.2540); gemi.position.set(x, 0, z); gemi.rotation.y = .5; gemi.scale.setScalar(1.1); sahne.add(gemi); }
  const feribot = new THREE.Mesh(gemi.geometry, nesne); feribot.scale.set(.62, .75, .7); sahne.add(feribot);
  const yelken = [...Array(6)].map((_, i) => { const m = new THREE.Mesh(yelkenG(), nesne); m.scale.setScalar(.75 + (i % 3) * .15); sahne.add(m); return m; });
  function yelkenG() { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, .34); s.quadraticCurveTo(.13, .14, .17, 0); const f = new THREE.Shape(); f.moveTo(-.02, .02); f.lineTo(-.02, .29); f.quadraticCurveTo(-.09, .12, -.12, .02); return model([[new THREE.ShapeGeometry(s), '#ffffff', [0, .06, 0]], [new THREE.ShapeGeometry(f), '#ffe9d2', [0, .06, 0]], [kutu(.30, .035, .06), '#7a4a2c', [.01, .02, 0]]]); }
  const ucak = new THREE.Mesh(model([[sil(.045, .045, .62, 10), '#ffffff', [0, 0, 0], [0, 0, Math.PI / 2]], [new THREE.ConeGeometry(.045, .12, 10), '#ffffff', [.37, 0, 0], [0, 0, -Math.PI / 2]], [kutu(.13, .012, .74), '#e8eef0', [.02, -.01, 0]], [kutu(.08, .012, .26), '#e8eef0', [-.28, .02, 0]], [kutu(.11, .15, .014), '#00a51f', [-.28, .08, 0]]]), nesne); ucak.scale.setScalar(1.5); sahne.add(ucak);
  const MARTI = dusuk ? 8 : 18, mk = new THREE.BufferGeometry(); mk.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, .03, -.13, 0, 0, 0, 0, -.03, 0, 0, .03, 0, 0, -.03, .13, 0, 0], 3)); mk.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); mk.setAttribute('renk', new THREE.Float32BufferAttribute(Array(6).fill([1, 1, 1, 0]).flat(), 4));
  const marti = new THREE.InstancedMesh(mk, mal(nesneVS.replace('void main(){', 'uniform float uT;void main(){').replace('vec4(position,1.)).xyz;n', 'vec4(position.x,position.y+abs(position.x)*sin(uT*7.+tek*40.)*.55,position.z,1.)).xyz;n'), 'varying vec3 w,n;varying vec4 r;varying float tek;void main(){gl_FragColor=vec4(sis(isik(vec3(0.,1.,0.),vec3(1.),1.),w),1.);}', { side: THREE.DoubleSide }), MARTI);
  marti.frustumCulled = false; sahne.add(marti);

  // Bulutlar: haritanın ortasını kapatmasın diye çevrede
  const bt = document.createElement('canvas'); bt.width = 256; bt.height = 128;
  { const c = bt.getContext('2d'), r = rasgele(3); for (let i = 0; i < 46; i++) { const x = 128 + (r() - .5) * 170 * (1 - i / 90), y = 82 - r() * 44 * (1 - Math.abs(x - 128) / 118), b = 13 + r() * 21, g = c.createRadialGradient(x, y, 0, x, y, b); g.addColorStop(0, 'rgba(255,255,255,.34)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 256, 128); } }
  const bd = new THREE.CanvasTexture(bt); bd.colorSpace = THREE.NoColorSpace;
  const bulutlar = [[-22, -34, 9], [-31, -8, 11], [18, -42, 10], [30, -20, 9], [27, 16, 8], [-14, 24, 10], [-30, 22, 9], [4, -50, 9], [8, 27, 7]].map(([x, z, b], i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: bd, transparent: true, depthWrite: false, opacity: .85, fog: false })); m.position.set(x, 4.2 + (i % 3) * .8, z); m.scale.set(b, b * .5, 1); m.userData.x = x; sahne.add(m); return m; });

  /* ---------- yol çizgesi: en kısa yol ve akan trafik ---------- */
  const dugum = [], komsu = [];
  for (const e of kenarlar) {
    e.w = e.p.map(([a, b]) => [X0 + a / (W - 1) * GX, Z0 + b / (H - 1) * GZ]); e.u = [0]; for (let i = 1; i < e.w.length; i++) e.u.push(e.u[i - 1] + Math.hypot(e.w[i][0] - e.w[i - 1][0], e.w[i][1] - e.w[i - 1][1]));
    e.boy = e.u[e.u.length - 1]; dugum[e.a] = e.w[0]; dugum[e.b] = e.w[e.w.length - 1]; (komsu[e.a] ??= []).push([e.b, e, 0]); (komsu[e.b] ??= []).push([e.a, e, 1]);
  }
  const enYakin = (x, z) => { let k = -1, m = 6; dugum.forEach((d, i) => { if (!komsu[i] || !d) return; const u = Math.hypot(d[0] - x, d[1] - z); if (u < m) { m = u; k = i; } }); return k; };
  const rotaBellek = new Map();
  function rota(a, b) {
    const ad = [...a, ...b].map((v) => v.toFixed(2)).join(); if (rotaBellek.has(ad)) return rotaBellek.get(ad);
    const s = enYakin(...a), t = enYakin(...b); let p = null, km = 0;
    if (s >= 0 && t >= 0 && s !== t) {
      const u = new Float64Array(dugum.length).fill(Infinity), g = [], y = [[0, s]], ekle = (e) => { let i = y.push(e) - 1; while (i) { const q = (i - 1) >> 1; if (y[q][0] <= y[i][0]) break; [y[q], y[i]] = [y[i], y[q]]; i = q; } }, al = () => { const e = y[0], n = y.pop(); if (y.length) { y[0] = n; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= y.length) break; if (c + 1 < y.length && y[c + 1][0] < y[c][0]) c++; if (y[i][0] <= y[c][0]) break; [y[i], y[c]] = [y[c], y[i]]; i = c; } } return e; };
      u[s] = 0; while (y.length) { const [m, k] = al(); if (k === t) break; if (m > u[k]) continue; for (const [n, e, ters] of komsu[k]) { const q = m + e.boy * [.72, .8, 1, 1.2][e.s]; if (q < u[n]) { u[n] = q; g[n] = [k, e, ters]; ekle([q, n]); } } }
      if (u[t] < Infinity) { const par = []; for (let k = t; k !== s;) { const [o, e, ters] = g[k]; par.unshift(ters ? [...e.w].reverse() : e.w); km += e.boy; k = o; } p = [a, ...par.flatMap((q, i) => (i ? q.slice(1) : q)), b]; }
    }
    if (!p) p = [a, b];
    const son = { p, km: km || Math.hypot(a[0] - b[0], a[1] - b[1]), yolda: km > 0 }; rotaBellek.set(ad, son); return son;
  }
  const anaYol = kenarlar.filter((e) => e.s < 3 && e.boy > .4 && e.w.every(([x, z]) => x > X0 + 4 && x < X1 - 4 && z > Z0 + 4 && z < Z1 - 3)), TR = dusuk ? 130 : 420, tpz = new Float32Array(TR * 3), trk = new Float32Array(TR * 3), arac = [];
  const agir = []; { let t = 0; for (const e of anaYol) agir.push(t += e.boy); }
  const yeniYol = (a) => { const h = Math.random() * agir[agir.length - 1]; a.e = anaYol[agir.findIndex((q) => q >= h)] || anaYol[0]; a.ters = Math.random() < .5; a.m = Math.random() * a.e.boy; };
  for (let i = 0; i < TR; i++) { const a = { hiz: .10 + Math.random() * .12 }; yeniYol(a); arac.push(a); trk.set(a.ters ? [1, .30, .16] : [1, .93, .74], i * 3); }
  const tgeo = new THREE.BufferGeometry(); tgeo.setAttribute('position', new THREE.BufferAttribute(tpz, 3)); tgeo.setAttribute('renk', new THREE.BufferAttribute(trk, 3));
  const uPik = { value: 1 }, trafik = new THREE.Points(tgeo, mal('attribute vec3 renk;varying vec3 r,w;uniform float uPik;void main(){r=renk;w=position;vec4 p=viewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(95./-p.z,2.4,9.)*uPik;}', 'varying vec3 r,w;void main(){float d=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,.0,d);vec3 c=mix(vec3(.13,.16,.18),r,uGece);float o=mix(smoothstep(1.,.7,d)*.8,a*a*1.5,uGece);gl_FragColor=vec4(c,o*exp(-pow(length(w-cameraPosition)*uSis,3.)));}', { transparent: true, depthWrite: false }, { uPik }));
  trafik.frustumCulled = false; sahne.add(trafik);
  function nokta(e, m, out, i) { let k = 1; while (k < e.u.length - 1 && e.u[k] < m) k++; const t = (m - e.u[k - 1]) / (e.u[k] - e.u[k - 1] || 1), x = kar(e.w[k - 1][0], e.w[k][0], t), z = kar(e.w[k - 1][1], e.w[k][1], t); out[i] = x; out[i + 1] = yer(x, z) + .035; out[i + 2] = z; }

  /* ---------- işaretler ---------- */
  const YAZI = 'Overpass, "Barlow Semi Condensed", Arial, sans-serif', dokular = new Map();
  function levha(ad, w, h, ciz) { if (dokular.has(ad)) return dokular.get(ad); const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.textAlign = 'center'; x.textBaseline = 'middle'; ciz(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; dokular.set(ad, t); if (dokular.size > 120) { const [k, v] = dokular.entries().next().value; v.dispose(); dokular.delete(k); } return t; }
  const yuvar = (x, a, b, w, h, r) => { x.beginPath(); x.roundRect(a, b, w, h, r); };
  const sigdir = (x, s, en, boyut, kalin = 800) => { do x.font = kalin + ' ' + boyut + 'px ' + YAZI; while (x.measureText(s).width > en && (boyut -= 2) > 16); };
  const RENK = { ok: '#007a2f', uyari: '#c98500', alarm: '#d9530a', acil: '#cf1b2b' };
  const talepLevha = (dk, sv, yerAd) => levha('t' + dk + sv + yerAd, 420, 400, (x) => {
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 16; x.shadowOffsetY = 5; x.fillStyle = '#fff'; x.beginPath(); x.arc(210, 138, 124, 0, 7); x.fill(); x.shadowColor = 'transparent';
    x.strokeStyle = RENK[sv]; x.lineWidth = 30; x.beginPath(); x.arc(210, 138, 104, 0, 7); x.stroke(); x.fillStyle = '#16181a'; sigdir(x, String(dk), 160, 122, 900); x.fillText(dk, 210, 134); x.font = '700 32px ' + YAZI; x.fillText('dk', 210, 198);
    x.fillStyle = '#fff'; yuvar(x, 20, 282, 380, 92, 18); x.fill(); x.fillStyle = sv === 'acil' ? '#cf1b2b' : '#007a2f'; yuvar(x, 27, 289, 366, 78, 13); x.fill(); x.fillStyle = '#fff'; sigdir(x, yerAd, 336, 52); x.fillText(yerAd, 210, 332);
  });
  const soforLevha = (ad, renk, soluk) => levha('s' + ad + renk + soluk, 420, 104, (x) => {
    x.globalAlpha = soluk ? .72 : 1; x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 10; x.fillStyle = '#fff'; yuvar(x, 8, 8, 404, 88, 14); x.fill(); x.shadowColor = 'transparent'; x.fillStyle = renk; yuvar(x, 8, 8, 62, 88, [14, 0, 0, 14]); x.fill(); x.strokeStyle = '#16181a'; x.lineWidth = 5; yuvar(x, 8, 8, 404, 88, 14); x.stroke();
    x.fillStyle = '#fff'; x.font = '800 25px ' + YAZI; x.fillText('ŞB', 40, 72); x.fillStyle = '#16181a'; sigdir(x, ad, 312, 54); x.fillText(ad, 240, 56);
  });
  const sosLevha = () => levha('sos', 420, 400, (x) => { const sek = (r) => { x.beginPath(); for (let i = 0; i < 8; i++) x.lineTo(210 + r * Math.cos(Math.PI / 8 + i * Math.PI / 4), 200 + r * Math.sin(Math.PI / 8 + i * Math.PI / 4)); x.closePath(); }; x.shadowColor = 'rgba(0,0,0,.4)'; x.shadowBlur = 18; x.fillStyle = '#fff'; sek(196); x.fill(); x.shadowColor = 'transparent'; x.fillStyle = '#cf1b2b'; sek(178); x.fill(); x.fillStyle = '#fff'; x.font = '900 140px ' + YAZI; x.fillText('SOS', 210, 210); });
  const koyLevha = (ad, n) => levha('k' + ad + n, 440, 220, (x) => { x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 14; x.fillStyle = '#fff'; yuvar(x, 12, 12, 416, 196, 20); x.fill(); x.shadowColor = 'transparent'; x.strokeStyle = '#16181a'; x.lineWidth = 7; yuvar(x, 23, 23, 394, 174, 13); x.stroke(); x.fillStyle = '#16181a'; sigdir(x, ad, 360, 66); x.fillText(ad, 220, 82); x.font = '700 48px ' + YAZI; x.fillText(n + ' talep', 220, 152); });

  const direkG = sil(.028, .028, 1, 8), direkM = mal('varying vec3 w,n;void main(){w=(modelMatrix*vec4(position,1.)).xyz;n=normal;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}', 'varying vec3 w,n;void main(){gl_FragColor=vec4(sis(isik(normalize(n),vec3(.62,.65,.67),1.),w),1.);}');
  const isinG = sil(.10, .17, 1, 20).translate(0, .5, 0), halkaG = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const isinM = (r) => mal('varying float y;void main(){y=uv.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', 'varying float y;uniform vec3 uR;void main(){gl_FragColor=vec4(uR,pow(1.-y,2.4)*(.30+.30*uGece+.08*sin(uT*3.)));}', { transparent: true, depthWrite: false, side: THREE.DoubleSide }, { uR: { value: V(r) } });
  const halkaM = (r, tip) => mal('varying vec2 q;void main(){q=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', 'varying vec2 q;uniform vec3 uR;uniform float uTip;void main(){float d=length(q);float a=0.;if(uTip>.5){a=smoothstep(.10,.0,abs(d-.78))+.18*step(d,.78);}else{for(int i=0;i<3;i++){float f=fract(uT*.28+float(i)/3.);a+=smoothstep(.09,.0,abs(d-f*.95))*(1.-f);}a+=smoothstep(.22,.12,d);}gl_FragColor=vec4(uR,a*.85);}', { transparent: true, depthWrite: false, depthTest: false }, { uR: { value: V(r) }, uTip: { value: tip } });
  const arabaG = model([[kutu(1, .20, .46), '#fbfbf8', [0, .20, 0]], [kutu(.52, .18, .40), '#1b2b33', [-.05, .38, 0]], [kutu(.46, .025, .39), '#00b621', [-.05, .48, 0]], [kutu(.05, .08, .40), '#fff2c4', [.49, .22, 0], [0, 0, 0], [1, 1, 1], 1], [kutu(.04, .07, .40), '#d2202c', [-.5, .24, 0], [0, 0, 0], [1, 1, 1], 0], ...[[.3, .22], [.3, -.22], [-.3, .22], [-.3, -.22]].map(([a, b]) => [sil(.11, .11, .07, 12), '#15181a', [a, .11, b], [Math.PI / 2, 0, 0]])]);
  const tasG = model([[sil(.5, .56, 1, 6), '#fbf9f1', [0, .5, 0]], [sil(.52, .52, .09, 6), '#00a51f', [0, 1, 0]]]);

  const isaretler = new Map(), kume = new THREE.Group(); sahne.add(kume);
  const spr = (t, en, boyu, merkez = 0) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, fog: false })); s.center.set(.5, merkez); s.userData.o = [en, boyu]; s.renderOrder = 20; return s; };
  function isaret(ad, tur, id, x, z, kurucu, guncelle) {
    let m = isaretler.get(ad);
    if (!m) { m = { ad, tur, id, g: new THREE.Group(), x, z, hx: x, hz: z, dog: zaman(), don: 0 }; kurucu(m); kume.add(m.g); isaretler.set(ad, m); }
    m.hx = x; m.hz = z; m.gor = tik; guncelle(m); return m;
  }
  const saatBas = performance.now(); const zaman = () => (performance.now() - saatBas) / 1000;
  let tik = 0;
  const rotalar = new Map();
  const rotaVS = 'attribute vec2 yan;attribute float uz;attribute float tr;varying float u,t;varying vec3 w;uniform float uW;void main(){u=uz;t=tr;w=position+vec3(yan.x,0.,yan.y)*tr*uW;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}';
  function rotaKur(r, renk) {
    const n = []; let kalan = 0; for (let i = 0; i < r.p.length - 1; i++) { const [a, b] = [r.p[i], r.p[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let m = kalan; m < L; m += .12) n.push([kar(a[0], b[0], m / L), kar(a[1], b[1], m / L)]); kalan = Math.max(0, .12 - (L - Math.floor(Math.max(0, L - kalan) / .12) * .12 - kalan)); } n.push(r.p[r.p.length - 1]);
    const y = n.map(([x, z]) => yer(x, z)), P = [], Y = [], Q = [], T = [], I = []; let u = 0;
    for (let i = 0; i < n.length; i++) { const a = n[Math.max(0, i - 2)], b = n[Math.min(n.length - 1, i + 2)], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1, q = n.length - 1; if (i) u += Math.hypot(n[i][0] - n[i - 1][0], n[i][1] - n[i - 1][1]); let yy = 0, s = 0; for (let k = -4; k <= 4; k++) if (y[i + k] !== undefined) { yy = Math.max(yy, y[i + k]); s++; } if (!r.yolda) yy = Math.max(yy, Math.sin(i / q * Math.PI) * Math.min(5, r.km * .16)); for (const t of [-1, 1]) { P.push(n[i][0], yy + .07, n[i][1]); Y.push(-dz / L, dx / L); Q.push(u); T.push(t); } if (i < q) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('yan', new THREE.Float32BufferAttribute(Y, 2)); g.setAttribute('uz', new THREE.Float32BufferAttribute(Q, 1)); g.setAttribute('tr', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I);
    const uni = { uR: { value: V(renk) }, uAc: { value: 0 }, uW: uKalin };
    const m = new THREE.Mesh(g, mal(rotaVS, 'varying float u,t;varying vec3 w;uniform vec3 uR;uniform float uAc,uW;void main(){if(u>uAc)discard;float k=fract(u/(uW*13.)-uT*.42+abs(t)*.17);float o=smoothstep(.0,.03,k)*(1.-smoothstep(.17,.20,k))*step(abs(t),.66);vec3 c=mix(uR,vec3(1.),o);c=mix(vec3(1.),c,step(abs(t),.84));c*=mix(1.,.92,uGece);gl_FragColor=vec4(sis(c,w),1.);}', { side: THREE.DoubleSide }, uni));
    m.frustumCulled = false; m.renderOrder = 5; return { m, uni, L: u, dog: zaman() };
  }
  const uKalin = { value: .09 };

  let durum = {}, bolum = 'operasyon', secili = null;
  function guncelle(v) {
    durum = v; tik++; const gerek = new Set();
    const rapor = bolum === 'rapor';
    const rotaCiz = (ad, a, b, renk) => { const r = rota(a, b), k = ad + renk + a.map((q) => q.toFixed(2)); gerek.add(k); if (!rotalar.has(k)) { const o = rotaKur(r, renk); rotalar.set(k, o); sahne.add(o.m); } };
    if (!rapor) {
      (v.talepler || []).forEach((t) => {
        isaret('t' + t.id, 'talep', t.id, t.yer[0], t.yer[1], (m) => { m.dir = new THREE.Mesh(direkG, direkM); m.isin = new THREE.Mesh(isinG, isinM(RENK[t.sv])); m.halka = new THREE.Mesh(halkaG, halkaM(RENK[t.sv], 0)); m.lev = spr(talepLevha(t.dk, t.sv, t.ad), 2.1, 2.0, 0); m.g.add(m.dir, m.isin, m.halka, m.lev); m.yk = 1.5; m.on = 3; },
          (m) => { m.lev.material.map = talepLevha(t.dk, t.sv, t.ad); m.isin.material.uniforms.uR.value = m.halka.material.uniforms.uR.value = V(RENK[t.sv]); });
        if (t.hedef && (secili ? secili === 't' + t.id : t.ilk)) rotaCiz('t' + t.id, t.yer, t.hedef, t.sv === 'acil' ? '#cf1b2b' : '#00902a');
      });
      (v.sos || []).forEach((s) => isaret('o' + s.id, 'sos', s.id, s.yer[0], s.yer[1], (m) => { m.dir = new THREE.Mesh(direkG, direkM); m.isin = new THREE.Mesh(isinG, isinM('#ff2338')); m.halka = new THREE.Mesh(halkaG, halkaM('#ff2338', 0)); m.lev = spr(sosLevha(), 2.0, 1.9, 0); m.g.add(m.dir, m.isin, m.halka, m.lev); m.yk = 2.0; m.on = 4; }, () => {}));
      (v.isler || []).forEach((j) => { if (j.yer && j.hedef) rotaCiz('j' + j.id, j.yer, j.hedef, '#0a56a8'); });
      (v.soforler || []).forEach((s) => { const renk = s.eski || !s.acik ? '#6d757c' : s.durum === 'Müsait' ? '#0a56a8' : '#c98500';
        isaret('s' + s.id, 'sofor', s.id, s.yer[0], s.yer[1], (m) => { m.arac = new THREE.Mesh(arabaG, nesne); m.halka = new THREE.Mesh(halkaG, halkaM(renk, 1)); m.lev = spr(soforLevha(s.ad, renk, s.eski), 1.75, .433, 0); m.g.add(m.arac, m.halka, m.lev); m.yk = .75; m.on = s.durum === 'Müsait' ? 2 : 1; m.don = (s.id * 1.7) % 6; },
          (m) => { m.lev.material.map = soforLevha(s.ad, renk, s.eski); m.halka.material.uniforms.uR.value = V(renk); m.on = (s.durum === 'Müsait' ? 2 : 1) - (s.eski ? .5 : 0); }); });
    } else (v.ilceler || []).forEach((k) => isaret('k' + k.ad, 'ilce', k.ad, k.yer[0], k.yer[1], (m) => { m.tas = new THREE.Mesh(tasG, nesne); m.lev = spr(koyLevha(k.ad, k.n), 2.5, 1.25, 0); m.g.add(m.tas, m.lev); m.on = k.n; }, (m) => { m.lev.material.map = koyLevha(k.ad, k.n); m.yk = .8 + 5.2 * k.n / v.enCok; }));
    for (const [k, m] of isaretler) if (m.gor !== tik) { kume.remove(m.g); m.g.traverse((o) => { if (o.material && o.material !== nesne && o.material !== direkM) o.material.dispose(); }); isaretler.delete(k); }
    for (const [k, o] of rotalar) if (!gerek.has(k)) { sahne.remove(o.m); o.m.geometry.dispose(); o.m.material.dispose(); rotalar.delete(k); }
    uyan();
  }

  /* ---------- kamera ---------- */
  const K = { x: 1, z: 1, u: 60, a: -.62, e: .9 }, HD = { ...K, u: 30, e: .5 }; let serbest = 0, bos = { sol: 0, sag: 0, ust: 0, alt: 0 }, gen = 1, yuks = 1, hiz = 1;
  const BAK = { operasyon: { x: 1, z: 1.5, u: 26, a: -.80, e: .50 }, destek: { x: 0, z: -.4, u: 11, a: -1.15, e: .36 }, soforler: { x: 3, z: 0, u: 30, a: -.35, e: .86 }, rapor: { x: 4, z: 1, u: 40, a: -.62, e: .62 }, sosyal: { x: -6, z: 4, u: 34, a: -2.35, e: .30 }, diger: { x: 4, z: -2, u: 52, a: -.5, e: .95 } };
  const darlik = () => .85 * yuks / Math.max(120, Math.min(gen - bos.sol - bos.sag, yuks - bos.ust - bos.alt));   // boş alan küçükse kamera uzaklaşır
  function sigdirKamera(p, b) {   // noktaları boş alana sığdır
    if (!p.length) return b; const x0 = Math.min(...p.map((q) => q[0])), x1 = Math.max(...p.map((q) => q[0])), z0 = Math.min(...p.map((q) => q[1])), z1 = Math.max(...p.map((q) => q[1]));
    const f = darlik(), r = Math.hypot(x1 - x0, z1 - z0) / 2 + 3.2;
    return { ...b, x: (x0 + x1) / 2, z: (z0 + z1) / 2, u: kis(r / Math.tan(18 * Math.PI / 180) * f, 12, 72) };
  }
  function yonel(ad, zorla) {
    if (ad) { bolum = ad; secili = null; serbest = 0; }
    if (serbest && !zorla) return;
    let h = BAK[bolum] || BAK.diger; const v = durum;
    if (bolum === 'operasyon') { const t = (v.talepler || []).find((q) => q.ilk), s = (v.sos || [])[0], p = []; if (t) { p.push(t.yer); if (t.hedef) p.push(...rota(t.yer, t.hedef).p); } if (s) p.push(s.yer); h = sigdirKamera(p, h); const us = 32 * Math.min(1.5, Math.max(1, darlik())); if (h.u > us && (t || s)) { const o = us / h.u, m = (s || t).yer; h.x = kar(m[0], h.x, o * .35); h.z = kar(m[1], h.z, o * .35); h.u = us; } }
    if (bolum === 'soforler') { const p = (v.soforler || []).map((s) => s.yer); if (p.length) h = sigdirKamera(p, h); }
    if (bolum === 'rapor') { const p = (v.ilceler || []).map((s) => s.yer); if (p.length) { h = sigdirKamera(p, h); h.u = Math.max(28, h.u * 1.15); } }
    Object.assign(HD, h); uyan();
  }
  function odakla(tur, id) {
    const m = isaretler.get({ talep: 't', sos: 'o', sofor: 's', ilce: 'k' }[tur] + id); if (!m) return false;
    secili = m.ad; const t = tur === 'talep' && (durum.talepler || []).find((q) => String(q.id) === String(id));
    guncelle(durum); Object.assign(HD, t && t.hedef ? sigdirKamera(rota(t.yer, t.hedef).p, HD) : { x: m.hx, z: m.hz, u: 13, e: .45 }); serbest = 1; clearTimeout(odakla.z); odakla.z = setTimeout(() => { serbest = 0; }, 40000); uyan(); return true;
  }
  // Dokunma: sürükle = dön, tekerlek/iki parmak = yaklaş
  const prm = new Map(); let bas = null, kistir = 0, aktif = -9;
  const dokundu = () => { serbest = 1; aktif = zaman(); clearTimeout(odakla.z); odakla.z = setTimeout(() => { serbest = 0; yonel(); }, 45000); uyan(); };
  const olay = {
    pointerdown(e) { tuval.setPointerCapture(e.pointerId); prm.set(e.pointerId, [e.clientX, e.clientY]); if (prm.size === 1) bas = [e.clientX, e.clientY]; kistir = 0; },
    pointermove(e) { const o = prm.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse') tuval.style.cursor = bul(e) ? 'pointer' : 'grab'; return; } const dx = e.clientX - o[0], dy = e.clientY - o[1]; prm.set(e.pointerId, [e.clientX, e.clientY]);
      if (prm.size === 2) { const [a, b] = [...prm.values()], m = Math.hypot(a[0] - b[0], a[1] - b[1]); if (kistir) HD.u = kis(HD.u * kistir / m, 6, 70); kistir = m; bas = null; dokundu(); return; }
      if (bas && Math.hypot(e.clientX - bas[0], e.clientY - bas[1]) < 6) return; if (bas) bas = null;
      if (e.shiftKey || e.buttons === 2) { const s = HD.u * .0012, c = Math.cos(HD.a), q = Math.sin(HD.a); HD.x = kis(HD.x - (dx * c + dy * q) * s, -24, 26); HD.z = kis(HD.z + (dx * q - dy * c) * s, -42, 18); } else { HD.a -= dx * .0052; HD.e = kis(HD.e + dy * .004, .16, 1.35); } dokundu(); },
    pointerup(e) { prm.delete(e.pointerId); if (bas) { const m = bul(e); if (m) sec(m.tur, m.id); } bas = null; kistir = 0; },
    pointercancel(e) { prm.delete(e.pointerId); bas = null; },
    wheel(e) { e.preventDefault(); HD.u = kis(HD.u * Math.exp(e.deltaY * .0011), 6, 70); dokundu(); },
    contextmenu(e) { e.preventDefault(); }
  };
  for (const k in olay) tuval.addEventListener(k, olay[k], { passive: false });
  const vv = new THREE.Vector3();
  function bul(e) { const r = tuval.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; let en = null, m = 1; for (const i of isaretler.values()) { if (!i.kutu || !i.lev.visible && !i.arac) continue; const [a, b, w, h] = i.kutu, d = Math.max(Math.abs(x - a) / Math.max(24, w / 2), Math.abs(y - b) / Math.max(24, h / 2)); if (d < m || (d <= 1 && en && i.on > en.on)) { m = Math.min(1, d); en = i; } } return en; }

  /* ---------- zaman ---------- */
  let kayma = 0, oynat = 0, sonGolge = 0, sonYon = [9, 9, 9], gYuk = 0; const zs = /[?&]saat=([\d.]+)/.exec(location.search);
  function isikKur() {
    let ms = Date.now() + kayma; if (zs) { const d = new Date(); ms = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0) + (+zs[1] - 3) * 36e5 + kayma; }
    const g = gunes(ms); gYuk = g.yuk; let i = 0; while (i < PALET.length - 2 && g.yuk > PALET[i + 1].a) i++; const a = PALET[i], b = PALET[i + 1], t = kis((g.yuk - a.a) / (b.a - a.a), 0, 1);
    [U.uTepe, U.uSisR, U.uSisG, U.uGunesR, U.uGok, U.uZemin].forEach((u, k) => u.value.lerpVectors(a.k[k], b.k[k], t));
    U.uGece.value = 1 - yum(-7, 2, g.yuk); const y = g.yuk > -4 ? [g.yon[0], Math.max(.06, g.yon[1]), g.yon[2]] : [-.52, .55, .65], L = Math.hypot(...y); y.forEach((_, k) => { y[k] /= L; }); U.uGunes.value.set(...y);
    if (Math.hypot(y[0] - sonYon[0], y[1] - sonYon[1], y[2] - sonYon[2]) > .012 && performance.now() - sonGolge > 90) { sonGolge = performance.now(); sonYon = y; golgeHesapla(y); }
    const br = U.uGok.value.clone().multiplyScalar(.9).add(U.uGunesR.value.clone().multiplyScalar(.55)); bulutlar.forEach((m) => m.material.color.setRGB(Math.min(1, br.x), Math.min(1, br.y), Math.min(1, br.z)));
    return ms;
  }

  /* ---------- döngü ---------- */
  let yuksel = 0, calis = false, istek = 0, son = 0, oran = 1, olcum = [], dogum = zaman(), saniye = 0, dinle = () => {};
  const uyan = () => { hiz = 1; if (azHareket && calis && !istek) istek = requestAnimationFrame(don); };
  const FERI = [dunyaya(37.868, 27.245), dunyaya(37.78, 27.0)], INIS = [dunyaya(38.02, 27.02), dunyaya(38.17, 27.10), dunyaya(38.292, 27.157)], AY = [[-5, -5], [-9, 3], [-3.5, 6.5], [-12, -9], [-7, 9], [-3, -9]], ob = new THREE.Object3D(), mrk = dunyaya(37.8665, 27.246);
  function ciz(dt, t) {
    U.uT.value = t; const ms = isikKur(); if (t - saniye > .1) { saniye = t; dinle({ ms, yuk: gYuk, oynuyor: !!oynat }); }
    const kt = azHareket ? 1 : 1 - Math.exp(-dt * (aktif > t - .6 ? 9 : t < yuksel ? .12 : t < yuksel + 4 ? 1.15 : 1.9)); let fark = Math.abs(HD.u - K.u) + Math.abs(HD.x - K.x) + Math.abs(HD.z - K.z) + Math.abs(HD.a - K.a) * 9 + Math.abs(HD.e - K.e) * 9; hiz = fark;
    for (const k of ['x', 'z', 'u', 'a', 'e']) K[k] = kar(K[k], HD[k], kt);
    const a = K.a + (azHareket || serbest ? 0 : Math.sin(t * .045) * .16), ce = Math.cos(K.e), hy = kis(yer(K.x, K.z), 0, 1.4);
    kam.position.set(K.x + Math.sin(a) * ce * K.u, hy + Math.sin(K.e) * K.u, K.z + Math.cos(a) * ce * K.u);
    { const zy = yer(kis(kam.position.x, X0, X1), kis(kam.position.z, Z0, Z1)) + .8; if (kam.position.y < zy) kam.position.y = zy; }
    kam.lookAt(K.x, hy, K.z); gok.position.copy(kam.position);
    U.uSis.value = 1 / (K.u * 1.55 + 19); const ol = Math.min(kis(K.u / 21, .42, 1.75), (gen < 900 ? 82 : 128) * .65 * K.u / yuks / 2.1);   // levhalar ekranda belli bir boyu geçmez uKalin.value = .075 * kis(K.u / 22, .5, 2);
    for (let i = 0; i < TR; i++) { const q = arac[i]; if (!azHareket) q.m += dt * q.hiz * (q.ters ? -1 : 1); if (q.m > q.e.boy || q.m < 0) yeniYol(q); nokta(q.e, q.m, tpz, i * 3); } tgeo.attributes.position.needsUpdate = true;
    const f = (Math.sin(t * .012) + 1) / 2; feribot.position.set(kar(FERI[0][0], FERI[1][0], f), .01 * Math.sin(t), kar(FERI[0][1], FERI[1][1], f)); feribot.rotation.y = Math.atan2(-(FERI[1][1] - FERI[0][1]), FERI[1][0] - FERI[0][0]) + (Math.cos(t * .012) < 0 ? Math.PI : 0);
    yelken.forEach((m, i) => { const r = .6 + i * .15, w = t * .025 + i * 2; m.position.set(AY[i][0] + Math.cos(w) * r * 2, .008 * Math.sin(t * 1.3 + i), AY[i][1] + Math.sin(w) * r); m.rotation.set(.06 * Math.sin(t + i), -w - Math.PI / 2, .05 * Math.sin(t * .8 + i)); });
    { const u = (t % 48) / 30; ucak.visible = u < 1; if (u < 1) { const k = u * 2, i = k < 1 ? 0 : 1, v = k - i, b = (n) => { const p0 = INIS[0][n], p1 = INIS[1][n], p2 = INIS[2][n]; return [(1 - u) ** 2 * p0 + 2 * u * (1 - u) * p1 + u * u * p2, 2 * (1 - u) * (p1 - p0) + 2 * u * (p2 - p1)]; }, [x, dx] = b(0), [z, dz] = b(1); ucak.position.set(x, .35 + 4.2 * (1 - u) ** 1.5, z); ucak.rotation.set(0, Math.atan2(-dz, dx), -.05); } }
    for (let i = 0; i < MARTI; i++) { const w = t * (.22 + (i % 5) * .03) + i * 1.9, r = .7 + (i % 7) * .28; ob.position.set(mrk[0] + Math.cos(w) * r, .55 + (i % 4) * .16 + Math.sin(t * .5 + i) * .08, mrk[1] + Math.sin(w) * r * .8); ob.rotation.set(0, -w, .25); ob.updateMatrix(); marti.setMatrixAt(i, ob.matrix); } marti.instanceMatrix.needsUpdate = true;
    bulutlar.forEach((m, i) => { m.position.x = m.userData.x + Math.sin(t * .01 + i) * 2.5; });
    for (const o of rotalar.values()) o.uni.uAc.value = azHareket ? 1e3 : yum(0, 1, (t - o.dog - .3) / 2.4) * (o.L + .1);
    // işaretlerin yeri, boyu ve çakışma
    const L = [...isaretler.values()].sort((p, q) => q.on + (secili === q.ad ? 9 : 0) - p.on - (secili === p.ad ? 9 : 0)), dolu = [];
    for (const m of L) {
      const g = azHareket ? 1 : kis((t - m.dog) / .9, 0, 1), y = g >= 1 ? 1 : 1 - Math.cos(g * Math.PI * 2.5) * Math.exp(-g * 5), dx = m.hx - m.x, dz = m.hz - m.z;
      if (Math.hypot(dx, dz) > .01) { m.x += dx * Math.min(1, dt * .6); m.z += dz * Math.min(1, dt * .6); m.don = Math.atan2(-dz, dx); }
      const zy = yer(m.x, m.z), yk = m.yk * (m.tas ? 1 : ol); m.g.position.set(m.x, zy, m.z);
      if (m.dir) { m.dir.scale.set(ol, yk, ol); m.dir.position.y = yk / 2; } if (m.isin) { m.isin.scale.set(ol, 7 * ol * y, ol); } if (m.halka) { m.halka.position.y = .05; m.halka.scale.setScalar((m.arac ? 1.9 : 3.0) * ol); }
      if (m.arac) { m.arac.scale.setScalar(1.2 * ol * Math.max(.01, y)); m.arac.rotation.y = m.don; m.arac.position.y = .02; }
      if (m.tas) { m.tas.scale.set(.75, Math.max(.01, yk * yum(0, 1, (t - m.dog - .4) / 1.4)), .75); }
      const s = ol * Math.max(.01, y), [en, bo] = m.lev.userData.o; m.lev.position.y = m.tas ? m.tas.scale.y + .15 : yk * y; m.lev.scale.set(en * s, bo * s, 1);
      vv.set(m.x, zy + m.lev.position.y + bo * s / 2, m.z).project(kam); const px = (vv.x * .5 + .5) * gen, py = (.5 - vv.y * .5) * yuks, b = yuks / (2 * Math.tan(18 * Math.PI / 180) * kam.position.distanceTo(m.g.position)), w = en * s * b, h = bo * s * b; m.kutu = [px, py, w, h];
      const cak = vv.z > 1 || dolu.some((d) => Math.abs(d[0] - px) < (d[2] + w) * .46 && Math.abs(d[1] - py) < (d[3] + h) * .44); m.lev.visible = !cak; if (!cak) dolu.push(m.kutu);
    }
    cizer.render(sahne, kam);
  }
  function don(n) {
    istek = 0; if (!calis) return; const t = zaman(), bosta = hiz < .08 && aktif < t - 1 && !oynat && t - dogum > 4;
    if (!azHareket) istek = requestAnimationFrame(don);
    if (bosta && n - son < 30) return;   // boştayken ~30 kare: dizüstü ısınmasın
    const hamDt = Math.max(0, (n - son) / 1000), dt = Math.min(.1, hamDt); son = n;
    if (oynat) { const u = (t - oynat) / 14; kayma = u >= 1 ? 0 : yum(0, 1, u) * 864e5; if (u >= 1) oynat = 0; }
    ciz(dt, t); if (azHareket && hiz > .05) istek = requestAnimationFrame(don);
    if (!bosta && hamDt < .5) { olcum.push(hamDt);   // yarım saniyeyi geçen ara, tarayıcının arka planda kısmasıdır
      if (olcum.length >= 40) { const o = olcum.sort((a, b) => a - b)[20]; olcum = []; if (o > .09 && oran <= .56 && api.yavas) api.yavas(); else if (o > .034 && oran > .55) { oran = Math.max(.55, oran * .84); boyut(); } else if (o < .0175 && oran < 1) { oran = Math.min(1, oran * 1.08); boyut(); } } }
  }
  function boyut() {
    gen = tuval.clientWidth || innerWidth; yuks = tuval.clientHeight || innerHeight; const p = Math.min(devicePixelRatio || 1, dusuk ? 1.5 : 1.6) * oran; cizer.setPixelRatio(p); cizer.setSize(gen, yuks, false); uPik.value = p; kam.aspect = gen / yuks;
    kam.setViewOffset(gen, yuks, -(bos.sol - bos.sag) / 2, (bos.alt - bos.ust) / 2, gen, yuks); kam.updateProjectionMatrix();
  }
  const gorun = () => { if (document.hidden) { cancelAnimationFrame(istek); istek = 0; } else if (calis && !istek) { son = performance.now(); istek = requestAnimationFrame(don); } };
  document.addEventListener('visibilitychange', gorun);
  let kayip = false; tuval.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (kayip) return; kayip = true; calis = false; if (api.koptu) api.koptu(); });
  const api = {
    guncelle, yonel, odakla, rota: (a, b) => rota(a, b).km,
    cerceve(b) { bos = { ...bos, ...b }; boyut(); uyan(); }, boyut() { boyut(); uyan(); },
    baslat() { if (kayip || calis) return; calis = true; boyut(); son = performance.now(); istek = requestAnimationFrame(don); }, durdur() { calis = false; cancelAnimationFrame(istek); istek = 0; },
    dinle(f) { dinle = f; }, gunuOynat() { if (azHareket) return; oynat = zaman(); },
    // deniz seviyesinden Kuşadası'na bakış, sonra yükseliş
    giris() { Object.assign(K, { x: 0, z: 0, u: 34, e: .055, a: -1.95 }); dogum = zaman(); yuksel = dogum + 1.9; }, olcu: () => ({ oran, ucgen: cizer.info.render.triangles, cagri: cizer.info.render.calls }),
    bitir() { kayip = true; api.durdur(); document.removeEventListener('visibilitychange', gorun); clearTimeout(odakla.z); dokular.forEach((d) => d.dispose()); sahne.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); [tV, tY, tN, tG, bd].forEach((d) => d.dispose()); cizer.dispose(); cizer.forceContextLoss(); }
  };
  return api;
}
