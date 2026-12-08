// Yaşayan evren: ruh hali, kıdem, günlük, takvim, ajan notları ve şehir.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla } from '../src/yollar.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import { binaYaz } from '../src/bina/depo.ts';
import { dbAc } from '../src/gorevler/db.ts';
import { servisKur } from '../src/gorevler/servis.ts';
import { evrenRotalari } from '../src/sunucu/rotalar/evren.ts';
import { ajanDurumlari, katRuhu, kidemBul, ruhBul } from '../src/evren/durum.ts';
import { gunlukYaz } from '../src/evren/gunluk.ts';
import { notAdaylari, sonraGelenAjan } from '../src/evren/notlar.ts';
import { klasorGecerli, sonDegisiklik } from '../src/evren/sehir.ts';
import { katUyarilari } from '../src/evren/takvim.ts';
import type { TakvimOlayi } from '../src/evren/takvim.ts';
import type { Bina, Gorev } from '../src/tipler.ts';

const GUN = 24 * 60 * 60 * 1000;
const SIMDI = new Date(2026, 11, 7, 15, 0, 0).getTime();

function gorev(alan: Partial<Gorev>): Gorev {
  return {
    id: alan.id ?? Math.random().toString(36).slice(2), katId: 'okul', odaId: 'notlar', calisan: 'a', baslik: 'İş', metin: 'İş',
    durum: 'bitti', sessionId: null, cwd: 'C:\\x', model: 'sonnet', kullanim: { girdi: 0, cikti: 0, onbellekYazma: 0, onbellekOkuma: 0 },
    maliyetUsd: 0.01, araclar: [], sonuc: 'Sonuç', ciktiDosyasi: null, olusturma: SIMDI - 60000, baslama: null, bitis: SIMDI - 30000,
    ustGorevId: null, panelId: null, ...alan,
  };
}

// ---- Saf işlevler ----

test('ruhBul: hata çoğunlukta üzgün, bugün 4+ yorgun, 3+ başarı neşeli, gerisi sakin', () => {
  assert.equal(ruhBul(0, 1, 2), 'uzgun');
  assert.equal(ruhBul(4, 4, 0), 'yorgun');
  assert.equal(ruhBul(1, 3, 0), 'neseli');
  assert.equal(ruhBul(1, 3, 1), 'sakin');
  assert.equal(ruhBul(0, 0, 0), 'sakin');
});

test('kidemBul eşikleri 5, 20, 50', () => {
  assert.deepEqual([0, 4, 5, 19, 20, 49, 50].map(kidemBul), ['Stajyer', 'Stajyer', 'Uzman', 'Uzman', 'Kıdemli', 'Kıdemli', 'Usta']);
});

test('ajanDurumlari: 30 günden eski son görev izinde, enerji bugünkü işle düşer', () => {
  const liste = [
    ...Array.from({ length: 6 }, (_, i) => gorev({ calisan: 'eski', olusturma: SIMDI - 40 * GUN - i })),
    ...Array.from({ length: 5 }, (_, i) => gorev({ calisan: 'yogun', olusturma: SIMDI - 1000 - i })),
  ];
  const d = ajanDurumlari(liste, SIMDI);
  const eski = d.find((a) => a.ad === 'eski');
  const yogun = d.find((a) => a.ad === 'yogun');
  assert.equal(eski?.hal, 'izinde');
  assert.equal(eski?.kidem, 'Uzman');
  assert.equal(yogun?.ruh, 'yorgun');
  assert.equal(yogun?.enerji, 25);
  assert.equal(katRuhu(d), 'yorgun');
});

test('katUyarilari: teslim 3 gün içinde acil, katsız olay bütün katlara, uzak sınav yok', () => {
  const olaylar: TakvimOlayi[] = [
    { id: '1', tarih: '2026-12-09', baslik: 'Rapor', tur: 'teslim', katId: 'okul' },
    { id: '2', tarih: '2026-12-12', baslik: 'Final', tur: 'sinav', katId: null },
    { id: '3', tarih: '2026-12-30', baslik: 'Vize', tur: 'sinav', katId: 'is' },
    { id: '4', tarih: '2026-12-01', baslik: 'Geçmiş', tur: 'teslim', katId: 'is' },
  ];
  const u = katUyarilari(olaylar, ['okul', 'is'], SIMDI);
  assert.deepEqual(u.okul, { tur: 'acil', baslik: 'Rapor', gunKaldi: 2 });
  assert.deepEqual(u.is, { tur: 'sinav', baslik: 'Final', gunKaldi: 5 });
});

