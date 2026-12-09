// Kontrol Merkezi: saf özet işlevi ve GET /api/izleme ucu.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { join } from 'node:path';
import { geciciEv } from './yardimci/gecici.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import { dbAc } from '../src/gorevler/db.ts';
import { izlemeOzeti } from '../src/izleme/ozet.ts';
import { izlemeRotalari } from '../src/sunucu/rotalar/izleme.ts';
import type { Gorev } from '../src/tipler.ts';

const SIMDI = new Date(2026, 11, 8, 12, 0, 0).getTime();
const DK = 60 * 1000;
let sayac = 0;

function gorev(alan: Partial<Gorev>): Gorev {
  sayac += 1;
  return {
    id: alan.id ?? `g${sayac}`, katId: 'kat', odaId: 'oda', calisan: 'a', baslik: 'İş', metin: 'GİZLİ GÖREV METNİ',
    durum: 'bitti', sessionId: null, cwd: 'C:\\x', model: 'sonnet', kullanim: { girdi: 100, cikti: 50, onbellekYazma: 0, onbellekOkuma: 10 },
    maliyetUsd: 0.02, araclar: [], sonuc: 'GİZLİ SONUÇ', ciktiDosyasi: null, olusturma: SIMDI - 10 * DK, baslama: SIMDI - 9 * DK,
    bitis: SIMDI - 8 * DK, ustGorevId: null, panelId: null, ...alan,
  };
}

// ---- Saf işlev ----

test('izlemeOzeti: durum sayıları ve eşzamanlılık sınırı', () => {
  const o = izlemeOzeti([
    gorev({ durum: 'calisiyor', bitis: null }),
    gorev({ durum: 'sirada', baslama: null, bitis: null }),
    gorev({ durum: 'sirada', baslama: null, bitis: null }),
    gorev({ durum: 'bitti' }),
    gorev({ durum: 'hata' }),
    gorev({ durum: 'kesildi' }),
  ], { simdi: SIMDI, esZamanliSinir: 2 });
  assert.deepEqual(o.sayilar, { calisiyor: 1, sirada: 2, bitti: 1, hata: 1, kesildi: 1, toplam: 6 });
  assert.equal(o.esZamanliSinir, 2);
  assert.equal(o.simdi, SIMDI);
});

test('izlemeOzeti: aktif liste önce çalışanlar, sonra sıradakiler; ikisi de eskiden yeniye; süre hesaplanır', () => {
  const o = izlemeOzeti([
    gorev({ id: 's2', durum: 'sirada', olusturma: SIMDI - 1 * DK, baslama: null, bitis: null }),
    gorev({ id: 'c2', durum: 'calisiyor', olusturma: SIMDI - 3 * DK, baslama: SIMDI - 2 * DK, bitis: null }),
    gorev({ id: 's1', durum: 'sirada', olusturma: SIMDI - 4 * DK, baslama: null, bitis: null }),
    gorev({ id: 'c1', durum: 'calisiyor', olusturma: SIMDI - 6 * DK, baslama: SIMDI - 5 * DK, bitis: null }),
    gorev({ id: 'b', durum: 'bitti' }),
  ], { simdi: SIMDI, esZamanliSinir: 2 });
  assert.deepEqual(o.aktif.map((a) => a.id), ['c1', 'c2', 's1', 's2']);
  assert.equal(o.aktif[0]?.sureMs, 5 * DK);
  assert.equal(o.aktif[2]?.sureMs, 4 * DK); // sıradaki görevde süre, sıraya girdiğinden beri bekleme süresidir
});

test('izlemeOzeti: ajan istatistikleri; ortalama süre yalnız biten görevlerden, en çok iş yapan önce', () => {
  const o = izlemeOzeti([
    gorev({ calisan: 'x', durum: 'bitti', baslama: SIMDI - 10 * DK, bitis: SIMDI - 8 * DK }),
    gorev({ calisan: 'x', durum: 'bitti', baslama: SIMDI - 7 * DK, bitis: SIMDI - 3 * DK }),
    gorev({ calisan: 'x', durum: 'hata', baslama: SIMDI - 2 * DK, bitis: SIMDI - 1 * DK }),
    gorev({ calisan: 'y', durum: 'calisiyor', bitis: null, maliyetUsd: null }),
  ], { simdi: SIMDI, esZamanliSinir: 2 });
  assert.deepEqual(o.ajanlar.map((a) => a.ad), ['x', 'y']);
  const x = o.ajanlar[0];
  assert.equal(x?.toplam, 3);
  assert.equal(x?.bitti, 2);
  assert.equal(x?.hata, 1);
  assert.equal(x?.ortSureMs, 3 * DK);
  assert.equal(x?.token, 3 * 160);
  assert.ok(Math.abs((x?.maliyetUsd ?? 0) - 0.06) < 1e-9);
  assert.equal(x?.sonIs, SIMDI - 1 * DK);
  const y = o.ajanlar[1];
  assert.equal(y?.ortSureMs, null);
  assert.equal(y?.maliyetUsd, 0);
  assert.equal(y?.calisiyor, 1);
});

