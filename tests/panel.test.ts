import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla, yol } from '../src/yollar.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import { DogrulamaHatasi } from '../src/sunucu/dogrula.ts';
import { binaYaz } from '../src/bina/depo.ts';
import { dbAc } from '../src/gorevler/db.ts';
import { servisKur } from '../src/gorevler/servis.ts';
import type { SseOlayi } from '../src/sunucu/sse.ts';
import { panelRotalari } from '../src/sunucu/rotalar/paneller.ts';
import { CEVAP_SINIRI, ozetGirdisiKur, panelKur } from '../src/toplanti/panel.ts';
import type { PanelGirdisi } from '../src/toplanti/panel.ts';
import type { Bina, Gorev } from '../src/tipler.ts';

const sahte = fileURLToPath(new URL('./yardimci/sahte-claude.mjs', import.meta.url));
const SAHTE_OTURUM = '11111111-2222-3333-4444-555555555555';
const UYE_TALIMATI = 'Bu bir inceleme paneli. Kendi uzmanlığının açısından değerlendir. Cevabını şu biçimde ver: Puan (0-10), En önemli 3 öneri, Kısa gerekçe.';
const OZET_TALIMATI = 'Panel üyelerinin değerlendirmelerini birleştir. Üç başlık kullan: "Uyuşulan noktalar" (her maddede kaç üyenin katıldığını yaz), "Ayrılıklar" (her ayrılıkta hangi üyenin ne dediğini yaz), "Öncelikli eylemler" (tek liste). Üyelerin söylemediği bir şeyi ekleme.';
const ev = geciciEv();
const kok = mkdtempSync(join(tmpdir(), 'gokdelen-panel-'));
const genelAjanlar = join(kok, 'ajanlar');
const oda1 = join(kok, 'oda-bir');
const cvDosyasi = join(oda1, 'cv.txt');
const oncekiAjan = process.env.GOKDELEN_AJAN_KLASORU;
const oncekiSenaryo = process.env.SAHTE_SENARYO;
const anahtar = anahtarUret();
const AJANLAR = ['cv-ats-uzmani', 'cv-isveren', 'cv-ik-uzmani', 'cv-redaktor', 'ozetci', 'oda-disi'];

type Takim = ReturnType<typeof yeniTakim>;
const takimlar: Takim[] = [];
let sayac = 0;
let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;
let ana: Takim;

function bina(): Bina {
  return {
    surum: 1,
    katlar: [
      {
        id: 'kariyer',
        ad: 'Kariyer',
        renk: '#2E86AB',
        odalar: [
          { id: 'cv', ad: 'CV', klasorler: [oda1], calisanlar: ['cv-ats-uzmani', 'cv-isveren', 'cv-ik-uzmani', 'cv-redaktor', 'ozetci'] },
          { id: 'eksik', ad: 'Eksik', klasorler: [join(kok, 'yok-klasor')], calisanlar: ['cv-ats-uzmani', 'cv-isveren'] },
        ],
      },
    ],
    ayarlar: { esZamanliGorev: 2, gorevButcesiUsd: 0.5, zamanAsimiDakika: 5, varsayilanModel: 'sonnet' },
  };
}

function yeniTakim(senaryo: string) {
  process.env.SAHTE_SENARYO = senaryo;
  sayac += 1;
  const depo = dbAc(join(ev.kok, 'veri', `panel-${sayac}.db`));
  const olaylar: SseOlayi[] = [];
  const sayilar = { komutBul: 0 };
  // Bu kadar çağrıdan sonra komutBul null döner (Claude bulunamadı): görev eşzamanlı olarak hata ile biter.
  let kalanKomut = Infinity;
  const servis = servisKur({
    depo,
    komutBul: () => {
      sayilar.komutBul += 1;
      if (kalanKomut <= 0) return null;
      kalanKomut -= 1;
      return { dosya: process.execPath, onArgs: [sahte] };
    },
    yayin: (o) => olaylar.push(o),
  });
  const panel = panelKur({ depo, servis });
  const t = { depo, servis, panel, olaylar, sayilar, komutSiniri: (n: number) => { kalanKomut = n; } };
  takimlar.push(t);
  return t;
}

