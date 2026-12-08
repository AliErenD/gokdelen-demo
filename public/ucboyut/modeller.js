// Yerel CC0 3D model yükleyici, örneklemeli çizim (InstancedMesh) toplayıcısı,
// Ekip projesi araç maketi ve dış çevre peyzajı.
import { gunesPaneliDokusu, EKIP } from './dokular.js';
import { sehirCepheDokusu } from './malzemeler.js';

const MODEL_KOK = '/varliklar/modeller/';
const DOSYALAR = [
  ['masa', 'metal_office_desk.gltf', { en: 1.75, xUzun: true }],
  ['koltuk', 'modern_arm_chair_01.gltf', { boy: 0.85 }],
  ['kanepe', 'sofa_02.gltf', { en: 2.1, xUzun: true }],
  ['sehpa', 'coffee_table_round_01.gltf', { en: 0.9 }],
  ['dolap', 'drawer_cabinet.gltf', { boy: 1.25 }],
  ['raf', 'wooden_bookshelf_worn.gltf', { boy: 1.95, xUzun: true }],
  ['bitki', 'potted_plant_04.gltf', { boy: 1.25 }],
  ['lamba', 'desk_lamp_arm_01.gltf', { boy: 0.48 }],
];

function hazirla(THREE, nesne, olcu) {
  const v3 = new THREE.Vector3();
  nesne.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });
  const ic = new THREE.Group();
  ic.add(nesne);
  let b = new THREE.Box3().setFromObject(nesne);
  b.getSize(v3);
  if (olcu.xUzun && v3.z > v3.x) {
    nesne.rotation.y = Math.PI / 2;
    b = new THREE.Box3().setFromObject(nesne);
    b.getSize(v3);
  }
  const k = olcu.boy ? olcu.boy / v3.y : olcu.en / Math.max(v3.x, v3.z);
  nesne.scale.multiplyScalar(k);
  b = new THREE.Box3().setFromObject(nesne);
  const mrk = b.getCenter(new THREE.Vector3());
  nesne.position.x -= mrk.x;
  nesne.position.z -= mrk.z;
  nesne.position.y -= b.min.y;
  const sar = new THREE.Group();
  sar.add(ic);
  sar.updateMatrixWorld(true);
  // Örneklemeli çizim için her alt mesh'in yerel matrisini çıkar.
  const parcalar = [];
  sar.traverse((m) => {
    if (m.isMesh) {
      parcalar.push({
        geometri: m.geometry,
        malzeme: m.material,
        matris: m.matrixWorld.clone(),
      });
    }
  });
  sar.userData.boyut = b.getSize(new THREE.Vector3());
  sar.userData.parcalar = parcalar;
  return sar;
}

export async function modelleriYukle(THREE, GLTFLoader) {
  const yukleyici = new GLTFLoader();
  const yukle = (ad) =>
    new Promise((ok, red) => yukleyici.load(MODEL_KOK + ad, ok, undefined, red));
  const mobilyalar = await Promise.all(DOSYALAR.map(([, d]) => yukle(d)));
  const sablonlar = {};
  DOSYALAR.forEach(([ad, , olcu], i) => {
    sablonlar[ad] = hazirla(THREE, mobilyalar[i].scene, olcu);
  });
  return { sablonlar };
}

// Aynı mobilyanın tüm kopyalarını tek InstancedMesh kümesine toplar (P-01).
export function ornekToplayiciOlustur(THREE, sablonlar) {
  const kayitlar = new Map(); // sablonAdi -> Matrix4[]
  const kukla = new THREE.Object3D();

  function ekle(ad, x, y, z, ry = 0, olcek = 1) {
    if (sablonlar[ad] === undefined) return;
    kukla.position.set(x, y, z);
    kukla.rotation.set(0, ry, 0);
    kukla.scale.setScalar(olcek);
    kukla.updateMatrix();
    let liste = kayitlar.get(ad);
    if (liste === undefined) {
      liste = [];
      kayitlar.set(ad, liste);
    }
    liste.push(kukla.matrix.clone());
  }

  function kur(hedefGrup) {
    const birlesik = new THREE.Matrix4();
    const olusanlar = [];
    for (const [ad, matrisler] of kayitlar) {
      const parcalar = sablonlar[ad].userData.parcalar;
      for (const p of parcalar) {
        const im = new THREE.InstancedMesh(p.geometri, p.malzeme, matrisler.length);
        im.castShadow = true;
        im.receiveShadow = true;
        for (let i = 0; i < matrisler.length; i++) {
          birlesik.multiplyMatrices(matrisler[i], p.matris);
          im.setMatrixAt(i, birlesik);
        }
        im.instanceMatrix.needsUpdate = true;
        hedefGrup.add(im);
        olusanlar.push(im);
      }
    }
    return olusanlar;
  }

  return { ekle, kur };
}

