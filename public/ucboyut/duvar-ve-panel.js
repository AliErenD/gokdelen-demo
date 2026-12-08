// 2x2 güvenlik kamerası duvarı çizici (K-01) ve inceleme paneli masa koreografisi (C-04).
import { BINA_OLCU } from './bina-kur.js';

export function panelKoreografiEsitle(binaVeri, durum, robotSistemi) {
  for (const k of binaVeri.katKayitlari) {
    let aktifPanelId = null;
    for (const g of durum.gorevler.values()) {
      if (g.katId === k.kat.id && g.panelId !== null && (g.durum === 'calisiyor' || g.durum === 'sirada')) {
        aktifPanelId = g.panelId;
        break;
      }
    }
    if (aktifPanelId !== null) {
      const panelGorevleri = [...durum.gorevler.values()]
        .filter((g) => g.panelId === aktifPanelId)
        .sort((a, b) => a.olusturma - b.olusturma);
      const uyeGorev = new Map();
      for (const g of panelGorevleri) uyeGorev.set(g.calisan, g);
      let koltukIdx = 0;
      for (const rob of k.robotlar) {
        const pg = uyeGorev.get(rob.ad);
        if (pg && koltukIdx < k.toplantiKoltuklari.length) {
          const ozetleyiciMi = pg.ustGorevId !== null;
          robotSistemi.panelHedefAyarla(rob, k.toplantiKoltuklari[koltukIdx], ozetleyiciMi);
          if (k.toplantiKagitlari[koltukIdx]) k.toplantiKagitlari[koltukIdx].visible = pg.durum === 'bitti';
          koltukIdx += 1;
        } else {
          robotSistemi.panelHedefAyarla(rob, null, false);
        }
      }
      for (let i = koltukIdx; i < k.toplantiKagitlari.length; i++) k.toplantiKagitlari[i].visible = false;
      if (k.toplantiAltinHalka) k.toplantiAltinHalka.visible = true;
    } else {
      for (const rob of k.robotlar) robotSistemi.panelHedefAyarla(rob, null, false);
      for (const kagit of k.toplantiKagitlari) kagit.visible = false;
      if (k.toplantiAltinHalka) k.toplantiAltinHalka.visible = false;
    }
  }
}

export function duvarCizimYap(secenek) {
  const { THREE, renderer, scene, duvarKamera, binaVeri, kameraYoneticisi, kap, ogeler, t, hareketAzalt } = secenek;
  const w = Math.max(1, kap.clientWidth);
  const h = Math.max(1, kap.clientHeight);
  const hw = Math.floor(w / 2);
  const hh = Math.floor(h / 2);

  binaVeri.cati.visible = true;
  for (const fk of binaVeri.fizikselKatlar || []) {
    fk.grup.visible = true;
    if (fk.dikmeMesh) fk.dikmeMesh.visible = true;
    if (fk.disIskelet) fk.disIskelet.visible = true;
    if (fk.disCamlar) for (const c of fk.disCamlar) c.visible = true;
  }

  renderer.setScissorTest(true);
  const bolgeler = [
    [0, hh, hw, h - hh],
    [hw, hh, w - hw, h - hh],
    [0, 0, hw, hh],
    [hw, 0, w - hw, hh],
  ];
  for (let i = 0; i < 4; i++) {
    const [vx, vy, vw, vh] = bolgeler[i];
    renderer.setViewport(vx, vy, vw, vh);
    renderer.setScissor(vx, vy, vw, vh);
    const oge = ogeler[i];
    if (!oge) {
      renderer.clear();
      continue;
    }
    const nokta = kameraYoneticisi.kameraNoktasiAl(binaVeri, oge.id, 0);
    if (!nokta) continue;
    const kayit = binaVeri.katKayitlari.find((k) => k.kat.id === oge.id);
    binaVeri.aktifKatIsigi.position.set(kayit ? kayit.sx * 5.0 : 0, kayit ? kayit.y0 + 3.0 : BINA_OLCU.LOBI - 0.8, kayit ? kayit.sz * 5.0 : 3.0);
    duvarKamera.aspect = vw / Math.max(1, vh);
    duvarKamera.fov = nokta.fov;
    duvarKamera.position.copy(nokta.poz);
    const yon = nokta.bak.clone().sub(nokta.poz);
    if (!hareketAzalt) yon.applyAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(t * 0.22 + i * 1.4) * 0.11);
    duvarKamera.lookAt(nokta.poz.clone().add(yon));
    duvarKamera.updateProjectionMatrix();
    renderer.render(scene, duvarKamera);
  }
  renderer.setScissorTest(false);
  renderer.setViewport(0, 0, w, h);
}

// Kuyruk sıra numaraları (C-05) ve masa yanı canlı harcama oranı (C-06).
export function siraHaritasiKur(gorevler) {
  const bekleyen = [...gorevler.values()]
    .filter((g) => g.durum === 'sirada')
    .sort((a, b) => a.olusturma - b.olusturma);
  const harita = new Map();
  bekleyen.forEach((g, i) => harita.set(g.id, i + 1));
  return harita;
}

export function gorevYukBilgisi(g, canliMetin, butceUsd, siraHaritasi) {
  if (!g) return { siraNo: 0, yukOrani: 0.08, butceAsimi: false };
  const siraNo = g.durum === 'sirada' ? (siraHaritasi.get(g.id) || 0) : 0;
  const sinir = Number(butceUsd) > 0 ? Number(butceUsd) : 2;
  if (g.durum === 'calisiyor') {
    const gecenSn = Math.max(0, (Date.now() - (g.baslama || g.olusturma)) / 1000);
    const metinBoy = (canliMetin || '').length;
    const yukOrani = Math.min(0.92, 0.16 + gecenSn / 180 + metinBoy / 16000);
    return { siraNo, yukOrani, butceAsimi: gecenSn > 240 };
  }
  if (g.durum === 'bitti') {
    const oran = typeof g.maliyetUsd === 'number' ? g.maliyetUsd / sinir : 0.35;
    return { siraNo: 0, yukOrani: Math.max(0.15, Math.min(1, oran)), butceAsimi: oran >= 0.8 };
  }
  return { siraNo, yukOrani: g.durum === 'sirada' ? 0.2 : 0.08, butceAsimi: g.durum === 'hata' };
}
