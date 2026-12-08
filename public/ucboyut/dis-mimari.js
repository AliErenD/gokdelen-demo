// İkonik gerçek gökdelen dış cephe mimarisi:
// Çapraz çelik diagrid dış iskelet (Kristal Kule / Tornado Tower),
// yatay mimari güneş kırıcı kanatlar, kademeli yeşil gökyüzü terasları,
// açılı kristal cam taç, çatı helikopter pisti (H) ve ince kule iğnesi.
import { BINA_OLCU } from './bina-kur.js';

function helipadDokusu(THREE) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#333942';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#d9b44a';
  ctx.lineWidth = 10;
  ctx.beginPath(); ctx.arc(128, 128, 102, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = '#e5e7eb';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(128, 128, 84, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#f3f4f6';
  ctx.font = '800 108px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', 128, 134);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// Tek kat için 4 cepheyi saran çapraz çelik diagrid dış iskelet ve yatay güneş kırıcı çıtalar.
export function katDisIskeletKur({ THREE, BufferGeometryUtils, g, sira, alMat, finMat }) {
  const { W, D, H } = BINA_OLCU;
  const diagListe = [];
  const finListe = [];
  const yOrta = 0.32 + (H - 0.32) / 2;
  const yuk = H - 0.32;
  const adim = W / 4; // Her cephede 4 büyük elmas diagrid modülü.
  const boy = Math.hypot(adim / 2, yuk);
  const egim = Math.atan2(adim / 2, yuk);

  // 4 cephede çapraz çelik diagrid kirişleri (alt/üst katlarda elmas deseni tamamlar).
  const caprazEkle = (cx, cz, yatayX, ters) => {
    const bg = new THREE.BoxGeometry(0.11, boy, 0.13);
    const aci = ters ? -egim : egim;
    if (yatayX) bg.rotateZ(aci);
    else bg.rotateX(aci);
    bg.translate(cx, yOrta, cz);
    diagListe.push(bg);
  };

  for (let i = 0; i < 4; i++) {
    const bas = -W / 2 + i * adim;
    const sol = bas + adim * 0.25;
    const sag = bas + adim * 0.75;
    const cift = sira % 2 === 0;
    // Güney (+Z) ve Kuzey (-Z).
    for (const z of [D / 2 + 0.08, -D / 2 - 0.08]) {
      caprazEkle(sol, z, true, cift);
      caprazEkle(sag, z, true, !cift);
    }
    // Doğu (+X) ve Batı (-X).
    for (const x of [W / 2 + 0.08, -W / 2 - 0.08]) {
      caprazEkle(x, sol, false, cift);
      caprazEkle(x, sag, false, !cift);
    }
  }

  // Beyaz/gümüş mimari yatay güneş kırıcı kanatlar (brise-soleil).
  for (const fy of [0.22, H * 0.56]) {
    const on = new THREE.BoxGeometry(W + 0.62, 0.06, 0.24);
    on.translate(0, fy, D / 2 + 0.16);
    const arka = new THREE.BoxGeometry(W + 0.62, 0.06, 0.24);
    arka.translate(0, fy, -D / 2 - 0.16);
    const sag = new THREE.BoxGeometry(0.24, 0.06, D + 0.62);
    sag.translate(W / 2 + 0.16, fy, 0);
    const sol = new THREE.BoxGeometry(0.24, 0.06, D + 0.62);
    sol.translate(-W / 2 - 0.16, fy, 0);
    finListe.push(on, arka, sag, sol);
  }

  const grup = new THREE.Group();
  const diagGeo = BufferGeometryUtils.mergeGeometries(diagListe, false);
  for (const d of diagListe) d.dispose();
  grup.add(new THREE.Mesh(diagGeo, alMat));

  const finGeo = BufferGeometryUtils.mergeGeometries(finListe, false);
  for (const f of finListe) f.dispose();
  grup.add(new THREE.Mesh(finGeo, finMat));

  // Biyofilik yeşil gökyüzü terasları: orta ve üst kat geçişlerinde dış balkon yeşillikleri.
  if (sira === 1 || sira === 3 || sira === 6) {
    const bitkiMat = new THREE.MeshStandardMaterial({ color: '#3b6e45', roughness: 0.88 });
    const saksMat = new THREE.MeshStandardMaterial({ color: '#d4d0c8', roughness: 0.6 });
    const kenarlar = [
      [0, D / 2 + 0.42, W * 0.52, 0.45],
      [0, -D / 2 - 0.42, W * 0.52, 0.45],
      [W / 2 + 0.42, 0, 0.45, D * 0.52],
      [-W / 2 - 0.42, 0, 0.45, D * 0.52],
    ];
    for (const [bx, bz, bw, bd] of kenarlar) {
      const saksi = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.34, bd), saksMat);
      saksi.position.set(bx, 0.32, bz);
      const yesil = new THREE.Mesh(new THREE.BoxGeometry(bw * 0.92, 0.38, bd * 0.85), bitkiMat);
      yesil.position.set(bx, 0.62, bz);
      grup.add(saksi, yesil);
    }
  }

  g.add(grup);
  return grup;
}

