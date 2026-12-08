import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, win32 } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla, yol } from '../src/yollar.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import { binaRotalari } from '../src/sunucu/rotalar/bina.ts';
import { binaDogrula } from '../src/bina/sema.ts';
import { varsayilanBina } from '../src/bina/varsayilan.ts';
import { BinaHatasi, binaDosyasi, binaOku, binaYaz, demoKlasoru, klasorDurumu } from '../src/bina/depo.ts';
import type { Bina } from '../src/tipler.ts';

const ev = geciciEv();
const anahtar = anahtarUret();
let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;

before(async () => {
  klasorleriHazirla();
  sunucu = await sunucuKur({ rotalar: binaRotalari, anahtar, publicKlasoru: join(ev.kok, 'yok'), baslangicPort: 0 });
  port = sunucu.port;
});

after(async () => {
  await sunucu.kapat();
  ev.temizle();
});

beforeEach(() => {
  rmSync(binaDosyasi(), { force: true });
});

function kopya(b: Bina): Bina {
  return JSON.parse(JSON.stringify(b)) as Bina;
}

function hatalariAl(veri: unknown): string[] {
  const s = binaDogrula(veri);
  assert.ok('hatalar' in s, 'doğrulama hata vermeliydi');
  return s.hatalar;
}

function istek(yontem: string, govde?: string): Promise<{ kod: number; govde: string }> {
  const basliklar: Record<string, string> = {
    'X-Gokdelen-Anahtar': anahtar,
    Origin: `http://127.0.0.1:${port}`,
    'Content-Type': 'application/json',
  };
  return new Promise((coz, red) => {
    const r = request({ host: '127.0.0.1', port, method: yontem, path: '/api/bina', headers: basliklar }, (res) => {
      const parcalar: Buffer[] = [];
      res.on('data', (p: Buffer) => parcalar.push(p));
      res.on('end', () => coz({ kod: res.statusCode ?? 0, govde: Buffer.concat(parcalar).toString('utf8') }));
    });
    r.on('error', red);
    if (govde !== undefined) r.write(govde);
    r.end();
  });
}

test('varsayılan bina doğrulamadan geçer ve 3 kat, 5 oda içerir', () => {
  const b = varsayilanBina(ev.kok);
  const s = binaDogrula(b);
  assert.ok('bina' in s, 'hatalar' in s ? s.hatalar.join(' | ') : '');
  assert.equal(b.katlar.length, 3);
  const odalar = b.katlar.flatMap((k) => k.odalar);
  assert.deepEqual(odalar.map((o) => o.id), ['dokuman-ozet', 'ops', 'firmware', 'test-lab', 'ekip-projesi']);
  assert.deepEqual(odalar[0]?.klasorler, [join(ev.kok, 'docs')]);
  assert.deepEqual(odalar[1]?.klasorler, ['sop', 'incidents', 'checklists', 'reports', 'vendors'].map((a) => join(ev.kok, 'operations', a)));
  assert.deepEqual(odalar[3]?.klasorler, [join(ev.kok, 'engineering', 'test-reports'), join(ev.kok, 'engineering', 'test-data')]);
  assert.deepEqual(odalar[4]?.klasorler, [join(ev.kok, 'engineering', 'team-project')]);
  assert.deepEqual(odalar[4]?.calisanlar, ['*proje']);
  assert.deepEqual(odalar[2]?.calisanlar, ['demo-code-reviewer', 'demo-risk-checker']);
  assert.deepEqual(b.ayarlar, { esZamanliGorev: 2, gorevButcesiUsd: 1, zamanAsimiDakika: 15, varsayilanModel: 'sonnet' });
});

test('aynı klasör iki odada olursa hata verir', () => {
  const b = varsayilanBina(ev.kok);
  const doc = b.katlar[0]?.odalar[0]?.klasorler[0] ?? '';
  // Büyük/küçük harf ve sondaki ters eğik çizgi fark yaratmaz.
  b.katlar[2]?.odalar[0]?.klasorler.push(doc.toUpperCase() + '\\');
  const hatalar = hatalariAl(b);
  const satir = hatalar.find((h) => h.includes('dokuman-ozet') && h.includes('firmware'));
  assert.ok(satir, hatalar.join(' | '));
});

test('aynı kat id\'si iki kez olursa hata verir', () => {
  const b = varsayilanBina(ev.kok);
  const ikinci = b.katlar[1];
  assert.ok(ikinci !== undefined);
  ikinci.id = 'dokuman';
  const hatalar = hatalariAl(b);
  assert.ok(hatalar.some((h) => h.includes('katlar[1].id') && h.includes('dokuman')), hatalar.join(' | '));
});

test('aynı oda id\'si iki kez olursa hata verir', () => {
  const b = varsayilanBina(ev.kok);
  const oda = b.katlar[2]?.odalar[1];
  assert.ok(oda !== undefined);
  oda.id = 'firmware';
  const hatalar = hatalariAl(b);
  assert.ok(hatalar.some((h) => h.includes('katlar[2].odalar[1].id') && h.includes('firmware')), hatalar.join(' | '));
});

