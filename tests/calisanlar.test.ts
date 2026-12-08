import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla } from '../src/yollar.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import { DogrulamaHatasi } from '../src/sunucu/dogrula.ts';
import { calisanRotalari } from '../src/sunucu/rotalar/calisanlar.ts';
import { binaYaz } from '../src/bina/depo.ts';
import { varsayilanBina } from '../src/bina/varsayilan.ts';
import { onbilgiAyir } from '../src/calisanlar/onbilgi.ts';
import { ajanlariTara, genelAjanKlasoru, odaCalisanlari } from '../src/calisanlar/tarayici.ts';
import { yeniCalisanYaz } from '../src/calisanlar/yeni.ts';
import type { YeniCalisanGirdi } from '../src/calisanlar/yeni.ts';
import type { Calisan, Oda } from '../src/tipler.ts';

const ev = geciciEv();
const anahtar = anahtarUret();
const oncekiAjanKlasoru = process.env.GOKDELEN_AJAN_KLASORU;
// Gerçek ~/.claude/agents klasörüne hiçbir test dokunmaz: hepsi bu geçici kökün altında çalışır.
const kok = mkdtempSync(join(tmpdir(), 'gokdelen-calisan-'));
const genel = join(kok, 'genel');
let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;
let sayac = 0;

before(async () => {
  klasorleriHazirla();
  process.env.GOKDELEN_AJAN_KLASORU = genel;
  sunucu = await sunucuKur({ rotalar: calisanRotalari, anahtar, publicKlasoru: join(ev.kok, 'yok'), baslangicPort: 0 });
  port = sunucu.port;
});

after(async () => {
  await sunucu.kapat();
  if (oncekiAjanKlasoru === undefined) delete process.env.GOKDELEN_AJAN_KLASORU;
  else process.env.GOKDELEN_AJAN_KLASORU = oncekiAjanKlasoru;
  rmSync(kok, { recursive: true, force: true });
  ev.temizle();
});

// Her çağrı kendi boş klasörünü açar ve genel klasörü de sıfırlar.
function yeniKlasor(ad: string): string {
  sayac += 1;
  const k = join(kok, `${ad}-${sayac}`);
  mkdirSync(k, { recursive: true });
  return k;
}

function genelSifirla(): void {
  rmSync(genel, { recursive: true, force: true });
  mkdirSync(genel, { recursive: true });
}

function ajanDosyasi(klasor: string, dosya: string, icerik: string): void {
  mkdirSync(klasor, { recursive: true });
  writeFileSync(join(klasor, dosya), icerik, 'utf8');
}

function ajanMetni(ad: string, aciklama: string): string {
  return `---\nname: ${ad}\ndescription: ${aciklama}\ntools: Read\n---\n\nGövde.\n`;
}

function oda(klasorler: string[], calisanlar: string[]): Oda {
  return { id: 'deneme', ad: 'Deneme', klasorler, calisanlar };
}

function gecerli(ek: Partial<YeniCalisanGirdi> = {}): YeniCalisanGirdi {
  return { ad: 'okul-deneme', aciklama: 'Deneme çalışanı.', talimat: 'Sorulara kısa cevap ver.', araclar: ['Read'], ...ek };
}

function reddedilir(girdi: unknown): void {
  assert.throws(() => yeniCalisanYaz(girdi as YeniCalisanGirdi), DogrulamaHatasi);
}

function istek(yontem: string, yol: string, govde?: unknown): Promise<{ kod: number; veri: Record<string, unknown> }> {
  const basliklar: Record<string, string> = {
    'X-Gokdelen-Anahtar': anahtar,
    Origin: `http://127.0.0.1:${port}`,
    'Content-Type': 'application/json',
  };
  return new Promise((coz, red) => {
    const r = request({ host: '127.0.0.1', port, method: yontem, path: yol, headers: basliklar }, (res) => {
      const parcalar: Buffer[] = [];
      res.on('data', (p: Buffer) => parcalar.push(p));
      res.on('end', () =>
        coz({ kod: res.statusCode ?? 0, veri: JSON.parse(Buffer.concat(parcalar).toString('utf8')) as Record<string, unknown> }),
      );
    });
    r.on('error', red);
    if (govde !== undefined) r.write(JSON.stringify(govde));
    r.end();
  });
}