before(async () => {
  klasorleriHazirla();
  mkdirSync(genelAjanlar, { recursive: true });
  mkdirSync(oda1, { recursive: true });
  writeFileSync(cvDosyasi, 'CV metni', 'utf8');
  process.env.GOKDELEN_AJAN_KLASORU = genelAjanlar;
  for (const ad of AJANLAR) {
    writeFileSync(join(genelAjanlar, `${ad}.md`), `---\nname: ${ad}\ndescription: Deneme ajanı.\ntools: Read\n---\n\nGövde.\n`, 'utf8');
  }
  binaYaz(bina());
  ana = yeniTakim('basarili');
  sunucu = await sunucuKur({
    rotalar: panelRotalari({ panel: ana.panel }),
    anahtar,
    publicKlasoru: join(ev.kok, 'yok'),
    baslangicPort: 0,
  });
  port = sunucu.port;
});

after(async () => {
  for (const t of takimlar) t.servis.hepsiniDurdur();
  await sunucu.kapat();
  await bekle(() => takimlar.every((t) => t.servis.kuyruk.calisan === 0));
  for (const t of takimlar) t.depo.kapat();
  if (oncekiAjan === undefined) delete process.env.GOKDELEN_AJAN_KLASORU;
  else process.env.GOKDELEN_AJAN_KLASORU = oncekiAjan;
  if (oncekiSenaryo === undefined) delete process.env.SAHTE_SENARYO;
  else process.env.SAHTE_SENARYO = oncekiSenaryo;
  rmSync(kok, { recursive: true, force: true });
  ev.temizle();
});

async function bekle(kosul: () => boolean, ms = 20000): Promise<void> {
  const son = Date.now() + ms;
  while (!kosul()) {
    if (Date.now() > son) throw new Error('Beklenen koşul zamanında oluşmadı.');
    await new Promise((c) => setTimeout(c, 15));
  }
}

async function panelBitsin(t: Takim, panelId: string): Promise<void> {
  await bekle(() => t.depo.panelAl(panelId)?.durum === 'bitti');
}

function girdi(ek: Partial<PanelGirdisi> = {}): PanelGirdisi {
  return { odaId: 'cv', calisanlar: ['cv-ats-uzmani', 'cv-isveren', 'cv-ik-uzmani'], metin: 'Bu CV staj için uygun mu?', dosyalar: [], ...ek };
}

function sahteSonuc(g: Gorev): { args: string[]; cwd: string; stdin: string } {
  return JSON.parse(g.sonuc) as { args: string[]; cwd: string; stdin: string };
}

function ornekGorev(ek: Partial<Gorev> = {}): Gorev {
  return {
    id: `kayit-${++sayac}`, katId: 'kariyer', odaId: 'cv', calisan: 'cv-ats-uzmani', baslik: 'Başlık', metin: 'metin',
    durum: 'bitti', sessionId: null, cwd: oda1, model: 'sonnet',
    kullanim: { girdi: 1, cikti: 2, onbellekYazma: 3, onbellekOkuma: 4 }, maliyetUsd: 0.5, araclar: ['Read'],
    sonuc: 'Sonuç metni', ciktiDosyasi: null, olusturma: Date.now(), baslama: Date.now(), bitis: Date.now(),
    ustGorevId: null, panelId: null, ...ek,
  };
}

function istek(yontem: string, adres: string, govde?: unknown): Promise<{ kod: number; veri: Record<string, unknown> }> {
  const h = { 'X-Gokdelen-Anahtar': anahtar, Origin: `http://127.0.0.1:${port}`, 'Content-Type': 'application/json' };
  return new Promise((coz, red) => {
    const r = request({ host: '127.0.0.1', port, method: yontem, path: adres, headers: h }, (res) => {
      const parcalar: Buffer[] = [];
      res.on('data', (p: Buffer) => parcalar.push(p));
      res.on('end', () => coz({ kod: res.statusCode ?? 0, veri: JSON.parse(Buffer.concat(parcalar).toString('utf8')) as Record<string, unknown> }));
    });
    r.on('error', red);
    if (govde !== undefined) r.write(JSON.stringify(govde));
    r.end();
  });
}

