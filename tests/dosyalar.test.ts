import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { request } from 'node:http';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla } from '../src/yollar.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import { DogrulamaHatasi } from '../src/sunucu/dogrula.ts';
import { binaYaz } from '../src/bina/depo.ts';
import { dbAc } from '../src/gorevler/db.ts';
import { servisKur } from '../src/gorevler/servis.ts';
import { gorevRotalari } from '../src/sunucu/rotalar/gorevler.ts';
import { dosyaRotalari } from '../src/sunucu/rotalar/dosyalar.ts';
import { yolOdadaMi } from '../src/sunucu/yolKontrol.ts';
import type { Bina, Gorev, Oda } from '../src/tipler.ts';

const sahte = fileURLToPath(new URL('./yardimci/sahte-claude.mjs', import.meta.url));
const ev = geciciEv();
const kok = mkdtempSync(join(tmpdir(), 'gokdelen-dosya-'));
const ajanKlasoru = join(kok, 'ajanlar');
const notKlasoru = join(kok, 'İŞ NOTLARI');
const cvKlasoru = join(kok, 'x', 'CV');
const cvEskiKlasoru = join(kok, 'x', 'CV_eski');
const disKlasor = join(kok, 'disarida');
const buyukKlasoru = join(kok, 'buyuk');
const gizliKlasoru = join(kok, 'gizli-deneme');
const baglantiOdasi = join(kok, 'baglanti-odasi');
const katlamaKlasoru = join(kok, 'katlama');
// İ (U+0130) ve "i" + birleşik nokta (U+0307): NTFS'te iki ayrı ad, toLowerCase() ise ikisini eşitler.
const IS_BUYUK = join(katlamaKlasoru, 'İŞ');
const IS_NOKTALI = join(katlamaKlasoru, 'i̇ş');
const oncekiAjan = process.env.GOKDELEN_AJAN_KLASORU;
const oncekiSenaryo = process.env.SAHTE_SENARYO;
const anahtar = anahtarUret();

let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;
let depo: ReturnType<typeof dbAc>;
let servis: ReturnType<typeof servisKur>;
let komutSayisi = 0;

const bina: Bina = {
  surum: 1,
  katlar: [
    {
      id: 'okul',
      ad: 'Okul',
      renk: '#2E86AB',
      odalar: [
        { id: 'notlar', ad: 'İŞ NOTLARI', klasorler: [notKlasoru], calisanlar: ['cv-ats-uzmani'] },
        { id: 'cv', ad: 'CV', klasorler: [cvKlasoru], calisanlar: ['cv-ats-uzmani'] },
        { id: 'buyuk', ad: 'Büyük', klasorler: [buyukKlasoru], calisanlar: ['cv-ats-uzmani'] },
        { id: 'gizli', ad: 'Gizli', klasorler: [gizliKlasoru], calisanlar: ['cv-ats-uzmani'] },
        { id: 'baglanti', ad: 'Bağlantı', klasorler: [baglantiOdasi], calisanlar: ['cv-ats-uzmani'] },
        { id: 'iki', ad: 'İki', klasorler: [join(kok, 'iki-a'), join(kok, 'iki-yok')], calisanlar: ['cv-ats-uzmani'] },
      ],
    },
  ],
  ayarlar: { esZamanliGorev: 2, gorevButcesiUsd: 0.5, zamanAsimiDakika: 5, varsayilanModel: 'sonnet' },
};

function oda(klasorler: string[]): Oda {
  return { id: 'deneme', ad: 'Deneme', klasorler, calisanlar: [] };
}