test('ön bilgisi doğru dosyadan ad ve açıklama okunur', () => {
  const k = yeniKlasor('onbilgi');
  ajanDosyasi(k, 'dosya-adi-baska.md', ajanMetni('Frontend Developer', 'Arayüz yazar.'));
  const s = ajanlariTara(k, 'genel');
  assert.deepEqual(s.uyarilar, []);
  assert.equal(s.calisanlar.length, 1);
  const c = s.calisanlar[0] as Calisan;
  // Boşluklu ad olduğu gibi kalır, eşleşme dosya adına değil name alanına bakar.
  assert.equal(c.ad, 'Frontend Developer');
  assert.equal(c.aciklama, 'Arayüz yazar.');
  assert.equal(c.kaynak, 'genel');
  assert.equal(c.dosya, join(k, 'dosya-adi-baska.md'));
  assert.equal(c.model, undefined);
});

test('onbilgiAyir: BOM, CRLF, tırnak, iki nokta, blok metin ve gövde', () => {
  const metin =
    '\uFEFF---\r\nname: "Tırnaklı Ad"\r\ndescription: Konu: alt konu\r\nmodel: sonnet\r\n' +
    "note: 'tek tırnak'\r\nuzun: >-\r\n  birinci satır\r\n  ikinci satır\r\ntools: Read, Glob\r\n---\r\nGövde burada.\r\n";
  const s = onbilgiAyir(metin);
  assert.ok(s !== null);
  assert.equal(s.alanlar.name, 'Tırnaklı Ad');
  assert.equal(s.alanlar.description, 'Konu: alt konu');
  assert.equal(s.alanlar.model, 'sonnet');
  assert.equal(s.alanlar.note, 'tek tırnak');
  assert.equal(s.alanlar.uzun, 'birinci satır ikinci satır');
  assert.equal(s.alanlar.tools, 'Read, Glob');
  assert.equal(s.govde.trim(), 'Gövde burada.');
  // Yalnız ilk blok okunur, gövdedeki ikinci --- bloğu alan sayılmaz.
  const iki = onbilgiAyir('---\nname: a\n---\ngövde\n---\nname: b\n---\n');
  assert.equal(iki?.alanlar.name, 'a');
  // Ön bilgisi olmayan dosya ya da ilk satırı --- olmayan metin null döner.
  assert.equal(onbilgiAyir('merhaba\n---\nname: a\n---\n'), null);
  assert.equal(onbilgiAyir(''), null);
});

test('name alanı olmayan dosya atlanır ve uyarı verilir', () => {
  const k = yeniKlasor('adsiz');
  ajanDosyasi(k, 'adsiz-ajan.md', '---\ndescription: Adı yok.\n---\n\nGövde\n');
  ajanDosyasi(k, 'duz.md', 'Ön bilgisi hiç yok.\n');
  ajanDosyasi(k, 'tamam.md', ajanMetni('Tamam Ajan', 'Var.'));
  ajanDosyasi(k, 'not.txt', 'md değil');
  const s = ajanlariTara(k, 'genel');
  assert.deepEqual(s.calisanlar.map((c) => c.ad), ['Tamam Ajan']);
  assert.equal(s.uyarilar.length, 2);
  assert.ok(s.uyarilar.some((u) => u.includes('adsiz-ajan.md')), s.uyarilar.join(' | '));
  assert.ok(s.uyarilar.some((u) => u.includes('duz.md')), s.uyarilar.join(' | '));
  // Uyarı dosyayı yalnız kısa adıyla anar, tam yolu yazmaz.
  assert.ok(s.uyarilar.every((u) => !u.includes(k)), s.uyarilar.join(' | '));
});

test('kapanmayan ön bilgi bloğu çökme yapmaz, uyarı verir', () => {
  assert.equal(onbilgiAyir('---\nname: Yarım\ndescription: kapanmıyor\n'), null);
  const k = yeniKlasor('kapanmayan');
  ajanDosyasi(k, 'yarim.md', '---\nname: Yarım\ndescription: kapanmıyor\n\nGövde\n');
  ajanDosyasi(k, 'iyi.md', ajanMetni('İyi Ajan', 'Tamam.'));
  const s = ajanlariTara(k, 'genel');
  assert.deepEqual(s.calisanlar.map((c) => c.ad), ['İyi Ajan']);
  assert.equal(s.uyarilar.length, 1);
  assert.ok(s.uyarilar[0]?.includes('yarim.md'), s.uyarilar.join(' | '));
});