test('gunlukYaz: manşet, günün çalışanı, terfi ve takvim haberi; görev metni girmez', () => {
  const onceki = Array.from({ length: 4 }, (_, i) => gorev({ calisan: 'ali', olusturma: SIMDI - 3 * GUN - i }));
  const bugun = [gorev({ calisan: 'ali', baslik: 'Özet çıkar', metin: 'GİZLİ METİN' }), gorev({ calisan: 'veli', durum: 'hata', baslik: 'Tablo' })];
  const olay: TakvimOlayi = { id: '1', tarih: '2026-12-10', baslik: 'Proje teslimi', tur: 'teslim', katId: null };
  const g = gunlukYaz([...onceki, ...bugun], '2026-12-07', new Map([['okul', 'Okul']]), [olay]);
  assert.equal(g.manset, 'Okul günün en yoğun katı: 2 görev');
  assert.deepEqual(g.sayilar, { gorev: 2, bitti: 1, hata: 1, maliyetUsd: 0.02 });
  const metinler = g.haberler.map((h) => h.metin);
  assert.ok(metinler.includes('Günün çalışanı ali: 1 görevi bitirdi.'));
  assert.ok(metinler.includes('ali (Okul) bitirdi: Özet çıkar'));
  assert.ok(metinler.includes('ali terfi etti, artık Uzman.'));
  assert.ok(metinler.includes('veli (Okul) takıldı: Tablo'));
  assert.ok(metinler.includes('Proje teslimi (teslim, bütün bina) 3 gün sonra.'));
  assert.ok(!JSON.stringify(g).includes('GİZLİ METİN'));
  assert.equal(gunlukYaz([], '2026-12-07', new Map(), []).manset, 'Gökdelende sessiz bir gün');
});

test('notAdaylari: tek ajanlı oda, karar verilmiş, 48 saatten eski ve nottan açılan görev not doğurmaz', () => {
  assert.equal(sonraGelenAjan(['a', 'b', 'c'], 'c'), 'a');
  assert.equal(sonraGelenAjan(['a'], 'a'), null);
  const adlar = (odaId: string): string[] => (odaId === 'tek' ? ['a'] : ['a', 'b']);
  const liste = [
    gorev({ id: 'g1', calisan: 'a' }),
    gorev({ id: 'g2', odaId: 'tek' }),
    gorev({ id: 'g3', calisan: 'b', bitis: SIMDI - 3 * GUN }),
    gorev({ id: 'g4', calisan: 'b' }),
    gorev({ id: 'g5', calisan: 'b' }),
    gorev({ id: 'g6', calisan: 'a', panelId: 'p' }),
    gorev({ id: 'g7', calisan: 'a', durum: 'hata' }),
  ];
  const kararlar = [
    { gorevId: 'g4', karar: 'reddedildi' as const, yeniGorevId: null, zaman: SIMDI },
    { gorevId: 'x', karar: 'onaylandi' as const, yeniGorevId: 'g5', zaman: SIMDI },
  ];
  const n = notAdaylari(liste, adlar, kararlar, SIMDI);
  assert.deepEqual(n.map((x) => [x.gorevId, x.kimden, x.kime]), [['g1', 'a', 'b']]);
});

test('notAdaylari: aynı ajanın birden çok işinden yalnız en sonuncusu not olur', () => {
  const liste = [
    gorev({ id: 'eski', calisan: 'a', bitis: SIMDI - 5000 }),
    gorev({ id: 'yeni', calisan: 'a', bitis: SIMDI - 1000 }),
  ];
  const adlar = (): string[] => ['a', 'b'];
  assert.deepEqual(notAdaylari(liste, adlar, [], SIMDI).map((x) => x.gorevId), ['yeni']);
  const kararli = notAdaylari(liste, adlar, [{ gorevId: 'yeni', karar: 'reddedildi', yeniGorevId: null, zaman: SIMDI }], SIMDI);
  assert.deepEqual(kararli, []);
});

test('klasorGecerli sürücü kökünü ve göreli yolu reddeder', () => {
  assert.equal(klasorGecerli('C:\\'), false);
  assert.equal(klasorGecerli('C:'), false);
  assert.equal(klasorGecerli('klasor'), false);
  assert.equal(klasorGecerli('\\\\sunucu\\pay'), false);
  assert.equal(klasorGecerli('C:\\Users\\..\\..\\Windows'), false);
  assert.equal(klasorGecerli('C:\\Users\\.\\x'), false);
  assert.equal(klasorGecerli('C:\\Users\\x\\proje'), true);
});

// ---- HTTP ----