// Gerçekçi dış çevre: dairesel yeşil peyzaj parkı, taş meydan, cadde ve pencereli şehir silueti.
export function cevreKur(THREE, sahne) {
  const grup = new THREE.Group();
  const zemin = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 340),
    new THREE.MeshStandardMaterial({ color: '#2b323b', roughness: 0.95 }),
  );
  zemin.rotation.x = -Math.PI / 2;
  zemin.receiveShadow = true;
  grup.add(zemin);

  const mat = (renk, ek) => new THREE.MeshStandardMaterial(Object.assign({ color: renk, roughness: 0.85 }, ek || {}));

  // Dairesel biyofilik peyzaj parkı ve yansıma havuzu kenarı (referans maket ve Burj meydanı ilhamı).
  const park = new THREE.Mesh(new THREE.CylinderGeometry(28, 28.6, 0.14, 48), mat('#436345', { roughness: 0.92 }));
  park.position.set(0, 0.07, 0);
  park.receiveShadow = true;
  grup.add(park);

  const havuz = new THREE.Mesh(
    new THREE.RingGeometry(16.8, 18.6, 48),
    new THREE.MeshStandardMaterial({ color: '#4d7ea0', roughness: 0.14, metalness: 0.35 }),
  );
  havuz.rotation.x = -Math.PI / 2;
  havuz.position.set(0, 0.155, 0);
  grup.add(havuz);

  // Kare kule etrafında açık renk taş meydan ve 4 yönlü yürüyüş yolları.
  const kaide = new THREE.Mesh(new THREE.BoxGeometry(25.5, 0.2, 25.5), mat('#c8c3ba', { roughness: 0.72 }));
  kaide.position.set(0, 0.1, 0);
  kaide.receiveShadow = true;
  grup.add(kaide);

  for (const [w, d] of [[68, 4.6], [4.6, 68]]) {
    const yol = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d), mat('#aba79f', { roughness: 0.8 }));
    yol.position.set(0, 0.08, 0);
    yol.receiveShadow = true;
    grup.add(yol);
  }

  // Ana şehir bulvarı.
  const bulvar = new THREE.Mesh(new THREE.BoxGeometry(160, 0.04, 8), mat('#242930', { roughness: 0.9 }));
  bulvar.position.set(0, 0.02, 32);
  bulvar.receiveShadow = true;
  grup.add(bulvar);

  // Dairesel park çevresinde katmanlı gerçekçi ağaçlar (InstancedMesh).
  const agacKonumlari = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.18;
    const r = i % 2 === 0 ? 22.5 : 25.5;
    if (Math.abs(Math.cos(a)) < 0.18 || Math.abs(Math.sin(a)) < 0.18) continue;
    agacKonumlari.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  const govdeIm = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.28, 1.8, 7), mat('#594333'), agacKonumlari.length);
  const tacIm = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1.45, 1), mat('#3a613e', { roughness: 0.9 }), agacKonumlari.length);
  govdeIm.castShadow = true;
  tacIm.castShadow = true;
  const k = new THREE.Object3D();
  agacKonumlari.forEach(([x, z], i) => {
    k.position.set(x, 1.0, z); k.scale.setScalar(1); k.updateMatrix(); govdeIm.setMatrixAt(i, k.matrix);
    k.position.set(x, 2.75, z); k.scale.set(1, 1.2, 1); k.updateMatrix(); tacIm.setMatrixAt(i, k.matrix);
  });
  grup.add(govdeIm, tacIm);

  // Çevre şehir kuleleri (gerçekçi pencere dokulu yüksek gökdelen silueti).
  const bloklar = [
    [-44, -36, 10, 26, 10], [-28, -44, 11, 34, 11], [30, -40, 10, 30, 10],
    [46, -28, 12, 24, 12], [-50, 8, 10, 22, 11], [50, 12, 11, 28, 10],
    [-36, -58, 13, 42, 12], [10, -60, 12, 38, 12], [44, -52, 12, 36, 12],
    [-44, 38, 10, 20, 10], [44, 40, 11, 22, 10],
  ];
  const sehirMat = new THREE.MeshStandardMaterial({ map: sehirCepheDokusu(THREE), roughness: 0.55, metalness: 0.25 });
  const sehirIm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sehirMat, bloklar.length);
  bloklar.forEach(([x, z, w, h, d], i) => {
    k.position.set(x, h / 2, z);
    k.scale.set(w, h, d);
    k.updateMatrix();
    sehirIm.setMatrixAt(i, k.matrix);
  });
  grup.add(sehirIm);

  // Yıldızlar (yalnız gece/alacakaranlıkta görünür).
  const yp = [];
  for (let i = 0; i < 550; i++) {
    const t = Math.random() * Math.PI * 2;
    const p = Math.random() * 0.44 * Math.PI;
    yp.push(Math.cos(t) * Math.cos(p) * 195, Math.sin(p) * 195 + 16, Math.sin(t) * Math.cos(p) * 195);
  }
  const yg = new THREE.BufferGeometry();
  yg.setAttribute('position', new THREE.Float32BufferAttribute(yp, 3));
  const yildizlar = new THREE.Points(yg, new THREE.PointsMaterial({ color: '#e6eefc', size: 0.5, transparent: true, opacity: 0.6 }));
  grup.add(yildizlar);

  sahne.add(grup);
  return { grup, yildizlar };
}