// Çatı: açılı kristal cam taç (QNB Kristal Kule ilhamı), çatı bahçesi, helipad (H) ve kademeli kule iğnesi.
export function ikonikCatiKur({ THREE, cati, toplamYuk, M, tabelaDokusu }) {
  const { W, D } = BINA_OLCU;
  const gumuMat = new THREE.MeshStandardMaterial({ color: '#cfd6df', metalness: 0.55, roughness: 0.32 });
  const catiCamMat = new THREE.MeshPhysicalMaterial({
    color: '#9fc5e8',
    metalness: 0.25,
    roughness: 0.08,
    transparent: true,
    opacity: 0.42,
  });
  const yesilMat = new THREE.MeshStandardMaterial({ color: '#3d7046', roughness: 0.88 });

  // Ana çatı döşemesi ve gümüş parapet kenarları.
  const taban = new THREE.Mesh(new THREE.BoxGeometry(W + 0.7, 0.52, D + 0.7), M.spandrel);
  taban.position.set(0, toplamYuk + 0.26, 0);
  cati.add(taban);

  // Çatı çevresinde biyofilik yeşil bahçe şeritleri.
  for (const [x, z, w, d] of [
    [0, D / 2 - 0.4, W - 2.4, 0.9],
    [0, -D / 2 + 0.4, W - 2.4, 0.9],
    [-W / 2 + 0.4, 0, 0.9, D - 2.4],
  ]) {
    const cicek = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), yesilMat);
    cicek.position.set(x, toplamYuk + 0.72, z);
    cati.add(cicek);
  }

  // Açılı Kristal Cam Taç (Kuzey-Batı tarafından yükselip eğimli kesilen mimari taç).
  const tacYuk = 8.4;
  const tacKule = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 6.4, tacYuk, 4), catiCamMat);
  tacKule.rotation.y = Math.PI / 4;
  tacKule.position.set(-2.6, toplamYuk + 0.52 + tacYuk / 2, -2.4);
  cati.add(tacKule);

  // Kristal tacın gümüş çerçeve iskeleti.
  const tacKafes = new THREE.Mesh(
    new THREE.CylinderGeometry(3.26, 6.48, tacYuk + 0.08, 4),
    new THREE.MeshBasicMaterial({ color: '#b7c4d6', wireframe: true }),
  );
  tacKafes.rotation.y = Math.PI / 4;
  tacKafes.position.copy(tacKule.position);
  cati.add(tacKafes);

  // Kademeli mimari kule iğnesi (Burj ilhamı).
  const kademe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.85, 4.2, 8), gumuMat);
  kademe1.position.set(-2.6, toplamYuk + tacYuk + 2.4, -2.4);
  const igne = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.36, 7.6, 8), gumuMat);
  igne.position.set(-2.6, toplamYuk + tacYuk + 8.1, -2.4);
  cati.add(kademe1, igne);

  const anten = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#e53935' }),
  );
  anten.position.set(-2.6, toplamYuk + tacYuk + 12.0, -2.4);
  cati.add(anten);

  // Güney-Doğu çatı terasında gerçekçi Helikopter Pisti (Helipad H).
  const pistKaide = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.0, 0.36, 32), M.aluminyum);
  pistKaide.position.set(4.1, toplamYuk + 0.7, 3.8);
  const pistUst = new THREE.Mesh(
    new THREE.CylinderGeometry(3.65, 3.65, 0.04, 32),
    new THREE.MeshStandardMaterial({ map: helipadDokusu(THREE), roughness: 0.72 }),
  );
  pistUst.position.set(4.1, toplamYuk + 0.9, 3.8);
  cati.add(pistKaide, pistUst);

  // Çift yönlü sade kurumsal "GÖKDELEN" çatı tabelası.
  const tabDoku = tabelaDokusu(THREE, 'GÖKDELEN', '#dce6f2');
  const tabMat = new THREE.MeshBasicMaterial({ map: tabDoku, transparent: true });
  const tabOn = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.0), tabMat);
  tabOn.position.set(-1.0, toplamYuk + 1.85, D / 2 + 0.4);
  const tabArka = new THREE.Mesh(new THREE.PlaneGeometry(8.6, 2.0), tabMat);
  tabArka.rotation.y = Math.PI;
  tabArka.position.set(-1.0, toplamYuk + 1.85, -D / 2 - 0.4);
  cati.add(tabOn, tabArka);

  return { anten, toplamTacYuk: toplamYuk + tacYuk + 12.2 };
}
