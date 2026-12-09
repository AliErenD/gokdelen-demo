import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla, yol } from '../src/yollar.ts';
import { binaYaz } from '../src/bina/depo.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import { dbAc } from '../src/gorevler/db.ts';
import type { GorevDeposu } from '../src/gorevler/db.ts';
import { servisKur } from '../src/gorevler/servis.ts';
import { promptEki } from '../src/gorevler/prompt.ts';
import { kaliciyaTasi, kuralEkle, kuralMetni, kuralSil, kurallariOku } from '../src/ogrenme/kurallar.ts';
import { siniflaCalistir, siniflaCevap, siniflaIstem } from '../src/ogrenme/sinifla.ts';
import { kuralRotalari } from '../src/sunucu/rotalar/kurallar.ts';
import { gorevRotalari } from '../src/sunucu/rotalar/gorevler.ts';
import type { Bina, Gorev } from '../src/tipler.ts';

const sahte = fileURLToPath(new URL('./yardimci/sahte-claude.mjs', import.meta.url));
const ev = geciciEv();
const kok = mkdtempSync(join(tmpdir(), 'gokdelen-ogrenme-'));
const ajanKlasoru = join(kok, 'ajanlar');
const oda1 = join(kok, 'oda-bir');
const anahtar = anahtarUret();
const oncekiAjan = process.env.GOKDELEN_AJAN_KLASORU;
const oncekiSenaryo = process.env.SAHTE_SENARYO;
const oncekiMetin = process.env.SAHTE_METIN;

let depo: GorevDeposu;
let komutVar = true;
let servis: ReturnType<typeof servisKur>;
let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;

function bina(): Bina {
  return {
    surum: 1,
    katlar: [{ id: 'kariyer', ad: 'Kariyer', renk: '#2E86AB', odalar: [{ id: 'cv', ad: 'CV', klasorler: [oda1], calisanlar: ['cv-ats-uzmani'] }] }],
    ayarlar: { esZamanliGorev: 2, gorevButcesiUsd: 0.5, zamanAsimiDakika: 5, varsayilanModel: 'sonnet' },
  };
}

