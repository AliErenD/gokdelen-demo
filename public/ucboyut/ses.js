// Açılıp kapatılabilir hafif mekanik ses tasarımı (Web Audio API, sıfır dış dosya).
const DEPO_ANAHTARI = 'gokdelen-ses';
const OLAY_ANAHTARI = 'gokdelen-ses-olaylar';
// Hangi görev olayının ses çıkaracağı. Varsayılan: başlama sessiz, bitiş ve hata sesli.
export const SES_OLAYLARI = [['basla', 'Görev başladı'], ['bitti', 'Görev bitti'], ['hata', 'Görev hata verdi']];
const VARSAYILAN_OLAYLAR = { basla: false, bitti: true, hata: true };

export function sesOlaylariOku() {
  try {
    const ham = JSON.parse(localStorage.getItem(OLAY_ANAHTARI) ?? '{}');
    const sonuc = { ...VARSAYILAN_OLAYLAR };
    for (const [ad] of SES_OLAYLARI) if (typeof ham?.[ad] === 'boolean') sonuc[ad] = ham[ad];
    return sonuc;
  } catch {
    return { ...VARSAYILAN_OLAYLAR };
  }
}

export function sesOlaylariYaz(secim) {
  const temiz = {};
  for (const [ad] of SES_OLAYLARI) temiz[ad] = secim?.[ad] === true;
  try {
    localStorage.setItem(OLAY_ANAHTARI, JSON.stringify(temiz));
  } catch {
    // Depo kapalıysa seçim yalnız bu oturumda geçerli olmaz; varsayılan kalır.
  }
}

function tercihOku() {
  try {
    return localStorage.getItem(DEPO_ANAHTARI) !== 'kapali';
  } catch {
    return true;
  }
}

export function sesKur() {
  let acik = tercihOku();
  let baglam = null;

  function baglamAl() {
    if (!acik) return null;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx === undefined) return null;
    if (baglam === null) baglam = new Ctx();
    if (baglam.state === 'suspended') baglam.resume().catch(() => {});
    return baglam;
  }

  function tonCal(frekans, sure, tur, sesDuzeyi, gecikme = 0) {
    const ctx = baglamAl();
    if (ctx === null) return;
    try {
      const t0 = ctx.currentTime + gecikme;
      const osc = ctx.createOscillator();
      const kazanc = ctx.createGain();
      osc.type = tur;
      osc.frequency.setValueAtTime(frekans, t0);
      kazanc.gain.setValueAtTime(0.0001, t0);
      kazanc.gain.exponentialRampToValueAtTime(sesDuzeyi, t0 + 0.012);
      kazanc.gain.exponentialRampToValueAtTime(0.0001, t0 + sure);
      osc.connect(kazanc);
      kazanc.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + sure + 0.02);
    } catch {
      // Tarayıcı kullanıcı etkileşimi öncesi sesi engelleyebilir.
    }
  }

  // Kamera değişiminde kısa mekanik deklanşör tıkırtısı.
  function kameraTik() {
    tonCal(880, 0.032, 'triangle', 0.035, 0);
    tonCal(320, 0.045, 'sine', 0.04, 0.018);
  }

  function gorevBasla() {
    if (!sesOlaylariOku().basla) return;
    tonCal(420, 0.09, 'sine', 0.035, 0);
    tonCal(560, 0.12, 'sine', 0.04, 0.07);
  }

  function gorevBitti(panelMi = false) {
    if (!sesOlaylariOku().bitti) return;
    tonCal(523.25, 0.14, 'triangle', 0.055, 0);
    tonCal(659.25, 0.18, 'triangle', 0.055, 0.09);
    if (panelMi) tonCal(783.99, 0.24, 'triangle', 0.06, 0.18);
  }

  function gorevHata() {
    if (!sesOlaylariOku().hata) return;
    tonCal(260, 0.14, 'sawtooth', 0.03, 0);
    tonCal(195, 0.22, 'sawtooth', 0.032, 0.13);
  }

  function sessizlikUyarisi() {
    tonCal(620, 0.07, 'sine', 0.03, 0);
    tonCal(620, 0.07, 'sine', 0.025, 0.14);
  }

  function durumDegistir(yeni) {
    acik = Boolean(yeni);
    try {
      localStorage.setItem(DEPO_ANAHTARI, acik ? 'acik' : 'kapali');
    } catch {
      // Depo kapalıysa yalnız bu oturumda geçerli kalır.
    }
    if (acik) kameraTik();
    return acik;
  }

  return {
    acikMi: () => acik,
    degistir: () => durumDegistir(!acik),
    kameraTik,
    gorevBasla,
    gorevBitti,
    gorevHata,
    sessizlikUyarisi,
  };
}
