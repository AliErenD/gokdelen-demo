import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { claudeBul } from '../src/claude/bul.ts';
import { argumanlarKur } from '../src/claude/argumanlar.ts';
import { ajanOrtami } from '../src/claude/ajanOrtami.ts';
import { SatirAyirici, assistantKullanim, gorunmezTemizle, olayaCevir, olaylaraCevir } from '../src/claude/akis.ts';
import { calistir, initKontrol, surumEski } from '../src/claude/calistir.ts';
import type { AkisOlayi, Ayarlar, CalistirSonuc } from '../src/tipler.ts';

const sahte = fileURLToPath(new URL('./yardimci/sahte-claude.mjs', import.meta.url));
const kok = mkdtempSync(join(tmpdir(), 'gokdelen-claude-'));
after(() => rmSync(kok, { recursive: true, force: true }));

const ayarlar: Ayarlar = { esZamanliGorev: 2, gorevButcesiUsd: 1, zamanAsimiDakika: 15, varsayilanModel: '' };
let sayac = 0;

function yeniKlasor(ad: string): string {
  const yol = join(kok, `${ad}-${++sayac}`);
  mkdirSync(yol, { recursive: true });
  return yol;
}

function eklentiKur(ev: string, surum: string, exeVar = true): string {
  const klasor = join(ev, '.vscode', 'extensions', `anthropic.claude-code-${surum}-win32-x64`, 'resources', 'native-binary');
  mkdirSync(klasor, { recursive: true });
  const exe = join(klasor, 'claude.exe');
  if (exeVar) writeFileSync(exe, '');
  return exe;
}

// PATH'i geçici olarak verilen değere çevirir, bulunan claude.exe testlerini gerçek makineden bağımsız tutar.
function pathIle<T>(deger: string, f: () => T): T {
  const onceki = process.env.PATH;
  process.env.PATH = deger;
  try {
    return f();
  } finally {
    process.env.PATH = onceki;
  }
}

test('claudeBul en yüksek eklenti sürümünü seçer', () => {
  const ev = yeniKlasor('ev');
  eklentiKur(ev, '2.1.99');
  const yuksek = eklentiKur(ev, '2.1.337');
  eklentiKur(ev, '2.1.400', false); // exe'si olmayan klasör atlanır
  assert.equal(pathIle('', () => claudeBul(ayarlar, ev)), yuksek);
});

test('claudeBul her çağrıda yeniden arar', () => {
  const ev = yeniKlasor('ev');
  const eski = eklentiKur(ev, '2.1.99');
  assert.equal(pathIle('', () => claudeBul(ayarlar, ev)), eski);
  const yeni = eklentiKur(ev, '2.1.337');
  assert.equal(pathIle('', () => claudeBul(ayarlar, ev)), yeni);
  rmSync(join(ev, '.vscode'), { recursive: true, force: true });
  assert.equal(pathIle('', () => claudeBul(ayarlar, ev)), null);
});

test('claudeBul önce ayarlardaki yolu, dosya yoksa eklentiyi, sonra PATH\'i dener', () => {
  const ev = yeniKlasor('ev');
  const ozel = join(ev, 'ozel-claude.exe');
  writeFileSync(ozel, '');
  const eklenti = eklentiKur(ev, '2.1.5');
  assert.equal(claudeBul({ ...ayarlar, claudeYolu: ozel }, ev), ozel);
  assert.equal(pathIle('', () => claudeBul({ ...ayarlar, claudeYolu: join(ev, 'yok.exe') }, ev)), eklenti);

  const bos = yeniKlasor('bos');
  const pathKlasoru = yeniKlasor('path');
  const pathExe = join(pathKlasoru, 'claude.exe');
  writeFileSync(pathExe, '');
  assert.equal(pathIle(`${bos};${pathKlasoru}`, () => claudeBul(ayarlar, bos)), pathExe);
  assert.equal(pathIle(bos, () => claudeBul(ayarlar, bos)), null);
});

