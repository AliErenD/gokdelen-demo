import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla } from '../src/yollar.ts';
import { binaYaz } from '../src/bina/depo.ts';
import { dbAc } from '../src/gorevler/db.ts';
import { servisKur } from '../src/gorevler/servis.ts';
import type { Servis } from '../src/gorevler/servis.ts';
import { Kuyruk } from '../src/gorevler/kuyruk.ts';
import { hataSinifi } from '../src/gorevler/dayaniklilik.ts';
import { olaylaraCevir, satiriCoz } from '../src/claude/akis.ts';
import type { SseOlayi } from '../src/sunucu/sse.ts';
import type { CalistirSonuc, Gorev } from '../src/tipler.ts';

const sahte = fileURLToPath(new URL('./yardimci/sahte-claude.mjs', import.meta.url));
const ev = geciciEv();
const kok = mkdtempSync(join(tmpdir(), 'gokdelen-dayan-'));
const oda = join(kok, 'oda');
const ajanlar = join(kok, 'ajanlar');
const onceki = { ajan: process.env.GOKDELEN_AJAN_KLASORU, senaryo: process.env.SAHTE_SENARYO };
const servisler: Servis[] = [];
const depolar: Array<ReturnType<typeof dbAc>> = [];
let sayac = 0;

before(() => {
  klasorleriHazirla();
  mkdirSync(oda, { recursive: true });
  mkdirSync(ajanlar, { recursive: true });
  writeFileSync(join(ajanlar, 'ajan.md'), '---\nname: ajan\ndescription: Deneme.\n---\n\nGövde.\n', 'utf8');
  process.env.GOKDELEN_AJAN_KLASORU = ajanlar;
  binaYaz({
    surum: 1,
    katlar: [{ id: 'kat', ad: 'K', renk: '#2E86AB', odalar: [{ id: 'oda', ad: 'O', klasorler: [oda], calisanlar: ['ajan'] }] }],
    ayarlar: { esZamanliGorev: 2, gorevButcesiUsd: 0.5, zamanAsimiDakika: 5, varsayilanModel: 'sonnet' },
  });
});

after(() => {
  for (const s of servisler) s.hepsiniDurdur();
  for (const d of depolar) d.kapat();
  for (const [ad, deger] of [['GOKDELEN_AJAN_KLASORU', onceki.ajan], ['SAHTE_SENARYO', onceki.senaryo]] as const) {
    if (deger === undefined) delete process.env[ad];
    else process.env[ad] = deger;
  }
  for (const ad of ['SAHTE_SAYAC', 'SAHTE_HATA_SAYISI', 'SAHTE_KOTA_SANIYE']) delete process.env[ad];
  rmSync(kok, { recursive: true, force: true });
  ev.temizle();
});

function kur(senaryo: string, hataSayisi = 1) {
  sayac += 1;
  process.env.SAHTE_SENARYO = senaryo;
  process.env.SAHTE_SAYAC = join(kok, `sayac-${sayac}`);
  process.env.SAHTE_HATA_SAYISI = String(hataSayisi);
  const depo = dbAc(join(ev.kok, 'veri', `d-${sayac}.db`));
  const olaylar: SseOlayi[] = [];
  const servis = servisKur({ depo, komutBul: () => ({ dosya: process.execPath, onArgs: [sahte] }), yayin: (o) => olaylar.push(o), oturumVarMi: () => true, geciciBeklemeler: [50, 50] });
  servisler.push(servis);
  depolar.push(depo);
  return { depo, servis, olaylar };
}

async function bitenKadar(depo: ReturnType<typeof dbAc>, id: string, sinirMs = 15000): Promise<Gorev> {
  const son = Date.now() + sinirMs;
  for (;;) {
    const g = depo.al(id);
    if (g !== null && (g.durum === 'bitti' || g.durum === 'hata')) return g;
    if (Date.now() > son) throw new Error(`görev bitmedi: ${g?.durum}`);
    await new Promise((c) => setTimeout(c, 20));
  }
}

function sonuc(ek: Partial<CalistirSonuc>): CalistirSonuc {
  return { durum: 'hata', sessionId: null, metin: '', kullanim: { girdi: 0, cikti: 0, onbellekYazma: 0, onbellekOkuma: 0 }, maliyetUsd: null, araclar: [], ...ek };
}

test('hataSinifi kota, geçici, kalıcı ve iptali ayırır', () => {
  assert.equal(hataSinifi(sonuc({ kota: { durum: 'rejected', sifirlanma: 1 } })), 'kota');
  assert.equal(hataSinifi(sonuc({ metin: 'Claude AI usage limit reached|1700000000' })), 'kota');
  assert.equal(hataSinifi(sonuc({ hataMesaji: 'API Error: 529 Overloaded' })), 'gecici');
  assert.equal(hataSinifi(sonuc({ hataMesaji: 'fetch failed' })), 'gecici');
  assert.equal(hataSinifi(sonuc({ hataMesaji: 'Görev bütçesi aşıldı.' })), 'kalici');
  assert.equal(hataSinifi(sonuc({ durum: 'zamanAsimi', hataMesaji: 'Görev zaman aşımına uğradı.' })), 'kalici');
  assert.equal(hataSinifi(sonuc({ guvenlik: true, hataMesaji: 'network' })), 'kalici');
  assert.equal(hataSinifi(sonuc({ hataMesaji: 'Görev iptal edildi.' })), 'iptal');
  assert.equal(hataSinifi(sonuc({ hataMesaji: 'sahte hata: bir sey ters gitti' })), 'kalici');
});