test('bozuk JSON dosyası BinaHatasi atar, dosyanın üstüne yazmaz', () => {
  klasorleriHazirla();
  const bozuk = '{ "surum": 1, "katlar": [ ';
  writeFileSync(binaDosyasi(), bozuk, 'utf8');
  assert.throws(() => binaOku(), (e: unknown) => e instanceof BinaHatasi && e.dosya === binaDosyasi());
  assert.equal(readFileSync(binaDosyasi(), 'utf8'), bozuk);

  // JSON geçerli ama şemaya uymuyorsa da aynısı olur.
  const sema = '{ "surum": 2 }';
  writeFileSync(binaDosyasi(), sema, 'utf8');
  assert.throws(() => binaOku(), (e: unknown) => e instanceof BinaHatasi && e.hatalar.length > 0);
  assert.equal(readFileSync(binaDosyasi(), 'utf8'), sema);
});

test('dosya yoksa varsayılan bina yazılır', () => {
  assert.equal(existsSync(binaDosyasi()), false);
  const b = binaOku();
  assert.deepEqual(b, varsayilanBina(demoKlasoru()));
  assert.ok(existsSync(binaDosyasi()));
  assert.deepEqual(JSON.parse(readFileSync(binaDosyasi(), 'utf8')), b);
});

test('binaYaz geçici dosya bırakmaz, geçersiz binayı yazmaz', () => {
  const b = varsayilanBina(ev.kok);
  binaYaz(b);
  assert.deepEqual(binaOku(), b);
  assert.deepEqual(readdirSync(dirname(binaDosyasi())).filter((a) => a.endsWith('.tmp')), []);

  const once = readFileSync(binaDosyasi(), 'utf8');
  const kotu = kopya(b);
  kotu.ayarlar.esZamanliGorev = 99;
  assert.throws(() => binaYaz(kotu), BinaHatasi);
  assert.equal(readFileSync(binaDosyasi(), 'utf8'), once);
  assert.deepEqual(readdirSync(dirname(binaDosyasi())).filter((a) => a.endsWith('.tmp')), []);
});

test('silinmiş bir oda klasörü klasorDurumu içinde eksik görünür', () => {
  const b = varsayilanBina(ev.kok);
  const doc = b.katlar[0]?.odalar[0]?.klasorler[0] ?? '';
  assert.equal(win32.basename(doc), 'docs');
  mkdirSync(doc, { recursive: true });
  assert.deepEqual(klasorDurumu(b)['dokuman-ozet'], { eksik: [] });
  rmSync(doc, { recursive: true });
  assert.deepEqual(klasorDurumu(b)['dokuman-ozet'], { eksik: [doc] });
  // Hiç var olmayan diğer odalar da kayıtta yer alır.
  assert.equal(klasorDurumu(b)['ops']?.eksik.length, 5);
});

test('şema kuralları: boş klasorler, göreli ve UNC yol, renk, ayar aralıkları', () => {
  const b = varsayilanBina(ev.kok);
  const ops = b.katlar[1]?.odalar[0];
  assert.ok(ops !== undefined);

  ops.klasorler = [];
  assert.ok(hatalariAl(b).includes('katlar[1].odalar[0].klasorler boş olamaz.'));

  for (const kotu of ['Raporlar', 'C:Raporlar', '\\\\sunucu\\paylasim\\Raporlar', 'C:/Raporlar', 'C:\\a\\b?c', 'C:\\a:b']) {
    ops.klasorler = [kotu];
    assert.ok(hatalariAl(b).some((h) => h.startsWith('katlar[1].odalar[0].klasorler[0]')), kotu);
  }
  ops.klasorler = ['D:\\Belgeler\\Raporlar\\'];

  const k = b.katlar[1];
  assert.ok(k !== undefined);
  k.renk = 'kırmızı';
  assert.ok(hatalariAl(b).some((h) => h.startsWith('katlar[1].renk')));
  k.renk = '#2E86AB';
  assert.ok('bina' in binaDogrula(b));

  for (const [alan, deger] of [['esZamanliGorev', 0], ['esZamanliGorev', 7], ['esZamanliGorev', 1.5], ['gorevButcesiUsd', 0.01], ['gorevButcesiUsd', 21], ['zamanAsimiDakika', 0], ['zamanAsimiDakika', 121]] as const) {
    const c = kopya(b);
    (c.ayarlar as unknown as Record<string, number>)[alan] = deger;
    assert.ok(hatalariAl(c).some((h) => h.startsWith(`ayarlar.${alan}`)), `${alan}=${deger}`);
  }

  const uzun = kopya(b);
  const oda = uzun.katlar[0]?.odalar[0];
  assert.ok(oda !== undefined);
  oda.ad = 'Ü'.repeat(41);
  assert.ok(hatalariAl(uzun).some((h) => h.startsWith('katlar[0].odalar[0].ad')));
  oda.ad = 'Ü'.repeat(40);
  assert.ok('bina' in binaDogrula(uzun));

  assert.deepEqual(hatalariAl(null), ['Bina bir nesne olmalı.']);
  assert.deepEqual(hatalariAl([]), ['Bina bir nesne olmalı.']);
});