test('ajanlariTara: klasör yoksa boş döner, aynı ad iki kez geçerse ilki kalır', () => {
  const yok = ajanlariTara(join(kok, 'hic-yok'), 'genel');
  assert.deepEqual(yok, { calisanlar: [], uyarilar: [] });

  const k = yeniKlasor('ikiz');
  ajanDosyasi(k, 'a-birinci.md', ajanMetni('Ikiz', 'Birinci.'));
  ajanDosyasi(k, 'b-ikinci.md', ajanMetni('Ikiz', 'İkinci.'));
  const s = ajanlariTara(k, 'genel');
  assert.equal(s.calisanlar.length, 1);
  assert.equal(s.calisanlar[0]?.aciklama, 'Birinci.');
  assert.equal(s.uyarilar.length, 1);
  assert.ok(s.uyarilar[0]?.includes('b-ikinci.md'), s.uyarilar.join(' | '));
});

test('*proje odası projenin .claude/agents ajanlarını klasör adı kaynağıyla getirir', () => {
  genelSifirla();
  const proje = join(yeniKlasor('kutu'), 'team-project');
  ajanDosyasi(join(proje, '.claude', 'agents'), 'a.md', ajanMetni('Strateji Analisti', 'Analiz eder.'));
  ajanDosyasi(join(proje, '.claude', 'agents'), 'b.md', ajanMetni('Rapor Yazari', 'Yazar.'));
  const s = odaCalisanlari(oda([proje], ['*proje']));
  assert.deepEqual(s.uyarilar, []);
  assert.deepEqual(s.calisanlar.map((c) => [c.ad, c.kaynak]).sort(), [['Rapor Yazari', 'team-project'], ['Strateji Analisti', 'team-project']]);

  // Projede .claude/agents klasörü hiç yoksa uyarı çıkmaz.
  const bos = yeniKlasor('bos-proje');
  assert.deepEqual(odaCalisanlari(oda([bos], ['*proje'])), { calisanlar: [], uyarilar: [] });
});

test('aynı ad hem genelde hem projede varsa ikisi de farklı kaynakla listelenir', () => {
  genelSifirla();
  ajanDosyasi(genel, 'e.md', ajanMetni('Electrical Engineer', 'Genel hali.'));
  const proje = join(yeniKlasor('kutu'), 'guc-projesi');
  ajanDosyasi(join(proje, '.claude', 'agents'), 'e.md', ajanMetni('Electrical Engineer', 'Proje hali.'));
  const s = odaCalisanlari(oda([proje], ['Electrical Engineer', '*proje']));
  assert.deepEqual(s.uyarilar, []);
  assert.deepEqual(s.calisanlar.map((c) => [c.ad, c.kaynak, c.aciklama]), [
    ['Electrical Engineer', 'genel', 'Genel hali.'],
    ['Electrical Engineer', 'guc-projesi', 'Proje hali.'],
  ]);
});

test('listede olup dosyası olmayan çalışan için uyarı verilir', () => {
  genelSifirla();
  ajanDosyasi(genel, 'v.md', ajanMetni('Var Olan', 'Burada.'));
  const k = yeniKlasor('oda');
  const s = odaCalisanlari(oda([k], ['Var Olan', 'Kayıp Çalışan']));
  assert.deepEqual(s.calisanlar.map((c) => c.ad), ['Var Olan']);
  assert.equal(s.uyarilar.length, 1);
  assert.ok(s.uyarilar[0]?.includes('Kayıp Çalışan'), s.uyarilar.join(' | '));
});

test('odanın klasörü yoksa *proje boş döner ve uyarı verir, hata atmaz', () => {
  genelSifirla();
  const yok = join(kok, 'silinmis-proje');
  const s = odaCalisanlari(oda([yok], ['*proje']));
  assert.deepEqual(s.calisanlar, []);
  assert.equal(s.uyarilar.length, 1);
  assert.ok(s.uyarilar[0]?.includes('silinmis-proje'), s.uyarilar.join(' | '));
  assert.ok(!s.uyarilar[0]?.includes(kok), s.uyarilar.join(' | '));
});

test('genelAjanKlasoru ortam değişkenini izler', () => {
  assert.equal(genelAjanKlasoru(), genel);
});

