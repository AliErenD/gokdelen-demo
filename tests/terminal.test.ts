import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { SpawnOptions } from 'node:child_process';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla, yol } from '../src/yollar.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import { DogrulamaHatasi } from '../src/sunucu/dogrula.ts';
import { binaYaz } from '../src/bina/depo.ts';
import { dbAc } from '../src/gorevler/db.ts';
import { servisKur } from '../src/gorevler/servis.ts';
import { gorevRotalari } from '../src/sunucu/rotalar/gorevler.ts';
import { gezgindeGoster, terminalAc, terminalKomutu, wtBul } from '../src/terminal/ac.ts';
import type { Bina, Gorev } from '../src/tipler.ts';

const ev = geciciEv();
const kok = mkdtempSync(join(tmpdir(), 'gokdelen-terminal-'));
const genelAjanlar = join(kok, 'ajanlar');
const oda1 = join(kok, 'oda bir');
const disari = join(kok, 'disari');
const anahtar = anahtarUret();
const OTURUM = '7ea9d95c-1111-4222-8333-444455556666';
const CLAUDE = 'C:\\araclar\\claude.exe';
const WT = 'C:\\araclar\\wt.exe';
const oncekiAjan = process.env.GOKDELEN_AJAN_KLASORU;
const oncekiClaudeCode = process.env.CLAUDECODE;

interface Cagri { dosya: string; args: string[]; secenek: SpawnOptions; unref: number; hata: number }

// Gerçek süreç açmaz: yalnız çağrıları kaydeder.
function sahteBaslatici() {
  const cagrilar: Cagri[] = [];
  const baslat = (dosya: string, args: string[], secenek: SpawnOptions) => {
    const c: Cagri = { dosya, args, secenek, unref: 0, hata: 0 };
    cagrilar.push(c);
    return {
      unref: () => { c.unref += 1; },
      on: (olay: string) => { if (olay === 'error') c.hata += 1; },
    };
  };
  return { baslat, cagrilar };
}

let claudeVar = true;
let wtVar = true;
const sahte = sahteBaslatici();
let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;
let depo: ReturnType<typeof dbAc>;
let sayac = 0;

function bina(): Bina {
  return {
    surum: 1,
    katlar: [{ id: 'kariyer', ad: 'Kariyer', renk: '#2E86AB', odalar: [{ id: 'cv', ad: 'CV', klasorler: [oda1], calisanlar: ['cv-ats-uzmani'] }] }],
    ayarlar: { esZamanliGorev: 2, gorevButcesiUsd: 0.5, zamanAsimiDakika: 5, varsayilanModel: 'sonnet' },
  };
}

function gorev(ek: Partial<Gorev> = {}): Gorev {
  return {
    id: `terminal-${++sayac}`, katId: 'kariyer', odaId: 'cv', calisan: 'cv-ats-uzmani', baslik: 'Başlık', metin: 'metin',
    durum: 'bitti', sessionId: OTURUM, cwd: oda1, model: 'sonnet',
    kullanim: { girdi: 1, cikti: 2, onbellekYazma: 3, onbellekOkuma: 4 }, maliyetUsd: 0.5, araclar: [],
    sonuc: 'Sonuç', ciktiDosyasi: null, olusturma: Date.now(), baslama: Date.now(), bitis: Date.now(),
    ustGorevId: null, panelId: null, ...ek,
  };
}

function ciktiDosyasiYaz(ad: string): string {
  const klasor = yol('ciktilar', 'kariyer');
  mkdirSync(klasor, { recursive: true });
  const dosya = join(klasor, ad);
  writeFileSync(dosya, 'çıktı', 'utf8');
  return dosya;
}

