// Sunucuyla konuşan tek yer. Oturum anahtarı burada yönetilir (spec §9).

const ANAHTAR_ADI = 'gokdelen-anahtar';

let yetkisizDinleyici = null;
let bellekAnahtari = null;

// Adres çubuğundaki #anahtar=... değerini sessionStorage'a alır ve adresten siler.
// Anahtar yoksa null döner.
export function anahtariHazirla() {
  const parametreler = new URLSearchParams(location.hash.replace(/^#/, ''));
  const gelen = parametreler.get('anahtar');
  if (gelen !== null && gelen !== '') {
    try {
      sessionStorage.setItem(ANAHTAR_ADI, gelen);
    } catch {
      // Depolama kapalıysa anahtar yalnız bu sayfa yüklemesi boyunca bellekte kalır.
      bellekAnahtari = gelen;
    }
    history.replaceState(null, '', location.pathname + location.search);
  }
  return anahtarAl();
}

function anahtarAl() {
  try {
    return sessionStorage.getItem(ANAHTAR_ADI) ?? bellekAnahtari;
  } catch {
    return bellekAnahtari;
  }
}

// 401 gelince çağrılır (anahtar yok ya da eski sunucudan kalmış).
export function yetkisizOlunca(fn) {
  yetkisizDinleyici = fn;
}

export class YetkisizHata extends Error {
  constructor() {
    super('Oturum anahtarı geçersiz.');
    this.name = 'YetkisizHata';
  }
}

export function adres(yol, parametreler = {}) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(parametreler)) {
    if (v !== undefined && v !== null && v !== '') q.set(k, String(v));
  }
  const metin = q.toString();
  return metin === '' ? yol : `${yol}?${metin}`;
}

// Başarılıysa çözülmüş JSON döner. Hata cevabı { hata } ise Error olarak atılır.
export async function istek(yontem, yol, govde) {
  const secenek = {
    method: yontem,
    headers: {
      'X-Gokdelen-Anahtar': anahtarAl() ?? '',
      'Content-Type': 'application/json',
    },
  };
  if (govde !== undefined) secenek.body = JSON.stringify(govde);
  let cevap;
  try {
    cevap = await fetch(yol, secenek);
  } catch {
    throw new Error('Sunucuya ulaşılamadı. Gökdelen penceresi açık mı?');
  }
  let veri = null;
  try {
    veri = await cevap.json();
  } catch {
    veri = null;
  }
  if (cevap.status === 401) {
    if (yetkisizDinleyici !== null) yetkisizDinleyici();
    throw new YetkisizHata();
  }
  if (!cevap.ok) {
    const mesaj = veri !== null && typeof veri.hata === 'string' ? veri.hata : 'İstek başarısız oldu.';
    const hata = new Error(mesaj);
    // PUT /api/bina geçersiz binada ayrıntıyı hatalar listesinde döner.
    if (veri !== null && Array.isArray(veri.hatalar)) hata.hatalar = veri.hatalar.filter((h) => typeof h === 'string');
    throw hata;
  }
  return veri;
}

// Tek bir EventSource açar. Yeniden bağlanmayı tarayıcı kendisi yapar.
// secenek: { acildi(), koptu(kapandiMi) }. Her olay nesnesi fn'e verilir.
export function olaylariDinle(fn, secenek = {}) {
  const kaynak = new EventSource(adres('/api/olaylar', { anahtar: anahtarAl() ?? '' }));
  kaynak.onopen = () => secenek.acildi?.();
  kaynak.onerror = () => secenek.koptu?.(kaynak.readyState === EventSource.CLOSED);
  kaynak.onmessage = (m) => {
    let olay;
    try {
      olay = JSON.parse(m.data);
    } catch {
      return;
    }
    if (olay !== null && typeof olay === 'object' && typeof olay.tur === 'string') fn(olay);
  };
  return kaynak;
}
