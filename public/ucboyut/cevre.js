// Dış çevre: dokulu meydan ve park, doğal görünümlü ağaçlar, şehir silüeti, sokak lambaları.
// Gece (geceAyarla(true)) şehir pencereleri ve lambalar yanar; bloom bunları parlatır.
import { parlamaDokusu } from './dokular.js';
import { pbrSeti } from './pbr-dokular.js';

// Sabit tohumlu sözde rastgele sayı: her açılışta aynı şehir.
function tohumlu(tohum) {
  let x = tohum >>> 0;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

// Pencere ızgaralı cephe: renk haritası (gündüz cam ve doğrama) ve ışık haritası (gece yanan odalar).
function cepheDokulari(THREE, tur, rnd) {
  const W = 512;
  const H = 1024;
  const renk = document.createElement('canvas');
  const isik = document.createElement('canvas');
  renk.width = isik.width = W;
  renk.height = isik.height = H;
  const c = renk.getContext('2d');
  const e = isik.getContext('2d');
  const palet = [
    { duvar: '#2c3440', cam: ['#3d5672', '#4a6886', '#33475e'], kolon: 8, satir: 26 },
    { duvar: '#8a7f71', cam: ['#2e3a46', '#3a4856', '#25303b'], kolon: 7, satir: 22 },
    { duvar: '#565b61', cam: ['#41505f', '#4d5d6d', '#36424f'], kolon: 9, satir: 30 },
  ][tur];
  c.fillStyle = palet.duvar;
  c.fillRect(0, 0, W, H);
  e.fillStyle = '#000';
  e.fillRect(0, 0, W, H);
  const hw = W / palet.kolon;
  const hh = H / palet.satir;
  for (let y = 0; y < palet.satir; y++) {
    // Kat döşemesi bandı.
    c.fillStyle = 'rgba(0,0,0,0.22)';
    c.fillRect(0, y * hh, W, 2);
    for (let x = 0; x < palet.kolon; x++) {
      const px = x * hw + hw * 0.12;
      const py = y * hh + hh * 0.18;
      const pw = hw * 0.76;
      const ph = hh * 0.64;
      const g = c.createLinearGradient(px, py, px + pw, py + ph);
      const camRenk = palet.cam[Math.floor(rnd() * palet.cam.length)];
      g.addColorStop(0, camRenk);
      g.addColorStop(1, '#1b232c');
      c.fillStyle = g;
      c.fillRect(px, py, pw, ph);
      // Gece: odaların yaklaşık üçte biri yanık; sıcak ve soğuk ışık karışık.
      const r = rnd();
      if (r < 0.26) {
        e.fillStyle = r < 0.18 ? `rgb(255,${200 + Math.floor(rnd() * 30)},${130 + Math.floor(rnd() * 40)})` : 'rgb(190,215,255)';
        e.globalAlpha = 0.55 + rnd() * 0.45;
        e.fillRect(px, py, pw, ph);
        e.globalAlpha = 1;
      }
    }
  }
  const doku = (cv, srgb) => {
    const t = new THREE.CanvasTexture(cv);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 4;
    return t;
  };
  return { map: doku(renk, true), emissiveMap: doku(isik, true) };
}

// Saydam zeminli yaprak kümesi dokusu: farklı yeşillerde 70 yaprak.
function yaprakDokusu(THREE, rnd) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 70; i++) {
    const x = 28 + rnd() * 200;
    const y = 28 + rnd() * 200;
    const a = rnd() * Math.PI * 2;
    const l = 14 + rnd() * 16;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    const ton = 0.62 + rnd() * 0.38;
    ctx.fillStyle = `rgb(${Math.round(120 * ton)},${Math.round(175 * ton)},${Math.round(80 * ton)})`;
    ctx.beginPath();
    ctx.ellipse(0, 0, l, l * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,60,20,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-l, 0);
    ctx.lineTo(l, 0);
    ctx.stroke();
    ctx.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// Yaprak kartlarından taç: elipsoit içinde rastgele yönlü kareler. Normaller taç merkezinden
// dışarı bakar, böylece kartlar düz levha gibi değil tek bir yaprak kütlesi gibi aydınlanır.
function tacGeometrisi(THREE, rnd, kartSayisi = 90) {
  const pos = [];
  const nor = [];
  const uv = [];
  const idx = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const merkez = new THREE.Vector3();
  const v = new THREE.Vector3();
  const koseler = [[-0.5, -0.5, 0, 0], [0.5, -0.5, 1, 0], [0.5, 0.5, 1, 1], [-0.5, 0.5, 0, 1]];
  for (let i = 0; i < kartSayisi; i++) {
    // Yüzeye yakın dağılım: taç içi boş kalır, dış kabuk dolu görünür.
    const yon = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize();
    merkez.copy(yon).multiplyScalar(0.55 + rnd() * 0.45);
    merkez.y *= 0.85;
    e.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
    q.setFromEuler(e);
    const boy = 0.75 + rnd() * 0.45;
    m.compose(merkez, q, new THREE.Vector3(boy, boy, boy));
    const taban = pos.length / 3;
    for (const [x, y, u, w] of koseler) {
      v.set(x, y, 0).applyMatrix4(m);
      pos.push(v.x, v.y, v.z);
      const n = v.clone().normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(u, w);
    }
    idx.push(taban, taban + 1, taban + 2, taban, taban + 2, taban + 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  return geo;
}

export function cevreKur(THREE, sahne) {
  const grup = new THREE.Group();
  const rnd = tohumlu(4630);
  const k = new THREE.Object3D();
  const mat = (renk, ek) => new THREE.MeshStandardMaterial(Object.assign({ color: renk, roughness: 0.85 }, ek || {}));
  // Doku seti varsa uygula; yoksa düz renk kalır.
  const dokulu = (renk, set, tx, ty, ek) => {
    const m = mat(renk, ek);
    const s = pbrSeti(set, tx, ty);
    if (s) {
      Object.assign(m, s);
      if (s.roughnessMap) m.roughness = 1;
      if (s.normalMap) m.normalScale.set(0.8, 0.8);
    }
    return m;
  };

  const zemin = new THREE.Mesh(new THREE.PlaneGeometry(340, 340), dokulu('#8d9095', 'asfalt', 70, 70));
  zemin.rotation.x = -Math.PI / 2;
  zemin.receiveShadow = true;
  grup.add(zemin);

  // Çim park ve yansıma havuzu.
  const park = new THREE.Mesh(new THREE.CylinderGeometry(28, 28.6, 0.14, 64), dokulu('#b9c7a4', 'cim', 9, 9));
  park.position.set(0, 0.07, 0);
  park.receiveShadow = true;
  grup.add(park);
  const havuz = new THREE.Mesh(
    new THREE.RingGeometry(16.8, 18.6, 96),
    new THREE.MeshPhysicalMaterial({ color: '#2f5874', roughness: 0.04, metalness: 0.1, clearcoat: 1, envMapIntensity: 1.4 }),
  );
  havuz.rotation.x = -Math.PI / 2;
  havuz.position.set(0, 0.155, 0);
  grup.add(havuz);

  // Taş meydan, yürüyüş yolları, bulvar ve kaldırım.
  const kaide = new THREE.Mesh(new THREE.BoxGeometry(25.5, 0.2, 25.5), dokulu('#ddd8cf', 'beton', 6, 6, { roughness: 0.72 }));
  kaide.position.set(0, 0.1, 0);
  kaide.receiveShadow = true;
  grup.add(kaide);
  const yolMat = dokulu('#cfcac1', 'beton', 14, 1);
  for (const [w, d] of [[68, 4.6], [4.6, 68]]) {
    const yol = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), yolMat);
    if (w < d) yol.material = dokulu('#cfcac1', 'beton', 1, 14);
    yol.position.set(0, 0.08, 0);
    yol.receiveShadow = true;
    grup.add(yol);
  }
  const bulvar = new THREE.Mesh(new THREE.BoxGeometry(160, 0.04, 8), dokulu('#5d6166', 'asfalt', 32, 1.6));
  bulvar.position.set(0, 0.02, 32);
  bulvar.receiveShadow = true;
  grup.add(bulvar);
  // Şerit çizgileri.
  const seritIm = new THREE.InstancedMesh(new THREE.BoxGeometry(2.2, 0.01, 0.14), mat('#e8e4d8', { roughness: 0.6 }), 36);
  for (let i = 0; i < 36; i++) {
    k.position.set(-78 + i * 4.5, 0.045, 32);
    k.scale.set(1, 1, 1);
    k.rotation.set(0, 0, 0);
    k.updateMatrix();
    seritIm.setMatrixAt(i, k.matrix);
  }
  grup.add(seritIm);

  // Ağaçlar: iki katmanlı düzensiz taç, her ağaçta farklı boy, dönüş ve yeşil tonu.
  const agaclar = [];
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2 + 0.12;
    const r = i % 2 === 0 ? 22.4 : 25.6;
    if (Math.abs(Math.cos(a)) < 0.14 || Math.abs(Math.sin(a)) < 0.14) continue;
    agaclar.push([Math.cos(a) * r, Math.sin(a) * r, 0.8 + rnd() * 0.45]);
  }
  for (let x = -70; x <= 70; x += 9) {
    if (Math.abs(x) < 6) continue;
    agaclar.push([x + rnd() * 2, 37.5, 0.7 + rnd() * 0.3]);
  }
  const gGeo = new THREE.CylinderGeometry(0.13, 0.22, 1, 7);
  gGeo.translate(0, 0.5, 0);
  const govdeIm = new THREE.InstancedMesh(gGeo, mat('#4a3a2e', { roughness: 0.95 }), agaclar.length);
  const tacMat = new THREE.MeshStandardMaterial({ map: yaprakDokusu(THREE, rnd), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.82 });
  const tac1 = new THREE.InstancedMesh(tacGeometrisi(THREE, rnd), tacMat, agaclar.length);
  const tac2 = new THREE.InstancedMesh(tacGeometrisi(THREE, rnd), tacMat, agaclar.length);
  const yesil = new THREE.Color();
  agaclar.forEach(([x, z, s], i) => {
    const ry = rnd() * Math.PI * 2;
    k.rotation.set(0, ry, 0);
    k.position.set(x, 0.14, z);
    k.scale.set(s, 2.2 * s, s);
    k.updateMatrix();
    govdeIm.setMatrixAt(i, k.matrix);
    k.position.set(x, 0.14 + 3.0 * s, z);
    k.scale.set(1.55 * s, 1.35 * s, 1.55 * s);
    k.updateMatrix();
    tac1.setMatrixAt(i, k.matrix);
    k.position.set(x + 0.45 * s, 0.14 + 3.9 * s, z - 0.3 * s);
    k.scale.set(1.05 * s, 0.95 * s, 1.05 * s);
    k.updateMatrix();
    tac2.setMatrixAt(i, k.matrix);
    yesil.setRGB(0.7 + rnd() * 0.3, 0.75 + rnd() * 0.25, 0.5 + rnd() * 0.35);
    tac1.setColorAt(i, yesil);
    yesil.multiplyScalar(1.08);
    tac2.setColorAt(i, yesil);
  });
  tac1.userData.aoDisi = true;
  tac2.userData.aoDisi = true;
  for (const im of [govdeIm, tac1, tac2]) {
    im.castShadow = true;
    im.receiveShadow = true;
    grup.add(im);
  }

  // Çalılar meydan kenarında.
  const calilar = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    if (Math.abs(Math.cos(a)) < 0.1 || Math.abs(Math.sin(a)) < 0.1) continue;
    calilar.push([Math.cos(a) * 14.2, Math.sin(a) * 14.2]);
  }
  const caliIm = new THREE.InstancedMesh(tacGeometrisi(THREE, rnd), tacMat, calilar.length);
  calilar.forEach(([x, z], i) => {
    k.rotation.set(0, rnd() * 6, 0);
    k.position.set(x, 0.45, z);
    k.scale.set(0.7 + rnd() * 0.3, 0.45, 0.7 + rnd() * 0.3);
    k.updateMatrix();
    caliIm.setMatrixAt(i, k.matrix);
    yesil.setRGB(0.55 + rnd() * 0.2, 0.65 + rnd() * 0.2, 0.45);
    caliIm.setColorAt(i, yesil);
  });
  caliIm.castShadow = true;
  caliIm.userData.aoDisi = true;
  grup.add(caliIm);

  // Şehir: yakın halka ve uzak halka. Üç cephe tipi, her tip ayrı InstancedMesh.
  const yakin = [
    [-44, -36, 10, 26, 10], [-28, -44, 11, 34, 11], [30, -40, 10, 30, 10],
    [46, -28, 12, 24, 12], [-50, 8, 10, 22, 11], [50, 12, 11, 28, 10],
    [-36, -58, 13, 42, 12], [10, -60, 12, 38, 12], [44, -52, 12, 36, 12],
    [-44, 50, 10, 20, 10], [44, 52, 11, 22, 10],
  ];
  const bloklar = [...yakin];
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rnd() * 0.12;
    const r = 82 + rnd() * 60;
    bloklar.push([Math.cos(a) * r, Math.sin(a) * r, 9 + rnd() * 9, 18 + rnd() * 52, 9 + rnd() * 9]);
  }
  const sehirMalzemeleri = [];
  const kutuGeo = new THREE.BoxGeometry(1, 1, 1);
  kutuGeo.translate(0, 0.5, 0);
  for (let tur = 0; tur < 3; tur++) {
    const liste = bloklar.filter((_, i) => i % 3 === tur);
    const d = cepheDokulari(THREE, tur, rnd);
    const m = new THREE.MeshStandardMaterial({
      map: d.map,
      emissiveMap: d.emissiveMap,
      emissive: '#ffffff',
      emissiveIntensity: 0,
      roughness: tur === 0 ? 0.28 : 0.6,
      metalness: tur === 0 ? 0.55 : 0.15,
    });
    sehirMalzemeleri.push(m);
    const im = new THREE.InstancedMesh(kutuGeo, m, liste.length);
    liste.forEach(([x, z, w, h, dd], i) => {
      k.rotation.set(0, 0, 0);
      k.position.set(x, 0, z);
      k.scale.set(w, h, dd);
      k.updateMatrix();
      im.setMatrixAt(i, k.matrix);
    });
    im.castShadow = true;
    im.receiveShadow = true;
    grup.add(im);
  }
  // Çatı makine daireleri.
  const catiIm = new THREE.InstancedMesh(kutuGeo, mat('#3a3f45', { roughness: 0.8 }), bloklar.length);
  bloklar.forEach(([x, z, w, h, dd], i) => {
    k.position.set(x + w * 0.12, h, z - dd * 0.1);
    k.scale.set(w * 0.4, 1.6, dd * 0.35);
    k.updateMatrix();
    catiIm.setMatrixAt(i, k.matrix);
  });
  grup.add(catiIm);

  // Sokak lambaları bulvar boyunca ve yürüyüş yollarında.
  const lambalar = [];
  for (let x = -66; x <= 66; x += 12) lambalar.push([x, 36.2]);
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    for (const d of [16.5, 26]) lambalar.push([a * d + b * 3, b * d + a * 3]);
  }
  const direkGeo = new THREE.CylinderGeometry(0.06, 0.09, 4.2, 6);
  direkGeo.translate(0, 2.1, 0);
  const direkIm = new THREE.InstancedMesh(direkGeo, mat('#2b2f34', { metalness: 0.6, roughness: 0.4 }), lambalar.length);
  const basMat = new THREE.MeshStandardMaterial({ color: '#d9d4c8', emissive: '#ffd59a', emissiveIntensity: 0, roughness: 0.4 });
  const basIm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.2, 12, 8), basMat, lambalar.length);
  const havuzMat = new THREE.MeshBasicMaterial({ map: parlamaDokusu(THREE, '#ffcf8a'), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  const havuzIm = new THREE.InstancedMesh(new THREE.PlaneGeometry(5, 5).rotateX(-Math.PI / 2), havuzMat, lambalar.length);
  lambalar.forEach(([x, z], i) => {
    k.rotation.set(0, 0, 0);
    k.scale.set(1, 1, 1);
    k.position.set(x, 0.1, z);
    k.updateMatrix();
    direkIm.setMatrixAt(i, k.matrix);
    k.position.set(x, 4.3, z);
    k.updateMatrix();
    basIm.setMatrixAt(i, k.matrix);
    k.position.set(x, 0.2, z);
    k.updateMatrix();
    havuzIm.setMatrixAt(i, k.matrix);
  });
  direkIm.castShadow = true;
  grup.add(direkIm, basIm, havuzIm);

  // Yıldızlar (yalnız gece ve alacakaranlıkta görünür).
  const yp = [];
  for (let i = 0; i < 900; i++) {
    const t = rnd() * Math.PI * 2;
    const p = 0.05 + rnd() * 0.42 * Math.PI;
    yp.push(Math.cos(t) * Math.cos(p) * 195, Math.sin(p) * 195 + 16, Math.sin(t) * Math.cos(p) * 195);
  }
  const yg = new THREE.BufferGeometry();
  yg.setAttribute('position', new THREE.Float32BufferAttribute(yp, 3));
  const yildizlar = new THREE.Points(yg, new THREE.PointsMaterial({ color: '#e6eefc', size: 0.55, transparent: true, opacity: 0.7, fog: false }));
  grup.add(yildizlar);

  function geceAyarla(gece) {
    for (const m of sehirMalzemeleri) m.emissiveIntensity = gece ? 1.25 : 0;
    basMat.emissiveIntensity = gece ? 6 : 0;
    havuzMat.opacity = gece ? 0.55 : 0;
  }

  sahne.add(grup);
  return { grup, yildizlar, geceAyarla };
}