test('argumanlarKur tam bayrak listesini sırasıyla verir: salt okur araçlar, mcp yasağı, kullanıcı ayarları, hook kapalı, dontAsk, tur sınırı', () => {
  const a = argumanlarKur({ calisan: 'Electrical Engineer', ek: 'Türkçe yaz. "tırnak" $x', model: 'sonnet', klasorler: ['C:\\a b', 'D:\\c'], butceUsd: 1.5, maxTurns: 60 });
  assert.deepEqual(a, [
    '-p',
    '--output-format', 'stream-json',
    '--verbose',
    '--agent', 'Electrical Engineer',
    '--append-system-prompt', 'Türkçe yaz. "tırnak" $x',
    '--model', 'sonnet',
    '--tools', 'Read,Glob,Grep',
    '--allowedTools', 'Read,Glob,Grep',
    '--disallowedTools', 'Bash,Write,Edit,NotebookEdit,WebFetch,WebSearch,Agent,mcp__*',
    '--add-dir', 'C:\\a b',
    '--add-dir', 'D:\\c',
    '--max-budget-usd', '1.5',
    '--strict-mcp-config',
    '--setting-sources', 'user',
    '--settings', '{"disableAllHooks":true,"disableClaudeAiConnectors":true,"permissions":{"blockReadsOutsideWorkingDirectories":true}}',
    '--disable-slash-commands',
    '--permission-mode', 'dontAsk',
    '--permission-prompts', 'none',
    '--max-turns', '60',
  ]);
  for (const yasak of ['--system-prompt', '--no-session-persistence', '--dangerously-skip-permissions', '--resume', '--agents', 'bypassPermissions']) {
    assert.ok(!a.includes(yasak), yasak);
  }
});

test('argumanlarKur model boşsa --model eklemez, klasör yoksa --add-dir eklemez', () => {
  const a = argumanlarKur({ calisan: 'x', ek: 'y', model: '', klasorler: [], butceUsd: 1, maxTurns: 5 });
  assert.ok(!a.includes('--model'));
  assert.ok(!a.includes('--add-dir'));
});

test('argumanlarKur proje ajanı dosyasını --agents ile, resume değerini en sonda verir', () => {
  const a = argumanlarKur({ calisan: 'x', ek: 'y', model: '', klasorler: [], butceUsd: 1, maxTurns: 5, ajanDosyasi: 'C:\\t\\x.json', resume: 'abc-123' });
  assert.deepEqual(a.slice(-4), ['--agents', 'C:\\t\\x.json', '--resume', 'abc-123']);
  assert.equal(a[a.indexOf('--agent') + 1], 'x');
  assert.ok(a.includes('--strict-mcp-config'));
});

test('surumEski ve initKontrol: eski sürüm, mcp aracı ve fazladan araç reddedilir', () => {
  assert.equal(surumEski('2.1.339'), false);
  assert.equal(surumEski('2.1.400'), false);
  assert.equal(surumEski('2.2.0'), false);
  assert.equal(surumEski('3.0.0'), false);
  assert.equal(surumEski('2.1.338'), true);
  assert.equal(surumEski('1.9.999'), true);
  assert.equal(surumEski('bozuk'), true);
  const izinli = ['Read', 'Glob', 'Grep'];
  assert.equal(initKontrol({ surum: '2.1.339', araclar: ['Read', 'Glob', 'Grep'], mcpSunuculari: 0 }, izinli), null);
  assert.equal(initKontrol({ surum: null, araclar: [], mcpSunuculari: 0 }, izinli), null);
  assert.match(initKontrol({ surum: '2.1.300', araclar: [], mcpSunuculari: 0 }, izinli) ?? '', /sürümü eski/);
  assert.match(initKontrol({ surum: '2.1.339', araclar: ['Read', 'mcp__x__y'], mcpSunuculari: 0 }, izinli) ?? '', /MCP/);
  assert.match(initKontrol({ surum: '2.1.339', araclar: ['Read'], mcpSunuculari: 1 }, izinli) ?? '', /MCP/);
  assert.match(initKontrol({ surum: '2.1.339', araclar: ['Read', 'Bash'], mcpSunuculari: 0 }, izinli) ?? '', /Bash/);
});

