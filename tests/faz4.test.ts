// Faz 4 testleri: çalışan/sıradaki görevi durdurma (iptal), Devam et birikimli maliyet farkı
// düzeltmesi ve tek tıkla bina/hafıza/kural yedekleme-geri yükleme API'si.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla, yol } from '../src/yollar.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import { binaYaz } from '../src/bina/depo.ts';
import { dbAc } from '../src/gorevler/db.ts';
import { servisKur } from '../src/gorevler/servis.ts';
import { gorevRotalari } from '../src/sunucu/rotalar/gorevler.ts';
import { yedekRotalari } from '../src/sunucu/rotalar/yedek.ts';
import type { Bina, Gorev } from '../src/tipler.ts';

const sahte = fileURLToPath(new URL('./yardimci/sahte-claude.mjs', import.meta.url));
const ev = geciciEv();
const kok = mkdtempSync(join(tmpdir(), 'gokdelen-faz4-'));
const odaKlasor = join(kok, 'oda');
const ajanKlasor = join(kok, 'ajanlar');
const oncekiAjan = process.env.GOKDELEN_AJAN_KLASORU;
const oncekiSenaryo = process.env.SAHTE_SENARYO;
const oncekiGecikme = process.env.SAHTE_GECIKME_MS;
const anahtar = anahtarUret();

let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;
let depo: ReturnType<typeof dbAc>;
let servis: ReturnType<typeof servisKur>;

const bina: Bina = {
  surum: 1,
  katlar: [
    {
      id: 'okul',
      ad: 'Okul',
      renk: '#2E86AB',
      odalar: [{ id: 'notlar', ad: 'İş Notları', klasorler: [odaKlasor], calisanlar: ['cv-ats-uzmani'] }],
    },
  ],
  ayarlar: { esZamanliGorev: 1, gorevButcesiUsd: 1, zamanAsimiDakika: 5, varsayilanModel: 'sonnet' },
};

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

async function bekle(kosul: () => boolean, ms = 12000): Promise<void> {
  const son = Date.now() + ms;
  while (!kosul()) {
    if (Date.now() > son) throw new Error('Beklenen durum zamanında oluşmadı.');
    await new Promise((c) => setTimeout(c, 20));
  }
}

