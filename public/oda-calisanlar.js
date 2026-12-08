// Oda penceresindeki çalışan listesi: odadakileri gösterir, genel listeden ekler, çıkarır.
// Yalnız adlar listesini düzenler. Ajan dosyalarına dokunulmaz (spec §5.2).
import { istek } from './api.js';
import { bosalt, el } from './yardimci.js';
import { SINIR, karakterSayisi } from './form-ortak.js';

const PROJE = '*proje';
const PROJE_ETIKETI = 'Projenin tüm ajanları';

export function etiketMetni(ad) {
  return ad === PROJE ? PROJE_ETIKETI : ad;
}

export function calisanAdiHatasi(ad) {
  if (ad !== PROJE && (ad.trim() === '' || karakterSayisi(ad) > SINIR.calisanAdi || /[\u0000-\u001f]/.test(ad))) {
    return `Çalışan adı 1-${SINIR.calisanAdi} karakter olmalı: ${etiketMetni(ad).slice(0, 30)}`;
  }
  return null;
}

export function calisanListesiKur(hataGoster) {
  let liste = [];
  let genel = []; // genel klasördeki ajanlar: { ad, aciklama }
  let genelYuklendi = false;
  let denendi = false;
  const ul = el('ul', { sinif: 'calisan-liste', 'aria-label': 'Odadaki çalışanlar' });
  const secici = el('select', { 'aria-label': 'Eklenecek çalışan' });
  const ekleDugmesi = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Ekle', tikla: () => ekle() });
  const kok = el(
    'div',
    { sinif: 'calisan-bolum' },
    el('span', { sinif: 'form-etiket', metin: 'Çalışanlar' }),
    ul,
    el('div', { sinif: 'satir' }, secici, ekleDugmesi),
    el('small', { sinif: 'ikincil', metin: 'Çıkarmak ajan dosyasını silmez. Projenin tüm ajanları, odanın ilk klasöründeki .claude/agents ajanlarını gösterir.' }),
  );

  function seciciCiz() {
    bosalt(secici);
    const adaylar = [];
    if (!liste.includes(PROJE)) adaylar.push({ deger: PROJE, metin: PROJE_ETIKETI });
    for (const c of genel) if (!liste.includes(c.ad)) adaylar.push({ deger: c.ad, metin: c.ad });
    if (adaylar.length === 0) secici.append(el('option', { value: '', metin: !denendi ? 'Liste yükleniyor...' : genelYuklendi ? 'Eklenecek çalışan kalmadı' : 'Liste alınamadı' }));
    for (const a of adaylar) secici.append(el('option', { value: a.deger, metin: a.metin }));
    const bos = adaylar.length === 0;
    secici.disabled = bos;
    ekleDugmesi.disabled = bos;
  }

  function ciz() {
    bosalt(ul);
    if (liste.length === 0) ul.append(el('li', { sinif: 'ikincil', metin: 'Bu odada çalışan yok.' }));
    liste.forEach((ad, sira) => {
      const bilinmiyor = genelYuklendi && ad !== PROJE && !genel.some((c) => c.ad === ad);
      ul.append(
        el(
          'li',
          { sinif: 'calisan-satir' },
          el('span', { sinif: 'calisan-ad', metin: etiketMetni(ad) }),
          bilinmiyor && el('span', { sinif: 'ikincil', metin: 'genel klasörde dosyası yok' }),
          el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Çıkar', 'aria-label': `${etiketMetni(ad)} çalışanını odadan çıkar`, tikla: () => cikar(sira) }),
        ),
      );
    });
    seciciCiz();
  }

  function ekle() {
    const ad = secici.value;
    if (ad === '') return;
    if (liste.length >= SINIR.calisan) {
      hataGoster([`Bir odada en fazla ${SINIR.calisan} çalışan olabilir.`]);
      return;
    }
    const hata = calisanAdiHatasi(ad);
    if (hata !== null) {
      hataGoster([hata]);
      return;
    }
    if (!liste.includes(ad)) liste.push(ad);
    ciz();
  }

  function cikar(sira) {
    liste.splice(sira, 1);
    ciz();
  }

  async function yukle() {
    if (genelYuklendi) return;
    try {
      const sonuc = await istek('GET', '/api/calisanlar/tumu');
      genel = Array.isArray(sonuc.calisanlar) ? sonuc.calisanlar : [];
      genelYuklendi = true;
    } catch (e) {
      hataGoster([e.message]);
    }
    denendi = true;
    ciz();
  }

  return {
    kok,
    ayarla(adlar) {
      liste = [...adlar];
      genelYuklendi = false;
      denendi = false;
      ciz();
      yukle();
    },
    liste: () => [...liste],
  };
}
