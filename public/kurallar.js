// Kurallar penceresi: bir çalışanın kalıcı ve tek seferlik kuralları, sil ve "kalıcı yap" düğmeleriyle.
// Kural metinleri kullanıcı notundan gelir: yalnız textContent ile basılır.
import { istek } from './api.js';
import { bosalt, el } from './yardimci.js';

export function kurallarDiyaloguKur() {
  const baslik = el('h2', { id: 'kurallar-baslik' });
  const uyari = el('p', { sinif: 'uyari', role: 'alert' });
  const kaliciListe = el('ul', { sinif: 'kural-liste', 'aria-label': 'Kalıcı kurallar' });
  const tekListe = el('ul', { sinif: 'kural-liste', 'aria-label': 'Tek seferlik kurallar' });
  const pencere = el(
    'dialog',
    { sinif: 'kurallar-diyalog', 'aria-labelledby': 'kurallar-baslik' },
    el('div', { sinif: 'kurallar-ust' }, baslik, el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Kapat', tikla: () => pencere.close() })),
    uyari,
    el('h3', { metin: 'Kalıcı' }),
    kaliciListe,
    el('h3', { metin: 'Tek seferlik' }),
    tekListe,
  );
  document.body.append(pencere);
  let calisan = null;
  let sayac = 0;
  let islemde = false;

  function satir(metin, dugmeler) {
    return el('li', { sinif: 'kural-satir' }, el('span', { sinif: 'kural-metin', metin }), el('span', { sinif: 'kural-dugmeler' }, dugmeler));
  }

  function listeCiz(ul, ogeler, tur) {
    bosalt(ul);
    if (ogeler.length === 0) {
      ul.append(el('li', { sinif: 'ikincil', metin: 'Kural yok.' }));
      return;
    }
    ogeler.forEach((metin, sira) => {
      const dugmeler = [];
      if (tur === 'tek-seferlik') {
        dugmeler.push(el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Kalıcı yap', disabled: islemde, tikla: () => degistir('POST', `/api/kurallar/${encodeURIComponent(calisan)}/kalici/${sira}`) }));
      }
      dugmeler.push(el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Sil', disabled: islemde, tikla: () => degistir('DELETE', `/api/kurallar/${encodeURIComponent(calisan)}/${tur}/${sira}`) }));
      ul.append(satir(metin, dugmeler));
    });
  }

  function ciz(veri) {
    listeCiz(kaliciListe, veri.kalici, 'kalici');
    listeCiz(tekListe, veri.tekSeferlik, 'tek-seferlik');
  }

  // Sunucu her değişiklikten sonra güncel iki listeyi döner. Hata olursa (örneğin dosya elle
  // değişmiş) liste yeniden okunur.
  async function degistir(yontem, yol) {
    if (islemde || calisan === null) return;
    const bu = sayac;
    islemde = true;
    uyari.textContent = '';
    try {
      const veri = await istek(yontem, yol, yontem === 'POST' ? {} : undefined);
      islemde = false;
      if (bu === sayac) ciz(veri);
    } catch (e) {
      islemde = false;
      if (bu !== sayac) return;
      uyari.textContent = e.message;
      yukle();
    }
  }

  async function yukle() {
    const bu = sayac;
    try {
      const veri = await istek('GET', `/api/kurallar/${encodeURIComponent(calisan)}`);
      if (bu === sayac) ciz(veri);
    } catch (e) {
      if (bu === sayac) uyari.textContent = e.message;
    }
  }

  return {
    ac(ad) {
      calisan = ad;
      sayac += 1;
      islemde = false;
      baslik.textContent = `${ad} için kurallar`;
      uyari.textContent = '';
      ciz({ kalici: [], tekSeferlik: [] });
      if (!pencere.open) pencere.showModal();
      yukle();
    },
  };
}