test('GET /api/bina bina ve klasorDurumu döner, dosya yoksa varsayılanı yazar', async () => {
  const c = await istek('GET');
  assert.equal(c.kod, 200);
  const veri = JSON.parse(c.govde) as { bina: Bina; klasorDurumu: Record<string, { eksik: string[] }> };
  assert.equal(veri.bina.katlar.length, 3);
  assert.deepEqual(Object.keys(veri.klasorDurumu), ['dokuman-ozet', 'ops', 'firmware', 'test-lab', 'ekip-projesi']);
  assert.ok(existsSync(binaDosyasi()));
});

test('GET /api/bina bozuk dosyada 500 ve kısa {hata} döner, dosyaya dokunmaz', async () => {
  writeFileSync(binaDosyasi(), '{bozuk', 'utf8');
  const c = await istek('GET');
  assert.equal(c.kod, 500);
  assert.deepEqual(Object.keys(JSON.parse(c.govde)), ['hata']);
  assert.equal(readFileSync(binaDosyasi(), 'utf8'), '{bozuk');
});

test('PUT /api/bina geçersiz veriyle 400 ve hatalar dizisi döner, dosya değişmez', async () => {
  binaYaz(varsayilanBina(ev.kok));
  const once = readFileSync(binaDosyasi(), 'utf8');
  const kotu = varsayilanBina(ev.kok);
  const oda = kotu.katlar[1]?.odalar[0];
  assert.ok(oda !== undefined);
  oda.klasorler = [];
  const c = await istek('PUT', JSON.stringify(kotu));
  assert.equal(c.kod, 400);
  const veri = JSON.parse(c.govde) as { hata: string; hatalar: string[] };
  assert.equal(typeof veri.hata, 'string');
  assert.ok(Array.isArray(veri.hatalar) && veri.hatalar.includes('katlar[1].odalar[0].klasorler boş olamaz.'));
  assert.equal(readFileSync(binaDosyasi(), 'utf8'), once);

  const c2 = await istek('PUT', '"düz metin"');
  assert.equal(c2.kod, 400);
  assert.equal(readFileSync(binaDosyasi(), 'utf8'), once);
});

test('PUT /api/bina geçerli veriyi yazar, bilinmeyen alanları atar ve bina döner', async () => {
  binaYaz(varsayilanBina(ev.kok));
  const yeni = varsayilanBina(ev.kok) as Bina & { fazla?: string };
  yeni.ayarlar.esZamanliGorev = 4;
  yeni.fazla = 'atılmalı';
  const c = await istek('PUT', JSON.stringify(yeni));
  assert.equal(c.kod, 200);
  const veri = JSON.parse(c.govde) as { bina: Bina; klasorDurumu: Record<string, unknown> };
  assert.equal(veri.bina.ayarlar.esZamanliGorev, 4);
  assert.ok('dokuman-ozet' in veri.klasorDurumu);
  const diskte = JSON.parse(readFileSync(binaDosyasi(), 'utf8')) as Record<string, unknown>;
  assert.equal((diskte.ayarlar as { esZamanliGorev: number }).esZamanliGorev, 4);
  assert.equal('fazla' in diskte, false);
});

test('başlatma beklenmeyen bir hatayla açılmazsa log dosyasının yolunu doğru basar', () => {
  // Veri kökü bir dosya olunca klasörler açılamaz: genel hata yolu çalışır.
  const dosyaEv = join(ev.kok, 'ev-yerine-dosya.txt');
  writeFileSync(dosyaEv, 'klasör değil', 'utf8');
  const baslat = fileURLToPath(new URL('../src/baslat.ts', import.meta.url));
  const r = spawnSync(process.execPath, [baslat], {
    env: { ...process.env, GOKDELEN_EV: dosyaEv, GOKDELEN_TARAYICI: '0' },
    encoding: 'utf8',
    timeout: 15000,
  });
  assert.equal(r.status, 1);
  assert.ok(r.stderr.includes('Ayrıntı log\\sunucu.log dosyasında.'), r.stderr);
});

test('bozuk bina.json ile başlatma açılmaz, Türkçe mesaj ve dosya yolunu basar, oturum.json bırakmaz', () => {
  const bozuk = '{ bozuk';
  klasorleriHazirla();
  writeFileSync(binaDosyasi(), bozuk, 'utf8');
  const baslat = fileURLToPath(new URL('../src/baslat.ts', import.meta.url));
  const r = spawnSync(process.execPath, [baslat], {
    env: { ...process.env, GOKDELEN_EV: ev.kok, GOKDELEN_TARAYICI: '0' },
    encoding: 'utf8',
    timeout: 15000,
  });
  assert.equal(r.status, 1);
  const cikti = `${r.stdout}${r.stderr}`;
  assert.ok(cikti.includes(binaDosyasi()), cikti);
  assert.match(cikti, /bina dosyası/i);
  assert.equal(existsSync(yol('veri', 'oturum.json')), false);
  assert.equal(readFileSync(binaDosyasi(), 'utf8'), bozuk);
});
