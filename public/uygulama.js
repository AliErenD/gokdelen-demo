// Giriş noktası: ortak durum, veri yükleme, canlı olaylar, bildirim ve sekme başlığı.
import { adres, anahtariHazirla, istek, olaylariDinle, yetkisizOlunca, YetkisizHata } from './api.js';
import { ayarlarKur } from './ayarlar.js';
import { binaSeritKur } from './bina-serit.js';
import { calisanFormuKur } from './calisan-formu.js';
import { duzenleKur } from './duzenle.js';
import { gorevKutusuKur } from './gorev-kutusu.js';
import { katGorunumKur } from './kat-gorunum.js';
import { kurallarDiyaloguKur } from './kurallar.js';
import { sonucPanelKur } from './sonuc-panel.js';
import { departmanKataloguKur } from './ucboyut/departman-katalog.js';
import { devirDiyaloguKur } from './ucboyut/devir-diyalog.js';
import { hafizaVeArsivKur } from './ucboyut/hafiza-duzenle.js';
import { sahne3DKur } from './ucboyut/sahne.js';
import { sesKur } from './ucboyut/ses.js';
import { ustCubukKur } from './ucboyut/ust-cubuk.js';
import { durumEtiketi, odaBul } from './yardimci.js';
import { evrenPanelKur } from './evren-panel.js';
import { kontrolMerkeziKur, kotaMetni } from './kontrol-merkezi.js';

const ANAHTAR_YOK_MESAJI = "Gökdelen'i masaüstündeki Gokdelen kısayoluyla aç.";
const ILK_GOREV_SAYISI = 200;
const CANLI_METIN_SINIRI = 200000;
const BINA_YENILEME_ARASI_MS = 5000;

// Bütün ekranların paylaştığı durum. Yalnız bu dosya ve eylem fonksiyonları değiştirir.
const durum = {
  bina: null,
  klasorDurumu: {},
  katId: null,
  odaId: null,
  calisan: null,
  calisanlar: new Map(), // odaId -> { calisanlar, uyarilar }
  calisanHata: null,
  gorevler: new Map(), // id -> Gorev
  canliMetin: new Map(), // gorevId -> o ana kadar gelen metin
  canliArac: new Map(), // gorevId -> "Okuyor: ..." satırı
  acikGorevId: null,
  acikPanelId: null, // doluysa sağ panelde panel görünümü açıktır
  ozet: { adet: 0, maliyetUsd: 0, token: 0 },
  arama: '',
  aramaYukleniyor: false,
  bagli: true,
  kameraKatId: null,
  evren: null, // /api/evren cevabı: ruh, kıdem, kat uyarıları, notlar, şehir
};

let serit;
let katGorunum;
let kutu;
let panel;
let kurallar;
let duzenle;
let ses;
let ustCubuk;
let hafizaArsiv;
let devirDiyalog;
let sahne3D = null;
let kaynak = null;
let yuklemeler = new Map(); // odaId -> süren istek
let sonBinaYenileme = 0;
let ozetZamanlayici = null;
let evrenPanel = null;
let kontrolMerkezi = null;
let evrenZamanlayici = null;
const EVREN_YENILEME_MS = 60000;

// Evren durumu sunucuda görev geçmişinden hesaplanır. Claude çağırmaz.
async function evrenYenile() {
  try {
    durum.evren = await istek('GET', '/api/evren');
  } catch {
    return;
  }
  const n = durum.evren.notlar?.length ?? 0;
  const dugme = document.getElementById('evren-dugme');
  if (dugme) dugme.textContent = n > 0 ? `Evren (${n} not)` : 'Evren';
  if (sahne3D !== null) sahne3D.evrenUygula(durum.evren);
  if (evrenPanel !== null) evrenPanel.sekmeleriCiz();
}

function evrenYenilePlanla() {
  clearTimeout(evrenZamanlayici);
  evrenZamanlayici = setTimeout(evrenYenile, 1500);
}