before(async () => {
  klasorleriHazirla();
  for (const k of [ajanKlasoru, notKlasoru, cvKlasoru, cvEskiKlasoru, disKlasor, buyukKlasoru, gizliKlasoru, baglantiOdasi, join(kok, 'iki-a')]) {
    mkdirSync(k, { recursive: true });
  }
  writeFileSync(join(ajanKlasoru, 'cv-ats-uzmani.md'), '---\nname: cv-ats-uzmani\ndescription: Deneme ajanı.\ntools: Read\n---\n\nGövde.\n', 'utf8');
  process.env.GOKDELEN_AJAN_KLASORU = ajanKlasoru;
  process.env.SAHTE_SENARYO = 'basarili';
  writeFileSync(join(notKlasoru, 'Ödev 1.pdf'), 'pdf', 'utf8');
  writeFileSync(join(cvEskiKlasoru, 'a.pdf'), 'pdf', 'utf8');
  writeFileSync(join(disKlasor, 'sir.txt'), 'sir', 'utf8');
  binaYaz(bina);
  depo = dbAc(join(ev.kok, 'veri', 'dosya-gorev.db'));
  servis = servisKur({
    depo,
    komutBul: () => {
      komutSayisi += 1;
      return { dosya: process.execPath, onArgs: [sahte] };
    },
    yayin: () => {},
  });
  sunucu = await sunucuKur({
    rotalar: [...gorevRotalari({ servis, depo }), ...dosyaRotalari],
    anahtar,
    publicKlasoru: join(ev.kok, 'yok'),
    baslangicPort: 0,
  });
  port = sunucu.port;
});

after(async () => {
  servis.hepsiniDurdur();
  await sunucu.kapat();
  await bekle(() => servis.kuyruk.calisan === 0);
  depo.kapat();
  if (oncekiAjan === undefined) delete process.env.GOKDELEN_AJAN_KLASORU;
  else process.env.GOKDELEN_AJAN_KLASORU = oncekiAjan;
  if (oncekiSenaryo === undefined) delete process.env.SAHTE_SENARYO;
  else process.env.SAHTE_SENARYO = oncekiSenaryo;
  rmSync(kok, { recursive: true, force: true });
  ev.temizle();
});

async function bekle(kosul: () => boolean, ms = 15000): Promise<void> {
  const son = Date.now() + ms;
  while (!kosul()) {
    if (Date.now() > son) throw new Error('Beklenen koşul zamanında oluşmadı.');
    await new Promise((c) => setTimeout(c, 15));
  }
}