const sahte = fileURLToPath(new URL('./yardimci/sahte-claude.mjs', import.meta.url));
const ev = geciciEv();
const kok = mkdtempSync(join(tmpdir(), 'gokdelen-evren-'));
const odaKlasor = join(kok, 'oda');
const ajanKlasor = join(kok, 'ajanlar');
const projeKlasor = join(kok, 'proje');
const oncekiAjan = process.env.GOKDELEN_AJAN_KLASORU;
const anahtar = anahtarUret();
let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;
let depo: ReturnType<typeof dbAc>;
let servis: ReturnType<typeof servisKur>;

const bina: Bina = {
  surum: 1,
  katlar: [{ id: 'okul', ad: 'Okul', renk: '#2E86AB', odalar: [{ id: 'notlar', ad: 'İş Notları', klasorler: [odaKlasor], calisanlar: ['yazar', 'denetci'] }] }],
  ayarlar: { esZamanliGorev: 1, gorevButcesiUsd: 1, zamanAsimiDakika: 5, varsayilanModel: 'sonnet' },
};

function istek(yontem: string, adres: string, govde?: unknown, anahtarli = true): Promise<{ kod: number; veri: Record<string, unknown> }> {
  const h: Record<string, string> = { Origin: `http://127.0.0.1:${port}`, 'Content-Type': 'application/json' };
  if (anahtarli) h['X-Gokdelen-Anahtar'] = anahtar;
  return new Promise((coz, red) => {
    const r = request({ host: '127.0.0.1', port, method: yontem, path: adres, headers: h }, (res) => {
      const p: Buffer[] = [];
      res.on('data', (x: Buffer) => p.push(x));
      res.on('end', () => coz({ kod: res.statusCode ?? 0, veri: JSON.parse(Buffer.concat(p).toString('utf8')) as Record<string, unknown> }));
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
  for (const k of [odaKlasor, ajanKlasor, join(projeKlasor, 'src'), join(projeKlasor, 'node_modules')]) mkdirSync(k, { recursive: true });
  for (const ad of ['yazar', 'denetci']) {
    writeFileSync(join(ajanKlasor, `${ad}.md`), `---\nname: ${ad}\ndescription: Deneme.\ntools: Read\n---\n\nGövde.\n`, 'utf8');
  }
  process.env.GOKDELEN_AJAN_KLASORU = ajanKlasor;
  binaYaz(bina);
  depo = dbAc(join(ev.kok, 'veri', 'evren.db'));
  servis = servisKur({ depo, komutBul: () => ({ dosya: process.execPath, onArgs: [sahte] }), yayin: () => {} });
  sunucu = await sunucuKur({ rotalar: evrenRotalari({ servis, depo }), anahtar, publicKlasoru: join(ev.kok, 'yok'), baslangicPort: 0 });
  port = sunucu.port;
});

after(async () => {
  servis.hepsiniDurdur();
  await sunucu.kapat();
  await bekle(() => servis.kuyruk.calisan === 0);
  depo.kapat();
  if (oncekiAjan === undefined) delete process.env.GOKDELEN_AJAN_KLASORU;
  else process.env.GOKDELEN_AJAN_KLASORU = oncekiAjan;
  rmSync(kok, { recursive: true, force: true });
  ev.temizle();
});

test('evren uçları anahtarsız 401', async () => {
  assert.equal((await istek('GET', '/api/evren', undefined, false)).kod, 401);
  assert.equal((await istek('POST', '/api/evren/takvim', {}, false)).kod, 401);
});

test('takvim: geçersiz tarih ve kat reddedilir, olay eklenir ve silinir', async () => {
  assert.equal((await istek('POST', '/api/evren/takvim', { tarih: '2026-02-30', baslik: 'X', tur: 'sinav' })).kod, 400);
  assert.equal((await istek('POST', '/api/evren/takvim', { tarih: '2026-12-10', baslik: 'X', tur: 'parti' })).kod, 400);
  assert.equal((await istek('POST', '/api/evren/takvim', { tarih: '2026-12-10', baslik: 'X', tur: 'sinav', katId: 'yok-kat' })).kod, 404);
  const ek = await istek('POST', '/api/evren/takvim', { tarih: '2026-12-10', baslik: '<img src=x onerror=alert(1)>', tur: 'sinav', katId: 'okul' });
  assert.equal(ek.kod, 201);
  const id = (ek.veri.olay as TakvimOlayi).id;
  const liste = await istek('GET', '/api/evren/takvim');
  assert.equal((liste.veri.olaylar as TakvimOlayi[]).length, 1);
  assert.equal((await istek('DELETE', `/api/evren/takvim/${id}`)).kod, 200);
  assert.equal((await istek('DELETE', `/api/evren/takvim/${id}`)).kod, 404);
  assert.equal((await istek('DELETE', '/api/evren/takvim/..%2F..%2Fx')).kod, 404);
});

test('şehir: sürücü kökü 400, proje eklenir, yeni dosya binayı aktif yapar, node_modules sayılmaz', async () => {
  assert.equal((await istek('PUT', '/api/evren/sehir', { projeler: [{ ad: 'Kök', klasor: 'C:\\' }] })).kod, 400);
  assert.equal((await istek('PUT', '/api/evren/sehir', { projeler: Array.from({ length: 9 }, () => ({ ad: 'p', klasor: projeKlasor })) })).kod, 400);
  const eski = (Date.now() - 10 * GUN) / 1000;
  writeFileSync(join(projeKlasor, 'src', 'a.txt'), 'x');
  writeFileSync(join(projeKlasor, 'node_modules', 'b.txt'), 'x');
  for (const k of [join(projeKlasor, 'src', 'a.txt'), join(projeKlasor, 'src'), projeKlasor]) utimesSync(k, eski, eski);
  assert.ok(Math.abs((sonDegisiklik(projeKlasor) ?? 0) - eski * 1000) < 5000, 'node_modules içindeki yeni dosya sayılmamalı');
  const r = await istek('PUT', '/api/evren/sehir', { projeler: [{ ad: 'Tez', klasor: projeKlasor }, { ad: 'Yok', klasor: join(kok, 'olmayan') }] });
  assert.equal(r.kod, 200);
  const e = await istek('GET', '/api/evren');
  const sehir = e.veri.sehir as Array<{ ad: string; durum: string }>;
  assert.deepEqual(sehir.map((b) => [b.ad, b.durum]), [['Tez', 'sakin'], ['Yok', 'yok']]);
});

test('not: biten görev sıradaki ajana not olur, onay yeni görev açar, ret notu kaldırır', async () => {
  const g1 = servis.gorevVer({ odaId: 'notlar', calisan: 'yazar', metin: 'Rapor yaz', dosyalar: [] });
  await bekle(() => depo.al(g1.id)?.durum === 'bitti');
  let e = await istek('GET', '/api/evren');
  let notlar = e.veri.notlar as Array<{ gorevId: string; kimden: string; kime: string }>;
  assert.deepEqual(notlar.map((n) => [n.gorevId, n.kimden, n.kime]), [[g1.id, 'yazar', 'denetci']]);
  const ajanlar = e.veri.ajanlar as Array<{ ad: string; kidem: string }>;
  assert.equal(ajanlar.find((a) => a.ad === 'yazar')?.kidem, 'Stajyer');

  const onay = await istek('POST', `/api/evren/notlar/${g1.id}/onayla`, {});
  assert.equal(onay.kod, 201);
  const yeni = onay.veri.gorev as Gorev;
  assert.equal(yeni.calisan, 'denetci');
  assert.match(yeni.metin, /yazar sana bir not bıraktı/);
  await bekle(() => depo.al(yeni.id)?.durum === 'bitti');
  // Onaylanan not kaybolur, nottan açılan görev yeni not doğurmaz.
  e = await istek('GET', '/api/evren');
  assert.equal((e.veri.notlar as unknown[]).length, 0);
  assert.equal((await istek('POST', `/api/evren/notlar/${g1.id}/onayla`, {})).kod, 404);

  const g2 = servis.gorevVer({ odaId: 'notlar', calisan: 'denetci', metin: 'Kontrol et', dosyalar: [] });
  await bekle(() => depo.al(g2.id)?.durum === 'bitti');
  e = await istek('GET', '/api/evren');
  notlar = e.veri.notlar as Array<{ gorevId: string; kimden: string; kime: string }>;
  assert.deepEqual(notlar.map((n) => n.kime), ['yazar']);
  assert.equal((await istek('POST', `/api/evren/notlar/${g2.id}/reddet`, {})).kod, 200);
  e = await istek('GET', '/api/evren');
  assert.equal((e.veri.notlar as unknown[]).length, 0);
});

test('günlük: geçersiz tarih 400, bugünkü günlük görevleri sayar', async () => {
  assert.equal((await istek('GET', '/api/evren/gunluk?tarih=2026-13-01')).kod, 400);
  const r = await istek('GET', '/api/evren/gunluk');
  assert.equal(r.kod, 200);
  const g = r.veri.gunluk as { sayilar: { gorev: number } };
  assert.ok(g.sayilar.gorev >= 3);
});
