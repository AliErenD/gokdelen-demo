// Kat ve oda düzenleme pencereleri. Her kayıt binanın tamamını PUT /api/bina ile yazar,
// sunucunun cevabı ekrana geri uygulanır (eylem.binaDegisti). Silmek klasörlere ve ajan dosyalarına dokunmaz.
import { bosalt, el } from './yardimci.js';
import {
  SINIR, adHatasi, alan, binaYaz, dugmeSatiri, hataGoster, hataTemizle, idGecerli, idOner,
  klasorAnahtari, metinGirdisi, pencereKur, tumOdalar, yolGecerli,
} from './form-ortak.js';
import { calisanAdiHatasi, calisanListesiKur } from './oda-calisanlar.js';

const VARSAYILAN_RENK = '#4c7a57';

export function duzenleKur(durum, eylem) {
  const katEkleDugme = document.getElementById('kat-ekle');
  const katDuzenleDugme = document.getElementById('kat-duzenle');
  const odaEkleDugme = document.getElementById('oda-ekle');
  const odaDuzenleDugme = document.getElementById('oda-duzenle');

  const seciliKat = () => durum.bina?.katlar.find((k) => k.id === durum.katId);
  const seciliOda = () => seciliKat()?.odalar.find((o) => o.id === durum.odaId);

  // ---- Kat penceresi ----
  const kp = pencereKur('kat-diyalog');
  const katAd = metinGirdisi(SINIR.ad);
  const katId = metinGirdisi(SINIR.ad);
  const katRenk = el('input', { type: 'color', 'aria-label': 'Kat rengi' });
  const katKaydet = el('button', { type: 'submit', sinif: 'dugme birincil', metin: 'Kaydet' });
  const katSil = el('button', { type: 'button', sinif: 'dugme', metin: 'Katı sil' });
  kp.form.append(
    alan('Kat adı', katAd, `En fazla ${SINIR.ad} karakter.`),
    alan('Kat kimliği', katId, 'Küçük harf, rakam ve tire, 2-40 karakter. Kayıttan sonra değişmez.'),
    alan('Renk', katRenk),
    dugmeSatiri(katKaydet, el('button', { type: 'button', sinif: 'dugme', metin: 'Vazgeç', tikla: () => kp.pencere.close() }), katSil),
  );
  let duzenlenenKat = null;
  let katIdElle = false;
  let islemde = false;

  katAd.addEventListener('input', () => {
    if (duzenlenenKat === null && !katIdElle) katId.value = idOner(katAd.value, new Set(durum.bina.katlar.map((k) => k.id)));
  });
  katId.addEventListener('input', () => {
    katIdElle = true;
  });

  function katAc(kat) {
    duzenlenenKat = kat;
    katIdElle = false;
    hataTemizle(kp.hata);
    kp.baslik.textContent = kat === null ? 'Yeni kat' : `Katı düzenle: ${kat.ad}`;
    katAd.value = kat?.ad ?? '';
    katId.value = kat?.id ?? '';
    katId.readOnly = kat !== null;
    katRenk.value = kat?.renk.toLowerCase() ?? VARSAYILAN_RENK;
    katSil.hidden = kat === null;
    kp.pencere.showModal();
    katAd.focus();
  }

  async function katYaz(degistir, tercih) {
    if (islemde) return;
    islemde = true;
    hataTemizle(kp.hata);
    try {
      const bina = structuredClone(durum.bina);
      degistir(bina);
      const sonuc = await binaYaz(bina);
      kp.pencere.close();
      await eylem.binaDegisti(sonuc, tercih);
    } catch (e) {
      hataGoster(kp.hata, e);
    } finally {
      islemde = false;
    }
  }

  kp.form.addEventListener('submit', (olay) => {
    olay.preventDefault();
    const ad = katAd.value.trim();
    const hata = adHatasi(ad, 'Kat adı');
    if (hata !== null) return hataGoster(kp.hata, [hata]);
    if (duzenlenenKat === null) {
      if (durum.bina.katlar.length >= SINIR.kat) return hataGoster(kp.hata, [`Binada en fazla ${SINIR.kat} kat olabilir.`]);
      if (!idGecerli(katId.value)) return hataGoster(kp.hata, ['Kat kimliği 2-40 karakter olmalı; yalnız küçük harf (a-z), rakam ve tire kullanılabilir.']);
      if (durum.bina.katlar.some((k) => k.id === katId.value)) return hataGoster(kp.hata, ['Bu kimlikte bir kat zaten var.']);
    }
    const id = duzenlenenKat?.id ?? katId.value;
    return katYaz((bina) => {
      if (duzenlenenKat === null) bina.katlar.push({ id, ad, renk: katRenk.value, odalar: [] });
      else {
        const k = bina.katlar.find((x) => x.id === id);
        k.ad = ad;
        k.renk = katRenk.value;
      }
    }, { katId: id });
  });

  katSil.addEventListener('click', () => {
    const kat = duzenlenenKat;
    if (kat === null) return;
    if (kat.odalar.length > 0) {
      const tamam = confirm(`"${kat.ad}" katında ${kat.odalar.length} oda var. Kat silinince odalar da binadan çıkar. Klasörlere ve ajan dosyalarına dokunulmaz. Silinsin mi?`);
      if (!tamam) return;
    }
    katYaz((bina) => {
      bina.katlar = bina.katlar.filter((k) => k.id !== kat.id);
    });
  });

  // ---- Oda penceresi ----
  const op = pencereKur('oda-diyalog');
  const odaAd = metinGirdisi(SINIR.ad);
  const odaId = metinGirdisi(SINIR.ad);
  const klasorler = el('textarea', { rows: 4, spellcheck: 'false', 'aria-label': 'Klasör yolları' });
  const eksikKutu = el('ul', { sinif: 'eksik-liste' });
  const calisanlar = calisanListesiKur((m) => hataGoster(op.hata, m));
  const odaKaydet = el('button', { type: 'submit', sinif: 'dugme birincil', metin: 'Kaydet' });
  const odaSil = el('button', { type: 'button', sinif: 'dugme', metin: 'Odayı sil' });
  op.form.append(
    alan('Oda adı', odaAd, `En fazla ${SINIR.ad} karakter.`),
    alan('Oda kimliği', odaId, 'Küçük harf, rakam ve tire, 2-40 karakter. Bütün binada benzersiz olmalı. Kayıttan sonra değişmez.'),
    alan('Klasörler', klasorler, `Her satıra bir klasör yolu (en fazla ${SINIR.klasor}), ör. C:\\Users\\ad\\Belgeler. İlk klasör çalışma klasörüdür. Bir klasör yalnız bir odada olabilir.`),
    eksikKutu,
    calisanlar.kok,
    dugmeSatiri(odaKaydet, el('button', { type: 'button', sinif: 'dugme', metin: 'Vazgeç', tikla: () => op.pencere.close() }), odaSil),
  );
  let duzenlenenOda = null;
  let odaIdElle = false;

  odaAd.addEventListener('input', () => {
    if (duzenlenenOda === null && !odaIdElle) odaId.value = idOner(odaAd.value, new Set(tumOdalar(durum.bina).map((o) => o.id)));
  });
  odaId.addEventListener('input', () => {
    odaIdElle = true;
  });

  function eksikCiz(oda) {
    bosalt(eksikKutu);
    const eksik = oda === null ? [] : (durum.klasorDurumu[oda.id]?.eksik ?? []);
    if (eksik.length > 0) eksikKutu.append(el('li', { sinif: 'uyari', metin: 'Bu klasörler bulunamadı:' }));
    for (const k of eksik) eksikKutu.append(el('li', { sinif: 'uyari eksik-yol', metin: k }));
  }

  function odaAc(oda) {
    if (seciliKat() === undefined) return;
    duzenlenenOda = oda;
    odaIdElle = false;
    hataTemizle(op.hata);
    op.baslik.textContent = oda === null ? `Yeni oda: ${seciliKat().ad}` : `Odayı düzenle: ${oda.ad}`;
    odaAd.value = oda?.ad ?? '';
    odaId.value = oda?.id ?? '';
    odaId.readOnly = oda !== null;
    klasorler.value = oda === null ? '' : oda.klasorler.join('\n');
    eksikCiz(oda);
    calisanlar.ayarla(oda?.calisanlar ?? []);
    odaSil.hidden = oda === null;
    op.pencere.showModal();
    odaAd.focus();
  }

  // Klasör satırlarını denetler. Hata varsa mesaj listesi, yoksa { liste } döner.
  function klasorleriOku() {
    const satirlar = klasorler.value.split(/\r?\n/).map((s) => s.trim()).filter((s) => s !== '');
    const hatalar = [];
    if (satirlar.length === 0) hatalar.push('En az bir klasör yolu gerekli.');
    if (satirlar.length > SINIR.klasor) hatalar.push(`Bir odada en fazla ${SINIR.klasor} klasör olabilir.`);
    const baskalari = new Map();
    for (const o of tumOdalar(durum.bina)) {
      if (o.id !== duzenlenenOda?.id) for (const k of o.klasorler) baskalari.set(klasorAnahtari(k), o.ad);
    }
    const gorulen = new Set();
    satirlar.forEach((yol, i) => {
      if (!yolGecerli(yol)) hatalar.push(`${i + 1}. satır sürücü harfiyle başlayan mutlak bir Windows yolu olmalı (ör. C:\\Klasor).`);
      const anahtar = klasorAnahtari(yol);
      if (gorulen.has(anahtar)) hatalar.push(`${i + 1}. satırdaki klasör aynı odada iki kez yazılmış.`);
      gorulen.add(anahtar);
      const sahip = baskalari.get(anahtar);
      if (sahip !== undefined) hatalar.push(`${i + 1}. satırdaki klasör "${sahip}" odasında zaten kullanılıyor.`);
    });
    return hatalar.length > 0 ? { hatalar } : { liste: satirlar };
  }

  async function odaYaz(degistir, tercih) {
    if (islemde) return;
    islemde = true;
    hataTemizle(op.hata);
    try {
      const bina = structuredClone(durum.bina);
      degistir(bina);
      const sonuc = await binaYaz(bina);
      op.pencere.close();
      await eylem.binaDegisti(sonuc, tercih);
    } catch (e) {
      hataGoster(op.hata, e);
    } finally {
      islemde = false;
    }
  }

  op.form.addEventListener('submit', (olay) => {
    olay.preventDefault();
    const kat = seciliKat();
    if (kat === undefined) return;
    const hatalar = [];
    const ad = odaAd.value.trim();
    const adHata = adHatasi(ad, 'Oda adı');
    if (adHata !== null) hatalar.push(adHata);
    if (duzenlenenOda === null) {
      if (kat.odalar.length >= SINIR.oda) hatalar.push(`Bir katta en fazla ${SINIR.oda} oda olabilir.`);
      if (!idGecerli(odaId.value)) hatalar.push('Oda kimliği 2-40 karakter olmalı; yalnız küçük harf (a-z), rakam ve tire kullanılabilir.');
      else if (tumOdalar(durum.bina).some((o) => o.id === odaId.value)) hatalar.push('Bu kimlikte bir oda zaten var. Oda kimlikleri bütün binada benzersiz olmalı.');
    }
    const k = klasorleriOku();
    if (k.hatalar !== undefined) hatalar.push(...k.hatalar);
    const calisanListesi = calisanlar.liste();
    if (calisanListesi.length > SINIR.calisan) hatalar.push(`Bir odada en fazla ${SINIR.calisan} çalışan olabilir.`);
    for (const c of calisanListesi) {
      const h = calisanAdiHatasi(c);
      if (h !== null) hatalar.push(h);
    }
    if (hatalar.length > 0) return hataGoster(op.hata, hatalar);

    const id = duzenlenenOda?.id ?? odaId.value;
    return odaYaz((bina) => {
      const hedef = bina.katlar.find((x) => x.id === kat.id);
      const yeni = { id, ad, klasorler: k.liste, calisanlar: calisanListesi };
      if (duzenlenenOda === null) hedef.odalar.push(yeni);
      else hedef.odalar = hedef.odalar.map((o) => (o.id === id ? yeni : o));
    }, { katId: kat.id, odaId: id });
  });

  odaSil.addEventListener('click', () => {
    const oda = duzenlenenOda;
    const kat = seciliKat();
    if (oda === null || kat === undefined) return;
    if (!confirm(`"${oda.ad}" odası binadan çıkarılsın mı? Klasörlere ve ajan dosyalarına dokunulmaz.`)) return;
    odaYaz((bina) => {
      const hedef = bina.katlar.find((x) => x.id === kat.id);
      hedef.odalar = hedef.odalar.filter((o) => o.id !== oda.id);
    }, { katId: kat.id });
  });

  // ---- Düğmeler ----
  katEkleDugme.addEventListener('click', () => katAc(null));
  katDuzenleDugme.addEventListener('click', () => {
    const kat = seciliKat();
    if (kat !== undefined) katAc(kat);
  });
  odaEkleDugme.addEventListener('click', () => odaAc(null));
  odaDuzenleDugme.addEventListener('click', () => {
    const oda = seciliOda();
    if (oda !== undefined) odaAc(oda);
  });

  function ciz() {
    katDuzenleDugme.disabled = seciliKat() === undefined;
    odaEkleDugme.disabled = seciliKat() === undefined;
    odaDuzenleDugme.disabled = seciliOda() === undefined;
  }

  return { ciz };
}
