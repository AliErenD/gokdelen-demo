// Seçenek A üst çubuk ve sağ sonuç çekmecesi denetleyicisi.
// 3D Ofis / 2D Liste geçişi, kat kısayolları, ses anahtarı ve çekmece sabitleme.
import { bosalt, el, maliyetMetni, sayiMetni } from '../yardimci.js';
import { kayitliAtmosfer } from './atmosfer.js';

const MOD_ANAHTAR = 'gokdelen-mod';
const KALITE_ANAHTAR = 'gokdelen-kalite';

function kayitliKalite() {
  try {
    const k = localStorage.getItem(KALITE_ANAHTAR);
    return k === 'yuksek' || k === 'pil' ? k : 'dengeli';
  } catch {
    return 'dengeli';
  }
}

function kayitliMod() {
  try {
    return localStorage.getItem(MOD_ANAHTAR) === '2d' ? '2d' : '3d';
  } catch {
    return '3d';
  }
}

export function ustCubukKur(durum, eylem, ses, modDegisti) {
  const kok = document.getElementById('uygulama');
  const mod3D = document.getElementById('mod-3d-dugme');
  const mod2D = document.getElementById('mod-2d-dugme');
  const katlarKap = document.getElementById('ust-katlar');
  const ozetMetin = document.getElementById('ust-ozet');
  const uyari = document.getElementById('ust-uyari');
  const sesDugme = document.getElementById('ses-dugme');
  const cekmeceDugme = document.getElementById('sonuc-cekmece-dugme');
  const sabitleDugme = document.getElementById('sonuc-sabitle');
  const kapatDugme = document.getElementById('sonuc-kapat');
  const ustKatEkle = document.getElementById('ust-kat-ekle');
  const ustAyarlar = document.getElementById('ust-ayarlar');
  const duvarDugme = document.getElementById('duvar-dugme');
  const atmosferSec = document.getElementById('atmosfer-sec');
  const kaliteSec = document.getElementById('kalite-sec');
  const fotografDugme = document.getElementById('fotograf-dugme');

  let mod = kayitliMod();
  let cekmeceAcik = false;
  let sabit = false;
  let duvarAcik = false;
  atmosferSec.value = kayitliAtmosfer();
  kaliteSec.value = kayitliKalite();

  function siniflariUygula() {
    kok.classList.toggle('mod-3d', mod === '3d');
    kok.classList.toggle('cekmece-acik', mod === '3d' && (cekmeceAcik || sabit));
    mod3D.classList.toggle('aktif', mod === '3d');
    mod2D.classList.toggle('aktif', mod === '2d');
    mod3D.setAttribute('aria-pressed', mod === '3d' ? 'true' : 'false');
    mod2D.setAttribute('aria-pressed', mod === '2d' ? 'true' : 'false');
    const ucD = mod === '3d';
    katlarKap.hidden = !ucD;
    ozetMetin.hidden = !ucD;
    duvarDugme.hidden = !ucD;
    atmosferSec.hidden = !ucD;
    kaliteSec.hidden = !ucD;
    fotografDugme.hidden = !ucD;
    cekmeceDugme.hidden = !ucD;
    ustKatEkle.hidden = !ucD;
    ustAyarlar.hidden = !ucD;
    duvarDugme.classList.toggle('birincil', duvarAcik);
    sabitleDugme.classList.toggle('birincil', sabit);
    sabitleDugme.textContent = sabit ? 'Sabitlendi' : 'Sabitle';
    sesDugme.textContent = ses.acikMi() ? 'Ses: Açık' : 'Ses: Kapalı';
  }

  function modSec(yeni, uyariMesaji = '') {
    mod = yeni;
    try {
      localStorage.setItem(MOD_ANAHTAR, mod);
    } catch {
      // Depo kapalıysa yalnız bu oturumda tutulur.
    }
    if (uyariMesaji) {
      uyari.textContent = uyariMesaji;
      uyari.hidden = false;
    }
    siniflariUygula();
    modDegisti(mod);
  }

  function cekmeceAc() {
    cekmeceAcik = true;
    siniflariUygula();
  }

  function cekmeceKapat() {
    cekmeceAcik = false;
    sabit = false;
    siniflariUygula();
  }

  function calisanSayisi(katId) {
    let n = 0;
    for (const g of durum.gorevler.values()) {
      if (g.katId === katId && g.durum === 'calisiyor') n += 1;
    }
    return n;
  }

  function ciz() {
    bosalt(katlarKap);
    if (durum.bina !== null && mod === '3d') {
      const disDugme = el('button', {
        type: 'button',
        sinif: 'ust-kat-dugme',
        metin: 'Bina',
        tikla: () => eylem.disBinayaDon(),
      });
      const secim = el('select', { id: 'ust-kat-sec', sinif: 'ust-secim', 'aria-label': 'Kat seç' });
      const bosOpt = el('option', { value: '', metin: `Kat seç (${durum.bina.katlar.length} kat)` });
      secim.append(bosOpt);
      for (const kat of durum.bina.katlar) {
        const n = calisanSayisi(kat.id);
        const opt = el('option', { value: kat.id, metin: n > 0 ? `${kat.ad} (${n} aktif)` : kat.ad });
        if (kat.id === durum.kameraKatId) opt.selected = true;
        secim.append(opt);
      }
      const lobiOpt = el('option', { value: '__lobi__', metin: 'Lobi' });
      if (durum.kameraKatId === '__lobi__') lobiOpt.selected = true;
      secim.append(lobiOpt);
      secim.addEventListener('change', () => {
        if (secim.value === '') eylem.disBinayaDon();
        else if (secim.value === '__lobi__') eylem.katOdakla('__lobi__');
        else eylem.katOdakla(secim.value);
      });
      katlarKap.append(disDugme, secim);
    }
    const usd = typeof durum.ozet.maliyetUsd === 'number' ? `~$${durum.ozet.maliyetUsd.toFixed(2)}` : '';
    ozetMetin.textContent = `${sayiMetni(durum.ozet.adet)} görev${usd ? ` · ${usd}` : ''}`;
    ozetMetin.title = `Bugün: ${sayiMetni(durum.ozet.adet)} görev · ${maliyetMetni(durum.ozet.maliyetUsd)}`;
    if (!durum.bagli) {
      uyari.textContent = 'Bağlantı koptu';
      uyari.hidden = false;
    } else if (uyari.textContent === 'Bağlantı koptu') {
      uyari.hidden = true;
    }
    siniflariUygula();
  }

  mod3D.addEventListener('click', () => { uyari.hidden = true; modSec('3d'); });
  mod2D.addEventListener('click', () => modSec('2d'));
  sesDugme.addEventListener('click', () => { ses.degistir(); siniflariUygula(); });
  cekmeceDugme.addEventListener('click', () => {
    if (cekmeceAcik || sabit) cekmeceKapat();
    else cekmeceAc();
  });
  sabitleDugme.addEventListener('click', () => {
    sabit = !sabit;
    if (sabit) cekmeceAcik = true;
    siniflariUygula();
  });
  kapatDugme.addEventListener('click', cekmeceKapat);
  ustKatEkle.addEventListener('click', () => document.getElementById('kat-ekle')?.click());
  ustAyarlar.addEventListener('click', () => document.getElementById('ayarlar-ac')?.click());
  duvarDugme.addEventListener('click', () => eylem.duvarDegistir());
  atmosferSec.addEventListener('change', () => eylem.atmosferAyarla(atmosferSec.value));
  kaliteSec.addEventListener('change', () => eylem.kaliteAyarla(kaliteSec.value));
  fotografDugme.addEventListener('click', () => eylem.fotografCek());

  siniflariUygula();

  return {
    ciz,
    modAl: () => mod,
    modSec,
    cekmeceAc,
    cekmeceKapat,
    duvarDurumAyarla: (acik) => {
      duvarAcik = Boolean(acik);
      siniflariUygula();
    },
  };
}
