// Bitmiş bir görev çıktısını cam asansörle başka bir kata ve çalışana devretme penceresi (I-04).
import { bosalt, el } from '../yardimci.js';

const SORU_SINIRI = 1500;

// Devir belgesi: Soru, Cevap, Kararlar ve varsayımlar, Okunan dosyalar, Açık sorular, İstek.
// Okunan dosyalar ajanın cevabındaki "Okunan:" satırından alınır. Boş başlıkları sahibi doldurur.
export function devirBelgesi({ katAd, calisan, soru, cevap }, sinir) {
  const ham = (cevap || '').trim();
  const parca = ham.length > sinir ? `${ham.slice(0, sinir)}\n...(kısaltıldı)` : ham;
  const s = (soru || '').trim();
  const soruParca = s.length > SORU_SINIRI ? `${s.slice(0, SORU_SINIRI)}\n...(kısaltıldı)` : s;
  const okunan = ham.split(/\r?\n/).filter((l) => /^\s*\**Okunan\**\s*:/i.test(l)).map((l) => l.replace(/^\s*\**Okunan\**\s*:\s*/i, '').trim()).filter((l) => l !== '');
  return [
    `Devir belgesi (${katAd} / ${calisan})`,
    '## Soru', soruParca,
    '## Cevap', parca,
    '## Kararlar ve varsayımlar', '',
    '## Okunan dosyalar', okunan.length > 0 ? okunan.join('\n') : 'belirtilmedi',
    '## Açık sorular', '',
    '## İstek', '',
  ].join('\n');
}

export function devirDiyaloguKur(durum, eylem) {
  let kaynakGorev = null;

  const baslik = el('h2', { metin: 'Çıktıyı başka kata devret' });
  const kapat = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Kapat' });
  const ozet = el('p', { sinif: 'ikincil' });

  const katSec = el('select', { 'aria-label': 'Hedef kat' });
  const odaSec = el('select', { 'aria-label': 'Hedef oda' });
  const calisanSec = el('select', { 'aria-label': 'Hedef çalışan' });
  const boyutSec = el(
    'select',
    { 'aria-label': 'Aktarılacak uzunluk' },
    el('option', { value: '4000', metin: 'İlk 4.000 karakter (Önerilen)' }),
    el('option', { value: '12000', metin: 'Tamamı (en fazla 12.000 karakter)' }),
  );
  const uyari = el('p', { sinif: 'uyari', role: 'alert' });
  const onayla = el('button', { type: 'button', sinif: 'dugme birincil', metin: 'Asansörle devret' });

  const diyalog = el(
    'dialog',
    { sinif: 'form-diyalog' },
    el('div', { sinif: 'kurallar-ust' }, baslik, kapat),
    ozet,
    el('label', { sinif: 'form-alan', metin: 'Hedef kat' }, katSec),
    el('label', { sinif: 'form-alan', metin: 'Hedef oda' }, odaSec),
    el('label', { sinif: 'form-alan', metin: 'Hedef çalışan' }, calisanSec),
    el('label', { sinif: 'form-alan', metin: 'Aktarılacak metin' }, boyutSec),
    uyari,
    el('div', { sinif: 'satir form-dugmeler' }, onayla),
  );
  document.body.append(diyalog);

  function calisanlariDoldur() {
    bosalt(calisanSec);
    const bilgi = durum.calisanlar.get(odaSec.value);
    const liste = bilgi?.calisanlar ?? [];
    for (const c of liste) calisanSec.append(el('option', { value: c.ad, metin: c.ad }));
    onayla.disabled = liste.length === 0;
  }

  function odalariDoldur() {
    bosalt(odaSec);
    const kat = durum.bina?.katlar.find((k) => k.id === katSec.value);
    for (const o of kat?.odalar ?? []) odaSec.append(el('option', { value: o.id, metin: o.ad }));
    calisanlariDoldur();
  }

  async function ac(gorev) {
    kaynakGorev = gorev;
    uyari.textContent = '';
    const kaynakKatAd = durum.bina?.katlar.find((k) => k.id === gorev.katId)?.ad ?? gorev.katId;
    ozet.textContent = `Kaynak: ${kaynakKatAd} / ${gorev.calisan} (${gorev.baslik.slice(0, 70)})`;
    await eylem.tumCalisanlariYukle();
    bosalt(katSec);
    for (const k of durum.bina?.katlar ?? []) {
      const opt = el('option', { value: k.id, metin: k.ad });
      if (k.id !== gorev.katId && katSec.childNodes.length === 0) opt.selected = true;
      katSec.append(opt);
    }
    const farkli = (durum.bina?.katlar ?? []).find((k) => k.id !== gorev.katId);
    if (farkli) katSec.value = farkli.id;
    odalariDoldur();
    diyalog.showModal();
  }

  katSec.addEventListener('change', odalariDoldur);
  odaSec.addEventListener('change', calisanlariDoldur);
  kapat.addEventListener('click', () => diyalog.close());

  onayla.addEventListener('click', async () => {
    if (!kaynakGorev || !odaSec.value || !calisanSec.value) {
      uyari.textContent = 'Önce hedef oda ve çalışan seç.';
      return;
    }
    const sinir = Number(boyutSec.value) || 4000;
    const kaynakKatAd = durum.bina?.katlar.find((k) => k.id === kaynakGorev.katId)?.ad ?? kaynakGorev.katId;
    const hazirMetin = devirBelgesi({ katAd: kaynakKatAd, calisan: kaynakGorev.calisan, soru: kaynakGorev.metin, cevap: kaynakGorev.sonuc }, sinir);
    diyalog.close();
    await eylem.evrakDevret({
      kaynakKatId: kaynakGorev.katId,
      hedefKatId: katSec.value,
      hedefOdaId: odaSec.value,
      hedefCalisan: calisanSec.value,
      metin: hazirMetin,
    });
  });

  return { ac };
}