test('ajanOrtami izin listesi dışındaki değişkenleri atar, CLAUDE.md ve hafızayı kapatır', () => {
  const env = ajanOrtami({ Path: 'C:\\x', USERPROFILE: 'C:\\u', GITHUB_TOKEN: 'gizli', AWS_SECRET_ACCESS_KEY: 'gizli', CLAUDECODE: '1', CLAUDE_CONFIG_DIR: 'C:\\c', ANTHROPIC_API_KEY: 'k', SAHTE_SENARYO: 'x' });
  assert.equal(env.Path, 'C:\\x');
  assert.equal(env.USERPROFILE, 'C:\\u');
  assert.equal(env.CLAUDE_CONFIG_DIR, 'C:\\c');
  assert.equal(env.ANTHROPIC_API_KEY, 'k');
  assert.equal(env.SAHTE_SENARYO, 'x');
  for (const yok of ['GITHUB_TOKEN', 'AWS_SECRET_ACCESS_KEY', 'CLAUDECODE']) assert.equal(env[yok], undefined, yok);
  assert.equal(env.CLAUDE_CODE_DISABLE_CLAUDE_MDS, '1');
  assert.equal(env.CLAUDE_CODE_DISABLE_AUTO_MEMORY, '1');
  assert.equal(env.ENABLE_CLAUDEAI_MCP_SERVERS, 'false');
});

test('calistir init satırında mcp aracı görünce süreci durdurur ve güvenlik hatası döner', async () => {
  const c = await sahteCalistir('yavas', { env: { SAHTE_ARAC: 'mcp__gmail__send' }, zamanAsimiMs: 20000 });
  assert.equal(c.sonuc.durum, 'hata');
  assert.equal(c.sonuc.guvenlik, true);
  assert.match(c.sonuc.hataMesaji ?? '', /MCP/);
  assert.throws(() => process.kill(c.pid, 0));
});

test('calistir eski claude sürümünde açılışta durur', async () => {
  const c = await sahteCalistir('basarili', { env: { SAHTE_SURUM: '2.0.1' } });
  assert.equal(c.sonuc.durum, 'hata');
  assert.equal(c.sonuc.guvenlik, true);
  assert.match(c.sonuc.hataMesaji ?? '', /2\.0\.1/);
  assert.equal(c.olaylar.filter((e) => e.tur === 'sonuc').length, 0);
});

test('gorunmezTemizle sıfır genişlikli, yön denetimi ve etiket karakterlerini atar, Türkçe harflere dokunmaz', () => {
  const gizli = 'Tamam\u200B\u200E\u202Eşğüİı\u2066\uFEFF\u{E0041}\u{E0042}\u2060.';
  assert.equal(gorunmezTemizle(gizli), 'Tamamşğüİı.');
  const satir = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'a\u200Bb\u{E0049}c', usage: {} });
  const o = olaylaraCevir(satir)[0];
  assert.ok(o !== undefined && o.tur === 'sonuc');
  assert.equal(o.metin, 'abc');
  const metinSatiri = JSON.stringify({ type: 'assistant', message: { id: 'm', content: [{ type: 'text', text: 'x\u202Ey' }] } });
  assert.deepEqual(olaylaraCevir(metinSatiri), [{ tur: 'metin', metin: 'xy' }]);
});

test('SatirAyirici bölünmüş satırı birleştirir', () => {
  const s = new SatirAyirici();
  assert.deepEqual(s.ekle('{"a":'), []);
  assert.deepEqual(s.ekle('1}\n{"b":2}\n{"c"'), ['{"a":1}', '{"b":2}']);
  assert.deepEqual(s.ekle(':3}\r\n'), ['{"c":3}']);
  assert.deepEqual(s.bitir(), []);
  s.ekle('son satir');
  assert.deepEqual(s.bitir(), ['son satir']);
  assert.deepEqual(s.bitir(), []);
});

test('olayaCevir JSON olmayan satıra null döner', () => {
  assert.equal(olayaCevir('merhaba'), null);
  assert.equal(olayaCevir(''), null);
  assert.equal(olayaCevir('{bozuk'), null);
  assert.equal(olayaCevir('42'), null);
  assert.equal(olayaCevir('null'), null);
});

test('olaylaraCevir bilinmeyen system alt türlerini, rate_limit_event ve user satırlarını yok sayar', () => {
  const sistem = (subtype: string) => JSON.stringify({ type: 'system', subtype, session_id: 's1' });
  assert.deepEqual(olaylaraCevir(sistem('hook_started')), []);
  assert.deepEqual(olaylaraCevir(sistem('hook_response')), []);
  assert.deepEqual(olaylaraCevir(sistem('thinking_tokens')), []);
  assert.deepEqual(olaylaraCevir(JSON.stringify({ type: 'rate_limit_event' })), []);
  assert.deepEqual(olaylaraCevir(JSON.stringify({ type: 'user', message: { content: [] } })), []);
  assert.deepEqual(olaylaraCevir(sistem('init')), [{ tur: 'baslangic', sessionId: 's1' }]);
});