// Gerçek başlık satırları. Fake claude cevabı girdiyi JSON olarak yansıttığı için "## ad" metni
// cevapların içinde de geçer, bu yüzden yalnız satırın tamamı başlık olanlar sayılır.
function baslikSatiri(dosya: string, ad: string): number {
  return dosya.split('\n').filter((l) => l === `## ${ad}`).length;
}

function bolum(dosya: string, ad: string): string {
  const satirlar = dosya.split('\n');
  const bas = satirlar.indexOf(`## ${ad}`);
  if (bas < 0) return '';
  const son = satirlar.findIndex((l, i) => i > bas && l.startsWith('## '));
  return satirlar.slice(bas + 1, son < 0 ? undefined : son).join('\n');
}

// Panele ait görevler: üyeler (kökler) ve özet görevi.
function panelGorevleri(t: Takim, panelId: string): { uyeler: Gorev[]; ozet: Gorev | undefined } {
  const p = t.depo.panelAl(panelId);
  const hepsi = t.depo.listele({ panelId, limit: 200 }).reverse();
  return {
    uyeler: hepsi.filter((g) => g.ustGorevId === null && g.id !== p?.ozetGorevId),
    ozet: hepsi.find((g) => g.id === p?.ozetGorevId),
  };
}

test('3 üyeli panelde 3 üye ve 1 özet görevi oluşur', async () => {
  const t = yeniTakim('basarili');
  const benzersiz = 'Uc uyeli panel sorusu';
  const { panelId, ciktiDosyasi } = t.panel.panelBaslat(girdi({ metin: benzersiz, dosyalar: [cvDosyasi] }));
  await panelBitsin(t, panelId);
  const { uyeler, ozet } = panelGorevleri(t, panelId);
  assert.equal(t.depo.listele({ panelId, limit: 200 }).length, 4);
  assert.deepEqual(uyeler.map((g) => g.calisan), ['cv-ats-uzmani', 'cv-isveren', 'cv-ik-uzmani']);
  assert.ok(ozet !== undefined);
  // Özetleyici verilmediği için listedeki son çalışan.
  assert.equal(ozet.calisan, 'cv-ik-uzmani');
  for (const g of [...uyeler, ozet]) {
    assert.equal(g.panelId, panelId);
    assert.equal(g.durum, 'bitti');
    assert.equal(g.ciktiDosyasi, ciktiDosyasi);
  }
  // Üye girdisi: kullanıcı metni, dosya bloğu, boş satır, üye talimatı.
  for (const g of uyeler) {
    assert.equal(sahteSonuc(g).stdin, `${benzersiz}\n\nİncelenecek dosyalar:\n${cvDosyasi}\n\n${UYE_TALIMATI}`);
  }
  // Özet girdisi: önce talimat, sonra üyelerin cevapları adlarının altında. Dosya listesi yok.
  const ozetGirdisi = sahteSonuc(ozet).stdin;
  assert.ok(ozetGirdisi.startsWith(`${OZET_TALIMATI}\n\n## cv-ats-uzmani\n`));
  assert.equal(ozetGirdisi.split('\n\n## ')[0], OZET_TALIMATI);
  assert.ok(ozetGirdisi.includes('\n\n## cv-isveren\n') && ozetGirdisi.includes('\n\n## cv-ik-uzmani\n'));
  // Üye ve özet görevleri kendi dosyasını yazmaz: klasörde yalnız panel dosyası var.
  const dosyalar = readdirSync(dirname(ciktiDosyasi)).filter((a) => a.includes('Uc uyeli panel sorusu'));
  assert.deepEqual(dosyalar, [basename(ciktiDosyasi)]);
});