before(async () => {
  klasorleriHazirla();
  mkdirSync(ajanKlasoru, { recursive: true });
  mkdirSync(oda1, { recursive: true });
  process.env.GOKDELEN_AJAN_KLASORU = ajanKlasoru;
  process.env.SAHTE_SENARYO = 'basarili';
  delete process.env.SAHTE_METIN;
  writeFileSync(join(ajanKlasoru, 'cv-ats-uzmani.md'), '---\nname: cv-ats-uzmani\ndescription: Deneme ajanı.\ntools: Read\n---\n\nGövde.\n', 'utf8');
  binaYaz(bina());
  depo = dbAc(join(ev.kok, 'veri', 'ogrenme.db'));
  servis = servisKur({ depo, komutBul: () => (komutVar ? { dosya: process.execPath, onArgs: [sahte] } : null), yayin: () => {}, oturumVarMi: () => true });
  sunucu = await sunucuKur({
    rotalar: [...gorevRotalari({ servis, depo }), ...kuralRotalari],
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
  await servis.ogrenmeBekle();
  depo.kapat();
  for (const [ad, onceki] of [['GOKDELEN_AJAN_KLASORU', oncekiAjan], ['SAHTE_SENARYO', oncekiSenaryo], ['SAHTE_METIN', oncekiMetin]] as const) {
    if (onceki === undefined) delete process.env[ad];
    else process.env[ad] = onceki;
  }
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
  const basliklar = { 'X-Gokdelen-Anahtar': anahtar, Origin: `http://127.0.0.1:${port}`, 'Content-Type': 'application/json' };
  return new Promise((coz, red) => {
    const r = request({ host: '127.0.0.1', port, method: yontem, path: adres, headers: basliklar }, (res) => {
      const parcalar: Buffer[] = [];
      res.on('data', (p: Buffer) => parcalar.push(p));
      res.on('end', () => coz({ kod: res.statusCode ?? 0, veri: JSON.parse(Buffer.concat(parcalar).toString('utf8')) as Record<string, unknown> }));
    });
    r.on('error', red);
    if (govde !== undefined) r.write(JSON.stringify(govde));
    r.end();
  });
}

function kuralDosyasi(calisan: string): string {
  return yol('bina', 'kurallar', `${calisan}.md`);
}

const SATIR_BICIMI = /^- \d{4}-\d{2}-\d{2} · .+ ← ".*"$/;

test('kalıcı kural dosyaya yazılır ve kuralMetni içinde görünür', () => {
  kuralEkle('ogr-bir', 'kalici', 'Özet en fazla bir sayfa olsun', 'çok uzun olmuş, kısalt');
  const metin = readFileSync(kuralDosyasi('ogr-bir'), 'utf8');
  assert.ok(metin.startsWith('# ogr-bir için kurallar\n\n## Kalıcı kurallar\n'));
  assert.ok(metin.includes('\n## Tek seferlik\n'));
  const satir = metin.split('\n').find((s) => s.startsWith('- '));
  assert.ok(satir !== undefined && SATIR_BICIMI.test(satir));
  assert.ok(satir.endsWith('Özet en fazla bir sayfa olsun ← "çok uzun olmuş, kısalt"'));
  const bugun = new Date();
  const tarih = `${bugun.getFullYear()}-${String(bugun.getMonth() + 1).padStart(2, '0')}-${String(bugun.getDate()).padStart(2, '0')}`;
  assert.ok(satir.startsWith(`- ${tarih} · `));
  assert.equal(kuralMetni('ogr-bir'), 'Proje sahibinin kalıcı kuralları:\n- Özet en fazla bir sayfa olsun');
  assert.equal(kurallariOku('ogr-bir').kalici.length, 1);
});

test('16 kalıcı kuraldan en eskisi kuralMetni içine girmez', () => {
  for (let i = 1; i <= 16; i++) kuralEkle('ogr-iki', 'kalici', `Kural ${String(i).padStart(2, '0')}`, `not ${i}`);
  const satirlar = kuralMetni('ogr-iki').split('\n');
  assert.equal(satirlar[0], 'Proje sahibinin kalıcı kuralları:');
  assert.equal(satirlar.length, 16);
  assert.ok(!satirlar.includes('- Kural 01'));
  assert.ok(satirlar.includes('- Kural 02'));
  assert.equal(satirlar[15], '- Kural 16');
  assert.ok(!kuralMetni('ogr-iki').includes('←'));
  assert.equal(kurallariOku('ogr-iki').kalici.length, 16);
});

test('tek seferlik kural kuralMetni içine girmez', () => {
  kuralEkle('ogr-uc', 'tek-seferlik', 'Bu seferlik İngilizce yaz', 'bu sefer ingilizce');
  assert.equal(kuralMetni('ogr-uc'), '');
  assert.equal(kurallariOku('ogr-uc').tekSeferlik.length, 1);
  assert.equal(kurallariOku('ogr-uc').kalici.length, 0);
  assert.equal(kuralMetni('hic-kural-yok'), '');
});

test('elle silinen satır bir sonraki okumada yok', () => {
  kuralEkle('ogr-dort', 'kalici', 'Birinci', 'a');
  kuralEkle('ogr-dort', 'kalici', 'İkinci', 'b');
  const dosya = kuralDosyasi('ogr-dort');
  const kalan = readFileSync(dosya, 'utf8').split('\n').filter((s) => !s.includes('Birinci'));
  writeFileSync(dosya, kalan.join('\n'), 'utf8');
  const okunan = kurallariOku('ogr-dort').kalici;
  assert.equal(okunan.length, 1);
  assert.ok(okunan[0]?.includes('İkinci'));
  assert.equal(kuralMetni('ogr-dort'), 'Proje sahibinin kalıcı kuralları:\n- İkinci');
});

test('elle yazılmış satır, tanınmayan satır ve ek başlık okunur, yeniden yazımda korunur', () => {
  const dosya = kuralDosyasi('ogr-elle');
  writeFileSync(dosya, '# Benim notlarım\n\nSerbest bir paragraf.\n\n## Kalıcı kurallar\n- Elle yazılmış kural\nAra not\n- İkinci elle kural\n\n## Başka bölüm\n- Bu kural sayılmaz\n\n## Tek seferlik\n- Elle tek seferlik\n', 'utf8');
  const o = kurallariOku('ogr-elle');
  assert.deepEqual(o.kalici, ['Elle yazılmış kural', 'İkinci elle kural']);
  assert.deepEqual(o.tekSeferlik, ['Elle tek seferlik']);
  assert.equal(kuralMetni('ogr-elle'), 'Proje sahibinin kalıcı kuralları:\n- Elle yazılmış kural\n- İkinci elle kural');
  kuralEkle('ogr-elle', 'kalici', 'Yeni kural', 'not');
  kuralSil('ogr-elle', 'kalici', 0);
  const metin = readFileSync(dosya, 'utf8');
  assert.ok(metin.includes('Serbest bir paragraf.') && metin.includes('Ara not') && metin.includes('- Bu kural sayılmaz'));
  assert.ok(!metin.includes('Elle yazılmış kural'));
  const sonra = kurallariOku('ogr-elle');
  assert.equal(sonra.kalici.length, 2);
  assert.ok(sonra.kalici[1]?.includes('Yeni kural'));
});

test('yeni satırlı ve tırnaklı not tek geçerli satır yazar, yeniden okunur', () => {
  kuralEkle('ogr-satir', 'kalici', 'Satır bir\nSatır iki', 'not "tırnaklı"\r\nikinci satır');
  const satirlar = readFileSync(kuralDosyasi('ogr-satir'), 'utf8').split('\n').filter((s) => s.startsWith('- '));
  assert.equal(satirlar.length, 1);
  assert.ok(SATIR_BICIMI.test(satirlar[0] ?? ''));
  assert.ok((satirlar[0] ?? '').endsWith('Satır bir Satır iki ← "not \'tırnaklı\' ikinci satır"'));
  assert.equal(kurallariOku('ogr-satir').kalici.length, 1);
  assert.equal(kuralMetni('ogr-satir'), 'Proje sahibinin kalıcı kuralları:\n- Satır bir Satır iki');
});

test('kural ve not 300 karakterde kesilir', () => {
  kuralEkle('ogr-uzun', 'kalici', 'k'.repeat(500), 'n'.repeat(500));
  const satir = readFileSync(kuralDosyasi('ogr-uzun'), 'utf8').split('\n').find((s) => s.startsWith('- ')) ?? '';
  assert.ok(satir.includes(`· ${'k'.repeat(300)} ←`) && !satir.includes('k'.repeat(301)));
  assert.ok(satir.includes(`"${'n'.repeat(300)}"`) && !satir.includes('n'.repeat(301)));
});

test('kuralSil ve kaliciyaTasi sıra numarasıyla çalışır, geçersiz sırada hata verir', () => {
  kuralEkle('ogr-sil', 'kalici', 'K1', 'a');
  kuralEkle('ogr-sil', 'tek-seferlik', 'T1', 'b');
  kuralEkle('ogr-sil', 'tek-seferlik', 'T2', 'c');
  assert.throws(() => kuralSil('ogr-sil', 'kalici', 1), /bulunamadı/);
  assert.throws(() => kaliciyaTasi('ogr-sil', 2), /bulunamadı/);
  assert.throws(() => kuralSil('ogr-yok-dosya', 'kalici', 0), /bulunamadı/);
  kaliciyaTasi('ogr-sil', 0);
  let o = kurallariOku('ogr-sil');
  assert.equal(o.kalici.length, 2);
  assert.ok(o.kalici[1]?.includes('T1'));
  assert.equal(o.tekSeferlik.length, 1);
  assert.ok(o.tekSeferlik[0]?.includes('T2'));
  kuralSil('ogr-sil', 'tek-seferlik', 0);
  kuralSil('ogr-sil', 'kalici', 0);
  o = kurallariOku('ogr-sil');
  assert.equal(o.kalici.length, 1);
  assert.equal(o.tekSeferlik.length, 0);
});

test('çalışan adı dosya adına çevrilir, cihaz adları ve boş adlar reddedilir', () => {
  kuralEkle('a<b>c:d"e/f\\g|h?i*j', 'kalici', 'Kural', 'not');
  const dosyalar = readdirSync(yol('bina', 'kurallar'));
  assert.ok(dosyalar.includes('a-b-c-d-e-f-g-h-i-j.md'));
  assert.equal(kurallariOku('a<b>c:d"e/f\\g|h?i*j').kalici.length, 1);
  for (const kotu of ['con', 'CON', 'nul', 'Aux', 'prn', 'com1', 'lpt9', '', '...', '  ', '..']) {
    assert.throws(() => kuralEkle(kotu, 'kalici', 'Kural', 'not'), /çalışan adı/i, `kabul edildi: "${kotu}"`);
    assert.deepEqual(kurallariOku(kotu), { kalici: [], tekSeferlik: [] });
    assert.equal(kuralMetni(kotu), '');
  }
  assert.ok(readdirSync(yol('bina', 'kurallar')).every((d) => d.endsWith('.md') && !/^(con|nul|aux|prn)\./i.test(d)));
  kuralEkle('x..', 'kalici', 'Kural', 'not');
  assert.ok(readdirSync(yol('bina', 'kurallar')).includes('x.md'));
});

test('siniflaCevap bozuk JSON içinde tek-seferlik ve notun kendisini döner', () => {
  assert.deepEqual(siniflaCevap('bozuk cevap'), { tur: 'tek-seferlik', kural: 'bozuk cevap' });
  assert.deepEqual(siniflaCevap('{bozuk', 'asıl not'), { tur: 'tek-seferlik', kural: 'asıl not' });
  assert.deepEqual(siniflaCevap('{"tur":"baska","kural":"x"}', 'asıl not'), { tur: 'tek-seferlik', kural: 'asıl not' });
  assert.deepEqual(siniflaCevap('{"tur":"kalici","kural":"   "}', 'asıl not'), { tur: 'tek-seferlik', kural: 'asıl not' });
  assert.deepEqual(siniflaCevap('{"tur":"kalici","kural":5}', 'asıl not'), { tur: 'tek-seferlik', kural: 'asıl not' });
  assert.deepEqual(siniflaCevap('', 'asıl not'), { tur: 'tek-seferlik', kural: 'asıl not' });
});

test('siniflaCevap çit içindeki ve metne gömülü JSON bloğunu okur', () => {
  assert.deepEqual(siniflaCevap('{"tur":"kalici","kural":"Kısa yaz"}'), { tur: 'kalici', kural: 'Kısa yaz' });
  assert.deepEqual(siniflaCevap('```json\n{"tur":"tek-seferlik","kural":"Bu sefer"}\n```'), { tur: 'tek-seferlik', kural: 'Bu sefer' });
  assert.deepEqual(siniflaCevap('Tabii. {"tur":"kalici","kural":"Başlık {ekle} yaz"} Umarım olur.'), { tur: 'kalici', kural: 'Başlık {ekle} yaz' });
  assert.deepEqual(siniflaCevap('{"tur":"kalici","kural":"Satır\\nikinci"}'), { tur: 'kalici', kural: 'Satır ikinci' });
});

test('siniflaIstem araçsız Haiku argümanlarını tam olarak verir', () => {
  const { args, stdin } = siniflaIstem('çok uzun, kısalt', 'CV değerlendirmesi');
  assert.deepEqual(args, [
    '-p', '--output-format', 'stream-json', '--verbose', '--model', 'haiku', '--tools', '',
    '--disallowedTools', 'Bash,Write,Edit,NotebookEdit,WebFetch,WebSearch,Agent,Read,Glob,Grep,mcp__*',
    '--strict-mcp-config', '--max-budget-usd', '0.05', '--no-session-persistence',
    '--setting-sources', 'user', '--settings', '{"disableAllHooks":true,"disableClaudeAiConnectors":true,"permissions":{"blockReadsOutsideWorkingDirectories":true}}',
    '--disable-slash-commands', '--permission-mode', 'dontAsk', '--permission-prompts', 'none', '--max-turns', '1',
  ]);
  assert.equal(args[args.indexOf('--tools') + 1], '');
  for (const yasak of ['--allowedTools', '--agent', '--append-system-prompt', '--system-prompt', '--resume']) {
    assert.ok(!args.includes(yasak), yasak);
  }
  assert.ok(stdin.includes('"kalici"') && stdin.includes('"tek-seferlik"'));
  assert.ok(stdin.includes('çok uzun, kısalt') && stdin.includes('CV değerlendirmesi'));
});

test('siniflaCalistir sahte claude ile aynı argümanları, boş ajan klasörünü ve stdin içeriğini gönderir', async () => {
  delete process.env.SAHTE_METIN;
  const ham = await siniflaCalistir(() => ({ dosya: process.execPath, onArgs: [sahte] }), 'not metni', 'Görev başlığı');
  assert.ok(ham !== null);
  const s = JSON.parse(ham) as { args: string[]; cwd: string; stdin: string };
  const beklenen = siniflaIstem('not metni', 'Görev başlığı');
  assert.deepEqual(s.args, beklenen.args);
  assert.equal(s.args[s.args.indexOf('--tools') + 1], '');
  assert.ok(!s.args.includes('--allowedTools'));
  assert.equal(s.stdin, beklenen.stdin);
  assert.equal(s.cwd, join(ev.kok, 'ajan-calisma'));
  assert.ok(s.args.includes('--no-session-persistence'));
  assert.equal(await siniflaCalistir(() => null, 'not', 'baslik'), null);
});

test('düzeltme sonrası gelen görevin --append-system-prompt argümanı kuralı içerir', async () => {
  const g = servis.gorevVer({ odaId: 'cv', calisan: 'cv-ats-uzmani', metin: 'CV özetini yaz.', dosyalar: [] });
  const ilk = await bitenKadar(g.id);
  assert.equal(ilk.durum, 'bitti');
  process.env.SAHTE_METIN = '```json\n{"tur":"kalici","kural":"Özet en fazla bir sayfa olsun."}\n```';
  let devam: Gorev;
  try {
    devam = servis.duzelt(g.id, 'çok uzun olmuş, kısalt');
    assert.equal(devam.ustGorevId, g.id);
    assert.equal(devam.metin, 'çok uzun olmuş, kısalt');
    await servis.ogrenmeBekle();
    await bitenKadar(devam.id);
  } finally {
    delete process.env.SAHTE_METIN;
  }
  const o = kurallariOku('cv-ats-uzmani');
  assert.equal(o.kalici.length, 1);
  assert.ok(o.kalici[0]?.includes('Özet en fazla bir sayfa olsun.') && o.kalici[0]?.includes('çok uzun olmuş, kısalt'));
  const yeni = await bitenKadar(servis.gorevVer({ odaId: 'cv', calisan: 'cv-ats-uzmani', metin: 'Başka bir CV.', dosyalar: [] }).id);
  const a = (JSON.parse(yeni.sonuc) as { args: string[] }).args;
  const ek = a[a.indexOf('--append-system-prompt') + 1] ?? '';
  assert.ok(ek.includes('Proje sahibinin kalıcı kuralları:\n- Özet en fazla bir sayfa olsun.'));
  assert.ok(ek.startsWith(promptEki('kariyer', 'cv-ats-uzmani')));
});

test('Claude bulunamazsa düzeltme notu tek seferlik olarak kaydedilir', async () => {
  const g = servis.gorevVer({ odaId: 'cv', calisan: 'cv-ats-uzmani', metin: 'Bir şey yaz.', dosyalar: [] });
  await bitenKadar(g.id);
  komutVar = false;
  try {
    servis.duzelt(g.id, 'Bu seferlik tabloyu çıkar');
    await servis.ogrenmeBekle();
  } finally {
    komutVar = true;
  }
  const o = kurallariOku('cv-ats-uzmani');
  assert.ok(o.tekSeferlik.some((s) => s.includes('Bu seferlik tabloyu çıkar ← "Bu seferlik tabloyu çıkar"')));
});

test('POST /duzelt: geçersiz not 400, bilinmeyen görev 404, geçerli not 201', async () => {
  const g = servis.gorevVer({ odaId: 'cv', calisan: 'cv-ats-uzmani', metin: 'Bir şey yaz.', dosyalar: [] });
  await bitenKadar(g.id);
  assert.equal((await istek('POST', `/api/gorevler/${g.id}/duzelt`, {})).kod, 400);
  assert.equal((await istek('POST', `/api/gorevler/${g.id}/duzelt`, { not: '   ' })).kod, 400);
  assert.equal((await istek('POST', `/api/gorevler/${g.id}/duzelt`, { not: 'x'.repeat(20001) })).kod, 400);
  assert.equal((await istek('POST', '/api/gorevler/yok/duzelt', { not: 'a' })).kod, 404);
  process.env.SAHTE_METIN = '{"tur":"tek-seferlik","kural":"Rota denemesi"}';
  try {
    const r = await istek('POST', `/api/gorevler/${g.id}/duzelt`, { not: 'rota notu' });
    assert.equal(r.kod, 201);
    const yeni = r.veri.gorev as Gorev;
    assert.equal(yeni.ustGorevId, g.id);
    await servis.ogrenmeBekle();
    await bitenKadar(yeni.id);
  } finally {
    delete process.env.SAHTE_METIN;
  }
  assert.ok(kurallariOku('cv-ats-uzmani').tekSeferlik.some((s) => s.includes('Rota denemesi')));
});

test('kural rotaları: listele, kalıcı yap, sil, geçersiz sıra ve bilinmeyen çalışan', async () => {
  kuralEkle('rota-ajan', 'kalici', 'K0', 'a');
  kuralEkle('rota-ajan', 'tek-seferlik', 'T0', 'b');
  kuralEkle('rota-ajan', 'tek-seferlik', 'T1', 'c');
  const liste = await istek('GET', '/api/kurallar/rota-ajan');
  assert.equal(liste.kod, 200);
  assert.equal((liste.veri.kalici as string[]).length, 1);
  assert.equal((liste.veri.tekSeferlik as string[]).length, 2);

  const bos = await istek('GET', '/api/kurallar/bilinmeyen-ajan');
  assert.equal(bos.kod, 200);
  assert.deepEqual(bos.veri, { kalici: [], tekSeferlik: [] });
  assert.equal((await istek('GET', `/api/kurallar/${'a'.repeat(61)}`)).kod, 400);
  assert.equal((await istek('GET', '/api/kurallar/%E0%A4%A')).kod, 400);

  const tasi = await istek('POST', '/api/kurallar/rota-ajan/kalici/0', {});
  assert.equal(tasi.kod, 200);
  assert.equal((tasi.veri.kalici as string[]).length, 2);
  assert.equal((tasi.veri.tekSeferlik as string[]).length, 1);
  assert.equal((await istek('POST', '/api/kurallar/rota-ajan/kalici/5', {})).kod, 404);
  assert.equal((await istek('POST', '/api/kurallar/yok-ajan-dosyasi/kalici/0', {})).kod, 404);

  const sil = await istek('DELETE', '/api/kurallar/rota-ajan/kalici/0');
  assert.equal(sil.kod, 200);
  assert.equal((sil.veri.kalici as string[]).length, 1);
  assert.equal((await istek('DELETE', '/api/kurallar/rota-ajan/tek-seferlik/9')).kod, 404);
  const yok = await istek('DELETE', '/api/kurallar/yok-ajan-dosyasi/kalici/0');
  assert.equal(yok.kod, 404);
  assert.equal(typeof yok.veri.hata, 'string');
  assert.equal((await istek('DELETE', '/api/kurallar/con/kalici/0')).kod, 404);
  assert.equal((await istek('DELETE', '/api/kurallar/rota-ajan/baska/0')).kod, 404);
  assert.equal((await istek('DELETE', '/api/kurallar/rota-ajan/kalici/-1')).kod, 404);
  assert.equal((await istek('DELETE', '/api/kurallar/rota-ajan/kalici/abc')).kod, 404);
});