function tamMesaj(metin) {
  document.getElementById('uygulama').hidden = true;
  document.getElementById('tam-mesaj').hidden = false;
  document.getElementById('tam-mesaj-metin').textContent = metin;
  if (kaynak !== null) kaynak.close();
}

function hepsiniCiz() {
  serit.ciz();
  ustCubuk.ciz();
  katGorunum.ciz();
  kutu.ciz();
  panel.ciz();
  duzenle.ciz();
  if (sahne3D !== null) sahne3D.senkronizeEt();
}

function gorevleriEkle(liste) {
  for (const g of liste) durum.gorevler.set(g.id, g);
}

function sekmeBasligi() {
  let n = 0;
  for (const g of durum.gorevler.values()) if (g.durum === 'calisiyor') n += 1;
  document.title = n > 0 ? `(${n}) Gökdelen` : 'Gökdelen';
}

// Odanın çalışanları oturum boyunca saklanır. Bina değişince temizlenir.
function calisanlariAl(odaId) {
  const onbellekte = durum.calisanlar.get(odaId);
  if (onbellekte !== undefined) return Promise.resolve(onbellekte);
  const suren = yuklemeler.get(odaId);
  if (suren !== undefined) return suren;
  const p = istek('GET', adres('/api/calisanlar', { odaId }))
    .then((sonuc) => {
      durum.calisanlar.set(odaId, { calisanlar: sonuc.calisanlar, uyarilar: sonuc.uyarilar ?? [] });
      return durum.calisanlar.get(odaId);
    })
    .finally(() => yuklemeler.delete(odaId));
  yuklemeler.set(odaId, p);
  return p;
}

async function tumCalisanlariYukle() {
  const odalar = (durum.bina?.katlar ?? []).flatMap((k) => k.odalar);
  await Promise.allSettled(odalar.map((o) => calisanlariAl(o.id)));
}

async function odaGorevleriniYukle(odaId) {
  try {
    const sonuc = await istek('GET', adres('/api/gorevler', { odaId, limit: 20 }));
    gorevleriEkle(sonuc.gorevler);
    if (durum.odaId === odaId) {
      katGorunum.sonGorevleriCiz();
      katGorunum.kartlariCiz();
    }
  } catch (e) {
    if (e instanceof YetkisizHata) return;
    // Son görevler yüklenemezse oda yine kullanılabilir.
  }
}

function varsayilanCalisan(odaId, istenen) {
  const bilgi = durum.calisanlar.get(odaId);
  const liste = bilgi === undefined ? [] : bilgi.calisanlar;
  if (istenen !== undefined && liste.some((c) => c.ad === istenen)) return istenen;
  if (durum.calisan !== null && liste.some((c) => c.ad === durum.calisan)) return durum.calisan;
  return liste[0]?.ad ?? null;
}

async function odaSec(katId, odaId, calisanAdi) {
  durum.katId = katId;
  durum.odaId = odaId;
  durum.calisanHata = null;
  durum.calisan = varsayilanCalisan(odaId, calisanAdi);
  hepsiniCiz();
  odaGorevleriniYukle(odaId);
  try {
    await calisanlariAl(odaId);
  } catch (e) {
    if (e instanceof YetkisizHata) return;
    if (durum.odaId === odaId) {
      durum.calisanHata = e.message;
      hepsiniCiz();
    }
    return;
  }
  if (durum.odaId !== odaId) return;
  durum.calisan = varsayilanCalisan(odaId, calisanAdi);
  hepsiniCiz();
}

function katSec(katId) {
  const kat = durum.bina?.katlar.find((k) => k.id === katId);
  if (kat === undefined) return;
  const oda = kat.odalar.find((o) => o.id === durum.odaId) ?? kat.odalar[0];
  if (oda === undefined) {
    durum.katId = katId;
    durum.odaId = null;
    hepsiniCiz();
    return;
  }
  katGorunum.aramayiTemizle();
  odaSec(katId, oda.id);
}

