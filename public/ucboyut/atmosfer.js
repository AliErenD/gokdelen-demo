// Gerçek zamanlı gün döngüsü ve gökyüzü atmosferi: Otomatik, Gündüz, Gün batımı, Gece.

const ATMOSFER_ANAHTAR = 'gokdelen-atmosfer';

const PROFILLER = {
  sabah: {
    yukseklik: 16, bulaniklik: 6, rayleigh: 1.8, ortamGuc: 0.55, gece: false,
    gok: '#8db8e2',
    sis: '#b9cde0',
    hemiUst: '#e8f3ff',
    hemiAlt: '#6c727a',
    hemiGuc: 0.42,
    gunesRenk: '#fff0d6',
    gunesGuc: 2.7,
    pozlama: 0.85,
    yildiz: false,
  },
  oglen: {
    yukseklik: 52, bulaniklik: 3.5, rayleigh: 1.2, ortamGuc: 0.65, gece: false,
    gok: '#78b0e2',
    sis: '#b4cbe2',
    hemiUst: '#f0f7ff',
    hemiAlt: '#727982',
    hemiGuc: 0.45,
    gunesRenk: '#fff9eb',
    gunesGuc: 3.1,
    pozlama: 0.82,
    yildiz: false,
  },
  gunbatimi: {
    yukseklik: 3, bulaniklik: 9, rayleigh: 2.6, ortamGuc: 0.45, gece: false,
    gok: '#3b4f78',
    sis: '#6e657c',
    hemiUst: '#f7c299',
    hemiAlt: '#3b3c4d',
    hemiGuc: 0.38,
    gunesRenk: '#ffac75',
    gunesGuc: 2.3,
    pozlama: 0.95,
    yildiz: true,
  },
  gece: {
    yukseklik: -6, bulaniklik: 2, rayleigh: 0.5, ortamGuc: 0.08, gece: true,
    gok: '#142038',
    sis: '#182640',
    hemiUst: '#9ab4de',
    hemiAlt: '#2b3446',
    hemiGuc: 0.14,
    gunesRenk: '#9fb4e0',
    gunesGuc: 0.35,
    pozlama: 1,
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

// gokyuzu: gokyuzu.js nesnesi; degisti(p): profil uygulanınca çağrılır (bloom, şehir pencereleri).
export function atmosferSistemiKur({ scene, renderer, hemiIsik, ayIsigi, yildizlar, gokyuzu, degisti }) {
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
    if (gokyuzu) gokyuzu.ayarla(p);
    if (degisti) degisti(p);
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
