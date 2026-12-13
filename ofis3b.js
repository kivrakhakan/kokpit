// Şoför Bey Ofisi 3B görünümü (2026-12-13). app.js Ofis sekmesi dinamik import eder.
// kur(kap, veri, secildi) -> { guncelle(veri), yoket() }. veri = ofis_durum.veri { odalar, calisanlar[{id,ad,oda,durum}] }.
// Ofisin kendisi token harcamaz; yalnız ekranda çizim.
import * as THREE from './kutuphane/three-0.187.0/three.module.min.js';

const R = {
  zemin: 0xc8925c, zeminAcik: 0xd9a572, duvar: 0xf4f2ee, cam: 0xd8efe0, cerceve: 0x1d2420,
  masa: 0xead2ae, sandalye: 0x2c3430, ten: 0xf1c7a0, sac: 0x2a1f19, marka: 0x00b621, markaKoyu: 0x0a5a1c, bitki: 0x2f8f4e
};
// Oda (ekip) renkleri: tişört rengi = hangi ekipten olduğu
const ODA_RENK = { yonetim: 0x24406b, operasyon: 0x00a51e, produksiyon: 0xd8346b, sosyal: 0xef8a22, olcum: 0x14a39a };
const YEDEK_RENK = [0x24406b, 0x00a51e, 0xd8346b, 0xef8a22, 0x14a39a, 0x7a4fd1];
const ODA_G = 8, ODA_D = 6.4, KORIDOR = 1.6, DUVAR_Y = 2.6, YUKSEK = 3.4;

const hareketAz = matchMedia('(prefers-reduced-motion: reduce)').matches;

