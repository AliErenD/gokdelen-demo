// Mor Kat Hafızası dolabı canlı düzenleyicisi (I-03) ve mavi Çıktılar Arşivi dolabı penceresi (I-02).
import { istek } from '../api.js';
import { bosalt, durumRozeti, el, sayiMetni, tokenToplami, zamanMetni } from '../yardimci.js';

const TOKEN_UYARI_ESIGI = 2500;

export function hafizaVeArsivKur(durum, eylem) {
  // ---- Kat Hafızası Düzenleyici ----
  let aktifKatId = null;
  let kaydediyor = false;

  const hBaslik = el('h2');
  const hKapat = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Kapat' });
  const hMetin = el('textarea', { rows: 12, placeholder: 'Bu kattaki her göreve otomatik eklenecek ortak notları yaz...' });
  const hSayac = el('span', { sinif: 'ikincil' });
  const hUyari = el('span', { sinif: 'uyari', role: 'alert' });
  const hBilgi = el('span', { sinif: 'ikincil', role: 'status' });
  const hKaydet = el('button', { type: 'button', sinif: 'dugme birincil', metin: 'Kaydet (Ctrl+Enter)' });

  const hafizaDiyalog = el(
    'dialog',
    { sinif: 'form-diyalog' },
    el('div', { sinif: 'kurallar-ust' }, hBaslik, hKapat),
    el('p', { sinif: 'ikincil', metin: 'Bu notlar kat-hafizasi.md dosyasında saklanır ve bu kattaki bütün görevlere eklenir.' }),
    hMetin,
    el('div', { sinif: 'satir form-dugmeler' }, hKaydet, hSayac, hBilgi, hUyari),
  );
  document.body.append(hafizaDiyalog);

  function sayacGuncelle() {
    const n = hMetin.value.length;
    hSayac.textContent = `${sayiMetni(n)} / 12.000 karakter${n > TOKEN_UYARI_ESIGI ? ' (uzun not daha çok token harcar)' : ''}`;
  }

  async function hafizaAc(katId, katAd) {
    aktifKatId = katId;
    hBaslik.textContent = `${katAd} · Kat Hafızası`;
    hUyari.textContent = '';
    hBilgi.textContent = 'Yükleniyor...';
    hMetin.value = '';
    hMetin.disabled = true;
    hKaydet.disabled = true;
    hafizaDiyalog.showModal();
    try {
      const sonuc = await istek('GET', `/api/katlar/${encodeURIComponent(katId)}/hafiza`);
      hMetin.value = sonuc.metin ?? '';
      hBilgi.textContent = '';
    } catch (e) {
      hUyari.textContent = e.message;
      hBilgi.textContent = '';
    } finally {
      hMetin.disabled = false;
      hKaydet.disabled = false;
      sayacGuncelle();
      hMetin.focus();
    }
  }

  async function hafizaKaydet() {
    if (kaydediyor || aktifKatId === null) return;
    kaydediyor = true;
    hKaydet.disabled = true;
    hUyari.textContent = '';
    hBilgi.textContent = 'Kaydediliyor...';
    try {
      await istek('PUT', `/api/katlar/${encodeURIComponent(aktifKatId)}/hafiza`, { metin: hMetin.value });
      hBilgi.textContent = 'Kaydedildi.';
    } catch (e) {
      hUyari.textContent = e.message;
      hBilgi.textContent = '';
    } finally {
      kaydediyor = false;
      hKaydet.disabled = false;
    }
  }

  hMetin.addEventListener('input', sayacGuncelle);
  hMetin.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); hafizaKaydet(); }
  });
  hKaydet.addEventListener('click', hafizaKaydet);
  hKapat.addEventListener('click', () => hafizaDiyalog.close());

  // ---- Kat Çıktıları Arşivi (I-02) ----
  const aBaslik = el('h2');
  const aKapat = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Kapat' });
  const aListe = el('ul', { sinif: 'son-gorevler arsiv-liste' });
  const aUyari = el('p', { sinif: 'uyari', role: 'alert' });
  const arsivDiyalog = el(
    'dialog',
    { sinif: 'form-diyalog' },
    el('div', { sinif: 'kurallar-ust' }, aBaslik, aKapat),
    el('p', { sinif: 'ikincil', metin: 'Bu katta tamamlanan raporlar. Tıklayınca sağ okuma panelinde açılır.' }),
    aUyari,
    aListe,
  );
  document.body.append(arsivDiyalog);

  function arsivAc(katId, katAd) {
    aBaslik.textContent = `${katAd} · Çıktılar Arşivi`;
    aUyari.textContent = '';
    bosalt(aListe);
    const bitenler = [...durum.gorevler.values()]
      .filter((g) => g.katId === katId && (g.durum === 'bitti' || g.durum === 'hata'))
      .sort((a, b) => b.olusturma - a.olusturma)
      .slice(0, 30);

    if (bitenler.length === 0) {
      aListe.append(el('li', { sinif: 'ikincil', metin: 'Bu katta henüz tamamlanmış çıktı yok.' }));
    } else {
      for (const g of bitenler) {
        const satir = el(
          'div',
          { sinif: 'arsiv-satir' },
          el(
            'button',
            {
              type: 'button',
              sinif: 'gorev-satir',
              tikla: () => {
                arsivDiyalog.close();
                if (g.panelId !== null) eylem.panelAc(g.panelId);
                else eylem.gorevAc(g.id);
              },
            },
            durumRozeti(g.durum),
            el('span', { sinif: 'gorev-calisan', metin: g.calisan }),
            el('span', { sinif: 'gorev-baslik', metin: g.baslik }),
            el('span', { sinif: 'gorev-zaman', metin: `${sayiMetni(tokenToplami(g.kullanim))} tok · ${zamanMetni(g.olusturma)}` }),
          ),
          g.ciktiDosyasi && el('button', {
            type: 'button',
            sinif: 'dugme kucuk',
            metin: 'Gezgin',
            tikla: async () => {
              try {
                await istek('POST', `/api/gorevler/${encodeURIComponent(g.id)}/gezgin`, {});
              } catch (e) {
                aUyari.textContent = e.message;
              }
            },
          }),
        );
        aListe.append(el('li', {}, satir));
      }
    }
    arsivDiyalog.showModal();
  }

  aKapat.addEventListener('click', () => arsivDiyalog.close());
  return { hafizaAc, arsivAc };
}