test('izlemeOzeti: olay akışı zaman damgalarından çıkar, yeniden eskiye, en fazla 40', () => {
  const tek = izlemeOzeti([gorev({ id: 'k', durum: 'hata', olusturma: SIMDI - 3 * DK, baslama: SIMDI - 2 * DK, bitis: SIMDI - 1 * DK })], { simdi: SIMDI, esZamanliSinir: 1 });
  assert.deepEqual(tek.olaylar.map((e) => [e.tur, e.zaman]), [['hata', SIMDI - 1 * DK], ['basladi', SIMDI - 2 * DK], ['eklendi', SIMDI - 3 * DK]]);
  const cok = izlemeOzeti(Array.from({ length: 30 }, (_, i) => gorev({ olusturma: SIMDI - (i + 3) * DK })), { simdi: SIMDI, esZamanliSinir: 1 });
  assert.equal(cok.olaylar.length, 40);
  for (let i = 1; i < cok.olaylar.length; i++) assert.ok((cok.olaylar[i - 1]?.zaman ?? 0) >= (cok.olaylar[i]?.zaman ?? 0));
});

test('izlemeOzeti: görev metni, sonuç ve çalışma klasörü özete girmez', () => {
  const o = izlemeOzeti([gorev({ durum: 'calisiyor', bitis: null }), gorev({})], { simdi: SIMDI, esZamanliSinir: 2 });
  const metin = JSON.stringify(o);
  assert.ok(!metin.includes('GİZLİ'), metin);
  assert.ok(!metin.includes('C:\\\\x'), metin);
});

test('izlemeOzeti: boş listede sıfırlar döner', () => {
  const o = izlemeOzeti([], { simdi: SIMDI, esZamanliSinir: 3 });
  assert.equal(o.sayilar.toplam, 0);
  assert.deepEqual([o.aktif, o.ajanlar, o.olaylar], [[], [], []]);
});

// ---- Uç ----

const ev = geciciEv();
const anahtar = anahtarUret();
let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;
let depo: ReturnType<typeof dbAc>;

function istek(yol: string, anahtarli = true): Promise<{ kod: number; veri: Record<string, unknown> }> {
  const h: Record<string, string> = {};
  if (anahtarli) h['X-Gokdelen-Anahtar'] = anahtar;
  return new Promise((coz, red) => {
    const r = request({ host: '127.0.0.1', port, method: 'GET', path: yol, headers: h }, (res) => {
      const p: Buffer[] = [];
      res.on('data', (x: Buffer) => p.push(x));
      res.on('end', () => coz({ kod: res.statusCode ?? 0, veri: JSON.parse(Buffer.concat(p).toString('utf8')) as Record<string, unknown> }));
    });
    r.on('error', red);
    r.end();
  });
}

before(async () => {
  depo = dbAc(join(ev.kok, 'veri', 'izleme.db'));
  const simdi = Date.now();
  depo.ekle(gorev({ id: 'u1', durum: 'calisiyor', olusturma: simdi - 2 * DK, baslama: simdi - DK, bitis: null }));
  depo.ekle(gorev({ id: 'u2', durum: 'bitti', olusturma: simdi - 5 * DK, baslama: simdi - 4 * DK, bitis: simdi - 3 * DK }));
  sunucu = await sunucuKur({ rotalar: izlemeRotalari({ depo, esZamanliSinir: () => 4 }), anahtar, publicKlasoru: join(ev.kok, 'yok'), baslangicPort: 0 });
  port = sunucu.port;
});

after(async () => {
  await sunucu.kapat();
  depo.kapat();
  ev.temizle();
});

test('GET /api/izleme anahtarsız 401', async () => {
  assert.equal((await istek('/api/izleme', false)).kod, 401);
});