test('olaylaraCevir tek satırdaki çok bloklu içeriği sırayla çevirir, thinking bloğu olay üretmez', () => {
  const satir = JSON.stringify({
    type: 'assistant',
    message: {
      id: 'm1',
      content: [
        { type: 'thinking', thinking: '' },
        { type: 'text', text: 'önce' },
        { type: 'tool_use', name: 'Read', input: { file_path: 'C:\\a\\b\\rapor.pdf' } },
        { type: 'tool_use', name: 'Grep', input: { pattern: 'ara', path: '.' } },
        { type: 'tool_use', name: 'Glob', input: { pattern: '**/*.md' } },
        { type: 'tool_use', name: 'Skill', input: { skill: 'x' } },
        { type: 'text', text: 'sonra' },
      ],
    },
  });
  const beklenen: AkisOlayi[] = [
    { tur: 'metin', metin: 'önce' },
    { tur: 'arac', ad: 'Read', ozet: 'rapor.pdf' },
    { tur: 'arac', ad: 'Grep', ozet: 'ara' },
    { tur: 'arac', ad: 'Glob', ozet: '**/*.md' },
    { tur: 'arac', ad: 'Skill', ozet: '' },
    { tur: 'metin', metin: 'sonra' },
  ];
  assert.deepEqual(olaylaraCevir(satir), beklenen);
  assert.deepEqual(olayaCevir(satir), beklenen[0]);
});

test('olayaCevir tek bloklu satırlar için olayı döner, Read özeti yolun son parçasıdır', () => {
  const arac = JSON.stringify({ type: 'assistant', message: { id: 'm', content: [{ type: 'tool_use', name: 'Read', input: { file_path: 'C:/x/y/z.md' } }] } });
  assert.deepEqual(olayaCevir(arac), { tur: 'arac', ad: 'Read', ozet: 'z.md' });
  const dusunme = JSON.stringify({ type: 'assistant', message: { id: 'm', content: [{ type: 'thinking', thinking: '' }] } });
  assert.equal(olayaCevir(dusunme), null);
});

test('olaylaraCevir result satırını sonuc olayına çevirir', () => {
  const basari = JSON.stringify({ type: 'result', subtype: 'success', is_error: false, result: 'tamam', total_cost_usd: 0.5, usage: { input_tokens: 1, output_tokens: 2, cache_creation_input_tokens: 3, cache_read_input_tokens: 4 } });
  assert.deepEqual(olaylaraCevir(basari), [{ tur: 'sonuc', metin: 'tamam', hata: false, kullanim: { girdi: 1, cikti: 2, onbellekYazma: 3, onbellekOkuma: 4 }, maliyetUsd: 0.5 }]);
  const hata = JSON.stringify({ type: 'result', subtype: 'error_during_execution', is_error: true, errors: ['bir', 'iki'] });
  assert.deepEqual(olaylaraCevir(hata), [{ tur: 'sonuc', metin: 'bir\niki', hata: true, kullanim: { girdi: 0, cikti: 0, onbellekYazma: 0, onbellekOkuma: 0 }, maliyetUsd: null }]);
});

test('assistantKullanim message.id ve usage alanlarını eşler, eksik alan 0 olur', () => {
  const satir = JSON.stringify({ type: 'assistant', message: { id: 'msg_1', content: [], usage: { input_tokens: 2, output_tokens: 7, cache_read_input_tokens: 9 } } });
  assert.deepEqual(assistantKullanim(satir), { id: 'msg_1', kullanim: { girdi: 2, cikti: 7, onbellekYazma: 0, onbellekOkuma: 9 } });
  assert.equal(assistantKullanim(JSON.stringify({ type: 'assistant', message: { content: [] } })), null);
  assert.equal(assistantKullanim(JSON.stringify({ type: 'user' })), null);
  assert.equal(assistantKullanim('metin'), null);
});

// --- Süreç testleri: gerçek claude.exe yerine sahte-claude.mjs çalışır ---

interface Calisma { sonuc: CalistirSonuc; olaylar: AkisOlayi[]; pid: number }

