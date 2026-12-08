// Gerçek zamanlı gün döngüsü ve gökyüzü atmosferi: Otomatik, Gündüz, Gün batımı, Gece.

const ATMOSFER_ANAHTAR = 'gokdelen-atmosfer';

const PROFILLER = {
  sabah: {
    gok: '#8db8e2',
    sis: '#a8cae8',
    hemiUst: '#e8f3ff',
    hemiAlt: '#6c727a',
    hemiGuc: 1.25,
    gunesRenk: '#fff0d6',
    gunesGuc: 2.1,
    pozlama: 1.18,
    yildiz: false,
  },
  oglen: {
    gok: '#78b0e2',
    sis: '#9ec5e6',
    hemiUst: '#f0f7ff',
    hemiAlt: '#727982',
    hemiGuc: 1.35,
    gunesRenk: '#fff9eb',
    gunesGuc: 2.25,
    pozlama: 1.2,
    yildiz: false,
  },
  gunbatimi: {
    gok: '#3b4f78',
    sis: '#6e657c',
    hemiUst: '#f7c299',
    hemiAlt: '#3b3c4d',
    hemiGuc: 1.05,
    gunesRenk: '#ffac75',
    gunesGuc: 2.05,
    pozlama: 1.18,
    yildiz: true,
  },
  gece: {
    gok: '#142038',
    sis: '#182640',
    hemiUst: '#9ab4de',
    hemiAlt: '#2b3446',
    hemiGuc: 0.92,
    gunesRenk: '#dce6f7',
    gunesGuc: 1.75,
    pozlama: 1.18,
    yildiz: true,
  },
};

export function kayitliAtmosfer() {
  try {
    const a = localStorage.getItem(ATMOSFER_ANAHTAR);
    return a === 'gunduz' || a === 'gunbatimi' || a === 'gece' ? a : 'otomatik';
  } catch {
    return 'otomatik';
  }
}

function saatProfiliBul(mod) {
  if (mod === 'gunduz') return PROFILLER.oglen;
  if (mod === 'gunbatimi') return PROFILLER.gunbatimi;
  if (mod === 'gece') return PROFILLER.gece;
  const saat = new Date().getHours();
  if (saat >= 6 && saat < 11) return PROFILLER.sabah;
  if (saat >= 11 && saat < 17) return PROFILLER.oglen;
  if (saat >= 17 && saat < 20) return PROFILLER.gunbatimi;
  return PROFILLER.gece;
}

export function atmosferSistemiKur({ scene, renderer, hemiIsik, ayIsigi, yildizlar }) {
  let mod = kayitliAtmosfer();
  let sonSaat = -1;

  function uygula() {
    const p = saatProfiliBul(mod);
    scene.background.set(p.gok);
    if (scene.fog) scene.fog.color.set(p.sis);
    hemiIsik.color.set(p.hemiUst);
    hemiIsik.groundColor.set(p.hemiAlt);
    hemiIsik.intensity = p.hemiGuc;
    ayIsigi.color.set(p.gunesRenk);
    ayIsigi.intensity = p.gunesGuc;
    renderer.toneMappingExposure = p.pozlama;
    if (yildizlar) yildizlar.visible = p.yildiz;
  }

  function ayarla(yeniMod) {
    mod = yeniMod === 'gunduz' || yeniMod === 'gunbatimi' || yeniMod === 'gece' ? yeniMod : 'otomatik';
    try { localStorage.setItem(ATMOSFER_ANAHTAR, mod); } catch { /* depolama kapalı */ }
    sonSaat = new Date().getHours();
    uygula();
  }

  function periyodikKontrol() {
    if (mod !== 'otomatik') return;
    const simdiSaat = new Date().getHours();
    if (simdiSaat !== sonSaat) {
      sonSaat = simdiSaat;
      uygula();
    }
  }

  uygula();
  return { ayarla, periyodikKontrol, modAl: () => mod };
}
