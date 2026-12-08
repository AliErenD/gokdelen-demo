// Kamera yönetimi: dış yörünge, ilk girişte 2 sn Bezier uçuşu, içeride anlık
// CCTV kanal geçişi (K-04), omuz kamerası (K-02), kuşbakışı (K-07) ve kısayollar (K-05).
import { BINA_OLCU } from './bina-kur.js';

const YAW_SINIR = 1.15;
const PITCH_ALT = -0.52;
const PITCH_UST = 0.42;

function yumusak(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function kameraNoktalari(THREE, kayit) {
  const { H } = BINA_OLCU;
  const { y0, sx, sz } = kayit;
  return [
    {
      ad: 'ODA KÖŞESİ',
      poz: new THREE.Vector3(sx * 9.25, y0 + H - 0.52, sz * 9.25),
      bak: new THREE.Vector3(sx * 2.4, y0 + 0.85, sz * 2.4),
      fov: 62,
    },
    {
      ad: 'İÇ AÇI',
      poz: new THREE.Vector3(sx * 1.45, y0 + H - 0.55, sz * 9.15),
      bak: new THREE.Vector3(sx * 6.8, y0 + 0.85, sz * 2.8),
      fov: 62,
    },
    {
      ad: 'KUŞBAKIŞI',
      poz: new THREE.Vector3(0, y0 + 23.5, 14.5),
      bak: new THREE.Vector3(0, y0 + 0.4, 0),
      fov: 45,
      kusbakisi: true,
    },
  ];
}

export function kameraSistemiKur(secenek) {
  const { THREE, camera, controls, domElement, ses, hareketAzalt, degisimBildir } = secenek;
  let mod = 'bina'; // 'bina' | 'ucus' | 'kamera' | 'omuz'
  let aktifKatId = null;
  let kamNo = 0;
  let ucus = null;
  let yaw = 0;
  let pitch = 0;
  let elle = false;
  let surukle = null;
  let flas = 0;

  const binaPoz = new THREE.Vector3(28, 18, 32);
  const binaHedef = new THREE.Vector3(0, 8, 0);
  const bakNoktasi = new THREE.Vector3();
  const omuzPoz = new THREE.Vector3();
  const omuzBak = new THREE.Vector3();
  let ilkDisKonumlandirildi = false;

  function noktaBul(katKayitlari, katId, no) {
    if (katId === '__lobi__') {
      return {
        ad: 'LOBİ KAMERA',
        poz: new THREE.Vector3(-BINA_OLCU.W / 2 + 1.0, BINA_OLCU.LOBI - 0.6, BINA_OLCU.D / 2 - 0.8),
        bak: new THREE.Vector3(2.2, 1.5, -BINA_OLCU.D / 2 + 0.5),
        fov: 58,
      };
    }
    const kayit = katKayitlari.find((k) => k.kat.id === katId);
    if (!kayit) return null;
    const noktalar = kameraNoktalari(THREE, kayit);
    return noktalar[no % noktalar.length];
  }

  function ucusBaslat(pozBit, bakBit, fovBit, sure, tSimdi, bitince) {
    if (hareketAzalt() || sure <= 0.05) {
      camera.position.copy(pozBit);
      bakNoktasi.copy(bakBit);
      camera.fov = fovBit;
      camera.updateProjectionMatrix();
      camera.lookAt(bakNoktasi);
      bitince();
      return;
    }
    const p0 = camera.position.clone();
    const b0 = mod === 'bina' ? controls.target.clone() : bakNoktasi.clone();
    const ara = p0.clone().lerp(pozBit, 0.5);
    const disari = new THREE.Vector3(pozBit.x, 0, pozBit.z).normalize().multiplyScalar(6.5);
    ara.add(disari);
    ara.y = Math.max(p0.y, pozBit.y) + 1.8;
    ucus = { p0, ara, p1: pozBit.clone(), b0, b1: bakBit.clone(), f0: camera.fov, f1: fovBit, t0: tSimdi, sure, bitince };
  }

  function gorunurlukUygula(binaVeri) {
    if (!binaVeri) return;
    const kusbakisi = (mod === 'kamera' || mod === 'ucus') && kamNo === 2 && aktifKatId !== '__lobi__';
    const aktifKayit = binaVeri.katKayitlari.find((k) => k.kat.id === aktifKatId) || null;
    const aktifFiz = aktifKayit ? aktifKayit.fizikselSira : -1;
    binaVeri.cati.visible = !kusbakisi;
    for (const fk of binaVeri.fizikselKatlar || []) {
      if (kusbakisi && aktifFiz >= 0) {
        fk.grup.visible = fk.sira <= aktifFiz;
        const gizle = fk.sira === aktifFiz;
        if (fk.dikmeMesh) fk.dikmeMesh.visible = !gizle;
        if (fk.disIskelet) fk.disIskelet.visible = !gizle;
        if (fk.disCamlar) for (const c of fk.disCamlar) c.visible = !gizle;
      } else {
        fk.grup.visible = true;
        if (fk.dikmeMesh) fk.dikmeMesh.visible = true;
        if (fk.disIskelet) fk.disIskelet.visible = true;
        if (fk.disCamlar) for (const c of fk.disCamlar) c.visible = true;
      }
    }
    if (aktifKayit) {
      binaVeri.aktifKatIsigi.position.set(aktifKayit.sx * 5.0, aktifKayit.y0 + 3.0, aktifKayit.sz * 5.0);
    } else {
      binaVeri.aktifKatIsigi.position.set(0, BINA_OLCU.LOBI - 0.8, 3.0);
    }
  }

  function kataGir(binaVeri, katId, no = 0, tSimdi = 0) {
    const nokta = noktaBul(binaVeri.katKayitlari, katId, no);
    if (!nokta) return;
    const disardan = mod === 'bina';
    if (disardan) {
      binaPoz.copy(camera.position);
      binaHedef.copy(controls.target);
    }
    aktifKatId = katId;
    kamNo = katId === '__lobi__' ? 0 : no % 3;
    yaw = 0;
    pitch = 0;
    elle = false;
    controls.enabled = false;
    controls.autoRotate = false;
    ses.kameraTik();

    if (disardan && !hareketAzalt()) {
      // İlk girişte 2 saniyelik sinematik uçuş (kullanıcı seçimi A3).
      mod = 'ucus';
      gorunurlukUygula(binaVeri);
      degisimBildir();
      ucusBaslat(nokta.poz, nokta.bak, nokta.fov, 2.0, tSimdi, () => {
        mod = 'kamera';
        bakNoktasi.copy(nokta.bak);
        gorunurlukUygula(binaVeri);
        degisimBildir();
      });
    } else {
      // İçeride katlar ve kameralar arası anlık CCTV kanal geçişi (K-04).
      ucus = null;
      mod = 'kamera';
      flas = 1;
      camera.position.copy(nokta.poz);
      bakNoktasi.copy(nokta.bak);
      camera.fov = nokta.fov;
      camera.updateProjectionMatrix();
      camera.lookAt(bakNoktasi);
      gorunurlukUygula(binaVeri);
      degisimBildir();
    }
  }

  function binayaDon(binaVeri, tSimdi = 0) {
    if (mod === 'bina') return;
    ses.kameraTik();
    kamNo = 0;
    aktifKatId = null;
    mod = 'ucus';
    gorunurlukUygula(binaVeri);
    degisimBildir();
    ucusBaslat(binaPoz, binaHedef, 36, 1.4, tSimdi, () => {
      mod = 'bina';
      controls.target.copy(binaHedef);
      controls.enabled = true;
      gorunurlukUygula(binaVeri);
      degisimBildir();
    });
  }

  // Seçili robotun masasına omuz kamerasıyla yaklaşır (K-02, tüm 4 cephede doğru yön).
  function masaOdakla(binaVeri, robot, tSimdi = 0) {
    const dunya = new THREE.Vector3();
    robot.kok.getWorldPosition(dunya);
    const yuz = robot.evYuz || 0;
    const fx = Math.sin(yuz);
    const fz = Math.cos(yuz);
    const rx = Math.cos(yuz);
    const rz = -Math.sin(yuz);
    aktifKatId = robot.katId;
    omuzPoz.set(dunya.x - fx * 1.9 + rx * 0.85, dunya.y + 1.55, dunya.z - fz * 1.9 + rz * 0.85);
    omuzBak.set(dunya.x + fx * 0.7, dunya.y + 0.95, dunya.z + fz * 0.7);
    controls.enabled = false;
    controls.autoRotate = false;
    ses.kameraTik();
    mod = 'ucus';
    gorunurlukUygula(binaVeri);
    ucusBaslat(omuzPoz, omuzBak, 48, 0.55, tSimdi, () => {
      mod = 'omuz';
      bakNoktasi.copy(omuzBak);
      degisimBildir();
    });
  }

  // Fare sürükleme, tekerlek ve çift tıkla CCTV kontrolü.
  domElement.addEventListener('pointerdown', (e) => {
    controls.autoRotate = false;
    if (mod !== 'kamera') return;
    surukle = { x: e.clientX, y: e.clientY, yaw, pitch };
    domElement.setPointerCapture(e.pointerId);
  });
  domElement.addEventListener('pointermove', (e) => {
    if (!surukle || mod !== 'kamera') return;
    const dx = e.clientX - surukle.x;
    const dy = e.clientY - surukle.y;
    if (Math.hypot(dx, dy) < 3 && !elle) return;
    elle = true;
    yaw = Math.max(-YAW_SINIR, Math.min(YAW_SINIR, surukle.yaw + dx * 0.004));
    pitch = Math.max(PITCH_ALT, Math.min(PITCH_UST, surukle.pitch + dy * 0.003));
  });
  domElement.addEventListener('pointerup', () => { surukle = null; });
  domElement.addEventListener('wheel', (e) => {
    if (mod !== 'kamera' && mod !== 'omuz') return;
    e.preventDefault();
    camera.fov = Math.max(26, Math.min(76, camera.fov * (e.deltaY < 0 ? 0.93 : 1.07)));
    camera.updateProjectionMatrix();
  }, { passive: false });
  domElement.addEventListener('dblclick', () => {
    if (mod === 'kamera') {
      elle = false;
      yaw = 0;
      pitch = 0;
      camera.fov = kamNo === 2 ? 45 : 62;
      camera.updateProjectionMatrix();
    }
  });

  function okTusu(tus) {
    if (mod !== 'kamera') return false;
    const adim = 0.08;
    if (tus === 'ArrowLeft') yaw = Math.min(YAW_SINIR, yaw + adim);
    else if (tus === 'ArrowRight') yaw = Math.max(-YAW_SINIR, yaw - adim);
    else if (tus === 'ArrowUp') pitch = Math.min(PITCH_UST, pitch + adim);
    else if (tus === 'ArrowDown') pitch = Math.max(PITCH_ALT, pitch - adim);
    else return false;
    elle = true;
    return true;
  }

  function guncelle(dt, t) {
    if (flas > 0) flas = Math.max(0, flas - dt * 5.5);
    if (ucus) {
      const u = Math.min(1, (t - ucus.t0) / ucus.sure);
      const e = yumusak(u);
      const a = 1 - e;
      camera.position.set(
        a * a * ucus.p0.x + 2 * a * e * ucus.ara.x + e * e * ucus.p1.x,
        a * a * ucus.p0.y + 2 * a * e * ucus.ara.y + e * e * ucus.p1.y,
        a * a * ucus.p0.z + 2 * a * e * ucus.ara.z + e * e * ucus.p1.z,
      );
      bakNoktasi.lerpVectors(ucus.b0, ucus.b1, e);
      camera.fov = ucus.f0 + (ucus.f1 - ucus.f0) * e;
      camera.updateProjectionMatrix();
      camera.lookAt(bakNoktasi);
      if (u >= 1) {
        const f = ucus.bitince;
        ucus = null;
        f();
      }
      return;
    }
    if (mod === 'kamera') {
      const yon = bakNoktasi.clone().sub(camera.position);
      const otomatikSalinim = hareketAzalt() || kamNo === 2 ? 0 : Math.sin(t * 0.22) * 0.14;
      yon.applyAxisAngle(new THREE.Vector3(0, 1, 0), elle ? yaw : otomatikSalinim);
      const sag = new THREE.Vector3().crossVectors(yon, new THREE.Vector3(0, 1, 0)).normalize();
      yon.applyAxisAngle(sag, elle ? pitch : 0);
      camera.lookAt(camera.position.clone().add(yon));
    } else if (mod === 'omuz') {
      camera.lookAt(bakNoktasi);
    } else {
      controls.update();
    }
  }

  function disHedefAyarla(ortaY, toplamYuk = 20) {
    const mesafe = Math.max(42, (toplamYuk + 7) * 1.62);
    binaHedef.set(0, ortaY, 0);
    binaPoz.set(mesafe * 0.58, ortaY + Math.max(4, toplamYuk * 0.14), mesafe * 0.8);
    controls.maxDistance = Math.max(110, mesafe * 2.1);
    if (mod === 'bina') {
      controls.target.set(0, ortaY, 0);
      if (!ilkDisKonumlandirildi) {
        camera.position.copy(binaPoz);
        ilkDisKonumlandirildi = true;
      }
      controls.update();
    }
  }

  function kameraNoktasiAl(binaVeri, katId, no = 0) {
    if (!binaVeri) return null;
    return noktaBul(binaVeri.katKayitlari, katId, no);
  }

  return {
    kataGir,
    binayaDon,
    masaOdakla,
    okTusu,
    guncelle,
    disHedefAyarla,
    kameraNoktasiAl,
    modAl: () => mod,
    aktifKatAl: () => aktifKatId,
    kamNoAl: () => kamNo,
    elleMi: () => elle,
    flasAl: () => flas,
  };
}
