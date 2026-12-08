// Merkezi cam asansör şaftı: 2x2 çapraz duvarların tam kesişim noktasında (0, y, 0)
// lobiden en üst kata kadar yükselir, katlar arası evrak devrinde (I-04) ışıklı kapsülü taşır.

export function asansorKur(THREE, kok, toplamYuk) {
  const grup = new THREE.Group();
  const s = 1.52; // 3.04m x 3.04m merkezi cam asansör şaftı.

  const celikMat = new THREE.MeshStandardMaterial({ color: '#47505c', metalness: 0.72, roughness: 0.32 });
  const saftCamMat = new THREE.MeshPhysicalMaterial({
    color: '#d2e2f2',
    metalness: 0.1,
    roughness: 0.08,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  const raySeritMat = new THREE.MeshBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.35 });

  // 4 köşe çelik şaft kolonu.
  for (const [cx, cz] of [[-s, -s], [s, -s], [s, s], [-s, s]]) {
    const kolon = new THREE.Mesh(new THREE.BoxGeometry(0.16, toplamYuk, 0.16), celikMat);
    kolon.position.set(cx, toplamYuk / 2 + 0.2, cz);
    grup.add(kolon);
  }
  // 4 yüzlü şeffaf cam şaft duvarları (kabinin katlar arası hareketi her odadan görünür).
  const onCam = new THREE.Mesh(new THREE.BoxGeometry(s * 2, toplamYuk, 0.04), saftCamMat);
  onCam.position.set(0, toplamYuk / 2 + 0.2, s);
  const arkaCam = new THREE.Mesh(new THREE.BoxGeometry(s * 2, toplamYuk, 0.04), saftCamMat);
  arkaCam.position.set(0, toplamYuk / 2 + 0.2, -s);
  const sagCam = new THREE.Mesh(new THREE.BoxGeometry(0.04, toplamYuk, s * 2), saftCamMat);
  sagCam.position.set(s, toplamYuk / 2 + 0.2, 0);
  const solCam = new THREE.Mesh(new THREE.BoxGeometry(0.04, toplamYuk, s * 2), saftCamMat);
  solCam.position.set(-s, toplamYuk / 2 + 0.2, 0);
  grup.add(onCam, arkaCam, sagCam, solCam);

  // İç dikey kılavuz rayları.
  for (const rx of [-1.08, 1.08]) {
    const ray = new THREE.Mesh(new THREE.BoxGeometry(0.05, toplamYuk, 0.05), raySeritMat);
    ray.position.set(rx, toplamYuk / 2 + 0.2, 0);
    grup.add(ray);
  }

  // Merkezi cam asansör kabini.
  const kabin = new THREE.Group();
  kabin.position.set(0, 1.5, 0);
  const tabanMat = new THREE.MeshStandardMaterial({ color: '#2b323d', metalness: 0.55, roughness: 0.38 });
  const kabinCamMat = new THREE.MeshPhysicalMaterial({
    color: '#cfe3f5',
    metalness: 0.12,
    roughness: 0.06,
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const cerceveMat = new THREE.MeshBasicMaterial({ color: '#e6eef8' });

  const taban = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 2.2), tabanMat);
  taban.position.y = -1.02;
  const tavan = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.14, 2.2), tabanMat);
  tavan.position.y = 1.02;
  const kabinCam = new THREE.Mesh(new THREE.BoxGeometry(2.08, 1.9, 2.08), kabinCamMat);
  const tavanIsik = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 1.4), cerceveMat);
  tavanIsik.position.y = 0.93;

  // Evrak devri sırasında kabin içinde parlayan altın dosya.
  const evrak = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.1, 0.62),
    new THREE.MeshBasicMaterial({ color: '#e5b94c' }),
  );
  evrak.position.y = -0.15;
  evrak.visible = false;

  kabin.add(taban, tavan, kabinCam, tavanIsik, evrak);
  grup.add(kabin);
  kok.add(grup);

  let hareket = null;

  function devirBaslat(kaynakY, hedefY) {
    const basY = kaynakY === hedefY ? 1.45 : kaynakY + 1.45;
    hareket = { y0: basY, y1: hedefY + 1.45, gecen: 0, sure: 2.0 };
    kabin.position.y = hareket.y0;
    evrak.visible = true;
    cerceveMat.color.set('#f5cb5c');
    raySeritMat.color.set('#f5cb5c');
    raySeritMat.opacity = 0.75;
  }

  function guncelle(dt, t, hareketAzalt) {
    if (!hareket) return;
    hareket.gecen += hareketAzalt ? hareket.sure : dt;
    const p = Math.min(1, hareket.gecen / hareket.sure);
    const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
    kabin.position.y = hareket.y0 + (hareket.y1 - hareket.y0) * e;
    evrak.rotation.y = t * 3.0;
    evrak.position.y = -0.15 + Math.sin(t * 6) * 0.06;
    if (p >= 1) {
      hareket = null;
      evrak.visible = false;
      cerceveMat.color.set('#e6eef8');
      raySeritMat.color.set('#cbd5e1');
      raySeritMat.opacity = 0.35;
    }
  }

  return { devirBaslat, guncelle };
}
