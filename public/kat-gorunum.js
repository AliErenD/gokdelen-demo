// Orta bölüm: yol, oda sekmeleri, arama, çalışan kartları, son görevler.
import { bosalt, durumRozeti, el, klasorEksik, odaEtiketi, zamanMetni } from './yardimci.js';

const SON_GOREV_SAYISI = 8;

function kucuk(metin) {
  return metin.toLocaleLowerCase('tr');
}

// Hem Türkçe hem düz küçültme denenir: "Kariyer" ile "KARİYER" aynı bulunsun.
function eslesir(metin, sorgu) {
  const m = String(metin ?? '');
  return kucuk(m).includes(kucuk(sorgu)) || m.toLowerCase().includes(sorgu.toLowerCase());
}

export function katGorunumKur(durum, eylem) {
  const yol = document.getElementById('yol');
  const sekmeler = document.getElementById('oda-sekmeleri');
  const odaUyari = document.getElementById('oda-uyari');
  const ara = document.getElementById('ara');
  const kartlarBaslik = document.getElementById('kartlar-baslik');
  const kartlar = document.getElementById('kartlar');
  const uyarilar = document.getElementById('uyarilar');
  const sonGorevler = document.getElementById('son-gorevler');
  let aramaSayaci = 0;

  function seciliKat() {
    return durum.bina === null ? undefined : durum.bina.katlar.find((k) => k.id === durum.katId);
  }

  function seciliOda() {
    return seciliKat()?.odalar.find((o) => o.id === durum.odaId);
  }

  function baslikCiz() {
    const kat = seciliKat();
    const oda = seciliOda();
    yol.textContent = kat === undefined ? '' : oda === undefined ? kat.ad : `${kat.ad} › ${oda.ad}`;
    bosalt(sekmeler);
    if (kat !== undefined) {
      for (const o of kat.odalar) {
        const aktif = o.id === durum.odaId;
        const eksik = klasorEksik(durum, o.id);
        sekmeler.append(
          el(
            'button',
            {
              type: 'button',
              role: 'tab',
              sinif: aktif ? 'oda-sekme aktif' : 'oda-sekme',
              'aria-selected': aktif ? 'true' : 'false',
              tikla: () => eylem.odaSec(kat.id, o.id),
            },
            o.ad,
            eksik && el('span', { sinif: 'nokta-kirmizi', title: 'Klasör bulunamadı', 'aria-label': 'Klasör bulunamadı' }),
          ),
        );
      }
    }
    odaUyari.hidden = oda === undefined || !klasorEksik(durum, oda.id);
  }

  // Bir çalışanın o odadaki durumu, görev listesinden çıkarılır.
  function calisanGorevi(odaId, ad) {
    let sirada = null;
    for (const g of durum.gorevler.values()) {
      if (g.odaId !== odaId || g.calisan !== ad) continue;
      if (g.durum === 'calisiyor') return g;
      if (g.durum === 'sirada') sirada = g;
    }
    return sirada;
  }

  function aracSatiri(gorev) {
    if (gorev === null || gorev.durum !== 'calisiyor') return null;
    return durum.canliArac.get(gorev.id) ?? null;
  }

  function kart(c, odaId) {
    const gorev = calisanGorevi(odaId, c.ad);
    const secili = durum.calisan === c.ad;
    const durumMetni = gorev === null ? 'Boşta' : null;
    const arac = aracSatiri(gorev);
    // İç içe düğme olmaz: kart ve "Kurallar" düğmesi aynı kutuda yan yana durur.
    return el(
      'div',
      { sinif: 'kart-kutu' },
      el(
        'button',
        {
          type: 'button',
          sinif: secili ? 'kart secili' : 'kart',
          'aria-pressed': secili ? 'true' : 'false',
          title: c.aciklama,
          tikla: () => eylem.calisanSec(c.ad),
        },
        el('span', { sinif: 'kart-ad', metin: c.ad }),
        el(
          'span',
          { sinif: 'kart-etiketler' },
          el('span', { sinif: 'etiket-kaynak', metin: c.kaynak }),
          el('span', { sinif: 'etiket-model', metin: c.model ?? 'varsayılan model' }),
        ),
        el(
          'span',
          { sinif: 'kart-durum' },
          durumMetni === null ? durumRozeti(gorev.durum) : el('span', { sinif: 'durum durum-bosta', metin: durumMetni }),
        ),
        arac !== null && el('span', { sinif: 'arac-satiri', metin: arac }),
      ),
      el('button', { type: 'button', sinif: 'dugme kucuk kurallar-dugme', metin: 'Kurallar', 'aria-label': `${c.ad} kuralları`, tikla: () => eylem.kurallariAc(c.ad) }),
    );
  }

  function aramaSonuclari() {
    const sorgu = durum.arama;
    kartlarBaslik.textContent = `Arama sonuçları: ${sorgu}`;
    if (durum.aramaYukleniyor) {
      kartlar.append(el('p', { sinif: 'ikincil', metin: 'Çalışanlar taranıyor...' }));
      return;
    }
    let sayi = 0;
    for (const kat of durum.bina?.katlar ?? []) {
      for (const oda of kat.odalar) {
        const bilgi = durum.calisanlar.get(oda.id);
        if (bilgi === undefined) continue;
        for (const c of bilgi.calisanlar) {
          if (!eslesir(c.ad, sorgu) && !eslesir(c.aciklama, sorgu)) continue;
          sayi += 1;
          kartlar.append(
            el(
              'button',
              { type: 'button', sinif: 'kart sonuc-kart', title: c.aciklama, tikla: () => eylem.aramaSonucunuAc(kat.id, oda.id, c.ad) },
              el('span', { sinif: 'kart-ad', metin: c.ad }),
              el('span', { sinif: 'kart-oda', metin: odaEtiketi(durum.bina, oda.id) }),
              el('span', { sinif: 'kart-aciklama', metin: c.aciklama }),
            ),
          );
        }
      }
    }
    if (sayi === 0) kartlar.append(el('p', { sinif: 'ikincil', metin: 'Eşleşen çalışan yok.' }));
  }

  function kartlariCiz() {
    bosalt(kartlar);
    bosalt(uyarilar);
    if (durum.arama !== '') {
      aramaSonuclari();
      return;
    }
    kartlarBaslik.textContent = 'Çalışanlar';
    const oda = seciliOda();
    if (oda === undefined) return;
    if (durum.calisanHata !== null && !durum.calisanlar.has(oda.id)) {
      kartlar.append(el('p', { sinif: 'uyari', metin: durum.calisanHata }));
      return;
    }
    const bilgi = durum.calisanlar.get(oda.id);
    if (bilgi === undefined) {
      kartlar.append(el('p', { sinif: 'ikincil', metin: 'Yükleniyor...' }));
      return;
    }
    if (bilgi.calisanlar.length === 0) {
      kartlar.append(el('p', { sinif: 'ikincil', metin: 'Bu odada çalışan yok.' }));
    }
    for (const c of bilgi.calisanlar) kartlar.append(kart(c, oda.id));
    for (const u of bilgi.uyarilar) uyarilar.append(el('li', { metin: u }));
  }

  function sonGorevleriCiz() {
    bosalt(sonGorevler);
    const liste = [...durum.gorevler.values()]
      .filter((g) => g.odaId === durum.odaId)
      .sort((a, b) => b.olusturma - a.olusturma)
      .slice(0, SON_GOREV_SAYISI);
    if (liste.length === 0) {
      sonGorevler.append(el('li', { sinif: 'ikincil', metin: 'Bu odada henüz görev yok.' }));
      return;
    }
    for (const g of liste) {
      const aktif = g.id === durum.acikGorevId;
      sonGorevler.append(
        el(
          'li',
          {},
          el(
            'button',
            { type: 'button', sinif: aktif ? 'gorev-satir secili' : 'gorev-satir', tikla: () => eylem.gorevAc(g.id) },
            durumRozeti(g.durum),
            el('span', { sinif: 'gorev-calisan', metin: g.calisan }),
            el('span', { sinif: 'gorev-baslik', metin: g.baslik }),
            el('span', { sinif: 'gorev-zaman', metin: zamanMetni(g.olusturma) }),
          ),
        ),
      );
    }
  }

  async function aramaDegisti() {
    const sorgu = ara.value.trim();
    durum.arama = sorgu;
    const bu = ++aramaSayaci;
    if (sorgu === '') {
      durum.aramaYukleniyor = false;
      kartlariCiz();
      return;
    }
    durum.aramaYukleniyor = true;
    kartlariCiz();
    await eylem.tumCalisanlariYukle();
    if (bu !== aramaSayaci) return;
    durum.aramaYukleniyor = false;
    kartlariCiz();
  }

  ara.addEventListener('input', () => {
    aramaDegisti();
  });
  ara.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && ara.value !== '') {
      ara.value = '';
      aramaDegisti();
    }
  });

  function aramayiTemizle() {
    ara.value = '';
    durum.arama = '';
    durum.aramaYukleniyor = false;
    aramaSayaci += 1;
  }

  function ciz() {
    baslikCiz();
    kartlariCiz();
    sonGorevleriCiz();
  }

  return { ciz, baslikCiz, kartlariCiz, sonGorevleriCiz, aramayiTemizle };
}