before(async () => {
  klasorleriHazirla();
  mkdirSync(genelAjanlar, { recursive: true });
  mkdirSync(oda1, { recursive: true });
  mkdirSync(disari, { recursive: true });
  writeFileSync(join(genelAjanlar, 'cv-ats-uzmani.md'), '---\nname: cv-ats-uzmani\ndescription: Deneme ajanı.\ntools: Read\n---\n\nGövde.\n', 'utf8');
  process.env.GOKDELEN_AJAN_KLASORU = genelAjanlar;
  binaYaz(bina());
  depo = dbAc(join(ev.kok, 'veri', 'terminal.db'));
  const servis = servisKur({ depo, komutBul: () => null, yayin: () => {} });
  sunucu = await sunucuKur({
    rotalar: gorevRotalari({
      servis,
      depo,
      terminal: {
        baslat: sahte.baslat,
        wtBul: () => (wtVar ? WT : null),
        claudeBul: () => (claudeVar ? CLAUDE : null),
      },
    }),
    anahtar,
    publicKlasoru: join(ev.kok, 'yok'),
    baslangicPort: 0,
  });
  port = sunucu.port;
});

after(async () => {
  await sunucu.kapat();
  depo.kapat();
  if (oncekiAjan === undefined) delete process.env.GOKDELEN_AJAN_KLASORU;
  else process.env.GOKDELEN_AJAN_KLASORU = oncekiAjan;
  if (oncekiClaudeCode === undefined) delete process.env.CLAUDECODE;
  else process.env.CLAUDECODE = oncekiClaudeCode;
  rmSync(kok, { recursive: true, force: true });
  ev.temizle();
});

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

test('terminalKomutu boşluklu cwd\'yi tek argüman olarak verir', () => {
  const k = terminalKomutu({ cwd: 'C:\\Users\\Ali Veli\\Masaüstü\\CV 2027', claude: 'C:\\Program Files\\claude.exe', sessionId: OTURUM });
  assert.equal(k.dosya, 'wt.exe');
  assert.deepEqual(k.args, ['-d', 'C:\\Users\\Ali Veli\\Masaüstü\\CV 2027', 'C:\\Program Files\\claude.exe', '--resume', OTURUM]);
});

test('geçersiz sessionId reddedilir ve süreç başlamaz', () => {
  const s = sahteBaslatici();
  const kotu = ['', 'abc', 'ABCDEF12-3456', '7ea9d95c; calc', '7ea9d95c --dangerously-skip-permissions', '../../x1234567', `${'a'.repeat(65)}`, '7ea9d95c\n'];
  for (const sessionId of kotu) {
    assert.throws(() => terminalAc({ cwd: oda1, claude: CLAUDE, sessionId }, { baslat: s.baslat, wtBul: () => WT }), (e: unknown) => e instanceof DogrulamaHatasi && e.kod === 400, sessionId);
  }
  assert.equal(s.cagrilar.length, 0);
});

test('cwd ya da claude yolunda noktalı virgül varsa reddedilir (wt.exe komut ayırıcısı)', () => {
  const s = sahteBaslatici();
  const b = { baslat: s.baslat, wtBul: () => WT };
  assert.throws(() => terminalAc({ cwd: 'C:\\a;b', claude: CLAUDE, sessionId: OTURUM }, b), DogrulamaHatasi);
  assert.throws(() => terminalAc({ cwd: oda1, claude: 'C:\\a;b\\claude.exe', sessionId: OTURUM }, b), DogrulamaHatasi);
  assert.equal(s.cagrilar.length, 0);
});

test('terminalAc wt.exe yolunu bulamazsa reddeder', () => {
  const s = sahteBaslatici();
  assert.throws(() => terminalAc({ cwd: oda1, claude: CLAUDE, sessionId: OTURUM }, { baslat: s.baslat, wtBul: () => null }), DogrulamaHatasi);
  assert.equal(s.cagrilar.length, 0);
});

