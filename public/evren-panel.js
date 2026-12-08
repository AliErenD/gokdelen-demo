// Evren penceresi: Günlük, Notlar, Takvim ve Şehir sekmeleri.
// Bütün metin textContent ile girer. Claude yalnız "Onayla" düğmesiyle, mevcut görev yolundan çalışır.
import { istek } from './api.js';
import { bosalt, el } from './yardimci.js';

const SEKMELER = [['gunluk', 'Günlük'], ['notlar', 'Notlar'], ['takvim', 'Takvim'], ['sehir', 'Şehir']];
const TUR_ADI = { sinav: 'Sınav', teslim: 'Teslim', etkinlik: 'Etkinlik' };

function bugun() {
  const d = new Date();
  const iki = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
}

function gunKaydir(tarih, delta) {
  const [y, a, g] = tarih.split('-').map(Number);
  const d = new Date(y, a - 1, g + delta);
  const iki = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
}

export function evrenPanelKur(durum, eylem) {
  let sekme = 'gunluk';
  let tarih = bugun();
  const baslik = el('h2', { metin: 'Gökdelen evreni' });
  const kapat = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Kapat' });
  const sekmeKap = el('div', { sinif: 'sekmeler', role: 'tablist' });
  const govde = el('div', { sinif: 'evren-govde' });
  const durumSatiri = el('p', { sinif: 'ikincil', role: 'status' });
  const diyalog = el('dialog', { sinif: 'form-diyalog evren-diyalog', 'aria-label': 'Gökdelen evreni' },
    el('div', { sinif: 'kurallar-ust' }, baslik, kapat), sekmeKap, govde, durumSatiri);
  document.body.append(diyalog);
  kapat.addEventListener('click', () => diyalog.close());

  function hata(e) {
    durumSatiri.textContent = e instanceof Error ? e.message : 'İşlem yapılamadı.';
  }

  function sekmeleriCiz() {
    bosalt(sekmeKap);
    const notSayisi = durum.evren?.notlar?.length ?? 0;
    for (const [id, ad] of SEKMELER) {
      const metin = id === 'notlar' && notSayisi > 0 ? `${ad} (${notSayisi})` : ad;
      sekmeKap.append(el('button', {
        type: 'button', role: 'tab', sinif: `sekme${sekme === id ? ' aktif' : ''}`, 'aria-selected': sekme === id ? 'true' : 'false', metin,
        tikla: () => { sekme = id; ciz(); },
      }));
    }
  }

  async function gunlukCiz() {
    const onceki = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Önceki gün', tikla: () => { tarih = gunKaydir(tarih, -1); ciz(); } });
    const sonraki = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Sonraki gün', disabled: tarih >= bugun(), tikla: () => { tarih = gunKaydir(tarih, 1); ciz(); } });
    const kutu = el('div', { sinif: 'gazete' }, el('p', { sinif: 'ikincil', metin: 'Yükleniyor...' }));
    govde.append(el('div', { sinif: 'satir' }, onceki, el('strong', { metin: tarih }), sonraki), kutu);
    const r = await istek('GET', `/api/evren/gunluk?tarih=${encodeURIComponent(tarih)}`);
    const g = r.gunluk;
    bosalt(kutu);
    const s = g.sayilar;
    kutu.append(
      el('p', { sinif: 'gazete-ad', metin: 'GÖKDELEN GÜNLÜĞÜ' }),
      el('h3', { sinif: 'gazete-manset', metin: g.manset }),
      el('p', { sinif: 'ikincil', metin: `${s.gorev} görev · ${s.bitti} bitti · ${s.hata} takıldı · ~$${s.maliyetUsd.toFixed(2)}` }),
      el('ul', { sinif: 'gazete-haberler' }, g.haberler.map((h) => el('li', { sinif: `haber-${h.tur}`, metin: h.metin }))),
    );
  }

  function notlarCiz() {
    const notlar = durum.evren?.notlar ?? [];
    govde.append(el('p', { sinif: 'ikincil', metin: 'Bir görev bitince odadaki sıradaki ajan "gözden geçireyim mi?" diye not bırakır. Onaylarsan yeni bir görev başlar ve Claude kullanımı harcar. Reddedersen hiçbir şey çalışmaz.' }));
    if (notlar.length === 0) {
      govde.append(el('p', { sinif: 'ikincil', metin: 'Bekleyen not yok.' }));
      return;
    }
    const liste = el('ul', { sinif: 'evren-liste' });
    for (const n of notlar) {
      const onay = el('button', { type: 'button', sinif: 'dugme kucuk birincil', metin: 'Onayla' });
      const ret = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Reddet' });
      const karar = async (yol) => {
        onay.disabled = true;
        ret.disabled = true;
        try {
          await istek('POST', `/api/evren/notlar/${encodeURIComponent(n.gorevId)}/${yol}`, {});
          durumSatiri.textContent = yol === 'onayla' ? `${n.kime} işe başladı.` : 'Not kaldırıldı.';
          await eylem.evrenYenile();
          ciz();
        } catch (e) {
          onay.disabled = false;
          ret.disabled = false;
          hata(e);
        }
      };
      onay.addEventListener('click', () => karar('onayla'));
      ret.addEventListener('click', () => karar('reddet'));
      liste.append(el('li', {},
        el('div', { metin: `${n.kimden} → ${n.kime}` }),
        el('div', { sinif: 'ikincil', metin: `"${n.baslik}" sonucunu gözden geçirmek istiyor.` }),
        el('div', { sinif: 'satir' }, onay, ret)));
    }
    govde.append(liste);
  }

  async function takvimCiz() {
    const katlar = durum.bina?.katlar ?? [];
    const katAdi = (id) => katlar.find((k) => k.id === id)?.ad ?? 'Bütün bina';
    const tarihGir = el('input', { type: 'date', value: bugun(), 'aria-label': 'Tarih' });
    const turSec = el('select', { 'aria-label': 'Tür' }, Object.entries(TUR_ADI).map(([v, ad]) => el('option', { value: v, metin: ad })));
    const baslikGir = el('input', { type: 'text', maxlength: 80, placeholder: 'Örn. Termodinamik finali', 'aria-label': 'Başlık' });
    const katSec = el('select', { 'aria-label': 'Kat' }, el('option', { value: '', metin: 'Bütün bina' }), katlar.map((k) => el('option', { value: k.id, metin: k.ad })));
    const ekle = el('button', { type: 'button', sinif: 'dugme kucuk birincil', metin: 'Ekle' });
    const liste = el('ul', { sinif: 'evren-liste' });
    govde.append(
      el('p', { sinif: 'ikincil', metin: 'Teslim 3 gün, sınav 7 gün kala ilgili katın lambası yanıp söner ve günlükte haber olur.' }),
      el('div', { sinif: 'satir' }, tarihGir, turSec, baslikGir, katSec, ekle),
      liste,
    );
    ekle.addEventListener('click', async () => {
      ekle.disabled = true;
      try {
        await istek('POST', '/api/evren/takvim', { tarih: tarihGir.value, tur: turSec.value, baslik: baslikGir.value, katId: katSec.value || null });
        durumSatiri.textContent = 'Olay eklendi.';
        await eylem.evrenYenile();
        ciz();
      } catch (e) {
        ekle.disabled = false;
        hata(e);
      }
    });
    const r = await istek('GET', '/api/evren/takvim');
    if (r.olaylar.length === 0) liste.append(el('li', { sinif: 'ikincil', metin: 'Takvim boş.' }));
    for (const o of r.olaylar) {
      const sil = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Sil' });
      sil.addEventListener('click', async () => {
        try {
          await istek('DELETE', `/api/evren/takvim/${encodeURIComponent(o.id)}`);
          await eylem.evrenYenile();
          ciz();
        } catch (e) {
          hata(e);
        }
      });
      liste.append(el('li', { sinif: 'satir' }, el('span', { metin: `${o.tarih} · ${TUR_ADI[o.tur]} · ${o.baslik} · ${katAdi(o.katId)}` }), sil));
    }
  }

  async function sehirCiz() {
    const r = await istek('GET', '/api/evren/sehir');
    const satirlar = r.projeler.map((p) => ({ ad: p.ad, klasor: p.klasor }));
    const durumlar = new Map((durum.evren?.sehir ?? []).map((b) => [b.ad, b.durum]));
    const liste = el('div', { sinif: 'evren-liste' });
    const kaydet = el('button', { type: 'button', sinif: 'dugme kucuk birincil', metin: 'Kaydet' });
    const yeni = el('button', { type: 'button', sinif: 'dugme kucuk', metin: '+ Proje' });
    function satirlariCiz() {
      bosalt(liste);
      satirlar.forEach((s, i) => {
        const ad = el('input', { type: 'text', maxlength: 40, value: s.ad, placeholder: 'Ad', 'aria-label': 'Proje adı' });
        const klasor = el('input', { type: 'text', maxlength: 260, value: s.klasor, placeholder: 'C:\\Users\\...\\proje', 'aria-label': 'Klasör yolu', sinif: 'evren-yol' });
        ad.addEventListener('input', () => { s.ad = ad.value; });
        klasor.addEventListener('input', () => { s.klasor = klasor.value; });
        const d = durumlar.get(s.ad);
        const etiket = d === 'aktif' ? 'son 24 saatte iş var' : d === 'yok' ? 'klasör bulunamadı' : d === 'sakin' ? 'sakin' : '';
        liste.append(el('div', { sinif: 'satir' }, ad, klasor, el('span', { sinif: 'ikincil', metin: etiket }),
          el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Sil', tikla: () => { satirlar.splice(i, 1); satirlariCiz(); } })));
      });
      yeni.disabled = satirlar.length >= 8;
    }
    yeni.addEventListener('click', () => { satirlar.push({ ad: '', klasor: '' }); satirlariCiz(); });
    kaydet.addEventListener('click', async () => {
      kaydet.disabled = true;
      try {
        await istek('PUT', '/api/evren/sehir', { projeler: satirlar.map((s) => ({ ad: s.ad, klasor: s.klasor })) });
        durumSatiri.textContent = 'Şehir kaydedildi.';
        await eylem.evrenYenile();
        ciz();
      } catch (e) {
        kaydet.disabled = false;
        hata(e);
      }
    });
    govde.append(
      el('p', { sinif: 'ikincil', metin: 'Başka projelerin gökdelenin yanında bina olur (en fazla 8). Klasörde son 24 saatte bir dosya değiştiyse pencereleri yanar. Yalnız dosya tarihlerine bakılır, içerik okunmaz.' }),
      liste,
      el('div', { sinif: 'satir' }, yeni, kaydet),
    );
    satirlariCiz();
  }

  async function ciz() {
    sekmeleriCiz();
    bosalt(govde);
    try {
      if (sekme === 'gunluk') await gunlukCiz();
      else if (sekme === 'notlar') notlarCiz();
      else if (sekme === 'takvim') await takvimCiz();
      else await sehirCiz();
    } catch (e) {
      hata(e);
    }
  }

  function ac(ilkSekme) {
    if (ilkSekme) sekme = ilkSekme;
    durumSatiri.textContent = '';
    if (!diyalog.open) diyalog.showModal();
    ciz();
  }

  return { ac, sekmeleriCiz };
}
