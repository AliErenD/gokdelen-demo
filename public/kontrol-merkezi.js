// Kontrol Merkezi: bütün odalardaki ajanları tek ekranda izler ve yönetir.
// Özet GET /api/izleme'den gelir; canlı akış uygulamanın tek SSE bağlantısından (olay()) beslenir.
// Bütün metin textContent ile girer. Bu ekran Claude çağırmaz; yalnız İptal mevcut uç ile görevi durdurur.
import { istek } from './api.js';
import { bosalt, durumRozeti, el, odaEtiketi, sayiMetni } from './yardimci.js';

const AKIS_SINIRI = 60;
const YENILEME_GECIKMESI_MS = 400;
const OLAY_ADI = { eklendi: 'sıraya girdi', basladi: 'başladı', bitti: 'bitti', hata: 'hata verdi', kesildi: 'durduruldu', arac: '' };

export function sureMetni(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return '-';
  const sn = Math.floor(ms / 1000);
  if (sn < 60) return `${sn} sn`;
  const dk = Math.floor(sn / 60);
  if (dk < 60) return `${dk} dk ${String(sn % 60).padStart(2, '0')} sn`;
  return `${Math.floor(dk / 60)} sa ${String(dk % 60).padStart(2, '0')} dk`;
}

// 90 saniyedir araç ya da metin olayı gelmeyen çalışan görev "sessiz" sayılır.
export const SESSIZ_ESIK_MS = 90000;

// Kota durumundan üst bant metni. Boş metin bandı gizler.
export function kotaMetni(k) {
  if (!k || typeof k !== 'object') return '';
  if (typeof k.duraklamaBitis === 'number' && k.duraklamaBitis > Date.now()) {
    const saat = new Date(k.duraklamaBitis).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
    return `Kuyruk ${saat}'a kadar durdu (Claude kullanım sınırı)`;
  }
  if (k.durum === 'allowed_warning') return 'Claude kullanım sınırına yaklaşıldı';
  return '';
}

function yuzdeMetni(oran) {
  return typeof oran === 'number' ? `%${Math.round(oran * 100)}` : '-';
}