async function sahteCalistir(senaryo: string, secenek: { cwd?: string; stdin?: string; args?: string[]; zamanAsimiMs?: number; env?: Record<string, string>; izinli?: string[] } = {}): Promise<Calisma> {
  const eski: Record<string, string | undefined> = {};
  const ortam = { SAHTE_SENARYO: senaryo, ...secenek.env };
  for (const [k, v] of Object.entries(ortam)) {
    eski[k] = process.env[k];
    process.env[k] = v;
  }
  try {
    const olaylar: AkisOlayi[] = [];
    const c = calistir({
      komut: { dosya: process.execPath, onArgs: [sahte] },
      args: secenek.args ?? ['-p', '--verbose'],
      cwd: secenek.cwd ?? yeniKlasor('cwd'),
      stdin: secenek.stdin ?? 'merhaba',
      zamanAsimiMs: secenek.zamanAsimiMs ?? 20000,
      olay: (e) => olaylar.push(e),
      izinliAraclar: secenek.izinli ?? ['Read', 'Grep', 'Glob'],
    });
    return { sonuc: await c.bitti, olaylar, pid: c.pid };
  } finally {
    for (const [k, v] of Object.entries(eski)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

function sonucIcerigi(c: Calisma): { args: string[]; cwd: string; stdin: string; claudecode: string | null } {
  return JSON.parse(c.sonuc.metin);
}

test('calistir basarili senaryoda baslangic, arac, metin, sonuc olaylarını sırayla verir ve sessionId döner', async () => {
  const c = await sahteCalistir('basarili');
  assert.equal(c.sonuc.durum, 'bitti');
  assert.equal(c.sonuc.sessionId, '11111111-2222-3333-4444-555555555555');
  assert.deepEqual(c.olaylar.map((e) => e.tur), ['baslangic', 'arac', 'metin', 'sonuc']);
  assert.deepEqual(c.olaylar[1], { tur: 'arac', ad: 'Read', ozet: 'notlar.md' });
  assert.deepEqual(c.olaylar[2], { tur: 'metin', metin: 'Sahte cevap' });
  assert.deepEqual(c.sonuc.araclar, ['Read']);
  assert.deepEqual(c.sonuc.kullanim, { girdi: 5, cikti: 18, onbellekYazma: 120, onbellekOkuma: 210 });
  assert.equal(c.sonuc.maliyetUsd, 0.0123);
  assert.equal(c.sonuc.hataMesaji, undefined);
  const son = c.olaylar[3];
  assert.ok(son.tur === 'sonuc' && son.hata === false && son.metin === c.sonuc.metin);
  assert.ok(c.pid > 0);
});

test('calistir parcali senaryoda aynı sonucu verir', async () => {
  const cwd = yeniKlasor('cwd');
  const duz = await sahteCalistir('basarili', { cwd });
  const parcali = await sahteCalistir('parcali', { cwd });
  assert.deepEqual(parcali.olaylar.map((e) => e.tur), ['baslangic', 'arac', 'metin', 'sonuc']);
  assert.deepEqual(parcali.sonuc, duz.sonuc);
});

test('calistir argümanları ve prompt\'u olduğu gibi iletir, CLAUDECODE ortamdan silinir', async () => {
  const args = ['-p', '--agent', 'Electrical Engineer', '--append-system-prompt', 'iki  boşluk "tırnak" & % ^'];
  const c = await sahteCalistir('basarili', { args, env: { CLAUDECODE: '1' } });
  const icerik = sonucIcerigi(c);
  assert.deepEqual(icerik.args, args);
  assert.equal(icerik.claudecode, null);
});

test('calistir Türkçe stdin\'i bozmadan iletir', async () => {
  const c = await sahteCalistir('basarili', { stdin: 'ğüşıöç İ' });
  assert.equal(sonucIcerigi(c).stdin, 'ğüşıöç İ');
});

test('calistir boşluk ve Türkçe karakterli cwd ile çalışır', async () => {
  const cwd = join(kok, 'İŞ NOTLARI');
  mkdirSync(cwd, { recursive: true });
  const c = await sahteCalistir('basarili', { cwd });
  assert.equal(c.sonuc.durum, 'bitti');
  assert.equal(sonucIcerigi(c).cwd, cwd);
});

test('calistir hata senaryosunda durum hata ve hataMesaji dolu', async () => {
  const c = await sahteCalistir('hata');
  assert.equal(c.sonuc.durum, 'hata');
  assert.ok(c.sonuc.hataMesaji?.includes('sahte hata'));
  assert.ok((c.sonuc.hataMesaji ?? '').length <= 300);
  assert.equal(c.sonuc.sessionId, null);
  assert.deepEqual(c.olaylar, []);
});

test('calistir bütçe aşımında kullanımı message.id başına en son değerlerin toplamından alır', async () => {
  const c = await sahteCalistir('butce');
  assert.equal(c.sonuc.durum, 'hata');
  assert.equal(c.sonuc.hataMesaji, 'Görev bütçesi aşıldı.');
  assert.equal(c.sonuc.metin, 'Reached maximum budget ($0.01)');
  assert.equal(c.sonuc.maliyetUsd, 0.1854885);
  // msg_a iki satırda aynı usage ile tekrar eder, bir kez sayılır. msg_b ayrı mesajdır.
  assert.deepEqual(c.sonuc.kullanim, { girdi: 2 + 3, cikti: 7 + 11, onbellekYazma: 100 + 20, onbellekOkuma: 10 + 200 });
  assert.deepEqual(c.sonuc.araclar, ['Glob']);
  const son = c.olaylar[c.olaylar.length - 1];
  assert.ok(son.tur === 'sonuc' && son.hata && son.kullanim.girdi === 5);
});

test('calistir zaman aşımında durum zamanAsimi, süreç kapanmış', async () => {
  const c = await sahteCalistir('yavas', { zamanAsimiMs: 1500 });
  assert.equal(c.sonuc.durum, 'zamanAsimi');
  assert.ok(c.sonuc.hataMesaji);
  assert.equal(c.sonuc.sessionId, '11111111-2222-3333-4444-555555555555');
  assert.throws(() => process.kill(c.pid, 0));
});

test('calistir iptal edilince süreç ağacı kapanır ve hata olarak "Görev iptal edildi." döner', async () => {
  process.env.SAHTE_SENARYO = 'yavas';
  const c = calistir({ komut: { dosya: process.execPath, onArgs: [sahte] }, args: [], cwd: yeniKlasor('cwd'), stdin: 'x', zamanAsimiMs: 30000, olay: () => {}, izinliAraclar: ['Read', 'Grep', 'Glob'] });
  delete process.env.SAHTE_SENARYO;
  await new Promise((coz) => setTimeout(coz, 500));
  c.iptal();
  const sonuc = await c.bitti;
  assert.equal(sonuc.durum, 'hata');
  assert.equal(sonuc.hataMesaji, 'Görev iptal edildi.');
  assert.throws(() => process.kill(c.pid, 0));
  c.iptal(); // ikinci çağrı zarar vermez
});

test('calistir result satırından sonra asılı kalan süreçte zaman aşımı gelse de cevap bitti olarak kalır', async () => {
  const c = await sahteCalistir('sonra-asili', { zamanAsimiMs: 1500, stdin: 'asılı' });
  assert.equal(c.sonuc.durum, 'bitti');
  assert.equal(c.sonuc.hataMesaji, undefined);
  assert.equal(sonucIcerigi(c).stdin, 'asılı');
  assert.equal(c.sonuc.maliyetUsd, 0.0123);
  assert.throws(() => process.kill(c.pid, 0));
});

test('calistir result satırı geldikten sonra iptal edilirse cevap bitti olarak kalır', async () => {
  process.env.SAHTE_SENARYO = 'sonra-asili';
  let sonucGeldi = false;
  const c = calistir({
    komut: { dosya: process.execPath, onArgs: [sahte] }, args: [], cwd: yeniKlasor('cwd'), stdin: 'x', zamanAsimiMs: 30000, izinliAraclar: ['Read', 'Grep', 'Glob'],
    olay: (e) => {
      if (e.tur === 'sonuc') sonucGeldi = true;
    },
  });
  delete process.env.SAHTE_SENARYO;
  const son = Date.now() + 15000;
  while (!sonucGeldi && Date.now() < son) await new Promise((coz) => setTimeout(coz, 20));
  assert.ok(sonucGeldi);
  c.iptal();
  const sonuc = await c.bitti;
  assert.equal(sonuc.durum, 'bitti');
  assert.equal(sonuc.hataMesaji, undefined);
  assert.equal(JSON.parse(sonuc.metin).stdin, 'x');
});

test('calistir başlatılamayan komutta çökmeden hata sonucu verir', async () => {
  const c = calistir({ komut: { dosya: join(kok, 'yok', 'claude.exe'), onArgs: [] }, args: [], cwd: kok, stdin: 'x', zamanAsimiMs: 5000, olay: () => {}, izinliAraclar: [] });
  const sonuc = await c.bitti;
  assert.equal(sonuc.durum, 'hata');
  assert.ok(sonuc.hataMesaji);
});
