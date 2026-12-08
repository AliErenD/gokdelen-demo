// 3D canlı veri efektleri: kitaplıktan/hafızadan masaya dosya okuma ışık akışı (C-07)
// ve görev bitince masadan mavi Çıktılar Arşivi dolabına rapor dosyası uçuşu (I-02).

const ENFAZLA_UCUS = 24;
const MASA_BASINA_SINIR = 3;

export function efektSistemiKur(THREE, scene) {
  const grup = new THREE.Group();
  scene.add(grup);

  const kagitGeo = new THREE.BoxGeometry(0.22, 0.03, 0.28);
  const dosyaGeo = new THREE.BoxGeometry(0.32, 0.05, 0.24);
  const izGeo = new THREE.SphereGeometry(0.045, 6, 6);

  const ucuslar = [];
  const parlamalar = [];

  function paketEkle({ baslangic, hedef, renk, dosyaMi, anahtar, dolapParlama }) {
    if (ucuslar.length >= ENFAZLA_UCUS) return;
    if (anahtar) {
      let say = 0;
      for (const u of ucuslar) if (u.anahtar === anahtar) say += 1;
      if (say >= MASA_BASINA_SINIR) return;
    }
    const orta = baslangic.clone().lerp(hedef, 0.5);
    orta.y = Math.max(baslangic.y, hedef.y) + (dosyaMi ? 1.35 : 0.95);
    const egri = new THREE.QuadraticBezierCurve3(baslangic.clone(), orta, hedef.clone());

    const anaMat = new THREE.MeshBasicMaterial({
      color: renk,
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
    });
    const izMat = new THREE.MeshBasicMaterial({
      color: renk,
      transparent: true,
      opacity: 0.55,
      toneMapped: false,
    });

    const mesh = new THREE.Mesh(dosyaMi ? dosyaGeo : kagitGeo, anaMat);
    const iz = new THREE.Mesh(izGeo, izMat);
    mesh.position.copy(baslangic);
    iz.position.copy(baslangic);
    grup.add(mesh, iz);

    ucuslar.push({
      mesh,
      iz,
      anaMat,
      izMat,
      egri,
      gecen: 0,
      sure: dosyaMi ? 1.25 : 0.95,
      anahtar: anahtar || '',
      dolapParlama: dolapParlama || null,
    });
  }

  function okumaAkisiTetikle(baslangic, hedef, renk = '#5fd8ff', anahtar = '') {
    if (!baslangic || !hedef) return;
    paketEkle({ baslangic, hedef, renk, dosyaMi: false, anahtar });
  }

  function ciktiAkisiTetikle(baslangic, hedef, dolapParlama = null) {
    if (!baslangic || !hedef) return;
    paketEkle({ baslangic, hedef, renk: '#5aa9ff', dosyaMi: true, anahtar: '', dolapParlama });
  }

  function guncelle(dt, hareketAzalt) {
    for (let i = ucuslar.length - 1; i >= 0; i--) {
      const u = ucuslar[i];
      u.gecen += hareketAzalt ? u.sure : dt;
      const p = Math.min(1, u.gecen / u.sure);
      const yum = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;

      u.egri.getPoint(yum, u.mesh.position);
      u.mesh.rotation.y += dt * 4.2;
      u.mesh.rotation.x = Math.sin(p * Math.PI) * 0.45;

      const izP = Math.max(0, yum - 0.08);
      u.egri.getPoint(izP, u.iz.position);

      const opak = p > 0.82 ? (1 - p) / 0.18 : 1;
      u.anaMat.opacity = Math.max(0, opak * 0.95);
      u.izMat.opacity = Math.max(0, opak * 0.55);

      if (p >= 1) {
        if (u.dolapParlama) parlamalar.push({ mesh: u.dolapParlama, gecen: 0 });
        grup.remove(u.mesh, u.iz);
        u.anaMat.dispose();
        u.izMat.dispose();
        ucuslar.splice(i, 1);
      }
    }

    for (let i = parlamalar.length - 1; i >= 0; i--) {
      const pr = parlamalar[i];
      pr.gecen += dt;
      const p = Math.min(1, pr.gecen / 1.1);
      if (pr.mesh.material) {
        pr.mesh.material.opacity = 0.52 + Math.sin(p * Math.PI) * 0.45;
      }
      if (p >= 1) {
        if (pr.mesh.material) pr.mesh.material.opacity = 0.52;
        parlamalar.splice(i, 1);
      }
    }
  }

  function temizle() {
    for (const u of ucuslar) {
      grup.remove(u.mesh, u.iz);
      u.anaMat.dispose();
      u.izMat.dispose();
    }
    ucuslar.length = 0;
    parlamalar.length = 0;
  }

  return { okumaAkisiTetikle, ciktiAkisiTetikle, guncelle, temizle };
}