test('terminalAc wt.exe\'yi kabuksuz, ayrık ve CLAUDECODE olmadan başlatır, unref eder', () => {
  process.env.CLAUDECODE = '1';
  const s = sahteBaslatici();
  terminalAc({ cwd: oda1, claude: CLAUDE, sessionId: OTURUM }, { baslat: s.baslat, wtBul: () => WT });
  assert.equal(s.cagrilar.length, 1);
  const c = s.cagrilar[0]!;
  assert.equal(c.dosya, WT);
  assert.deepEqual(c.args, ['-d', oda1, CLAUDE, '--resume', OTURUM]);
  assert.equal(c.secenek.shell, false);
  assert.equal(c.secenek.detached, true);
  assert.equal(c.secenek.stdio, 'ignore');
  assert.ok(c.secenek.env !== undefined && !Object.keys(c.secenek.env).some((a) => a.toUpperCase() === 'CLAUDECODE'));
  assert.equal(c.unref, 1);
  assert.equal(c.hata, 1);
});

test('wtBul önce PATH\'e, sonra WindowsApps klasörüne bakar, yoksa null döner', () => {
  const onceki = { PATH: process.env.PATH, LOCALAPPDATA: process.env.LOCALAPPDATA };
  try {
    const yolKlasoru = join(kok, 'yol-wt');
    const yerel = join(kok, 'yerel');
    const uygulamalar = join(yerel, 'Microsoft', 'WindowsApps');
    mkdirSync(yolKlasoru, { recursive: true });
    mkdirSync(uygulamalar, { recursive: true });
    process.env.PATH = `${join(kok, 'bos-klasor')};${yolKlasoru}`;
    process.env.LOCALAPPDATA = yerel;
    assert.equal(wtBul(), null);
    writeFileSync(join(uygulamalar, 'wt.exe'), '', 'utf8');
    assert.equal(wtBul(), join(uygulamalar, 'wt.exe'));
    writeFileSync(join(yolKlasoru, 'wt.exe'), '', 'utf8');
    assert.equal(wtBul(), join(yolKlasoru, 'wt.exe'));
  } finally {
    process.env.PATH = onceki.PATH;
    if (onceki.LOCALAPPDATA === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = onceki.LOCALAPPDATA;
  }
});

test('gezgindeGoster ciktilar dışındaki dosyayı reddeder', () => {
  const s = sahteBaslatici();
  const odaDosyasi = join(oda1, 'not.md');
  writeFileSync(odaDosyasi, 'x', 'utf8');
  const cikti = ciktiDosyasiYaz('izinli.md');
  assert.throws(() => gezgindeGoster(odaDosyasi, { baslat: s.baslat }), DogrulamaHatasi);
  assert.throws(() => gezgindeGoster(join(yol('ciktilar'), '..', 'veri', 'terminal.db'), { baslat: s.baslat }), DogrulamaHatasi);
  assert.throws(() => gezgindeGoster(join(yol('ciktilar'), 'yok.md'), { baslat: s.baslat }), DogrulamaHatasi);
  assert.throws(() => gezgindeGoster('izinli.md', { baslat: s.baslat }), DogrulamaHatasi);
  assert.equal(s.cagrilar.length, 0);
  gezgindeGoster(cikti, { baslat: s.baslat });
  assert.equal(s.cagrilar.length, 1);
});

test('gezgindeGoster ciktilar içindeki dosya için explorer.exe /select, ile açar', () => {
  const s = sahteBaslatici();
  const cikti = ciktiDosyasiYaz('2026-12-07 Bir başlık, virgüllü - panel.md');
  gezgindeGoster(cikti, { baslat: s.baslat });
  const c = s.cagrilar[0]!;
  assert.ok(c.dosya.toLowerCase().endsWith('explorer.exe'));
  assert.equal(c.args.length, 1);
  // Ölçüldü: Node'un varsayılan tırnaklaması ("/select,yol") virgüllü ya da boşluklu yolda Gezgin'i
  // yanlış klasöre (Belgeler) açar. Çalışan biçim /select,"yol" ve windowsVerbatimArguments: true.
  assert.equal(c.args[0], `/select,"${cikti}"`);
  assert.equal(c.secenek.windowsVerbatimArguments, true);
  assert.equal(c.secenek.shell, false);
  assert.equal(c.secenek.detached, true);
  assert.equal(c.unref, 1);
});

test('sessionId\'siz görev için terminal rotası 400 döner', async () => {
  const g = gorev({ sessionId: null });
  depo.ekle(g);
  const once = sahte.cagrilar.length;
  const r = await istek('POST', `/api/gorevler/${g.id}/terminal`, {});
  assert.equal(r.kod, 400);
  assert.equal(typeof r.veri.hata, 'string');
  assert.equal(sahte.cagrilar.length, once);
});

test('henüz bitmemiş görev için terminal rotası 400 döner', async () => {
  const once = sahte.cagrilar.length;
  for (const durum of ['sirada', 'calisiyor'] as const) {
    const g = gorev({ durum });
    depo.ekle(g);
    assert.equal((await istek('POST', `/api/gorevler/${g.id}/terminal`, {})).kod, 400);
  }
  assert.equal(sahte.cagrilar.length, once);
});

test('terminal rotası tamam döner ve wt.exe doğru argümanlarla çağrılır', async () => {
  const g = gorev();
  depo.ekle(g);
  const once = sahte.cagrilar.length;
  const r = await istek('POST', `/api/gorevler/${g.id}/terminal`, {});
  assert.equal(r.kod, 200);
  assert.deepEqual(r.veri, { tamam: true });
  assert.equal(sahte.cagrilar.length, once + 1);
  const c = sahte.cagrilar[once]!;
  assert.equal(c.dosya, WT);
  assert.deepEqual(c.args, ['-d', oda1, CLAUDE, '--resume', OTURUM]);
});

test('terminal rotası: bilinmeyen görev 404, klasörü odadan çıkmış görev 400', async () => {
  const once = sahte.cagrilar.length;
  assert.equal((await istek('POST', '/api/gorevler/yok-boyle-bir-id/terminal', {})).kod, 404);
  const g = gorev({ cwd: disari });
  depo.ekle(g);
  const r = await istek('POST', `/api/gorevler/${g.id}/terminal`, {});
  assert.equal(r.kod, 400);
  assert.equal(sahte.cagrilar.length, once);
});

test('terminal rotası: claude ya da wt.exe bulunamazsa 400 döner', async () => {
  const g = gorev();
  depo.ekle(g);
  const once = sahte.cagrilar.length;
  claudeVar = false;
  try {
    assert.equal((await istek('POST', `/api/gorevler/${g.id}/terminal`, {})).kod, 400);
  } finally {
    claudeVar = true;
  }
  wtVar = false;
  try {
    assert.equal((await istek('POST', `/api/gorevler/${g.id}/terminal`, {})).kod, 400);
  } finally {
    wtVar = true;
  }
  assert.equal(sahte.cagrilar.length, once);
});

test('gezgin rotası: ciktiDosyasi yoksa 400, ciktilar içindeyse tamam', async () => {
  const bos = gorev({ ciktiDosyasi: null });
  depo.ekle(bos);
  const once = sahte.cagrilar.length;
  assert.equal((await istek('POST', `/api/gorevler/${bos.id}/gezgin`, {})).kod, 400);
  assert.equal(sahte.cagrilar.length, once);
  const dosya = ciktiDosyasiYaz('rota.md');
  const dolu = gorev({ ciktiDosyasi: dosya });
  depo.ekle(dolu);
  const r = await istek('POST', `/api/gorevler/${dolu.id}/gezgin`, {});
  assert.equal(r.kod, 200);
  assert.deepEqual(r.veri, { tamam: true });
  assert.equal(sahte.cagrilar.length, once + 1);
  assert.equal(sahte.cagrilar[once]!.args[0], `/select,"${dosya}"`);
});

test('gezgin rotası: kayıtlı çıktı yolu ciktilar dışına işaret ediyorsa 400', async () => {
  const dis = join(oda1, 'sizan.md');
  writeFileSync(dis, 'x', 'utf8');
  const g = gorev({ ciktiDosyasi: dis });
  depo.ekle(g);
  const once = sahte.cagrilar.length;
  assert.equal((await istek('POST', `/api/gorevler/${g.id}/gezgin`, {})).kod, 400);
  assert.equal(sahte.cagrilar.length, once);
});