test('özet ancak tüm üyeler bittikten sonra başlar', async () => {
  const t = yeniTakim('basarili');
  const { panelId } = t.panel.panelBaslat(girdi({ metin: 'Sıra denetimi', calisanlar: ['cv-ats-uzmani', 'cv-isveren', 'cv-ik-uzmani', 'cv-redaktor'] }));
  await panelBitsin(t, panelId);
  const { uyeler, ozet } = panelGorevleri(t, panelId);
  assert.ok(ozet !== undefined && uyeler.length === 4);
  const gorevOlaylari = t.olaylar.flatMap((o) => (o.tur === 'gorev' && o.gorev.panelId === panelId ? [o.gorev] : []));
  const ozetIlk = gorevOlaylari.findIndex((g) => g.id === ozet.id);
  assert.ok(ozetIlk > 0);
  const sonUyeBitti = gorevOlaylari.map((g, i) => (g.id !== ozet.id && g.durum === 'bitti' ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  assert.ok(sonUyeBitti >= 0 && sonUyeBitti < ozetIlk, `son üye bitişi ${sonUyeBitti}, özet ilk olayı ${ozetIlk}`);
  for (const u of uyeler) assert.ok(ozet.olusturma >= (u.bitis ?? Infinity));
  // Eşzamanlılık sınırı 2: dört üye aynı anda çalışmadı.
  let ayniAnda = 0;
  let enCok = 0;
  const durumlar = new Map<string, string>();
  for (const g of gorevOlaylari) {
    durumlar.set(g.id, g.durum);
    ayniAnda = [...durumlar.values()].filter((d) => d === 'calisiyor').length;
    enCok = Math.max(enCok, ayniAnda);
  }
  assert.ok(enCok <= 2, `en çok ${enCok} görev aynı anda çalıştı`);
});

test('bir üye hata verirse özet yine yazılır ve dosyada o üye "cevap veremedi" görünür', async () => {
  const t = yeniTakim('basarili');
  process.env.SAHTE_HATA_AJAN = 'cv-isveren';
  try {
    const { panelId, ciktiDosyasi } = t.panel.panelBaslat(girdi({ metin: 'Hata veren üye' }));
    await panelBitsin(t, panelId);
    const { uyeler, ozet } = panelGorevleri(t, panelId);
    assert.deepEqual(uyeler.map((g) => g.durum), ['bitti', 'hata', 'bitti']);
    assert.ok(ozet !== undefined && ozet.durum === 'bitti');
    const dosya = readFileSync(ciktiDosyasi, 'utf8');
    const satirlar = dosya.split('\n');
    const yer = (ad: string): number => satirlar.indexOf(`## ${ad}`);
    assert.ok(yer('Özet') >= 0 && yer('Özet') < yer('cv-ats-uzmani') && yer('cv-ats-uzmani') < yer('cv-isveren') && yer('cv-isveren') < yer('cv-ik-uzmani'), 'özet, sonra üyeler sırayla');
    assert.equal(bolum(dosya, 'cv-isveren').trim(), 'Bu üye cevap veremedi.');
    assert.notEqual(bolum(dosya, 'cv-ats-uzmani').trim(), 'Bu üye cevap veremedi.');
    assert.equal(satirlar.filter((l) => l === 'Bu üye cevap veremedi.').length, 1);
    assert.ok(!dosya.includes('Özet yazılamadı.'));
    // Özete de hata veren üye "cevap veremedi" diye gider.
    assert.ok(sahteSonuc(ozet).stdin.includes('## cv-isveren\nBu üye cevap veremedi.'));
  } finally {
    delete process.env.SAHTE_HATA_AJAN;
  }
});

test('özet görevi hata verirse dosya yine yazılır, özet yerinde "Özet yazılamadı." olur', async () => {
  const t = yeniTakim('basarili');
  process.env.SAHTE_HATA_AJAN = 'ozetci';
  try {
    const { panelId, ciktiDosyasi } = t.panel.panelBaslat(girdi({ metin: 'Özet çöküyor', calisanlar: ['cv-ats-uzmani', 'cv-isveren'], ozetleyici: 'ozetci' }));
    await panelBitsin(t, panelId);
    const { ozet } = panelGorevleri(t, panelId);
    assert.ok(ozet !== undefined && ozet.durum === 'hata' && ozet.calisan === 'ozetci');
    const dosya = readFileSync(ciktiDosyasi, 'utf8');
    assert.ok(dosya.includes('Özet yazılamadı.'));
    assert.equal(bolum(dosya, 'Özet').trim(), 'Özet yazılamadı.');
    assert.equal(baslikSatiri(dosya, 'cv-ats-uzmani'), 1);
    assert.equal(baslikSatiri(dosya, 'cv-isveren'), 1);
    assert.ok(!dosya.includes('Panel sürüyor.'));
  } finally {
    delete process.env.SAHTE_HATA_AJAN;
  }
});

test('1 ya da 7 üye 400 döner ve hiçbir şey oluşmaz', async () => {
  const t = yeniTakim('basarili');
  const yediAd = ['cv-ats-uzmani', 'cv-isveren', 'cv-ik-uzmani', 'cv-redaktor', 'ozetci', 'oda-disi', 'yedinci'];
  const ciktiKlasoru = yol('ciktilar', 'kariyer');
  const dosyaOnce = existsSync(ciktiKlasoru) ? readdirSync(ciktiKlasoru).length : 0;
  for (const calisanlar of [['cv-ats-uzmani'], [], yediAd]) {
    assert.throws(() => t.panel.panelBaslat(girdi({ calisanlar })), (e: unknown) => e instanceof DogrulamaHatasi && e.kod === 400);
  }
  for (const calisanlar of [['cv-ats-uzmani'], yediAd]) {
    const r = await istek('POST', '/api/paneller', girdi({ calisanlar }));
    assert.equal(r.kod, 400);
    assert.equal(typeof r.veri.hata, 'string');
  }
  assert.equal(t.sayilar.komutBul, 0);
  assert.equal(t.depo.listele({ limit: 50 }).length, 0);
  assert.equal(ana.sayilar.komutBul, 0);
  assert.equal(existsSync(ciktiKlasoru) ? readdirSync(ciktiKlasoru).length : 0, dosyaOnce);
});

test('geçersiz girdiler 400 ve 404 döner, hiçbir görev ya da dosya oluşmaz', async () => {
  const t = yeniTakim('basarili');
  const ciktiKlasoru = yol('ciktilar', 'kariyer');
  const dosyaOnce = existsSync(ciktiKlasoru) ? readdirSync(ciktiKlasoru).length : 0;
  const durumlar: Array<[Partial<PanelGirdisi>, number]> = [
    [{ calisanlar: ['cv-ats-uzmani', 'cv-ats-uzmani'] }, 400],
    [{ calisanlar: ['cv-ats-uzmani', 'oda-disi'] }, 400],
    [{ ozetleyici: 'oda-disi' }, 400],
    [{ metin: '   ' }, 400],
    [{ metin: 'a'.repeat(20001) }, 400],
    [{ dosyalar: [join(oda1, 'yok.txt')] }, 400],
    [{ odaId: 'eksik', calisanlar: ['cv-ats-uzmani', 'cv-isveren'] }, 400],
    [{ odaId: 'yok-oda' }, 404],
  ];
  for (const [ek, kod] of durumlar) {
    assert.throws(() => t.panel.panelBaslat(girdi(ek)), (e: unknown) => e instanceof DogrulamaHatasi && e.kod === kod, JSON.stringify(ek).slice(0, 60));
  }
  const rota = await istek('POST', '/api/paneller', girdi({ ozetleyici: 'oda-disi' }));
  assert.equal(rota.kod, 400);
  assert.equal(t.sayilar.komutBul, 0);
  assert.equal(ana.sayilar.komutBul, 0);
  assert.equal(t.depo.listele({ limit: 50 }).length, 0);
  assert.equal(existsSync(ciktiKlasoru) ? readdirSync(ciktiKlasoru).length : 0, dosyaOnce);
});

test('çıktı dosyası adı panel başlarken döner ve bitince o adla yazılır', async () => {
  const t = yeniTakim('basarili');
  const { panelId, ciktiDosyasi } = t.panel.panelBaslat(girdi({ metin: 'Dosya adı sorusu\nikinci satır' }));
  assert.match(basename(ciktiDosyasi), /^\d{4}-\d{2}-\d{2} Dosya adı sorusu - panel\.md$/);
  assert.equal(basename(dirname(ciktiDosyasi)), 'kariyer');
  // Panel daha başlamadan dosya ayrılmıştır.
  assert.equal(readFileSync(ciktiDosyasi, 'utf8'), 'Panel sürüyor.\n');
  assert.equal(t.depo.panelAl(panelId)?.ciktiDosyasi, ciktiDosyasi);
  // Aynı başlıkla ikinci panel çakışma adı alır, ilkinin üstüne yazmaz.
  const ikinci = t.panel.panelBaslat(girdi({ metin: 'Dosya adı sorusu\nbaşka satır' }));
  assert.notEqual(ikinci.ciktiDosyasi, ciktiDosyasi);
  assert.match(basename(ikinci.ciktiDosyasi), /^\d{4}-\d{2}-\d{2} Dosya adı sorusu \(2\) - panel\.md$/);
  await panelBitsin(t, panelId);
  await panelBitsin(t, ikinci.panelId);
  assert.equal(t.depo.panelAl(panelId)?.ciktiDosyasi, ciktiDosyasi);
  const dosya = readFileSync(ciktiDosyasi, 'utf8');
  assert.ok(!dosya.includes('Panel sürüyor.'));
  for (const ad of ['Özet', 'cv-ats-uzmani', 'cv-isveren', 'cv-ik-uzmani']) assert.equal(baslikSatiri(dosya, ad), 1, ad);
  // Sonda toplam token ve maliyet: 4 görev x 353 token, 4 x 0.0123 USD.
  const son = dosya.trimEnd().split('\n').slice(-3).join('\n');
  assert.ok(son.includes('1412'), son);
  assert.ok(son.includes('0.0492'), son);
});

test('üyelerden biri kesildiyse özet başlamaz, sürdürülünce başlar (yeniden başlatma sonrası)', async () => {
  const t = yeniTakim('basarili');
  const ciktiKlasoru = yol('ciktilar', 'kariyer');
  mkdirSync(ciktiKlasoru, { recursive: true });
  const dosya = join(ciktiKlasoru, '2026-12-07 Yeniden başlatma - panel.md');
  writeFileSync(dosya, 'Panel sürüyor.\n', 'utf8');
  t.depo.panelEkle({
    id: 'p-yeniden', katId: 'kariyer', odaId: 'cv', baslik: 'Yeniden başlatma', ozetleyici: 'cv-ik-uzmani',
    ciktiDosyasi: dosya, olusturma: Date.now(), durum: 'uyeler', ozetGorevId: null,
  });
  t.depo.ekle(ornekGorev({ id: 'yu1', calisan: 'cv-ats-uzmani', panelId: 'p-yeniden', durum: 'bitti', sonuc: 'Birinci üyenin cevabı', ciktiDosyasi: dosya }));
  t.depo.ekle(ornekGorev({ id: 'yu2', calisan: 'cv-ik-uzmani', panelId: 'p-yeniden', durum: 'kesildi', sessionId: SAHTE_OTURUM, sonuc: '', ciktiDosyasi: dosya }));
  t.panel.ilerlet('p-yeniden');
  assert.equal(t.depo.panelAl('p-yeniden')?.durum, 'uyeler');
  assert.equal(t.depo.panelAl('p-yeniden')?.ozetGorevId, null);
  assert.equal(t.depo.listele({ panelId: 'p-yeniden', limit: 20 }).length, 2);
  // Sürdürülen görev panel kimliğini ve panel dosyasını taşır, kendi dosyasını yazmaz.
  const yeni = t.servis.surdur('yu2');
  assert.equal(yeni.panelId, 'p-yeniden');
  assert.equal(yeni.ciktiDosyasi, dosya);
  assert.equal(yeni.ustGorevId, 'yu2');
  await panelBitsin(t, 'p-yeniden');
  const p = t.depo.panelAl('p-yeniden');
  assert.ok(p !== null && p.ozetGorevId !== null);
  const gorunum = t.panel.panelAl('p-yeniden');
  assert.ok(gorunum !== null && gorunum.ozet !== null);
  assert.deepEqual(gorunum.uyeler.map((g) => [g.calisan, g.durum]), [['cv-ats-uzmani', 'bitti'], ['cv-ik-uzmani', 'bitti']]);
  assert.equal(gorunum.uyeler[1]?.id, yeni.id);
  const icerik = readFileSync(dosya, 'utf8');
  assert.ok(icerik.includes('Birinci üyenin cevabı'));
  assert.equal(baslikSatiri(icerik, 'cv-ik-uzmani'), 1);
  assert.ok(!icerik.includes('Panel sürüyor.') && !icerik.split('\n').includes('Bu üye cevap veremedi.'));
  assert.equal(readdirSync(ciktiKlasoru).filter((a) => a.includes('Yeniden başlatma')).length, 1);
});

test('panel bittikten sonra özet ya da üye devam ettirilirse panel dosyası yeni cevapla yeniden yazılır', async () => {
  const t = yeniTakim('basarili');
  const { panelId, ciktiDosyasi } = t.panel.panelBaslat(girdi({ calisanlar: ['cv-ats-uzmani', 'cv-isveren'], metin: 'Bitmiş panelde devam' }));
  await panelBitsin(t, panelId);
  const ozetId = t.depo.panelAl(panelId)?.ozetGorevId;
  assert.ok(typeof ozetId === 'string');
  const ilkDosya = readFileSync(ciktiDosyasi, 'utf8');
  assert.ok(!bolum(ilkDosya, 'Özet').includes('Daha kısa yaz.'));

  const ozetDevam = t.servis.devamEt(ozetId, 'Daha kısa yaz.');
  assert.equal(ozetDevam.ciktiDosyasi, ciktiDosyasi);
  await bekle(() => bolum(readFileSync(ciktiDosyasi, 'utf8'), 'Özet').includes('Daha kısa yaz.'));

  const uye = panelGorevleri(t, panelId).uyeler.find((g) => g.calisan === 'cv-isveren');
  assert.ok(uye !== undefined);
  t.servis.devamEt(uye.id, 'Üye düzeltmesi');
  await bekle(() => bolum(readFileSync(ciktiDosyasi, 'utf8'), 'cv-isveren').includes('Üye düzeltmesi'));
  const son = readFileSync(ciktiDosyasi, 'utf8');
  // Özet bölümü hâlâ en yeni özeti taşır, devam görevleri ayrı dosya yazmaz.
  assert.ok(bolum(son, 'Özet').includes('Daha kısa yaz.'));
  assert.equal(readdirSync(dirname(ciktiDosyasi)).filter((a) => a.includes('Bitmiş panelde devam')).length, 1);
  assert.equal(t.depo.panelAl(panelId)?.durum, 'bitti');
});

test('özet girdisi her cevabı 6.000 karakterde keser ve "(kısaltıldı)" ekler', () => {
  assert.equal(CEVAP_SINIRI, 6000);
  const uzun = 'x'.repeat(7000);
  const tam = 'y'.repeat(6000);
  const metin = ozetGirdisiKur([
    { calisan: 'bir', cevap: uzun },
    { calisan: 'iki', cevap: tam },
    { calisan: 'uc', cevap: null },
  ]);
  assert.ok(metin.startsWith(`${OZET_TALIMATI}\n\n## bir\n${'x'.repeat(6000)}\n(kısaltıldı)\n\n## iki\n`));
  assert.ok(!metin.includes('x'.repeat(6001)));
  assert.ok(metin.includes(`## iki\n${tam}\n\n## uc\nBu üye cevap veremedi.`));
  assert.equal(metin.split('(kısaltıldı)').length - 1, 1);
});

test('panel rotaları: başlat, durumu oku, bilinmeyen panel 404', async () => {
  process.env.SAHTE_SENARYO = 'basarili';
  const r = await istek('POST', '/api/paneller', girdi({ metin: 'Rota paneli', calisanlar: ['cv-ats-uzmani', 'cv-isveren'] }));
  assert.equal(r.kod, 201);
  const panelId = String(r.veri.panelId);
  const uyeler = r.veri.uyeler as Gorev[];
  assert.equal(uyeler.length, 2);
  assert.ok(uyeler.every((g) => g.panelId === panelId));
  assert.match(basename(String(r.veri.ciktiDosyasi)), / - panel\.md$/);
  await panelBitsin(ana, panelId);
  const oku = await istek('GET', `/api/paneller/${panelId}`);
  assert.equal(oku.kod, 200);
  assert.equal((oku.veri.uyeler as Gorev[]).length, 2);
  assert.equal((oku.veri.ozet as Gorev).durum, 'bitti');
  assert.equal((oku.veri.ozet as Gorev).calisan, 'cv-isveren');
  assert.equal(oku.veri.ciktiDosyasi, r.veri.ciktiDosyasi);
  assert.equal((await istek('GET', '/api/paneller/yok-boyle-panel')).kod, 404);
  assert.equal((await istek('POST', '/api/paneller', { odaId: 'cv', metin: 'x' })).kod, 400);
  assert.equal((await istek('POST', '/api/paneller', girdi({ calisanlar: 'cv-ats-uzmani' as unknown as string[] }))).kod, 400);
});

test('panel çalışırken görünüm üyeleri ve boş özeti döner, log görev metnini içermez', async () => {
  const t = yeniTakim('basarili');
  const gizli = 'GIZLI-PANEL-METNI-24680';
  const { panelId } = t.panel.panelBaslat(girdi({ metin: gizli, calisanlar: ['cv-ats-uzmani', 'cv-isveren'] }));
  const ilk = t.panel.panelAl(panelId);
  assert.ok(ilk !== null);
  assert.equal(ilk.uyeler.length, 2);
  assert.equal(ilk.ozet, null);
  assert.equal(ilk.durum, 'uyeler');
  assert.equal(t.panel.panelAl('yok'), null);
  await panelBitsin(t, panelId);
  const log = readFileSync(yol('log', 'sunucu.log'), 'utf8');
  assert.ok(log.includes(panelId), 'panel id loga yazılmalı');
  assert.ok(!log.includes(gizli));
  assert.ok(!log.includes(anahtar));
});

test('Claude bulunamazsa üyeler eşzamanlı hata alır: panel yarıda bitmez, 3 üye de dosyada "cevap veremedi" olur', async () => {
  const t = yeniTakim('basarili');
  t.komutSiniri(0);
  const { panelId, ciktiDosyasi } = t.panel.panelBaslat(girdi({ metin: 'Üyeler eşzamanlı çöküyor' }));
  await panelBitsin(t, panelId);
  const { uyeler, ozet } = panelGorevleri(t, panelId);
  assert.equal(uyeler.length, 3);
  assert.deepEqual(uyeler.map((g) => g.durum), ['hata', 'hata', 'hata']);
  assert.equal(ozet, undefined);
  assert.equal(t.depo.listele({ panelId, limit: 50 }).length, 3);
  assert.equal(t.sayilar.komutBul, 3);
  const dosya = readFileSync(ciktiDosyasi, 'utf8');
  for (const ad of ['cv-ats-uzmani', 'cv-isveren', 'cv-ik-uzmani']) {
    assert.equal(baslikSatiri(dosya, ad), 1, ad);
    // Son bölümün sonunda toplam satırları da durur, bu yüzden yalnız ilk satır karşılaştırılır.
    assert.equal(bolum(dosya, ad).trim().split('\n')[0], 'Bu üye cevap veremedi.');
  }
  assert.equal(bolum(dosya, 'Özet').trim(), 'Özet yazılamadı.');
  assert.ok(!dosya.includes('Panel sürüyor.'));
  const log = readFileSync(yol('log', 'sunucu.log'), 'utf8');
  assert.equal(log.split('\n').filter((l) => l.includes('panel-bitti') && l.includes(panelId)).length, 1);
});

test('Claude yalnız özet için bulunamazsa özet eşzamanlı hata alır, panel yine biter ve dosya yazılır', async () => {
  const t = yeniTakim('basarili');
  t.komutSiniri(2);
  const { panelId, ciktiDosyasi } = t.panel.panelBaslat(girdi({ metin: 'Özet eşzamanlı çöküyor', calisanlar: ['cv-ats-uzmani', 'cv-isveren'] }));
  await panelBitsin(t, panelId);
  const { uyeler, ozet } = panelGorevleri(t, panelId);
  assert.deepEqual(uyeler.map((g) => g.durum), ['bitti', 'bitti']);
  assert.ok(ozet !== undefined && ozet.durum === 'hata');
  assert.equal(t.sayilar.komutBul, 3);
  const dosya = readFileSync(ciktiDosyasi, 'utf8');
  assert.equal(bolum(dosya, 'Özet').trim(), 'Özet yazılamadı.');
  for (const ad of ['cv-ats-uzmani', 'cv-isveren']) {
    assert.equal(baslikSatiri(dosya, ad), 1, ad);
    assert.notEqual(bolum(dosya, ad).trim(), 'Bu üye cevap veremedi.');
  }
  assert.ok(!dosya.includes('Panel sürüyor.'));
  const log = readFileSync(yol('log', 'sunucu.log'), 'utf8');
  assert.equal(log.split('\n').filter((l) => l.includes('panel-bitti') && l.includes(panelId)).length, 1);
});
