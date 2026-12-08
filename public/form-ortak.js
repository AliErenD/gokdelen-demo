// Düzenleme pencerelerinin ortak parçaları: pencere iskeleti, alan kurucular, hata gösterimi ve
// sunucunun şemasıyla aynı sınırlar. Sunucu yine de her şeyi yeniden doğrular (spec §9).
import { istek } from './api.js';
import { bosalt, el } from './yardimci.js';

// src/bina/sema.ts ile aynı sınırlar.
export const SINIR = { kat: 20, oda: 50, klasor: 20, calisan: 50, ad: 40, yol: 260, calisanAdi: 60 };

const ID_DESENI = /^[a-z0-9-]{2,40}$/;
const SURUCU_DESENI = /^[A-Za-z]:\\/;
const YASAK_YOL_DESENI = /[<>:"|?*\u0000-\u001f]/;
const DENETIM_DESENI = /[\u0000-\u001f]/;

export function karakterSayisi(s) {
  return [...s].length;
}

export function idGecerli(id) {
  return ID_DESENI.test(id);
}

export function adHatasi(ad, etiket) {
  const t = ad.trim();
  if (t === '') return `${etiket} boş olamaz.`;
  if (karakterSayisi(t) > SINIR.ad || DENETIM_DESENI.test(t)) return `${etiket} en fazla ${SINIR.ad} karakter olmalı.`;
  return null;
}

export function yolGecerli(yol) {
  return SURUCU_DESENI.test(yol) && yol.length <= SINIR.yol && !YASAK_YOL_DESENI.test(yol.slice(2));
}

// Klasör karşılaştırması: büyük/küçük harf duyarsız, sondaki \ yok sayılır.
export function klasorAnahtari(yol) {
  return yol.replaceAll('/', '\\').replace(/\\+$/, '').toLowerCase();
}

// "İş Notları" -> "is-notlari". Sunucu yalnız a-z, 0-9 ve tire kabul eder.
export function idOner(ad, kullanilan) {
  const harita = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };
  let temel = ad
    .toLocaleLowerCase('tr')
    .replace(/[çğıöşüâîû]/g, (h) => harita[h])
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, SINIR.ad)
    .replace(/-+$/, '');
  if (temel.length < 2) temel = 'yeni';
  let aday = temel;
  for (let n = 2; kullanilan.has(aday); n += 1) {
    const son = `-${n}`;
    aday = temel.slice(0, SINIR.ad - son.length) + son;
  }
  return aday;
}

// Pencere iskeleti: başlık, hata listesi ve form. İçerik forma eklenir.
export function pencereKur(sinif) {
  const baslik = el('h2');
  const hata = el('ul', { sinif: 'hata-liste', role: 'alert' });
  const form = el('form', { sinif: 'form', novalidate: true });
  const pencere = el(
    'dialog',
    { sinif: `form-diyalog ${sinif}` },
    el('div', { sinif: 'kurallar-ust' }, baslik, el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Kapat', tikla: () => pencere.close() })),
    hata,
    form,
  );
  document.body.append(pencere);
  return { pencere, baslik, hata, form };
}

// Sunucunun hatalar listesi varsa hepsi, yoksa tek mesaj. Hepsi textContent ile basılır.
export function hataGoster(ul, hata) {
  bosalt(ul);
  const liste = Array.isArray(hata) ? hata : hata?.hatalar?.length > 0 ? hata.hatalar : [hata?.message ?? 'İşlem başarısız oldu.'];
  for (const m of liste) ul.append(el('li', { metin: String(m) }));
}

export function hataTemizle(ul) {
  bosalt(ul);
}

export function alan(etiket, girdi, ipucu) {
  return el('label', { sinif: 'form-alan' }, el('span', { sinif: 'form-etiket', metin: etiket }), girdi, ipucu !== undefined && el('small', { sinif: 'ikincil', metin: ipucu }));
}

export function metinGirdisi(enFazla) {
  return el('input', { type: 'text', maxlength: enFazla, autocomplete: 'off', spellcheck: 'false' });
}

export function dugmeSatiri(...dugmeler) {
  return el('div', { sinif: 'satir form-dugmeler' }, ...dugmeler);
}

// Binanın tamamını yazar. Başarılıysa sunucunun cevabı ({ bina, klasorDurumu }) döner.
export function binaYaz(bina) {
  return istek('PUT', '/api/bina', bina);
}

export function tumOdalar(bina) {
  return bina.katlar.flatMap((k) => k.odalar);
}