const eylem = {
  evrenYenile,
  katSec,
  katOdakla: (katId) => {
    durum.kameraKatId = katId;
    if (katId !== '__lobi__') katSec(katId);
    else ustCubuk.ciz();
    if (sahne3D !== null && ustCubuk.modAl() === '3d') sahne3D.katOdakla(katId);
  },
  disBinayaDon: () => {
    durum.kameraKatId = null;
  if (sahne3D !== null) sahne3D.katOdakla(null);
  ustCubuk.ciz();
  },
  duvarDegistir: () => {
    if (sahne3D !== null) sahne3D.duvarDegistir();
  },
  duvarDurumDegisti: (acik) => {
    if (ustCubuk) ustCubuk.duvarDurumAyarla(acik);
  },
  kameraDegisti: () => {
    if (ustCubuk) ustCubuk.ciz();
  },
  kaliteAyarla: (seviye) => {
    if (sahne3D !== null) sahne3D.kaliteAyarla(seviye);
  },
  // O anki 3D görüntüyü PNG olarak indirir (etiketler resme girmez).
  fotografCek: async () => {
    if (sahne3D === null) return;
    const blob = await sahne3D.fotografCek();
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `gokdelen-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  },
  atmosferAyarla: (mod) => {
    if (sahne3D !== null) sahne3D.atmosferAyarla(mod);
  },
  kutuDosyaEkle: (dosya) => kutu.dosyaEkle(dosya),
  gorevIptal: async (id) => {
    try {
      const sonuc = await istek('POST', `/api/gorevler/${encodeURIComponent(id)}/iptal`, {});
      if (sonuc.gorev) gorevGeldi(sonuc.gorev);
    } catch {
      // Hata durumunda görev durumu bir sonraki SSE olayında eşitlenir.
    }
  },
  // Kontrol Merkezi "Yeniden dene" ve "Sürdür". Hata mesajını çağıran gösterir.
  gorevYenidenAc: async (id, tur) => {
    const yol = tur === 'surdur' ? 'surdur' : 'yeniden';
    const sonuc = await istek('POST', `/api/gorevler/${encodeURIComponent(id)}/${yol}`, {});
    if (sonuc.gorev) gorevGeldi(sonuc.gorev);
    return sonuc.gorev;
  },
  devirPenceresiAc: (gorev) => devirDiyalog.ac(gorev),
  evrakDevret: async ({ kaynakKatId, hedefKatId, hedefOdaId, hedefCalisan, metin }) => {
    await odaSec(hedefKatId, hedefOdaId, hedefCalisan);
    if (sahne3D !== null) {
      sahne3D.asansorDevret(kaynakKatId, hedefKatId);
      sahne3D.katOdakla(null);
    }
    ses.gorevBasla();
    kutu.metinHazirla(metin);
  },
  odaSec: (katId, odaId) => {
    katGorunum.aramayiTemizle();
    return odaSec(katId, odaId);
  },
  odaVeCalisanSec: (katId, odaId, calisanAdi) => {
    katGorunum.aramayiTemizle();
    return odaSec(katId, odaId, calisanAdi);
  },
  aramaSonucunuAc: (katId, odaId, calisanAdi) => {
    katGorunum.aramayiTemizle();
    return odaSec(katId, odaId, calisanAdi);
  },
  calisanSec: (ad) => {
    durum.calisan = ad;
    katGorunum.kartlariCiz();
    kutu.ciz();
    if (sahne3D !== null) sahne3D.senkronizeEt();
  },
  gorevAc: (id) => {
    durum.acikGorevId = id;
    durum.acikPanelId = null;
    katGorunum.sonGorevleriCiz();
    panel.ciz();
    ustCubuk.cekmeceAc();
  },
  panelAc: (panelId) => {
    durum.acikPanelId = panelId;
    durum.acikGorevId = null;
    katGorunum.sonGorevleriCiz();
    panel.ciz();
    ustCubuk.cekmeceAc();
  },
  sonucCekmeceAc: () => ustCubuk.cekmeceAc(),
  katHafizaAc: (katId, katAd) => hafizaArsiv.hafizaAc(katId, katAd),
  katArsivAc: (katId, katAd) => hafizaArsiv.arsivAc(katId, katAd),
  panelVerildi: (sonuc) => {
    // Canlı olaylar bu cevaptan önce gelmiş olabilir. Daha yeni durumu eskisiyle ezme.
    for (const g of sonuc.uyeler) if (!durum.gorevler.has(g.id)) gorevGeldi(g);
    eylem.panelAc(sonuc.panelId);
  },
  gorevVerildi: (g) => {
    // Canlı olay bu cevaptan önce gelmiş olabilir. Daha yeni durumu eskisiyle ezme.
    if (!durum.gorevler.has(g.id)) gorevGeldi(g);
    eylem.gorevAc(g.id);
  },
  kurallariAc: (ad) => kurallar.ac(ad),
  tumCalisanlariYukle,
  // Düzenleme ekranları PUT /api/bina cevabını buraya verir. Yazma başarılı olduğu için
  // buradaki bir okuma hatası sessizce geçilir, ekran bir sonraki yenilemede düzelir.
  binaDegisti: (sonuc, tercih) => binaYenile(sonuc, tercih).then(() => tumCalisanlariYukle()).then(() => { if (sahne3D !== null) sahne3D.senkronizeEt(); }).catch(() => {}),
};

function ozetiYenile() {
  clearTimeout(ozetZamanlayici);
  ozetZamanlayici = setTimeout(async () => {
    try {
      const o = await istek('GET', '/api/ozet');
      durum.ozet = o;
      serit.ciz();
      ustCubuk.ciz();
      if (sahne3D !== null) sahne3D.senkronizeEt();
    } catch {
      // Özet gelmezse eski değer kalır.
    }
  }, 300);
}

function bildir(g) {
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    new Notification(`Gökdelen: ${g.calisan} ${durumEtiketi(g.durum).toLowerCase()}`, { body: g.baslik.slice(0, 120) });
  } catch {
    // Bildirim açılamazsa görev yine ekranda görünür.
  }
}

function gorevGeldi(g) {
  const onceki = durum.gorevler.get(g.id);
  durum.gorevler.set(g.id, g);
  if (g.durum !== 'calisiyor') {
    durum.canliArac.delete(g.id);
    if (g.durum !== 'sirada') durum.canliMetin.delete(g.id);
  }
  const bittiMi = g.durum === 'bitti' || g.durum === 'hata';
  const durumDegisti = onceki === undefined || onceki.durum !== g.durum;
  if (durumDegisti) {
    if (g.durum === 'calisiyor') ses.gorevBasla();
    else if (g.durum === 'bitti') ses.gorevBitti(g.panelId !== null);
    else if (g.durum === 'hata') ses.gorevHata();
  }
  if (bittiMi && durumDegisti) {
    bildir(g);
    evrenYenilePlanla();
  }
  if (onceki === undefined || bittiMi) ozetiYenile();
  sekmeBasligi();
  serit.ciz();
  ustCubuk.ciz();
  katGorunum.kartlariCiz();
  katGorunum.sonGorevleriCiz();
  if (g.id === durum.acikGorevId) panel.ciz();
  else if (g.panelId !== null && g.panelId === durum.acikPanelId) panel.panelYenile();
  if (sahne3D !== null) sahne3D.olayBildir({ tur: 'gorev', gorev: g, durumDegisti });
}

function aracMetni(o) {
  const ozet = typeof o.ozet === 'string' ? o.ozet : '';
  if (o.ad === 'Read') return `Okuyor: ${ozet}`;
  if (o.ad === 'Glob' || o.ad === 'Grep') return `Arıyor: ${ozet}`;
  return ozet === '' ? `Çalışıyor: ${o.ad}` : `${o.ad}: ${ozet}`;
}

// Kota bandı: kuyruk durduysa saatini, sınıra yaklaşıldıysa uyarıyı gösterir.
function kotaBandi(k) {
  const bant = document.getElementById('kota-bant');
  if (bant === null) return;
  const metin = kotaMetni(k);
  bant.textContent = metin;
  bant.hidden = metin === '';
}

function olayIsle(o) {
  if (kontrolMerkezi !== null) kontrolMerkezi.olay(o);
  if (o.tur === 'kota') kotaBandi(o);
  if (o.tur === 'gorev' && o.gorev !== null && typeof o.gorev === 'object' && typeof o.gorev.id === 'string') {
    gorevGeldi(o.gorev);
  } else if (o.tur === 'arac' && typeof o.gorevId === 'string') {
    durum.canliArac.set(o.gorevId, aracMetni(o));
    katGorunum.kartlariCiz();
    if (o.gorevId === durum.acikGorevId) panel.canliGuncelle();
    if (sahne3D !== null) sahne3D.olayBildir(o);
  } else if (o.tur === 'metin' && typeof o.gorevId === 'string' && typeof o.parca === 'string') {
    const yeni = ((durum.canliMetin.get(o.gorevId) ?? '') + o.parca).slice(-CANLI_METIN_SINIRI);
    durum.canliMetin.set(o.gorevId, yeni);
    if (o.gorevId === durum.acikGorevId) panel.canliGuncelle();
    if (sahne3D !== null) sahne3D.olayBildir(o);
  }
}

async function gorevleriYukle() {
  const sonuc = await istek('GET', adres('/api/gorevler', { limit: ILK_GOREV_SAYISI }));
  gorevleriEkle(sonuc.gorevler);
  const o = await istek('GET', '/api/ozet');
  durum.ozet = o;
  if (o.kota) kotaBandi(o.kota);
  sekmeBasligi();
}

function binaUygula(sonuc) {
  durum.bina = sonuc.bina;
  durum.klasorDurumu = sonuc.klasorDurumu ?? {};
}

// Bina değişince çalışan önbelleği atılır. Açık odanın listesi önce yeniden okunur,
// böylece kartlar yenilenirken boş görünmez. hazir verilirse (PUT cevabı) sunucuya sorulmaz.
// tercih { katId, odaId? } düzenlemeden sonra gösterilecek kat ve odayı belirler.
async function binaYenile(hazir, tercih) {
  sonBinaYenileme = Date.now();
  const sonuc = hazir ?? (await istek('GET', '/api/bina'));
  binaUygula(sonuc);
  if (tercih !== undefined && durum.bina.katlar.some((k) => k.id === tercih.katId)) {
    durum.calisanlar = new Map();
    yuklemeler = new Map();
    if (tercih.odaId !== undefined && odaBul(durum.bina, tercih.odaId) !== null) await odaSec(tercih.katId, tercih.odaId);
    else katSec(tercih.katId);
    return;
  }
  const yeni = new Map();
  if (durum.odaId !== null && odaBul(durum.bina, durum.odaId) !== null) {
    try {
      const c = await istek('GET', adres('/api/calisanlar', { odaId: durum.odaId }));
      yeni.set(durum.odaId, { calisanlar: c.calisanlar, uyarilar: c.uyarilar ?? [] });
    } catch (e) {
      if (e instanceof YetkisizHata) return;
    }
  }
  durum.calisanlar = yeni;
  yuklemeler = new Map();
  const odaVar = durum.bina.katlar.some((k) => k.odalar.some((o) => o.id === durum.odaId));
  if (!odaVar) {
    // Açık oda silindiyse aynı katın ilk odasına, kat da yoksa ilk dolu kata geçilir.
    const ayniKat = durum.bina.katlar.find((k) => k.id === durum.katId);
    const ilk = ayniKat !== undefined && ayniKat.odalar.length > 0 ? ayniKat : durum.bina.katlar.find((k) => k.odalar.length > 0);
    if (ayniKat !== undefined && ayniKat.odalar.length === 0) {
      durum.odaId = null;
      hepsiniCiz();
    } else if (ilk !== undefined) await odaSec(ilk.id, ilk.odalar[0].id);
    else {
      durum.katId = null;
      durum.odaId = null;
      hepsiniCiz();
    }
    return;
  }
  durum.calisan = varsayilanCalisan(durum.odaId);
  hepsiniCiz();
}

function canliBaglantiKur() {
  kaynak = olaylariDinle(olayIsle, {
    acildi: () => {
      const koptuydu = !durum.bagli;
      durum.bagli = true;
      serit.ciz();
      // Kopukken kaçan olaylar olabilir, listeyi baştan oku.
      if (koptuydu) gorevleriYukle().then(hepsiniCiz).catch(() => {});
    },
    koptu: () => {
      durum.bagli = false;
      serit.ciz();
    },
  });
}

async function basla() {
  const anahtar = anahtariHazirla();
  if (anahtar === null || anahtar === '') {
    tamMesaj(ANAHTAR_YOK_MESAJI);
    return;
  }
  yetkisizOlunca(() => tamMesaj(ANAHTAR_YOK_MESAJI));

  serit = binaSeritKur(durum, eylem);
  ses = sesKur();
  ustCubuk = ustCubukKur(durum, eylem, ses, (yeniMod) => {
    if (sahne3D !== null) sahne3D.gorunurlukAyarla(yeniMod === '3d');
  });
  katGorunum = katGorunumKur(durum, eylem);
  kutu = gorevKutusuKur(durum, eylem);
  panel = sonucPanelKur(durum, eylem);
  kurallar = kurallarDiyaloguKur();
  duzenle = duzenleKur(durum, eylem);
  calisanFormuKur(durum, eylem);
  ayarlarKur(durum, eylem);
  const katalog = departmanKataloguKur(durum, eylem);
  hafizaArsiv = hafizaVeArsivKur(durum, eylem);
  devirDiyalog = devirDiyaloguKur(durum, eylem);
  document.getElementById('katalog-dugme')?.addEventListener('click', () => katalog.ac());
  evrenPanel = evrenPanelKur(durum, eylem);
  document.getElementById('evren-dugme')?.addEventListener('click', () => evrenPanel.ac());
  kontrolMerkezi = kontrolMerkeziKur(durum, eylem);
  document.getElementById('kontrol-dugme')?.addEventListener('click', () => kontrolMerkezi.ac());

  try {
    binaUygula(await istek('GET', '/api/bina'));
    await gorevleriYukle();
  } catch (e) {
    if (!(e instanceof YetkisizHata)) tamMesaj(e.message);
    return;
  }
  document.getElementById('uygulama').hidden = false;
  sahne3D = sahne3DKur(
    document.getElementById('sahne-3d'),
    durum,
    eylem,
    ses,
    (mesaj) => ustCubuk.modSec('2d', mesaj),
  );
  sahne3D.gorunurlukAyarla(ustCubuk.modAl() === '3d');
  canliBaglantiKur();
  evrenYenile();
  setInterval(() => { if (!document.hidden) evrenYenile(); }, EVREN_YENILEME_MS);

  const ilkKat = durum.bina.katlar.find((k) => k.odalar.length > 0);
  if (ilkKat === undefined) {
    durum.katId = durum.bina.katlar[0]?.id ?? null;
    hepsiniCiz();
  } else {
    await odaSec(ilkKat.id, ilkKat.odalar[0].id);
  }
  // 3D binada bütün katlardaki robotlar görünsün diye diğer odaların ajanları da yüklenir.
  tumCalisanlariYukle().then(() => {
    hepsiniCiz();
  }).catch(() => {});

  // Sekmeye dönünce klasör durumu ve çalışan listesi tazelenir.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || Date.now() - sonBinaYenileme < BINA_YENILEME_ARASI_MS) return;
    // Önbellek bina yenilenirken sıfırlanır; 3D etiketler ve robotlar için hepsi yeniden yüklenir.
    binaYenile()
      .then(() => tumCalisanlariYukle())
      .then(() => { if (sahne3D !== null) sahne3D.senkronizeEt(); })
      .catch(() => {});
  });
}

basla();