// Ekip projesi odası için stilize güneş enerjili araç sergi maketi.
export function aracMaketiKur(THREE) {
  const grup = new THREE.Group();
  // Karbon + altın çerçeveli sergi kaidesi.
  const kaide = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.14, 0.95),
    new THREE.MeshStandardMaterial({ color: EKIP.koyu, roughness: 0.5, metalness: 0.4 }),
  );
  kaide.position.y = 0.07;
  grup.add(kaide);
  const altinCerceve = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.035, 1.0),
    new THREE.MeshBasicMaterial({ color: EKIP.altin, toneMapped: false }),
  );
  altinCerceve.position.y = 0.145;
  grup.add(altinCerceve);

  // Katamaran düz fotovoltaik güneş paneli gövdesi.
  const panelDoku = gunesPaneliDokusu(THREE);
  const govde = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 0.11, 0.68),
    new THREE.MeshStandardMaterial({ map: panelDoku, roughness: 0.25, metalness: 0.65 }),
  );
  govde.position.y = 0.27;
  grup.add(govde);

  // Yan aerodinamik beyaz + altın yarış etek şeritleri.
  const seritMat = new THREE.MeshStandardMaterial({ color: EKIP.altin, roughness: 0.3, metalness: 0.5 });
  for (const sz of [-0.35, 0.35]) {
    const etek = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.06, 0.03), seritMat);
    etek.position.set(0, 0.24, sz);
    grup.add(etek);
  }
  // Damla biçimli beyaz kokpit kanopisi.
  const kanopi = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 16, 12),
    new THREE.MeshStandardMaterial({ color: '#f4f6fa', roughness: 0.2, metalness: 0.2 }),
  );
  kanopi.scale.set(1.85, 0.58, 0.72);
  kanopi.position.set(-0.08, 0.36, 0);
  grup.add(kanopi);
  const cam = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#111926', roughness: 0.1, metalness: 0.85 }),
  );
  cam.scale.set(1.45, 0.52, 0.64);
  cam.position.set(0.05, 0.37, 0);
  grup.add(cam);

  // Dört ince tekerlek.
  const tekMat = new THREE.MeshStandardMaterial({ color: '#181818', roughness: 0.8 });
  for (const [tx, tz] of [[-0.45, -0.33], [-0.45, 0.33], [0.46, -0.33], [0.46, 0.33]]) {
    const tek = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12), tekMat);
    tek.rotation.x = Math.PI / 2;
    tek.position.set(tx, 0.21, tz);
    grup.add(tek);
  }
  return grup;
}