function ahsapDoku() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 512;
  const x = c.getContext('2d');
  const tonlar = ['#c58b55', '#cd965f', '#bf8550', '#d39c66', '#c99059'];
  for (let i = 0; i < 16; i++) {
    x.fillStyle = tonlar[(i * 7) % tonlar.length]; x.fillRect(0, i * 32, 512, 32);
    x.fillStyle = 'rgba(80,45,20,.18)'; x.fillRect(0, i * 32, 512, 1.5);
    const k = (i * 173) % 512; x.fillRect(k, i * 32, 1.5, 32);   // tahta ek yeri
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Arka duvar tabelası: dikey ahşap çıtalar + Kokpit logosu + "Şoför Bey"
function tabelaDoku(logo) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 300;
  const x = c.getContext('2d');
  for (let i = 0; i < 1024; i += 32) { x.fillStyle = i % 64 ? '#7a4a2a' : '#6d4124'; x.fillRect(i, 0, 32, 300); x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(i, 0, 2, 300); }
  if (logo) { x.save(); x.beginPath(); x.roundRect(60, 50, 200, 200, 36); x.clip(); x.drawImage(logo, 60, 50, 200, 200); x.restore(); }
  x.fillStyle = '#fff'; x.textBaseline = 'middle';
  x.font = '800 118px "Barlow Semi Condensed", Barlow, sans-serif'; x.fillText('Şoför Bey', 300, 130);
  x.font = '600 52px Barlow, sans-serif'; x.fillStyle = '#e9d9c6'; x.fillText('Ofis', 304, 222);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const mat = (renk, ek) => new THREE.MeshStandardMaterial(Object.assign({ color: renk, roughness: 0.85, metalness: 0 }, ek));
function kutu(g, d, h, m, x, y, z, golge) {
  const o = new THREE.Mesh(new THREE.BoxGeometry(g, h, d), m);
  o.position.set(x, y + h / 2, z); o.castShadow = golge !== false; o.receiveShadow = true;
  return o;
}

export function kur(kap, veri, secildi) {
  const dikey = () => kap.clientWidth < kap.clientHeight * 0.95;
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  kap.appendChild(renderer.domElement);
  const etiketler = document.createElement('div'); etiketler.className = 'o3-etiketler'; kap.appendChild(etiketler);

  const sahne = new THREE.Scene();
  const kamera = new THREE.PerspectiveCamera(30, 1, 0.5, 400);
  sahne.add(new THREE.HemisphereLight(0xffffff, 0xd9c2a5, 1.6));
  const gunes = new THREE.DirectionalLight(0xfff3e2, 2.2);
  gunes.castShadow = true; gunes.shadow.mapSize.set(2048, 2048); gunes.shadow.bias = -0.0005; gunes.shadow.normalBias = 0.02;
  sahne.add(gunes, gunes.target);

  let kok = new THREE.Group(); sahne.add(kok);
  let kisiler = {}, ekranlar = {}, kisiEtiket = {}, merkez = new THREE.Vector3(), boyut = 30;
  let yollar = {}, gmYer = null;   // yürüme: her çalışanın masadan kapıya yolu, müdür odasının noktaları
  const ahsap = ahsapDoku();
  const logoImg = new Image(); logoImg.src = 'kokpit-logo.png';
  const logoDoku = new THREE.TextureLoader().load('kokpit-logo.png', (t) => { t.colorSpace = THREE.SRGBColorSpace; });

  function kur3(v) {
    sahne.remove(kok); kok.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
    kok = new THREE.Group(); sahne.add(kok);
    kisiler = {}; ekranlar = {}; kisiEtiket = {}; yollar = {}; gmYer = null; etiketler.innerHTML = '';
    const odalar = (v.odalar || []).filter((o) => (v.calisanlar || []).some((c) => c.oda === o.id));
    const sutun = Math.min(dikey() ? 2 : 3, Math.max(1, odalar.length));   // telefonda 2 sütun, taşmasın
    const satir = Math.ceil(odalar.length / sutun) || 1;
    const G = sutun * ODA_G + (sutun + 1) * KORIDOR, D = satir * ODA_D + (satir + 1) * KORIDOR + 3.2;   // önde otopark şeridi
    merkez.set(G / 2, 0, D / 2); boyut = Math.max(G, D);

    // Zemin ve dış duvarlar (arka + sol, videodaki gibi önü açık)
    ahsap.repeat.set(G / 4, D / 4);
    const zemin = kutu(G, D, 0.2, mat(0xffffff, { map: ahsap }), G / 2, -0.2, D / 2, false); kok.add(zemin);
    const duvarM = mat(R.duvar);
    kok.add(kutu(G + 0.3, 0.3, YUKSEK, duvarM, G / 2 - 0.15, 0, -0.15));
    kok.add(kutu(0.3, D, YUKSEK, duvarM, -0.15, 0, D / 2));
    // Sol duvarda pencereler (koyu çerçeve)
    const camM = mat(0xbfdbe8, { roughness: 0.15, transparent: true, opacity: 0.55 });
    for (let z = 2; z < D - 2.5; z += 3.2) {
      kok.add(kutu(0.06, 2.2, 1.9, camM, 0.02, 0.9, z + 1.1, false));
      [[0, 0.9], [0, 2.8]].forEach(([, y]) => kok.add(kutu(0.1, 2.3, 0.08, mat(R.cerceve), 0.02, y, z + 1.1, false)));
    }
    // Arka duvar tabelası
    const tab = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 2), new THREE.MeshStandardMaterial({ map: tabelaDoku(logoImg.complete ? logoImg : null), roughness: 0.7 }));
    tab.position.set(Math.min(G / 2, 3 * ODA_G / 2 + 2), 2.3, 0.02); kok.add(tab);
    if (!logoImg.complete) logoImg.onload = () => { tab.material.map = tabelaDoku(logoImg); tab.material.needsUpdate = true; };

    // Odalar
    odalar.forEach((o, i) => {
      const ox = KORIDOR + (i % sutun) * (ODA_G + KORIDOR), oz = KORIDOR + Math.floor(i / sutun) * (ODA_D + KORIDOR);
      const renk = ODA_RENK[o.id] || YEDEK_RENK[i % YEDEK_RENK.length];
      odaKur(o, ox, oz, renk, (v.calisanlar || []).filter((c) => c.oda === o.id));
    });
    // Son sırada boş hücre kaldıysa: dinlenme köşesi
    if (odalar.length < sutun * satir) { const i = odalar.length; dinlenmeKosesi(KORIDOR + (i % sutun) * (ODA_G + KORIDOR), KORIDOR + Math.floor(i / sutun) * (ODA_D + KORIDOR)); }

    // Otopark: logolu yeşil araç (Şoför Bey: şoför çağrılınca gelir, araç müşterinin)
    const pz = D - 1.7;
    for (let k = 0; k < 4; k++) kok.add(kutu(0.08, 2.6, 0.01, mat(0xffffff), G / 2 - 4.5 + k * 3, 0, pz, false));
    const arac = new THREE.Group();
    const govde = mat(R.marka, { roughness: 0.4, metalness: 0.2 });
    arac.add(kutu(2.4, 1.15, 0.5, govde, 0, 0.25, 0));
    arac.add(kutu(1.35, 1.05, 0.45, mat(0x1f2b26, { roughness: 0.2 }), -0.1, 0.75, 0));
    [[-0.8, 0.55], [0.8, 0.55], [-0.8, -0.55], [0.8, -0.55]].forEach(([x, z]) => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.18, 20), mat(0x151515));
      t.rotation.x = Math.PI / 2; t.position.set(x, 0.24, z); t.castShadow = true; arac.add(t);
    });
    const kapiLogo = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), new THREE.MeshStandardMaterial({ map: logoDoku, roughness: 0.6 }));
    kapiLogo.position.set(0.1, 0.5, 0.581); arac.add(kapiLogo);
    arac.position.set(G / 2 - 1.5, 0, pz); kok.add(arac);
    bitki(G - 0.8, 0.8); bitki(0.8, 0.8); bitki(G - 0.8, D - 3.6);

    aci = dikey() ? 0.22 : 0.5; uzak = 1; hedef.copy(merkez);   // telefonda daha önden: ofisin derinliği ekranın boyuna otursun
    gunes.position.set(merkez.x - 12, 26, merkez.z + 14); gunes.target.position.copy(merkez);
    const s = gunes.shadow.camera; s.left = -boyut * 0.8; s.right = boyut * 0.8; s.top = boyut * 0.8; s.bottom = -boyut * 0.8; s.far = 80; s.updateProjectionMatrix();
    kameraAyar();
  }

  function bitki(x, z) {
    kok.add(kutu(0.5, 0.5, 0.5, mat(0xe9e4dc), x, 0, z));
    const y = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 0), mat(R.bitki, { flatShading: true }));
    y.position.set(x, 1.05, z); y.castShadow = true; kok.add(y);
  }

  // Tavla tahtası dokusu (sehpanın üstünde)
  function tavlaDoku() {
    const c = document.createElement('canvas'); c.width = 256; c.height = 168;
    const x = c.getContext('2d');
    x.fillStyle = '#6b3f1f'; x.fillRect(0, 0, 256, 168); x.fillStyle = '#e9d3a8'; x.fillRect(10, 10, 112, 148); x.fillRect(134, 10, 112, 148);
    for (let s = 0; s < 2; s++) for (let k = 0; k < 12; k++) {
      const bx = (k < 6 ? 10 : 134) + (k % 6) * 18.6, ust = s === 0;
      x.fillStyle = (k + s) % 2 ? '#0a5a1c' : '#b3402a';
      x.beginPath(); x.moveTo(bx, ust ? 10 : 158); x.lineTo(bx + 18.6, ust ? 10 : 158); x.lineTo(bx + 9.3, ust ? 70 : 98); x.fill();
    }
    [[30, 22, '#fff'], [48, 22, '#fff'], [200, 146, '#222'], [218, 146, '#222'], [160, 22, '#222'], [70, 146, '#fff']].forEach(([a, b, r]) => { x.fillStyle = r; x.beginPath(); x.arc(a, b, 7, 0, 7); x.fill(); });
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  // Dinlenme köşesi: L koltuk, tavlalı sehpa, langırt, armut koltuklar, oyun rafı, kahve tezgâhı (cam duvarsız, açık alan)
  function dinlenmeKosesi(ox, oz) {
    const g = new THREE.Group(); g.position.set(ox, 0, oz); kok.add(g);
    const ahs = mat(0xb07a4a, { roughness: 0.6 }), kumas = mat(0x2f4a3a), yastik = mat(R.marka);
    const hali = new THREE.Mesh(new THREE.PlaneGeometry(ODA_G - 0.8, ODA_D - 0.8), mat(0xe6d9bf)); hali.rotation.x = -Math.PI / 2; hali.position.set(ODA_G / 2, 0.006, ODA_D / 2); hali.receiveShadow = true; g.add(hali);
    // L koltuk (arkada + solda)
    g.add(kutu(3.6, 0.9, 0.42, kumas, 3.0, 0, 1.0)); g.add(kutu(3.6, 0.25, 0.85, kumas, 3.0, 0, 0.6));
    g.add(kutu(0.9, 2.2, 0.42, kumas, 1.65, 0, 2.55)); g.add(kutu(0.25, 2.2, 0.85, kumas, 1.25, 0, 2.55));
    [[2.1, 0.88], [3.3, 0.88], [1.55, 2.6]].forEach(([x, z]) => { const y = kutu(0.45, 0.18, 0.4, yastik, x, 0.42, z); y.rotation.y = 0.2; g.add(y); });
    // Sehpa + tavla
    g.add(kutu(1.5, 0.9, 0.06, ahs, 3.4, 0.36, 2.4)); [[-0.65, -0.38], [0.65, -0.38], [-0.65, 0.38], [0.65, 0.38]].forEach(([a, b]) => g.add(kutu(0.06, 0.06, 0.36, ahs, 3.4 + a, 0, 2.4 + b)));
    const tavla = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 0.42), [mat(0x6b3f1f), mat(0x6b3f1f), new THREE.MeshStandardMaterial({ map: tavlaDoku(), roughness: 0.7 }), mat(0x6b3f1f), mat(0x6b3f1f), mat(0x6b3f1f)]);
    tavla.position.set(3.4, 0.44, 2.4); tavla.rotation.y = 0.15; tavla.castShadow = true; g.add(tavla);
    g.add(kutu(0.1, 0.1, 0.09, mat(0xffffff), 3.85, 0.42, 2.2)); g.add(kutu(0.1, 0.1, 0.09, mat(0xffffff), 3.95, 0.42, 2.35));   // zarlar
    // Armut koltuklar
    [[2.6, 3.7, 0xef8a22], [4.3, 3.5, 0x14a39a]].forEach(([x, z, r]) => { const a = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 12), mat(r)); a.scale.set(1, 0.75, 1); a.position.set(x, 0.32, z); a.castShadow = true; g.add(a); });
    // Langırt
    const lx = 6.2, lz = 4.4;
    g.add(kutu(1.5, 0.85, 0.2, mat(0x3b2a1e), lx, 0.7, lz)); g.add(kutu(1.36, 0.71, 0.02, mat(0x2f8f4e), lx, 0.88, lz, false));
    [[-0.6, -0.3], [0.6, -0.3], [-0.6, 0.3], [0.6, 0.3]].forEach(([a, b]) => g.add(kutu(0.1, 0.1, 0.7, mat(0x3b2a1e), lx + a, 0, lz + b)));
    for (let k = 0; k < 4; k++) {
      const x = lx - 0.5 + k * 0.33, cub = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 8), mat(0xcfd4d2, { metalness: 0.8, roughness: 0.3 }));
      cub.rotation.x = Math.PI / 2; cub.position.set(x, 0.98, lz); g.add(cub);
      for (let o = -1; o <= 1; o += 2) g.add(kutu(0.06, 0.06, 0.18, mat(k % 2 ? 0xc62828 : 0x24406b), x, 0.86, lz + o * 0.15, false));
    }
    // Oyun rafı (sağ arka)
    g.add(kutu(0.4, 1.4, 1.5, ahs, 7.3, 0, 1.3));
    const kutuRenk = [0xc62828, 0xe0c48a, 0x24406b, 0x00b621, 0xef8a22, 0x7a4fd1];
    [0.25, 0.75, 1.2].forEach((y, r) => { for (let b = 0; b < 4; b++) g.add(kutu(0.32, 0.28, 0.12 + (b % 2) * 0.06, mat(kutuRenk[(b + r) % kutuRenk.length]), 7.3, y, 0.75 + b * 0.32, false)); });
    // Kahve tezgâhı + makine
    g.add(kutu(1.6, 0.6, 0.9, mat(0xf4f2ee), 6.1, 0, 0.55)); g.add(kutu(1.65, 0.65, 0.05, ahs, 6.1, 0.9, 0.55));
    g.add(kutu(0.35, 0.3, 0.45, mat(0x1d2420, { metalness: 0.4, roughness: 0.4 }), 5.8, 0.95, 0.5));
    [6.25, 6.45].forEach((x) => { const f = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.1, 12), mat(0xffffff)); f.position.set(x, 1.0, 0.6); g.add(f); });
    // Ayaklı lamba + bitki
    const ayak = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 8), mat(0x1d2420)); ayak.position.set(0.7, 0.85, 0.6); g.add(ayak);
    const sapka = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.32, 18, 1, true), mat(0xf6e7c8, { emissive: 0xffd9a0, emissiveIntensity: 0.6, side: THREE.DoubleSide })); sapka.position.set(0.7, 1.75, 0.6); g.add(sapka);
    g.add(kutu(0.5, 0.5, 0.5, mat(0xe9e4dc), 0.8, 0, ODA_D - 0.8));
    const y = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), mat(R.bitki, { flatShading: true })); y.position.set(0.8, 1.1, ODA_D - 0.8); y.castShadow = true; g.add(y);
    oEtiket('o3-oda o3-dinlen', 'Dinlenme köşesi', new THREE.Vector3(ox + 1.1, 1.6, oz + 0.3), null);
  }

  function odaKur(o, ox, oz, renk, calisanlar) {
    const g = new THREE.Group(); g.position.set(ox, 0, oz); kok.add(g);
    const mudur = o.id === 'yonetim';   // Genel Müdür odası: makam odası, altın çerçeve
    // Oda zemini: ekip renginde ince halı (müdürde koyu yeşil halı)
    const hali = new THREE.Mesh(new THREE.PlaneGeometry(ODA_G - 0.6, ODA_D - 0.6), mat(mudur ? 0x1d6b34 : new THREE.Color(renk).lerp(new THREE.Color(0xffffff), 0.82)));
    hali.rotation.x = -Math.PI / 2; hali.position.set(ODA_G / 2, 0.005, ODA_D / 2); hali.receiveShadow = true; g.add(hali);
    // Cam bölmeler + çerçeve, önde kapı boşluğu
    const camM = new THREE.MeshPhysicalMaterial({ color: mudur ? 0xf3e6c4 : R.cam, roughness: 0.05, transmission: 0, transparent: true, opacity: mudur ? 0.3 : 0.22, depthWrite: false });
    const cer = mudur ? mat(0xc9a046, { metalness: 0.6, roughness: 0.35 }) : mat(R.cerceve);
    const duvar = (x1, z1, x2, z2) => {
      const u = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z2 - z1, x2 - x1);
      const p = new THREE.Mesh(new THREE.BoxGeometry(u, DUVAR_Y, 0.05), camM);
      p.position.set((x1 + x2) / 2, DUVAR_Y / 2, (z1 + z2) / 2); p.rotation.y = -a; g.add(p);
      const ust = new THREE.Mesh(new THREE.BoxGeometry(u + 0.08, 0.08, 0.09), cer); ust.position.set(p.position.x, DUVAR_Y, p.position.z); ust.rotation.y = -a; g.add(ust);
      const alt = ust.clone(); alt.position.y = 0.04; g.add(alt);
      for (let k = 0; k <= Math.round(u / 2); k++) {
        const t = k / Math.max(1, Math.round(u / 2));
        const dik = kutu(0.08, 0.08, DUVAR_Y, cer, x1 + (x2 - x1) * t, 0, z1 + (z2 - z1) * t, false); g.add(dik);
      }
    };
    duvar(0, 0, ODA_G, 0); duvar(0, 0, 0, ODA_D); duvar(ODA_G, 0, ODA_G, ODA_D);
    duvar(0, ODA_D, ODA_G * 0.38, ODA_D); duvar(ODA_G * 0.62, ODA_D, ODA_G, ODA_D);
    oEtiket('o3-oda' + (mudur ? ' o3-mudur' : ''), o.ad, new THREE.Vector3(ox + 1.1, DUVAR_Y + 0.15, oz + 0.3), null);   // arka cam duvarın üstü: kişi etiketleriyle çakışmasın
    if (mudur) return makamOdasi(g, renk, calisanlar);

    // Uzun ortak masa; çalışanlar iki yanda karşılıklı
    const n = Math.max(1, calisanlar.length), yan = Math.ceil(n / 2);
    const masaU = Math.max(2.4, yan * 1.9 + 0.4), mx = ODA_G / 2, mz = ODA_D / 2 - 0.2;
    g.add(kutu(masaU, 1.3, 0.08, mat(R.masa, { roughness: 0.6 }), mx, 0.72, mz));
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => g.add(kutu(0.07, 0.07, 0.72, cer, mx + sx * (masaU / 2 - 0.1), 0, mz + sz * 0.55)));
    g.add(kutu(masaU - 0.3, 0.06, 0.04, mat(renk, { emissive: renk, emissiveIntensity: 0.25 }), mx, 0.8, mz, false));   // masa ortasında ekip rengi şerit

    calisanlar.forEach((c, i) => {
      const taraf = i % 2 ? 1 : -1, sira = Math.floor(i / 2);
      const x = mx - masaU / 2 + 0.95 + sira * 1.9, z = mz + taraf * 1.05;
      // Sandalye
      g.add(kutu(0.55, 0.55, 0.45, mat(R.sandalye), x, 0, z + taraf * 0.1));
      g.add(kutu(0.55, 0.08, 0.6, mat(R.sandalye), x, 0.45, z + taraf * 0.38));
      dizustu(g, c.id, x, 0.8, mz + taraf * 0.38, taraf);
      karakter(g, c, x, z, taraf, renk, i, false);
      // Masadan çıkış: sol koridor içinden kapıya (masanın içinden geçmesin)
      yollar[c.id] = { g, yerel: new THREE.Vector3(x, 0, z), cikis: [[0.55, z], [0.55, ODA_D - 0.5], [ODA_G / 2, ODA_D - 0.5], [ODA_G / 2, ODA_D + 0.7]].map(([a, b]) => new THREE.Vector3(ox + a, 0, oz + b)) };
    });
  }

  // Dizüstü (ekran durum rengiyle parlar)
  function dizustu(g, id, x, y, z, taraf) {
    const lap = new THREE.Group();
    lap.add(kutu(0.5, 0.34, 0.03, mat(0x2b2f2d), 0, 0, 0));
    const ekr = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.03), mat(0x1a1f1c, { emissive: 0x000000 }));
    ekr.position.set(0, 0.17, taraf * 0.16); ekr.rotation.x = taraf * 0.32; lap.add(ekr);
    lap.position.set(x, y, z); g.add(lap);
    ekranlar[id] = ekr.material;
  }

  // Karakter: ekip renginde gövde, logodaki gibi iri gözler. takim: takım elbise + kravat (müdür)
  function karakter(g, c, x, z, taraf, renk, i, takim) {
    const k = new THREE.Group();
    const govde = new THREE.Mesh(new THREE.CapsuleGeometry(takim ? 0.27 : 0.24, 0.4, 6, 14), mat(takim ? 0x1b2535 : renk));
    govde.position.y = 0.78; govde.castShadow = true; k.add(govde);
    if (takim) {
      const gomlek = kutu(0.2, 0.02, 0.34, mat(0xffffff), 0, 0.82, -taraf * 0.262, false); k.add(gomlek);
      const kravat = kutu(0.07, 0.03, 0.3, mat(0xc62828, { roughness: 0.5 }), 0, 0.8, -taraf * 0.28, false); k.add(kravat);
    }
    const bas = new THREE.Group(); bas.position.y = 1.36; k.add(bas);
    const yuz = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 16), mat(R.ten)); yuz.castShadow = true; bas.add(yuz);
    const sac = new THREE.Mesh(new THREE.SphereGeometry(0.265, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), mat(takim ? 0x8a8f96 : R.sac)); sac.rotation.x = 0.35 * -taraf; bas.add(sac);
    [-0.09, 0.09].forEach((ex) => {
      const goz = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 10), mat(0xffffff, { roughness: 0.3 })); goz.position.set(ex, 0.02, -taraf * 0.225); bas.add(goz);
      const bebek = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), mat(0x111111)); bebek.position.set(ex, 0.02, -taraf * 0.28); bas.add(bebek);
    });
    k.position.set(x, 0, z); g.add(k);
    k.userData.id = c.id; govde.userData.id = c.id; yuz.userData.id = c.id;
    kisiler[c.id] = { k, bas, faz: i * 1.7, taraf };
    kisiEtiket[c.id] = oEtiket('o3-kisi', c.ad, null, c.id);
    kisiEtiket[c.id].nesne = bas; kisiEtiket[c.id].oy = 0.55 + (i % 4 > 1 ? 0.9 : 0);   // yan yana olanların etiketi farklı yükseklikte
  }

  // Genel Müdür makam odası: büyük ceviz masa, yüksek deri koltuk, misafir koltukları, kitaplık
  function makamOdasi(g, renk, calisanlar) {
    const ox = g.position.x, oz = g.position.z;
    const ceviz = mat(0x5b3419, { roughness: 0.45 }), deri = mat(0x1a1a1a, { roughness: 0.4 }), altin = mat(0xc9a046, { metalness: 0.7, roughness: 0.3 });
    const mx = ODA_G / 2, mz = 2.5;
    g.add(kutu(3.2, 1.3, 0.1, ceviz, mx, 0.72, mz));                       // masa üstü
    g.add(kutu(3.0, 0.08, 0.7, ceviz, mx, 0.02, mz + 0.55));               // ön panel
    g.add(kutu(0.1, 1.1, 0.7, ceviz, mx - 1.45, 0.02, mz)); g.add(kutu(0.1, 1.1, 0.7, ceviz, mx + 1.45, 0.02, mz));
    g.add(kutu(3.0, 0.02, 0.05, altin, mx, 0.6, mz + 0.6, false));         // altın şerit
    g.add(kutu(0.7, 0.1, 0.16, altin, mx + 0.9, 0.82, mz + 0.45));         // isimlik
    // Yüksek sırtlı deri koltuk (masanın arkasında)
    g.add(kutu(0.75, 0.7, 0.5, deri, mx, 0, mz - 1.05));
    g.add(kutu(0.78, 0.14, 1.4, deri, mx, 0.5, mz - 1.42));
    g.add(kutu(0.1, 0.6, 0.25, deri, mx - 0.4, 0.5, mz - 1.05)); g.add(kutu(0.1, 0.6, 0.25, deri, mx + 0.4, 0.5, mz - 1.05));
    // Misafir koltukları (marka yeşili)
    [-0.9, 0.9].forEach((dx) => {
      const ky = mat(R.marka, { roughness: 0.7 });
      g.add(kutu(0.75, 0.7, 0.42, ky, mx + dx, 0, mz + 1.45));
      g.add(kutu(0.75, 0.16, 0.55, ky, mx + dx, 0.42, mz + 1.75));
    });
    // Kitaplık (sol cam duvarın önünde) + renkli kitaplar
    g.add(kutu(0.4, 2.2, 1.9, ceviz, 0.55, 0, 2.6));
    const kitapRenk = [0x0a5a1c, 0xc62828, 0xe0c48a, 0x24406b, 0x00b621, 0x6b4a2b];
    [0.35, 0.95, 1.5].forEach((y, r) => { for (let b = 0; b < 9; b++) g.add(kutu(0.3, 0.16, 0.36, mat(kitapRenk[(b + r * 2) % kitapRenk.length]), 0.6, y, 1.7 + b * 0.22, false)); });
    // Köşe bitkisi
    g.add(kutu(0.5, 0.5, 0.5, mat(0xe9e4dc), ODA_G - 0.7, 0, 0.7));
    const y = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), mat(R.bitki, { flatShading: true })); y.position.set(ODA_G - 0.7, 1.1, 0.7); y.castShadow = true; g.add(y);
    calisanlar.forEach((c, i) => {
      if (i === 0) {
        dizustu(g, c.id, mx - 0.5, 0.82, mz - 0.25, -1); karakter(g, c, mx, mz - 0.85, -1, renk, i, true);
        const V = (a, b, y) => new THREE.Vector3(ox + a, y || 0, oz + b);
        gmYer = { huzur: V(mx, mz + 1.05), ic: V(ODA_G / 2, ODA_D - 0.6), kapi: V(ODA_G / 2, ODA_D + 0.7), kagit: V(mx - 0.2, mz + 0.4, 0.83) };
      }
      else karakter(g, c, mx + (i % 2 ? -0.9 : 0.9), mz + 1.5, 1, renk, i, false);   // ileride yönetimde başka biri olursa misafir koltuğunda
    });
  }

  const etiketListe = [];
  function oEtiket(sinif, metin, sabit, id) {
    const e = document.createElement(id ? 'button' : 'div'); e.className = sinif;
    if (id) { e.type = 'button'; e.innerHTML = '<i></i>'; e.append(metin); e.onclick = () => secildi && secildi(id); }
    else e.textContent = metin;
    etiketler.appendChild(e);
    const kayit = { e, sabit, nesne: null };
    etiketListe.push(kayit);
    return kayit;
  }

  function durumla(v) {
    (v.calisanlar || []).forEach((c) => {
      const d = c.durum || 'bosta', ek = ekranlar[c.id], et = kisiEtiket[c.id];
      const p = kisiler[c.id], once = p && p.d;
      if (p) p.d = d;
      // Görev yeni geldiyse: müdüre git, kâğıdı al, masaya dön (ekran dönünce yanar)
      if (p && once && once !== 'calisiyor' && d === 'calisiyor' && c.id !== 'genel-mudur' && !p.yuru) yuruBaslat(c.id);   // yürüme 'animasyonu azalt' açıkken de olur (istenen içerik); yalnız boşta sallanma kapanır
      if (ek) ekranAyar(ek, p && p.yuru ? 'bosta' : d);
      if (et) { et.e.dataset.d = d; et.e.title = c.ad + (d === 'calisiyor' ? ': çalışıyor' : d === 'hata' ? ': hata' : ': boşta'); }
    });
  }
  function ekranAyar(ek, d) { ek.emissive.setHex(d === 'calisiyor' ? 0x29e05a : d === 'hata' ? 0xff3b4f : 0x000000); ek.emissiveIntensity = d === 'bosta' ? 0 : 1.2; }

  const kagitGeo = new THREE.BoxGeometry(0.3, 0.015, 0.4), kagitMat = mat(0xffffff, { roughness: 0.9 });
  function yuruBaslat(id) {
    const p = kisiler[id], y = yollar[id];
    if (!y || !gmYer) return;
    const git = y.cikis.slice(), kapi = git[git.length - 1], xKor = KORIDOR / 2;
    if (Math.abs(kapi.z - gmYer.kapi.z) > 0.1) git.push(new THREE.Vector3(xKor, 0, kapi.z), new THREE.Vector3(xKor, 0, gmYer.kapi.z));   // sol koridordan müdürün sırasına
    git.push(gmYer.kapi, gmYer.ic, gmYer.huzur);
    const masa = y.g.localToWorld(y.yerel.clone());
    p.yuru = { noktalar: git, i: 0, geri: false, bekle: 0, donus: git.slice(0, -1).reverse().concat([masa]) };
    kok.attach(p.k);
  }
  function yuruAdim(id, p, dt, t) {
    const w = p.yuru, k = p.k, yon = (dx, dz) => Math.atan2(dx, dz) + (p.taraf > 0 ? Math.PI : 0);
    if (w.bekle > 0) {   // müdürün karşısında: kâğıt masadan eline geçer
      w.bekle -= dt; k.rotation.y = yon(0, -1); k.position.y = 0;
      if (w.bekle <= 0.7 && w.kagit && w.kagit.parent !== k) { k.attach(w.kagit); w.kagit.position.set(0.12, 0.95, -p.taraf * 0.33); w.kagit.rotation.set(0.5 * -p.taraf, 0, 0); }
      return;
    }
    const h = w.noktalar[w.i], dx = h.x - k.position.x, dz = h.z - k.position.z, m = Math.hypot(dx, dz), adim = 2.6 * dt;
    k.rotation.y = yon(dx, dz); k.position.y = Math.abs(Math.sin(t / 95)) * 0.07;   // yürürken hafif sekme
    if (m > adim) { k.position.x += dx / m * adim; k.position.z += dz / m * adim; return; }
    k.position.x = h.x; k.position.z = h.z; w.i++;
    if (w.i < w.noktalar.length) return;
    if (!w.geri) {   // müdüre vardı
      w.geri = true; w.i = 0; w.noktalar = w.donus; w.bekle = 1.6;
      w.kagit = new THREE.Mesh(kagitGeo, kagitMat); w.kagit.position.copy(gmYer.kagit); w.kagit.castShadow = true; kok.add(w.kagit);
      return;
    }
    // masaya döndü: otur, kâğıdı masaya bırak, çalışmaya başla
    const y = yollar[id];
    y.g.attach(k); k.position.copy(y.yerel); k.rotation.y = 0;
    if (w.kagit) { if (p.masaKagit) p.masaKagit.removeFromParent(); y.g.attach(w.kagit); w.kagit.position.set(y.yerel.x + 0.38, 0.81, y.yerel.z - p.taraf * 0.55); w.kagit.rotation.set(0, 0.3, 0); p.masaKagit = w.kagit; }
    p.yuru = null;
    if (ekranlar[id]) ekranAyar(ekranlar[id], p.d);
  }

  // Kamera: sürükle = döndür, tekerlek/iki parmak = yakınlaştır
  let aci = 0.5, egim = 0.92, uzak = 1;
  function kameraAyar() {
    const w = kap.clientWidth || 1, h = kap.clientHeight || 1, en = w / h;
    kamera.aspect = en; kamera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    const r = (boyut / Math.tan(THREE.MathUtils.degToRad(kamera.fov / 2))) * (en < 1 ? 0.46 / Math.sqrt(en) : 0.36) * uzak;
    kamera.position.set(hedef.x + Math.sin(aci) * r * Math.sin(egim), r * Math.cos(egim), hedef.z + Math.cos(aci) * r * Math.sin(egim));
    kamera.lookAt(hedef.x, 0, hedef.z);
  }
  // İmlecin/parmakların altındaki noktaya doğru yakınlaş; uzaklaşınca ofisin ortasına dön
  const hedef = new THREE.Vector3(), zeminD = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), np = new THREE.Vector3();
  function yakinlas(oran, cx, cy) {
    const eski = uzak; uzak = THREE.MathUtils.clamp(uzak * oran, 0.2, 1.3);
    if (uzak < eski) {
      const r = cv.getBoundingClientRect();
      fare.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1); isin.setFromCamera(fare, kamera);
      if (isin.ray.intersectPlane(zeminD, np)) hedef.lerp(np, 1 - uzak / eski);
    } else if (uzak > eski) hedef.lerp(merkez, eski >= 1 ? 1 : (uzak - eski) / (1 - eski));
    kameraAyar();
  }
  const imler = new Map(); let surukle = 0, bas0 = null, mesafe0 = 0;
  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', (e) => { imler.set(e.pointerId, { x: e.clientX, y: e.clientY }); surukle = 0; bas0 = { x: e.clientX, y: e.clientY }; if (imler.size === 2) { const [a, b] = [...imler.values()]; mesafe0 = Math.hypot(a.x - b.x, a.y - b.y); } });
  cv.addEventListener('pointermove', (e) => {
    const o = imler.get(e.pointerId); if (!o) return;
    if (imler.size === 2) {
      o.x = e.clientX; o.y = e.clientY; const [a, b] = [...imler.values()], m = Math.hypot(a.x - b.x, a.y - b.y);
      if (mesafe0) { yakinlas(mesafe0 / m, (a.x + b.x) / 2, (a.y + b.y) / 2); mesafe0 = m; } surukle = 99; return;
    }
    const dx = e.clientX - o.x, dy = e.clientY - o.y; o.x = e.clientX; o.y = e.clientY;
    surukle += Math.abs(dx) + Math.abs(dy);
    aci = THREE.MathUtils.clamp(aci - dx * 0.006, -0.9, 1.1);
    if (e.pointerType === 'mouse') egim = THREE.MathUtils.clamp(egim - dy * 0.004, 0.55, 1.15);
    kameraAyar();
  });
  const birak = (e) => {
    imler.delete(e.pointerId);
    if (surukle < 6 && bas0 && e.type === 'pointerup') sec(e);
    if (imler.size < 2) mesafe0 = 0;
  };
  cv.addEventListener('pointerup', birak); cv.addEventListener('pointercancel', birak);
  cv.addEventListener('wheel', (e) => { e.preventDefault(); yakinlas(e.deltaY > 0 ? 1.1 : 0.9, e.clientX, e.clientY); }, { passive: false });
  const isin = new THREE.Raycaster(), fare = new THREE.Vector2();
  function sec(e) {
    const r = cv.getBoundingClientRect();
    fare.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    isin.setFromCamera(fare, kamera);
    const vur = isin.intersectObjects(kok.children, true).find((h) => h.object.userData.id || (h.object.parent && h.object.parent.parent && h.object.parent.parent.userData.id));
    if (!vur) return;
    const id = vur.object.userData.id || vur.object.parent.parent.userData.id;
    if (id && secildi) secildi(id);
  }

  let sonDikey = dikey();
  const gozlem = new ResizeObserver(() => {
    if (dikey() !== sonDikey) { sonDikey = dikey(); etiketListe.length = 0; kur3(sonVeri); durumla(sonVeri); } else kameraAyar();
  });
  gozlem.observe(kap);
  const v3 = new THREE.Vector3(); let son = 0, calisiyor = true;
  function ciz(t) {
    if (!calisiyor) return;
    requestAnimationFrame(ciz);
    if (document.hidden || !kap.isConnected) return;
    if (t - son < 30) return; const dt = Math.min(0.1, (t - son) / 1000); son = t;   // ~30 kare/sn yeter, pil korunur
    Object.entries(kisiler).forEach(([id, p]) => { if (p.yuru) yuruAdim(id, p, dt, t); });
    if (!hareketAz) Object.values(kisiler).forEach((p) => {
      if (p.yuru) return;
      const s = t / 1000 + p.faz;
      p.bas.position.y = 1.36 + (p.d === 'calisiyor' ? Math.abs(Math.sin(s * 7)) * 0.035 : Math.sin(s * 0.9) * 0.012);
      p.bas.rotation.y = p.d === 'calisiyor' ? Math.sin(s * 2.1) * 0.12 : Math.sin(s * 0.4) * 0.25;
    });
    renderer.render(sahne, kamera);
    const w = kap.clientWidth, h = kap.clientHeight;
    etiketListe.forEach((k) => {
      if (k.nesne) { k.nesne.getWorldPosition(v3); v3.y += k.oy; } else if (k.sabit) v3.copy(k.sabit); else return;
      v3.project(kamera);
      const gizli = v3.z > 1;
      k.e.style.transform = 'translate(' + ((v3.x + 1) / 2 * w).toFixed(1) + 'px,' + ((1 - v3.y) / 2 * h).toFixed(1) + 'px) translate(-50%,-100%)';
      k.e.style.visibility = gizli ? 'hidden' : '';
    });
  }

  etiketListe.length = 0;
  let sonVeri = veri;
  kur3(veri); durumla(veri);
  requestAnimationFrame(ciz);
  let imza = JSON.stringify((veri.calisanlar || []).map((c) => c.id + c.oda));
  return {
    guncelle(v) {
      sonVeri = v;
      const yeni = JSON.stringify((v.calisanlar || []).map((c) => c.id + c.oda));
      if (yeni !== imza) { imza = yeni; etiketListe.length = 0; kur3(v); }
      durumla(v);
    },
    yoket() { calisiyor = false; gozlem.disconnect(); renderer.dispose(); kap.innerHTML = ''; }
  };
}