test('yeniCalisanYaz geçersiz adı reddeder', () => {
  genelSifirla();
  for (const ad of ['Okul Hoca', 'ab', '../x', 'a/b', 'a\\b', 'ÜÇÜ-ders', 'x'.repeat(49), '', 'con', 'nul', 'com1', 'lpt9']) {
    reddedilir(gecerli({ ad }));
  }
  reddedilir(gecerli({ ad: 5 as unknown as string }));
  assert.deepEqual(readdirSync(genel), []);
  // Sınır değerleri geçer.
  yeniCalisanYaz(gecerli({ ad: 'abc' }));
  yeniCalisanYaz(gecerli({ ad: 'a'.repeat(48) }));
  assert.equal(readdirSync(genel).length, 2);
});

test('yeniCalisanYaz var olan dosyanın üstüne yazmaz', () => {
  genelSifirla();
  const dosya = join(genel, 'okul-deneme.md');
  writeFileSync(dosya, 'ESKİ İÇERİK', 'utf8');
  assert.throws(() => yeniCalisanYaz(gecerli()), (e: unknown) => e instanceof DogrulamaHatasi && /zaten/.test(e.message));
  assert.equal(readFileSync(dosya, 'utf8'), 'ESKİ İÇERİK');
  // Genel klasör hiç yoksa yaratılır.
  rmSync(genel, { recursive: true, force: true });
  const yol = yeniCalisanYaz(gecerli());
  assert.equal(yol, dosya);
  assert.ok(existsSync(yol));
});

test('yeniCalisanYaz sadece Read, Glob, Grep araçlarını kabul eder', () => {
  genelSifirla();
  reddedilir(gecerli({ araclar: ['Bash'] as unknown as YeniCalisanGirdi['araclar'] }));
  reddedilir(gecerli({ araclar: ['Read', 'Write'] as unknown as YeniCalisanGirdi['araclar'] }));
  // Boş liste Claude Code'da "bütün araçlar" demektir, bu yüzden reddedilir.
  reddedilir(gecerli({ araclar: [] }));
  reddedilir(gecerli({ araclar: 'Read' as unknown as YeniCalisanGirdi['araclar'] }));
  assert.deepEqual(readdirSync(genel), []);
  const yol = yeniCalisanYaz(gecerli({ araclar: ['Read', 'Glob', 'Grep', 'Read'] }));
  assert.match(readFileSync(yol, 'utf8'), /^tools: Read, Glob, Grep$/m);
});

test('yeniCalisanYaz açıklama, talimat ve model kurallarını uygular', () => {
  genelSifirla();
  reddedilir(gecerli({ aciklama: '' }));
  reddedilir(gecerli({ aciklama: 'iki\nsatır' }));
  reddedilir(gecerli({ aciklama: 'iki\rsatır' }));
  reddedilir(gecerli({ aciklama: 'a'.repeat(301) }));
  reddedilir(gecerli({ talimat: '   ' }));
  reddedilir(gecerli({ talimat: 'b'.repeat(20001) }));
  reddedilir(gecerli({ model: 'gpt' as unknown as 'opus' }));
  assert.deepEqual(readdirSync(genel), []);
  yeniCalisanYaz(gecerli({ aciklama: 'a'.repeat(300), talimat: 'b'.repeat(20000), model: 'haiku' }));
});

test('yeniCalisanYaz yazdığı dosya ajanlariTara ile aynen geri okunur', () => {
  genelSifirla();
  const zor = ['Konu: alt konu', '"Tırnakla" başlar', '"Baştan sona tırnak"', "'tek'", '>', 'sonu iki nokta:'];
  zor.forEach((aciklama, i) => {
    yeniCalisanYaz(gecerli({ ad: `kat-deneme-${i}`, aciklama, model: 'opus', araclar: ['Grep'] }));
  });
  const s = ajanlariTara(genel, 'genel');
  assert.deepEqual(s.uyarilar, []);
  assert.equal(s.calisanlar.length, zor.length);
  for (const [i, aciklama] of zor.entries()) {
    const c = s.calisanlar.find((x) => x.ad === `kat-deneme-${i}`);
    assert.ok(c !== undefined, `kat-deneme-${i}`);
    assert.equal(c.aciklama, aciklama);
    assert.equal(c.model, 'opus');
  }
  const ham = readFileSync(join(genel, 'kat-deneme-0.md'), 'utf8');
  assert.ok(ham.startsWith('---\nname: kat-deneme-0\ndescription: Konu: alt konu\ntools: Grep\nmodel: opus\n---\n'), ham);
  assert.ok(ham.endsWith('\n\nSorulara kısa cevap ver.\n'), ham);
});