function saatMetni(ms) {
  return new Date(ms).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function aracSatiri(o) {
  const ozet = typeof o.ozet === 'string' ? o.ozet : '';
  if (o.ad === 'Read') return `Okuyor: ${ozet}`;
  if (o.ad === 'Glob' || o.ad === 'Grep') return `Arıyor: ${ozet}`;
  return ozet === '' ? String(o.ad) : `${o.ad}: ${ozet}`;
}

export function kontrolMerkeziKur(durum, eylem) {
  let veri = null; // { izleme, bugun }
  let alindi = 0; // veri geldiğinde Date.now(); canlı süre bundan sayılır
  let yenileZamanlayici = null;
  let saatZamanlayici = null;
  let hataMetni = '';
  const canli = []; // SSE'den gelen olaylar, en yeni başta
  const sonDurum = new Map(); // gorevId -> son görülen durum (geçişleri yakalamak için)
  const sonSes = new Map(); // gorevId -> son araç ya da metin olayının zamanı

  const baglanti = el('span', { sinif: 'km-baglanti' });
  const kapat = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Kapat' });
  const yenile = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Yenile' });
  const sayaclar = el('div', { sinif: 'km-sayaclar' });
  const kapasite = el('div', { sinif: 'km-kapasite', role: 'meter', 'aria-label': 'Eşzamanlı görev doluluğu' });
  const aktifKutu = el('div', { sinif: 'km-kutu' });
  const akisKutu = el('ol', { sinif: 'km-akis', 'aria-live': 'polite' });
  const ajanKutu = el('div', { sinif: 'km-kutu km-tablo-kap' });
  const bekleyenKutu = el('div', { sinif: 'km-kutu' });
  const olcumKutu = el('div', { sinif: 'km-sayaclar km-olcumler' });
  const kotaSatiri = el('p', { sinif: 'km-kota', role: 'status', hidden: true });
  const durumSatiri = el('p', { sinif: 'ikincil', role: 'status' });
  const diyalog = el('dialog', { sinif: 'form-diyalog km-diyalog', 'aria-label': 'Kontrol Merkezi' },
    el('div', { sinif: 'kurallar-ust' },
      el('h2', { metin: 'Kontrol Merkezi' }), baglanti,
      el('div', { sinif: 'km-ust-dugmeler' }, yenile, kapat)),
    kotaSatiri, sayaclar, kapasite,
    el('section', { sinif: 'km-bolum', 'aria-label': 'Seni bekleyen görevler' },
      el('h3', { metin: 'Seni bekleyen' }), bekleyenKutu),
    el('div', { sinif: 'km-izgara' },
      el('section', { sinif: 'km-bolum', 'aria-label': 'Aktif görevler' }, el('h3', { metin: 'Aktif görevler' }), aktifKutu),
      el('section', { sinif: 'km-bolum', 'aria-label': 'Canlı olay akışı' }, el('h3', { metin: 'Canlı olay akışı' }), akisKutu)),
    el('section', { sinif: 'km-bolum', 'aria-label': 'Ölçüler' },
      el('h3', { metin: 'Ölçüler (son 1000 görev)' }), olcumKutu),
    el('section', { sinif: 'km-bolum', 'aria-label': 'Ajan istatistikleri' },
      el('h3', { metin: 'Ajanlar (son 1000 görev)' }), ajanKutu),
    durumSatiri);
  document.body.append(diyalog);

  kapat.addEventListener('click', () => diyalog.close());
  yenile.addEventListener('click', () => yukle());
  diyalog.addEventListener('close', () => {
    clearInterval(saatZamanlayici);
    saatZamanlayici = null;
  });

  async function yukle() {
    try {
      veri = await istek('GET', '/api/izleme');
      alindi = Date.now();
      hataMetni = '';
    } catch (e) {
      hataMetni = e instanceof Error ? e.message : 'Özet alınamadı.';
    }
    ciz();
  }

  function yenilePlanla() {
    if (!diyalog.open) return;
    clearTimeout(yenileZamanlayici);
    yenileZamanlayici = setTimeout(yukle, YENILEME_GECIKMESI_MS);
  }

  function sayac(etiket, deger, sinif = '') {
    return el('div', { sinif: `km-sayac ${sinif}` }, el('span', { sinif: 'km-sayac-deger', metin: deger }), el('span', { sinif: 'km-sayac-etiket', metin: etiket }));
  }

  function ustCiz() {
    baglanti.textContent = durum.bagli ? 'Canlı' : 'Bağlantı koptu';
    baglanti.className = `km-baglanti ${durum.bagli ? 'km-canli' : 'km-kopuk'}`;
    bosalt(sayaclar);
    bosalt(kapasite);
    if (veri === null) return;
    const s = veri.izleme.sayilar;
    const sinir = veri.izleme.esZamanliSinir;
    const b = veri.bugun;
    const biten = s.bitti + s.hata;
    sayaclar.append(
      sayac('çalışıyor', `${s.calisiyor}/${sinir}`, s.calisiyor > 0 ? 'km-vurgu' : ''),
      sayac('sırada', String(s.sirada)),
      sayac('bugün görev', String(b.adet)),
      sayac('bugün token', sayiMetni(b.token)),
      sayac('bugün (tahmini)', `$${b.maliyetUsd.toFixed(2)}`),
      sayac('başarı oranı', biten === 0 ? '-' : `%${Math.round((s.bitti / biten) * 100)}`, s.hata > 0 ? 'km-uyari' : ''),
    );
    for (let i = 0; i < sinir; i++) {
      kapasite.append(el('span', { sinif: `km-yuva${i < s.calisiyor ? ' dolu' : ''}` }));
    }
    kapasite.setAttribute('aria-valuenow', String(s.calisiyor));
    kapasite.setAttribute('aria-valuemax', String(sinir));
    const kMetin = kotaMetni(veri.kota);
    kotaSatiri.textContent = kMetin;
    kotaSatiri.hidden = kMetin === '';
  }

  function olcumCiz() {
    bosalt(olcumKutu);
    const o = veri?.izleme?.olcumler;
    if (!o) return;
    olcumKutu.append(
      sayac('başarı (kesilenler hariç)', yuzdeMetni(o.basariOrani)),
      sayac('ortanca süre (p50)', sureMetni(o.p50SureMs ?? -1)),
      sayac('p95 süre', o.p95SureMs === null ? '20 görevden az' : sureMetni(o.p95SureMs)),
      sayac('başarılı görev başına', typeof o.basariliGorevBasinaUsd === 'number' ? `$${o.basariliGorevBasinaUsd.toFixed(3)}` : '-'),
      sayac('önbellekten okunan girdi', yuzdeMetni(o.onbellekPayi)),
    );
  }

  function bekleyenCiz() {
    bosalt(bekleyenKutu);
    const liste = veri?.izleme?.bekleyen ?? [];
    if (liste.length === 0) {
      bekleyenKutu.append(el('p', { sinif: 'ikincil', metin: 'Hata veren ya da yarıda kalan görev yok.' }));
      return;
    }
    for (const g of liste) {
      const tur = g.durum === 'hata' ? 'yeniden' : 'surdur';
      const dugme = el('button', { type: 'button', sinif: 'dugme kucuk birincil', metin: g.durum === 'hata' ? 'Yeniden dene' : 'Sürdür', 'aria-label': `${g.calisan} görevini ${g.durum === 'hata' ? 'yeniden dene' : 'sürdür'}` });
      const uyari = el('span', { sinif: 'uyari', role: 'alert' });
      dugme.addEventListener('click', async () => {
        dugme.disabled = true;
        try {
          await eylem.gorevYenidenAc(g.id, tur);
          yenilePlanla();
        } catch (e) {
          uyari.textContent = e instanceof Error ? e.message : 'İstek başarısız.';
          dugme.disabled = false;
        }
      });
      const ac = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Aç', tikla: () => { diyalog.close(); eylem.gorevAc(g.id); } });
      bekleyenKutu.append(el('div', { sinif: 'km-gorev', 'data-gorev': g.id },
        el('div', { sinif: 'km-gorev-ust' },
          durumRozeti(g.durum),
          el('strong', { metin: g.calisan }),
          el('span', { sinif: 'ikincil', metin: odaEtiketi(durum.bina, g.odaId) || g.odaId }),
          el('span', { sinif: 'km-sure', metin: saatMetni(g.zaman) })),
        el('div', { sinif: 'km-gorev-baslik', metin: g.baslik }),
        el('div', { sinif: 'km-gorev-dugmeler' }, ac, dugme, uyari)));
    }
  }

  function aktifCiz() {
    bosalt(aktifKutu);
    if (veri === null) return;
    const liste = veri.izleme.aktif;
    if (liste.length === 0) {
      aktifKutu.append(el('p', { sinif: 'ikincil', metin: 'Şu an çalışan ya da sırada bekleyen görev yok.' }));
      return;
    }
    const gecen = Date.now() - alindi;
    for (const g of liste) {
      const canliArac = g.durum === 'calisiyor' ? durum.canliArac.get(g.id) : undefined;
      const iptal = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'İptal', 'aria-label': `${g.calisan} görevini durdur` });
      iptal.addEventListener('click', async () => {
        iptal.disabled = true;
        await eylem.gorevIptal(g.id);
        yenilePlanla();
      });
      const ac = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Aç', tikla: () => { diyalog.close(); eylem.gorevAc(g.id); } });
      aktifKutu.append(el('div', { sinif: 'km-gorev', 'data-gorev': g.id },
        el('div', { sinif: 'km-gorev-ust' },
          durumRozeti(g.durum),
          el('strong', { metin: g.calisan }),
          el('span', { sinif: 'ikincil', metin: odaEtiketi(durum.bina, g.odaId) || g.odaId }),
          el('span', { sinif: 'km-sure', 'data-sure': String(g.sureMs), metin: sureMetni(g.sureMs + gecen) })),
        el('div', { sinif: 'km-gorev-baslik', metin: g.baslik }),
        canliArac ? el('div', { sinif: 'km-arac', metin: canliArac }) : null,
        g.durum === 'calisiyor' ? el('div', { sinif: 'km-sessiz uyari', 'data-sessiz': g.id, 'data-baslama': String(Date.now() - (g.sureMs + gecen)), hidden: true }) : null,
        el('div', { sinif: 'km-gorev-dugmeler' }, ac, iptal)));
    }
  }

  function sureleriGuncelle() {
    const gecen = Date.now() - alindi;
    for (const s of aktifKutu.querySelectorAll('.km-sure')) {
      s.textContent = sureMetni(Number(s.getAttribute('data-sure')) + gecen);
    }
    // Sessiz ajan: son araç ya da metin olayından (yoksa başlamadan) bu yana geçen süre.
    const simdi = Date.now();
    for (const s of aktifKutu.querySelectorAll('[data-sessiz]')) {
      const id = s.getAttribute('data-sessiz');
      const son = sonSes.get(id) ?? Number(s.getAttribute('data-baslama'));
      const sessiz = simdi - son;
      s.hidden = !(sessiz >= SESSIZ_ESIK_MS);
      if (!s.hidden) s.textContent = `Ajandan ${sureMetni(sessiz)} boyunca ses gelmedi. Takıldıysa İptal ile durdurabilirsin.`;
    }
  }

  // Sunucudaki geçmiş olaylar ile canlı olaylar birleşir; aynı görev ve tür bir kez yazılır.
  function akisCiz() {
    bosalt(akisKutu);
    const gorulen = new Set();
    const hepsi = [];
    for (const o of [...canli, ...(veri?.izleme.olaylar ?? [])]) {
      const anahtar = o.tur === 'arac' ? null : `${o.gorevId}:${o.tur}`;
      if (anahtar !== null) {
        if (gorulen.has(anahtar)) continue;
        gorulen.add(anahtar);
      }
      hepsi.push(o);
    }
    hepsi.sort((x, y) => y.zaman - x.zaman);
    if (hepsi.length === 0) {
      akisKutu.append(el('li', { sinif: 'ikincil', metin: 'Henüz olay yok.' }));
      return;
    }
    for (const o of hepsi.slice(0, AKIS_SINIRI)) {
      const metin = o.tur === 'arac' ? o.metin : `${OLAY_ADI[o.tur] ?? o.tur}: ${o.baslik}`;
      akisKutu.append(el('li', { sinif: `km-olay km-olay-${OLAY_ADI[o.tur] === undefined ? 'diger' : o.tur}` },
        el('time', { metin: saatMetni(o.zaman) }),
        el('strong', { metin: o.calisan }),
        el('span', { metin })));
    }
  }

  function ajanCiz() {
    bosalt(ajanKutu);
    if (veri === null) return;
    const ajanlar = veri.izleme.ajanlar;
    if (ajanlar.length === 0) {
      ajanKutu.append(el('p', { sinif: 'ikincil', metin: 'Henüz görev verilmedi.' }));
      return;
    }
    const baslik = ['Ajan', 'Toplam', 'Aktif', 'Bitti', 'Hata', 'Ort. süre', 'Token', 'Tahmini $'];
    const tablo = el('table', { sinif: 'km-tablo' },
      el('thead', {}, el('tr', {}, baslik.map((b) => el('th', { scope: 'col', metin: b })))),
      el('tbody', {}, ajanlar.map((a) => el('tr', {},
        el('th', { scope: 'row', metin: a.ad }),
        el('td', { metin: String(a.toplam) }),
        el('td', { metin: String(a.calisiyor + a.sirada) }),
        el('td', { metin: String(a.bitti) }),
        el('td', { sinif: a.hata > 0 ? 'km-hata' : '', metin: String(a.hata) }),
        el('td', { metin: a.ortSureMs === null ? '-' : sureMetni(a.ortSureMs) }),
        el('td', { metin: sayiMetni(a.token) }),
        el('td', { metin: a.maliyetUsd.toFixed(2) }),
      ))));
    ajanKutu.append(tablo);
  }

  function ciz() {
    if (!diyalog.open) return;
    ustCiz();
    bekleyenCiz();
    aktifCiz();
    sureleriGuncelle();
    akisCiz();
    olcumCiz();
    ajanCiz();
    durumSatiri.textContent = hataMetni;
  }

  function canliEkle(o) {
    canli.unshift(o);
    if (canli.length > AKIS_SINIRI) canli.length = AKIS_SINIRI;
  }

  // Uygulamanın SSE dinleyicisi her olayı buraya da verir. Pencere kapalıyken de akış birikir.
  function olay(o) {
    if (o.tur === 'gorev' && o.gorev && typeof o.gorev.id === 'string') {
      const g = o.gorev;
      const onceki = sonDurum.get(g.id);
      sonDurum.set(g.id, g.durum);
      if (onceki !== g.durum) {
        const tur = g.durum === 'sirada' ? 'eklendi' : g.durum === 'calisiyor' ? 'basladi' : g.durum;
        canliEkle({ zaman: Date.now(), tur, gorevId: g.id, calisan: g.calisan, odaId: g.odaId, baslik: g.baslik });
        yenilePlanla();
      }
    } else if (o.tur === 'metin' && typeof o.gorevId === 'string') {
      sonSes.set(o.gorevId, Date.now());
    } else if (o.tur === 'kota') {
      if (veri !== null) veri.kota = o;
      if (diyalog.open) ustCiz();
    } else if (o.tur === 'arac' && typeof o.gorevId === 'string') {
      sonSes.set(o.gorevId, Date.now());
      const g = durum.gorevler.get(o.gorevId);
      canliEkle({ zaman: Date.now(), tur: 'arac', gorevId: o.gorevId, calisan: g?.calisan ?? '', odaId: g?.odaId ?? '', baslik: '', metin: aracSatiri(o) });
      if (diyalog.open) {
        aktifCiz();
        akisCiz();
      }
    }
  }

  function ac() {
    if (!diyalog.open) diyalog.showModal();
    ciz();
    yukle();
    clearInterval(saatZamanlayici);
    saatZamanlayici = setInterval(() => {
      sureleriGuncelle();
      ustCiz();
    }, 1000);
  }

  return { ac, olay, acikMi: () => diyalog.open };
}