test('rate_limit_event satırı kota bilgisine çevrilir, sıfırlanma milisaniyedir, olay üretmez', () => {
  const satir = JSON.stringify({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed_warning', resetsAt: 1700000000, utilization: 0.91 } });
  assert.deepEqual(satiriCoz(satir)?.kota, { durum: 'allowed_warning', sifirlanma: 1700000000000 });
  assert.deepEqual(olaylaraCevir(satir), []);
  assert.deepEqual(satiriCoz(JSON.stringify({ type: 'rate_limit_event', rate_limit_info: { status: 'allowed' } }))?.kota, { durum: 'allowed', sifirlanma: null });
});

test('Kuyruk duraklatılınca yeni iş başlatmaz, süre dolunca başlatır; basaEkle sıranın başına koyar', async () => {
  const k = new Kuyruk(() => 1);
  const sira: string[] = [];
  k.duraklat(Date.now() + 200);
  assert.ok(k.duraklamaBitis !== null);
  k.ekle(async () => { sira.push('a'); });
  k.basaEkle(async () => { sira.push('b'); });
  await new Promise((c) => setTimeout(c, 100));
  assert.deepEqual(sira, []);
  await new Promise((c) => setTimeout(c, 250));
  assert.deepEqual(sira, ['b', 'a']);
  assert.equal(k.duraklamaBitis, null);
});

test('kota reddinde görev sıraya döner, kuyruk sıfırlanma saatine kadar durur, sonra görev biter', async () => {
  process.env.SAHTE_KOTA_SANIYE = '1';
  const t = kur('kota');
  const g = t.servis.gorevVer({ odaId: 'oda', calisan: 'ajan', metin: 'Özetle.', dosyalar: [] });
  const son = await bitenKadar(t.depo, g.id);
  assert.equal(son.durum, 'bitti');
  const kota = t.olaylar.filter((o) => o.tur === 'kota');
  assert.ok(kota.some((o) => o.tur === 'kota' && o.durum === 'rejected' && o.duraklamaBitis !== null));
  const durumlar = t.olaylar.filter((o) => o.tur === 'gorev').map((o) => (o.tur === 'gorev' ? o.gorev.durum : ''));
  assert.deepEqual(durumlar.filter((d, i) => d !== durumlar[i - 1]), ['sirada', 'calisiyor', 'sirada', 'calisiyor', 'bitti']);
  // Başarılı ikinci çalıştırma allowed olayı yazar, durum düzelir.
  assert.equal(t.servis.kotaDurumu().durum, 'allowed');
});

test('geçici hata en çok 2 kez yeniden denenir: 1 hatada biter, 3 hatada hata olur', async () => {
  const a = kur('gecici', 1);
  const g1 = await bitenKadar(a.depo, a.servis.gorevVer({ odaId: 'oda', calisan: 'ajan', metin: 'Bir.', dosyalar: [] }).id);
  assert.equal(g1.durum, 'bitti');
  const b = kur('gecici', 3);
  const g2 = await bitenKadar(b.depo, b.servis.gorevVer({ odaId: 'oda', calisan: 'ajan', metin: 'İki.', dosyalar: [] }).id);
  assert.equal(g2.durum, 'hata');
  assert.match(g2.sonuc, /529/);
  const calisma = b.olaylar.filter((o) => o.tur === 'gorev' && o.gorev.durum === 'calisiyor').length;
  assert.equal(calisma, 3);
});

test('yenidenDene yalnız hata görevini aynı metinle yeniden çalıştırır', async () => {
  const t = kur('gecici', 3);
  const hatali = await bitenKadar(t.depo, t.servis.gorevVer({ odaId: 'oda', calisan: 'ajan', metin: 'Tekrar.', dosyalar: [] }).id);
  assert.equal(hatali.durum, 'hata');
  // Sayaç 3'e geldi: sonraki çalıştırma başarılı olur.
  const yeni = t.servis.yenidenDene(hatali.id);
  assert.equal(yeni.ustGorevId, hatali.id);
  assert.equal(yeni.metin, 'Tekrar.');
  assert.equal((await bitenKadar(t.depo, yeni.id)).durum, 'bitti');
  assert.throws(() => t.servis.yenidenDene(yeni.id), /Yalnız hata/);
  assert.throws(() => t.servis.yenidenDene('yok'), /bulunamadı/);
});