test('GET /api/calisanlar?odaId= odanın çalışanlarını ve uyarıları döner', async () => {
  genelSifirla();
  ajanDosyasi(genel, 'e.md', ajanMetni('Electrical Engineer', 'Elektrik.'));
  const proje = join(yeniKlasor('kutu'), 'team-project');
  ajanDosyasi(join(proje, '.claude', 'agents'), 'a.md', ajanMetni('Strateji Analisti', 'Analiz.'));
  const bina = varsayilanBina(ev.kok);
  const hedef = bina.katlar.flatMap((k) => k.odalar).find((o) => o.id === 'ekip-projesi');
  assert.ok(hedef !== undefined);
  hedef.klasorler = [proje];
  const fw = bina.katlar.flatMap((k) => k.odalar).find((o) => o.id === 'firmware');
  assert.ok(fw !== undefined);
  fw.calisanlar = ['Electrical Engineer', 'Olmayan Kisi'];
  binaYaz(bina);

  const a = await istek('GET', '/api/calisanlar?odaId=ekip-projesi');
  assert.equal(a.kod, 200);
  assert.deepEqual((a.veri.calisanlar as Calisan[]).map((c) => [c.ad, c.kaynak]), [['Strateji Analisti', 'team-project']]);
  assert.deepEqual(a.veri.uyarilar, []);

  const b = await istek('GET', '/api/calisanlar?odaId=firmware');
  assert.equal(b.kod, 200);
  assert.deepEqual((b.veri.calisanlar as Calisan[]).map((c) => c.ad), ['Electrical Engineer']);
  assert.equal((b.veri.uyarilar as string[]).length, 1);

  const yok = await istek('GET', '/api/calisanlar?odaId=yok-boyle-oda');
  assert.equal(yok.kod, 404);
  assert.deepEqual(Object.keys(yok.veri), ['hata']);

  const eksik = await istek('GET', '/api/calisanlar');
  assert.equal(eksik.kod, 400);
  assert.deepEqual(Object.keys(eksik.veri), ['hata']);
});

test('GET /api/calisanlar/tumu genel klasördeki herkesi döner', async () => {
  genelSifirla();
  ajanDosyasi(genel, 'a.md', ajanMetni('Bir', 'Birinci.'));
  ajanDosyasi(genel, 'b.md', ajanMetni('Iki', 'İkinci.'));
  const c = await istek('GET', '/api/calisanlar/tumu');
  assert.equal(c.kod, 200);
  assert.deepEqual((c.veri.calisanlar as Calisan[]).map((x) => [x.ad, x.kaynak]), [['Bir', 'genel'], ['Iki', 'genel']]);
  assert.deepEqual(c.veri.uyarilar, []);
});

test('POST /api/calisanlar yeni çalışanı yazar, hatalı girdide 400, var olanda 409 döner', async () => {
  genelSifirla();
  const govde = { ad: 'kariyer-deneme', aciklama: 'CV okur.', talimat: 'CV dosyalarını oku.', model: 'sonnet', araclar: ['Read', 'Glob'] };
  const c = await istek('POST', '/api/calisanlar', govde);
  assert.equal(c.kod, 201);
  const yeni = c.veri.calisan as Calisan;
  assert.equal(yeni.ad, 'kariyer-deneme');
  assert.equal(yeni.kaynak, 'genel');
  assert.equal(yeni.dosya, join(genel, 'kariyer-deneme.md'));
  assert.ok(existsSync(yeni.dosya));

  const ikinci = await istek('POST', '/api/calisanlar', govde);
  assert.equal(ikinci.kod, 409);
  assert.deepEqual(Object.keys(ikinci.veri), ['hata']);

  for (const kotu of [
    { ...govde, ad: 'Büyük Harf' },
    { ...govde, ad: 'baska-ad', araclar: ['Bash'] },
    { ...govde, ad: 'baska-ad', araclar: [] },
    { ...govde, ad: 'baska-ad', model: 'gpt' },
    { ...govde, ad: 'baska-ad', aciklama: 'iki\nsatır' },
    { ...govde, ad: 'baska-ad', talimat: 5 },
    'düz metin',
    null,
  ]) {
    const k = await istek('POST', '/api/calisanlar', kotu);
    assert.equal(k.kod, 400, JSON.stringify(kotu));
    assert.deepEqual(Object.keys(k.veri), ['hata']);
  }
  assert.deepEqual(readdirSync(genel), ['kariyer-deneme.md']);
});