test('GET /api/izleme özeti ve bugünkü toplamı döner, metin ve sonuç dönmez', async () => {
  const r = await istek('/api/izleme');
  assert.equal(r.kod, 200);
  const iz = r.veri.izleme as ReturnType<typeof izlemeOzeti>;
  assert.equal(iz.esZamanliSinir, 4);
  assert.equal(iz.sayilar.calisiyor, 1);
  assert.equal(iz.sayilar.bitti, 1);
  assert.deepEqual(iz.aktif.map((a) => a.id), ['u1']);
  assert.deepEqual(Object.keys(r.veri.bugun as object).sort(), ['adet', 'maliyetUsd', 'token']);
  assert.ok(!JSON.stringify(r.veri).includes('GİZLİ'));
});

test('GET /api/izleme sınır okunamazsa 1 kabul eder', async () => {
  const ikinci = await sunucuKur({
    rotalar: izlemeRotalari({ depo, esZamanliSinir: () => { throw new Error('bina bozuk'); } }),
    anahtar, publicKlasoru: join(ev.kok, 'yok'), baslangicPort: 0,
  });
  try {
    const eski = port;
    port = ikinci.port;
    const r = await istek('/api/izleme');
    port = eski;
    assert.equal(r.kod, 200);
    assert.equal((r.veri.izleme as { esZamanliSinir: number }).esZamanliSinir, 1);
  } finally {
    await ikinci.kapat();
  }
});

test('olcumler: başarı oranı kesileni saymaz, p50, p95 yalnız 20 ve üstü biten görevde, başarılı görev başına maliyet, önbellek payı', () => {
  const liste: Gorev[] = [];
  for (let i = 1; i <= 19; i++) liste.push(gorev({ durum: 'bitti', baslama: 0, bitis: i * 1000, maliyetUsd: 0.01, kullanim: { girdi: 10, cikti: 1, onbellekYazma: 10, onbellekOkuma: 80 } }));
  liste.push(gorev({ durum: 'hata', maliyetUsd: 0.01, kullanim: { girdi: 0, cikti: 0, onbellekYazma: 0, onbellekOkuma: 0 } }));
  liste.push(gorev({ durum: 'kesildi', maliyetUsd: null, kullanim: { girdi: 0, cikti: 0, onbellekYazma: 0, onbellekOkuma: 0 } }));
  const o = izlemeOzeti(liste, { simdi: SIMDI, esZamanliSinir: 2 }).olcumler;
  assert.equal(o.basariOrani, 19 / 20);
  assert.equal(o.p50SureMs, 10000);
  assert.equal(o.p95SureMs, null);
  assert.ok(Math.abs((o.basariliGorevBasinaUsd ?? 0) - 0.2 / 19) < 1e-12);
  assert.equal(o.onbellekPayi, 0.8);
  liste.push(gorev({ durum: 'bitti', baslama: 0, bitis: 20000 }));
  assert.equal(izlemeOzeti(liste, { simdi: SIMDI, esZamanliSinir: 2 }).olcumler.p95SureMs, 19000);
  const bos = izlemeOzeti([], { simdi: SIMDI, esZamanliSinir: 1 }).olcumler;
  assert.deepEqual(bos, { basariOrani: null, p50SureMs: null, p95SureMs: null, basariliGorevBasinaUsd: null, onbellekPayi: null });
});

test('bekleyen: hata ve kesilen görevler listelenir, ardından devam ya da yeniden deneme açılanlar ve panel görevleri çıkar', () => {
  const o = izlemeOzeti([
    gorev({ id: 'h1', durum: 'hata', olusturma: SIMDI - 50 * DK, bitis: SIMDI - 49 * DK }),
    gorev({ id: 'k1', durum: 'kesildi', olusturma: SIMDI - 40 * DK, bitis: SIMDI - 39 * DK }),
    gorev({ id: 'h2', durum: 'hata', olusturma: SIMDI - 30 * DK }),
    gorev({ id: 'h2-yeniden', durum: 'bitti', ustGorevId: 'h2', olusturma: SIMDI - 20 * DK }),
    gorev({ id: 'p1', durum: 'hata', panelId: 'panel-1' }),
    gorev({ id: 'zincir-h', durum: 'hata', ustGorevId: 'kok', olusturma: SIMDI - 15 * DK }),
    gorev({ id: 'zincir-sonra', durum: 'bitti', ustGorevId: 'kok', olusturma: SIMDI - 5 * DK }),
  ], { simdi: SIMDI, esZamanliSinir: 2 });
  assert.deepEqual(o.bekleyen.map((b) => [b.id, b.durum]), [['k1', 'kesildi'], ['h1', 'hata']]);
  assert.ok(!JSON.stringify(o.bekleyen).includes('GİZLİ'));
});
