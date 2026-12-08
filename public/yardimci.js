// Ortak küçük araçlar: DOM kurucu ve biçimleyiciler.
// HTML metni hiçbir yerde üretilmez. Dinamik metin yalnız textContent ya da metin düğümü olarak girer.

// el('button', { sinif: 'dugme', metin: 'Gönder', tikla: fn, disabled: true }, ...cocuklar)
// sinif, metin ve tikla özeldir. Diğer anahtarlar öznitelik olur (adları koddan gelir, veriden değil).
export function el(etiket, secenek = {}, ...cocuklar) {
  const e = document.createElement(etiket);
  for (const [anahtar, deger] of Object.entries(secenek)) {
    if (deger === undefined || deger === null || deger === false) continue;
    if (anahtar === 'sinif') e.className = deger;
    else if (anahtar === 'metin') e.textContent = deger;
    else if (anahtar === 'tikla') e.addEventListener('click', deger);
    else e.setAttribute(anahtar, deger === true ? '' : String(deger));
  }
  ekle(e, cocuklar);
  return e;
}

function ekle(ebeveyn, cocuklar) {
  for (const c of cocuklar) {
    if (c === undefined || c === null || c === false) continue;
    if (Array.isArray(c)) ekle(ebeveyn, c);
    else ebeveyn.append(c);
  }
}

export function bosalt(e) {
  e.replaceChildren();
}

const DURUM_ETIKETLERI = {
  sirada: 'Sırada',
  calisiyor: 'Çalışıyor',
  bitti: 'Bitti',
  hata: 'Hata',
  kesildi: 'Kesildi',
};

export function durumEtiketi(durum) {
  return DURUM_ETIKETLERI[durum] ?? String(durum);
}

// Durum rozeti: sınıf adı sabit listeden gelir, veriden değil.
export function durumRozeti(durum) {
  const sinif = Object.hasOwn(DURUM_ETIKETLERI, durum) ? durum : 'bilinmiyor';
  return el('span', { sinif: `durum durum-${sinif}`, metin: durumEtiketi(durum) });
}

export function sayiMetni(n) {
  return Number(n).toLocaleString('tr-TR');
}

export function tokenToplami(kullanim) {
  if (kullanim === undefined || kullanim === null) return 0;
  return (kullanim.girdi ?? 0) + (kullanim.cikti ?? 0) + (kullanim.onbellekYazma ?? 0) + (kullanim.onbellekOkuma ?? 0);
}

// Abonelikte gerçek ödeme yok, bu yüzden her tutar tahmindir.
export function maliyetMetni(usd) {
  if (typeof usd !== 'number') return 'maliyet bilinmiyor';
  const basamak = usd > 0 && usd < 0.01 ? 3 : 2;
  return '≈ $' + usd.toFixed(basamak) + ' (tahmini)';
}

export function zamanMetni(ms) {
  if (typeof ms !== 'number') return '';
  const t = new Date(ms);
  const bugun = new Date();
  const ayniGun = t.toDateString() === bugun.toDateString();
  if (ayniGun) return t.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
  return t.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function boyutMetni(bayt) {
  if (!bayt) return '';
  if (bayt < 1024) return `${bayt} B`;
  if (bayt < 1024 * 1024) return `${Math.round(bayt / 1024)} KB`;
  return `${(bayt / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

// Bina yardımcıları. `durum.bina` sunucudan gelen bina nesnesidir.
export function odaBul(bina, odaId) {
  if (bina === null) return null;
  for (const kat of bina.katlar) {
    const oda = kat.odalar.find((o) => o.id === odaId);
    if (oda !== undefined) return { kat, oda };
  }
  return null;
}

export function odaEtiketi(bina, odaId) {
  const b = odaBul(bina, odaId);
  return b === null ? '' : `${b.kat.ad} › ${b.oda.ad}`;
}

export function klasorEksik(durum, odaId) {
  const k = durum.klasorDurumu[odaId];
  return k !== undefined && Array.isArray(k.eksik) && k.eksik.length > 0;
}

// Renk bina.json'dan gelir. Yalnız #rrggbb kabul edilir.
export function renkGecerli(renk) {
  return typeof renk === 'string' && /^#[0-9a-fA-F]{6}$/.test(renk);
}