before(async () => {
  klasorleriHazirla();
  mkdirSync(odaKlasor, { recursive: true });
  mkdirSync(ajanKlasor, { recursive: true });
  writeFileSync(join(ajanKlasor, 'cv-ats-uzmani.md'), '---\nname: cv-ats-uzmani\ndescription: Deneme.\ntools: Read\n---\n\nGövde.\n', 'utf8');
  process.env.GOKDELEN_AJAN_KLASORU = ajanKlasor;
  binaYaz(bina);
  depo = dbAc(join(ev.kok, 'veri', 'faz4.db'));
  servis = servisKur({
    depo,
    komutBul: () => ({ dosya: process.execPath, onArgs: [sahte] }),
    yayin: () => {},
  });
  sunucu = await sunucuKur({
    rotalar: [...gorevRotalari({ servis, depo }), ...yedekRotalari],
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
  if (oncekiGecikme === undefined) delete process.env.SAHTE_GECIKME_MS;
  else process.env.SAHTE_GECIKME_MS = oncekiGecikme;
  rmSync(kok, { recursive: true, force: true });
  ev.temizle();
});

test('POST /api/gorevler/:id/iptal çalışan ve sıradaki görevi kesildi durumuna geçirir', async () => {
  process.env.SAHTE_SENARYO = 'yavas';
  process.env.SAHTE_GECIKME_MS = '8000';
  const g1 = servis.gorevVer({ odaId: 'notlar', calisan: 'cv-ats-uzmani', metin: 'Uzun görev 1', dosyalar: [] });
  const g2 = servis.gorevVer({ odaId: 'notlar', calisan: 'cv-ats-uzmani', metin: 'Sıradaki görev 2', dosyalar: [] });
  await bekle(() => depo.al(g1.id)?.durum === 'calisiyor');

  // Önce sıradaki görevi iptal et.
  const r2 = await istek('POST', `/api/gorevler/${encodeURIComponent(g2.id)}/iptal`, {});
  assert.equal(r2.kod, 200);
  assert.equal((r2.veri.gorev as Gorev).durum, 'kesildi');

  // Sonra çalışan görevi iptal et.
  const r1 = await istek('POST', `/api/gorevler/${encodeURIComponent(g1.id)}/iptal`, {});
  assert.equal(r1.kod, 200);
  assert.equal((r1.veri.gorev as Gorev).durum, 'kesildi');

  await bekle(() => servis.kuyruk.calisan === 0);
  // Zaten bitmiş/kesilmiş göreve tekrar iptal 400 döner.
  assert.equal((await istek('POST', `/api/gorevler/${encodeURIComponent(g1.id)}/iptal`, {})).kod, 400);
});

test('Devam et görevinde birikimli oturum maliyeti önceki adımdan düşülerek net artış yazılır', async () => {
  process.env.SAHTE_SENARYO = 'basarili';
  delete process.env.SAHTE_GECIKME_MS;
  const g1 = servis.gorevVer({ odaId: 'notlar', calisan: 'cv-ats-uzmani', metin: 'İlk adım', dosyalar: [] });
  await bekle(() => depo.al(g1.id)?.durum === 'bitti');
  const ilk = depo.al(g1.id)!;
  assert.ok(ilk.maliyetUsd !== null && ilk.maliyetUsd > 0);

  // Sahte claude aynı sabit total_cost_usd döndüğünden, devam adımında net fark 0 olur (çift sayılmaz).
  const g2 = servis.devamEt(g1.id, 'İkinci adım');
  await bekle(() => depo.al(g2.id)?.durum === 'bitti');
  const iki = depo.al(g2.id)!;
  assert.equal(iki.maliyetUsd, 0);
});

test('GET ve POST /api/yedek bina, kat hafızası ve kuralları dışa/içe aktarır, zararlı adları reddeder', async () => {
  mkdirSync(yol('bina', 'katlar', 'okul'), { recursive: true });
  mkdirSync(yol('bina', 'kurallar'), { recursive: true });
  writeFileSync(yol('bina', 'katlar', 'okul', 'kat-hafizasi.md'), 'Sınav notları.', 'utf8');
  writeFileSync(yol('bina', 'kurallar', 'cv-ats-uzmani.md'), '- Kısa yaz.\n', 'utf8');

  const indir = await istek('GET', '/api/yedek');
  assert.equal(indir.kod, 200);
  assert.equal((indir.veri.hafizalar as Record<string, string>).okul, 'Sınav notları.');
  assert.equal((indir.veri.kurallar as Record<string, string>)['cv-ats-uzmani'], '- Kısa yaz.\n');

  // Değiştirip geri yükleyelim.
  writeFileSync(yol('bina', 'katlar', 'okul', 'kat-hafizasi.md'), 'Eski', 'utf8');
  const yukle = await istek('POST', '/api/yedek', indir.veri);
  assert.equal(yukle.kod, 200);
  assert.equal(readFileSync(yol('bina', 'katlar', 'okul', 'kat-hafizasi.md'), 'utf8'), 'Sınav notları.');
  assert.equal(existsSync(yol('bina', 'kurallar', 'cv-ats-uzmani.md')), true);

  // Zararlı kural dosya adı reddedilir.
  const kotu = await istek('POST', '/api/yedek', { ...indir.veri, kurallar: { '../disari': 'x' } });
  assert.equal(kotu.kod, 400);

  // Windows aygıt adları (CON, NUL, COM1...) ve nokta ya da boşlukla biten adlar reddedilir.
  for (const ad of ['CON', 'nul', 'COM1', 'lpt9.x', 'a.', 'a ']) {
    const r = await istek('POST', '/api/yedek', { ...indir.veri, kurallar: { [ad]: 'x' } });
    assert.equal(r.kod, 400, `"${ad}" reddedilmedi`);
  }
});