async function bitenKadar(id: string): Promise<Gorev> {
  await bekle(() => {
    const g = depo.al(id);
    return g !== null && (g.durum === 'bitti' || g.durum === 'hata');
  });
  const g = depo.al(id);
  assert.ok(g !== null);
  return g;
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

type Oge = { ad: string; yol: string; klasor: boolean; boyut: number };

function listele(odaId: string, yol: string): Promise<{ kod: number; veri: Record<string, unknown> }> {
  return istek('GET', `/api/dosyalar?odaId=${encodeURIComponent(odaId)}&yol=${encodeURIComponent(yol)}`);
}

function giris(ek: Partial<{ odaId: string; metin: string; dosyalar: string[] }> = {}) {
  return { odaId: 'notlar', calisan: 'cv-ats-uzmani', metin: 'Ödevi incele.', dosyalar: [] as string[], ...ek };
}

test('oda içindeki Türkçe adlı dosya kabul edilir', () => {
  const dosya = join(notKlasoru, 'Ödev 1.pdf');
  const sonuc = yolOdadaMi(dosya, oda([notKlasoru]));
  assert.equal(sonuc, realpathSync.native(dosya));
  // Büyük/küçük harf farkı ve düz eğik çizgi de kabul edilir, dönen yol diskteki gerçek yazılıştır.
  assert.equal(yolOdadaMi(dosya.replaceAll('\\', '/'), oda([notKlasoru])), realpathSync.native(dosya));
  assert.equal(yolOdadaMi(join(notKlasoru, 'ÖDEV 1.PDF'), oda([notKlasoru.toUpperCase()])), realpathSync.native(dosya));
  // Klasörün kendisi de odanın içindedir.
  assert.equal(yolOdadaMi(notKlasoru, oda([notKlasoru])), realpathSync.native(notKlasoru));
});

test('NTFS akışı, aygıt adı, sonda nokta ya da boşluk, \\\\?\\ ve \\\\.\\ önekli yollar reddedilir; 8.3 kısa ad uzun ada çözülür', () => {
  const dosya = join(notKlasoru, 'Ödev 1.pdf');
  const o = oda([notKlasoru]);
  writeFileSync(`${dosya}:gizli`, 'akış');
  for (const kotu of [`${dosya}:gizli`, `${dosya}::$DATA`, join(notKlasoru, 'CON'), join(notKlasoru, 'nul.txt'), join(notKlasoru, 'COM1'), `${dosya}.`, `${dosya} `, `\\\\?\\${dosya}`, `\\\\.\\${dosya}`, '\\\\localhost\\C$\\Windows']) {
    assert.equal(yolOdadaMi(kotu, o), null, kotu);
  }
  const uzun = join(notKlasoru, 'uzun-dosya-adi-deneme.txt');
  writeFileSync(uzun, 'z');
  const kisa = execFileSync('powershell.exe', ['-NoProfile', '-Command', `(New-Object -ComObject Scripting.FileSystemObject).GetFile('${uzun}').ShortPath`]).toString().trim();
  // 8.3 adları kapalı bir diskte kısa ad uzun adla aynı gelir, test yine geçerlidir.
  assert.equal(yolOdadaMi(kisa, o), realpathSync.native(uzun));
});

test('..\\ ile odadan çıkan yol reddedilir', () => {
  const sir = join(disKlasor, 'sir.txt');
  assert.equal(yolOdadaMi(sir, oda([notKlasoru])), null);
  assert.equal(yolOdadaMi(`${notKlasoru}\\..\\disarida\\sir.txt`, oda([notKlasoru])), null);
  assert.equal(yolOdadaMi(`${notKlasoru}/../disarida/sir.txt`, oda([notKlasoru])), null);
  assert.equal(yolOdadaMi(`${notKlasoru}\\..`, oda([notKlasoru])), null);
});

test('benzer önekli kardeş klasör reddedilir', () => {
  assert.equal(yolOdadaMi(join(cvEskiKlasoru, 'a.pdf'), oda([cvKlasoru])), null);
  assert.equal(yolOdadaMi(cvEskiKlasoru, oda([cvKlasoru])), null);
});

test('göreli, sürücüye göreli, UNC ve aygıt yolları ile var olmayan yol reddedilir, hata fırlatmaz', () => {
  const o = oda([notKlasoru]);
  const kotu = ['', 'Ödev 1.pdf', '..\\disarida\\sir.txt', '\\Windows', 'C:Windows', 'C:', '\\\\sunucu\\paylasim\\a.txt',
    '\\\\?\\C:\\Windows', '\\\\.\\C:\\Windows', '//sunucu/paylasim/a.txt', `${notKlasoru}\\yok-boyle-dosya.pdf`, `${notKlasoru}\\a\0b`];
  for (const yol of kotu) assert.equal(yolOdadaMi(yol, o), null, JSON.stringify(yol));
  assert.equal(yolOdadaMi(undefined as unknown as string, o), null);
  assert.equal(yolOdadaMi(join(notKlasoru, 'Ödev 1.pdf'), oda([])), null);
});

test('odanın var olmayan klasörü atlanır, kalan klasörler çalışır', () => {
  const dosya = join(notKlasoru, 'Ödev 1.pdf');
  assert.equal(yolOdadaMi(dosya, oda([join(kok, 'yok-klasor'), notKlasoru])), realpathSync.native(dosya));
});

test('oda içinden dışarıyı gösteren junction reddedilir', (t) => {
  if (process.platform !== 'win32') {
    t.skip('Yalnız Windows');
    return;
  }
  const baglanti = join(notKlasoru, 'cikis-baglantisi');
  try {
    execFileSync('cmd.exe', ['/c', 'mklink', '/J', baglanti, disKlasor], { stdio: 'ignore' });
  } catch {
    t.skip('mklink /J çalışmadı');
    return;
  }
  assert.equal(yolOdadaMi(join(baglanti, 'sir.txt'), oda([notKlasoru])), null);
  assert.equal(yolOdadaMi(baglanti, oda([notKlasoru])), null);
});

test('oda dışı dosyayla görev vermek 400 döner ve süreç başlamaz', async () => {
  const onceki = depo.listele({ limit: 200 }).length;
  const sayi = komutSayisi;
  const r = await istek('POST', '/api/gorevler', giris({ dosyalar: [join(disKlasor, 'sir.txt')] }));
  assert.equal(r.kod, 400);
  assert.ok(!String(r.veri.hata).includes('sir.txt'));
  assert.equal((await istek('POST', '/api/gorevler', giris({ dosyalar: [join(notKlasoru, 'Ödev 1.pdf'), join(cvEskiKlasoru, 'a.pdf')] }))).kod, 400);
  assert.equal((await istek('POST', '/api/gorevler', giris({ dosyalar: [join(notKlasoru, 'yok.pdf')] }))).kod, 400);
  assert.equal(depo.listele({ limit: 200 }).length, onceki);
  assert.equal(komutSayisi, sayi);
});

test('21 dosya 400 döner, 20 dosya kabul edilir', () => {
  const dosya = join(notKlasoru, 'Ödev 1.pdf');
  const yirmibir = Array.from({ length: 21 }, () => dosya);
  assert.throws(() => servis.gorevVer(giris({ dosyalar: yirmibir })), (e: unknown) => e instanceof DogrulamaHatasi && e.kod === 400);
  assert.throws(() => servis.gorevVer(giris({ dosyalar: [5 as unknown as string] })), (e: unknown) => e instanceof DogrulamaHatasi && e.kod === 400);
  assert.throws(() => servis.gorevVer(giris({ dosyalar: 'x' as unknown as string[] })), (e: unknown) => e instanceof DogrulamaHatasi && e.kod === 400);
  const g = servis.gorevVer(giris({ dosyalar: yirmibir.slice(0, 20) }));
  assert.equal(g.durum, 'sirada');
});

test('odadaki dosyayla görev stdin sonuna "İncelenecek dosyalar:" bloğunu ekler, kopyalar tek kalır', async () => {
  const dosya = join(notKlasoru, 'Ödev 1.pdf');
  const cozulmus = realpathSync.native(dosya);
  const metin = 'Ödevi incele.';
  const g = servis.gorevVer(giris({ metin, dosyalar: [dosya, join(notKlasoru, 'ÖDEV 1.PDF'), notKlasoru] }));
  const beklenen = `${metin}\n\nİncelenecek dosyalar:\n${cozulmus}\n${realpathSync.native(notKlasoru)}`;
  assert.equal(g.metin, beklenen);
  assert.equal(g.baslik, metin);
  const son = await bitenKadar(g.id);
  assert.equal(son.durum, 'bitti');
  const s = JSON.parse(son.sonuc) as { stdin: string };
  assert.equal(s.stdin, beklenen);
  assert.ok(s.stdin.endsWith(`İncelenecek dosyalar:\n${cozulmus}\n${realpathSync.native(notKlasoru)}`));
  // Dosyasız görevde stdin metnin kendisidir.
  const duz = await bitenKadar(servis.gorevVer(giris({ metin: 'Sadece metin.' })).id);
  assert.equal((JSON.parse(duz.sonuc) as { stdin: string }).stdin, 'Sadece metin.');
});

test('20.000 karakter sınırı yalnız kullanıcının metnine uygulanır', () => {
  const dosya = join(notKlasoru, 'Ödev 1.pdf');
  const g = servis.gorevVer(giris({ metin: 'a'.repeat(20000), dosyalar: [dosya] }));
  assert.ok(g.metin.length > 20000);
});

test('listeleme gizli öğeleri, node_modules, .git ve .venv klasörlerini göstermez', async () => {
  for (const d of ['.git', '.venv', 'node_modules', '.gizli-klasor', 'Ders Notları']) mkdirSync(join(gizliKlasoru, d), { recursive: true });
  writeFileSync(join(gizliKlasoru, '.env'), 'x', 'utf8');
  writeFileSync(join(gizliKlasoru, 'zeta.txt'), 'zz', 'utf8');
  writeFileSync(join(gizliKlasoru, 'alfa.txt'), 'a', 'utf8');
  writeFileSync(join(gizliKlasoru, 'Çay.txt'), 'çay', 'utf8');
  mkdirSync(join(gizliKlasoru, 'Zemin'), { recursive: true });
  const r = await listele('gizli', gizliKlasoru);
  assert.equal(r.kod, 200);
  const ogeler = r.veri.ogeler as Oge[];
  assert.deepEqual(ogeler.map((o) => o.ad), ['Ders Notları', 'Zemin', 'alfa.txt', 'Çay.txt', 'zeta.txt']);
  assert.deepEqual(ogeler.map((o) => o.klasor), [true, true, false, false, false]);
  assert.equal(r.veri.kesildi, false);
  assert.equal(ogeler[0]?.boyut, 0);
  assert.equal(ogeler.find((o) => o.ad === 'zeta.txt')?.boyut, 2);
  // Öğe yolu, istenen klasörün altına eklenir ve yine oda içindedir.
  assert.equal(ogeler[0]?.yol, join(gizliKlasoru, 'Ders Notları'));
  assert.ok(yolOdadaMi(ogeler[0]?.yol ?? '', oda([gizliKlasoru])) !== null);
});

test('listeleme 500 öğede keser ve kesildi true döner', async () => {
  for (let i = 0; i < 520; i++) writeFileSync(join(buyukKlasoru, `dosya-${String(i).padStart(3, '0')}.txt`), 'x', 'utf8');
  const r = await listele('buyuk', buyukKlasoru);
  assert.equal(r.kod, 200);
  assert.equal((r.veri.ogeler as Oge[]).length, 500);
  assert.equal(r.veri.kesildi, true);
});

test('yol boşsa odanın klasörleri kök olarak döner, var olmayan klasör atlanır', async () => {
  const r = await listele('iki', '');
  assert.equal(r.kod, 200);
  assert.deepEqual(r.veri.ogeler, [{ ad: 'iki-a', yol: join(kok, 'iki-a'), klasor: true, boyut: 0 }]);
  assert.equal(r.veri.kesildi, false);
});

test('listeleme: bilinmeyen oda 404, oda dışı yol 400, dosya yolu 400, odaId eksikse 400', async () => {
  assert.equal((await listele('yok-oda', '')).kod, 404);
  const dis = await listele('notlar', disKlasor);
  assert.equal(dis.kod, 400);
  assert.equal(typeof dis.veri.hata, 'string');
  assert.ok(!String(dis.veri.hata).includes('disarida'));
  assert.equal((await listele('notlar', `${notKlasoru}\\..\\disarida`)).kod, 400);
  assert.equal((await listele('cv', cvEskiKlasoru)).kod, 400);
  assert.equal((await listele('notlar', 'Ödev 1.pdf')).kod, 400);
  assert.equal((await listele('notlar', join(notKlasoru, 'Ödev 1.pdf'))).kod, 400);
  assert.equal((await listele('notlar', join(notKlasoru, 'yok-klasor'))).kod, 400);
  assert.equal((await istek('GET', '/api/dosyalar')).kod, 400);
});

test('İŞ odası, "i" + birleşik nokta adlı kardeş klasörü odanın içi saymaz', (t) => {
  mkdirSync(IS_BUYUK, { recursive: true });
  mkdirSync(IS_NOKTALI, { recursive: true });
  const adlar = readdirSync(katlamaKlasoru);
  if (adlar.length !== 2) {
    t.skip(`Dosya sistemi iki adı ayırmadı: ${adlar.length} klasör görüldü`);
    return;
  }
  writeFileSync(join(IS_BUYUK, 'ic.txt'), 'ic', 'utf8');
  writeFileSync(join(IS_NOKTALI, 'sir.txt'), 'sir', 'utf8');
  const o = oda([IS_BUYUK]);
  assert.equal(yolOdadaMi(join(IS_BUYUK, 'ic.txt'), o), realpathSync.native(join(IS_BUYUK, 'ic.txt')));
  assert.equal(yolOdadaMi(join(IS_NOKTALI, 'sir.txt'), o), null);
  assert.equal(yolOdadaMi(IS_NOKTALI, o), null);
  // Ters yönde de karışmaz.
  assert.equal(yolOdadaMi(join(IS_BUYUK, 'ic.txt'), oda([IS_NOKTALI])), null);
  // Kelvin işareti (U+212A) "k" ile eşleşmez.
  mkdirSync(join(katlamaKlasoru, 'kelvin'), { recursive: true });
  mkdirSync(join(katlamaKlasoru, 'Kelvin'), { recursive: true });
  assert.equal(readdirSync(katlamaKlasoru).length, 4);
  assert.equal(yolOdadaMi(join(katlamaKlasoru, 'Kelvin'), oda([join(katlamaKlasoru, 'kelvin')])), null);
});

test('listeleme: odanın dışına giden junction görünmez, oda içindeki başka yere giden junction görünür', async (t) => {
  if (process.platform !== 'win32') {
    t.skip('Yalnız Windows');
    return;
  }
  const ic = join(baglantiOdasi, 'gercek-klasor');
  mkdirSync(ic, { recursive: true });
  writeFileSync(join(ic, 'not.txt'), 'n', 'utf8');
  writeFileSync(join(baglantiOdasi, 'duz.txt'), 'd', 'utf8');
  try {
    execFileSync('cmd.exe', ['/c', 'mklink', '/J', join(baglantiOdasi, 'cikis'), disKlasor], { stdio: 'ignore' });
    execFileSync('cmd.exe', ['/c', 'mklink', '/J', join(baglantiOdasi, 'kisayol'), ic], { stdio: 'ignore' });
  } catch {
    t.skip('mklink /J çalışmadı');
    return;
  }
  const r = await listele('baglanti', baglantiOdasi);
  assert.equal(r.kod, 200);
  const ogeler = r.veri.ogeler as Oge[];
  assert.deepEqual(ogeler.map((o) => o.ad), ['gercek-klasor', 'kisayol', 'duz.txt']);
  assert.deepEqual(ogeler.map((o) => o.klasor), [true, true, false]);
  // İçeri giden bağlantının içi de listelenebilir.
  const icerik = await listele('baglanti', join(baglantiOdasi, 'kisayol'));
  assert.equal(icerik.kod, 200);
  assert.deepEqual((icerik.veri.ogeler as Oge[]).map((o) => o.ad), ['not.txt']);
});

test('dosya adı arama yalnız odanın izinli klasörlerinde eşleşme döner, yol geçişini reddeder', async () => {
  const r = await istek('GET', `/api/dosyalar/ara?odaId=notlar&ad=${encodeURIComponent('ödev 1.pdf')}`);
  assert.equal(r.kod, 200);
  const eslesmeler = r.veri.eslesmeler as { ad: string; yol: string }[];
  assert.equal(eslesmeler.length, 1);
  assert.equal(eslesmeler[0]?.ad, 'Ödev 1.pdf');

  const dis = await istek('GET', `/api/dosyalar/ara?odaId=notlar&ad=${encodeURIComponent('sir.txt')}`);
  assert.equal(dis.kod, 200);
  assert.deepEqual(dis.veri.eslesmeler, []);

  assert.equal((await istek('GET', `/api/dosyalar/ara?odaId=notlar&ad=${encodeURIComponent('../sir.txt')}`)).kod, 400);
  assert.equal((await istek('GET', `/api/dosyalar/ara?odaId=yok-oda&ad=a.pdf`)).kod, 404);
});
