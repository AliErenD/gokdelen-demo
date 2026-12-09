import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { onbilgiAyir } from '../calisanlar/onbilgi.ts';
import type { Calisan } from '../tipler.ts';
import { yol } from '../yollar.ts';

// Ajan süreçleri bu boş klasörde başlar. Odanın klasörleri --add-dir ile verilir. Böylece odadaki
// .claude/settings.json, hook, MCP ve CLAUDE.md dosyaları ajanın açılışına girmez.
export function ajanCalismaKlasoru(): string {
  const k = yol('ajan-calisma');
  mkdirSync(k, { recursive: true });
  return k;
}

// Claude'un ihtiyaç duyduğu ortam değişkenleri. Geri kalanı (başka uygulamaların anahtarları dahil)
// ajan sürecine geçmez. Windows'ta ad büyük küçük harfe duyarsızdır.
const IZINLI = new Set([
  'PATH', 'PATHEXT', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'OS',
  'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'HOME', 'USERNAME', 'USERDOMAIN', 'COMPUTERNAME',
  'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'PROGRAMFILES', 'PROGRAMFILES(X86)', 'PROGRAMW6432',
  'COMMONPROGRAMFILES', 'COMMONPROGRAMFILES(X86)', 'TEMP', 'TMP',
  'NUMBER_OF_PROCESSORS', 'PROCESSOR_ARCHITECTURE', 'LANG', 'TZ',
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE',
]);
// CLAUDE_ ve ANTHROPIC_ Claude'un kendi ayarları ve girişidir. SAHTE_ yalnız testlerdeki sahte claude içindir.
const IZINLI_ONEKLER = ['CLAUDE_', 'ANTHROPIC_', 'SAHTE_'];

// Ajanın açılışını küçültür: CLAUDE.md ve otomatik hafıza yüklenmez, claude.ai MCP sunucuları gelmez.
export const AJAN_ORTAM_EKI: Readonly<Record<string, string>> = {
  CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1',
  CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
  ENABLE_CLAUDEAI_MCP_SERVERS: 'false',
};

export function ajanOrtami(kaynak: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [ad, deger] of Object.entries(kaynak)) {
    const buyuk = ad.toUpperCase();
    if (buyuk === 'CLAUDECODE') continue;
    if (IZINLI.has(buyuk) || IZINLI_ONEKLER.some((o) => buyuk.startsWith(o))) env[ad] = deger;
  }
  return { ...env, ...AJAN_ORTAM_EKI };
}

function claudeKlasoru(): string {
  const ozel = process.env.CLAUDE_CONFIG_DIR;
  return ozel !== undefined && ozel !== '' ? ozel : join(homedir(), '.claude');
}

// Claude oturumları çalışma klasörüne göre saklanır: ~/.claude/projects/<klasör, harf ve rakam
// dışı her karakter '-'>/<oturum>.jsonl. Bu sürümden önceki görevler oda klasöründe çalıştığı için
// oturumları burada bulunmaz ve --resume ile sürdürülemez (2.1.339 ile denendi).
export function oturumAjanKlasorundeMi(sessionId: string): boolean {
  if (!/^[0-9a-f-]{36}$/i.test(sessionId)) return false;
  const kodlu = ajanCalismaKlasoru().replace(/[^a-zA-Z0-9]/g, '-');
  const projeler = join(claudeKlasoru(), 'projects');
  const adaylar = [kodlu, kodlu.charAt(0).toLowerCase() + kodlu.slice(1)];
  return adaylar.some((k) => existsSync(join(projeler, k, `${sessionId}.jsonl`)));
}

// Proje ajanı boş klasörden görünmez (odanın .claude/agents klasörü --add-dir ile yüklenmiyor,
// 2.1.339 ile denendi). Tanım --agents ile bir dosyadan verilir. Araçlar her durumda yalnız okuma.
export function projeAjaniDosyasi(c: Calisan, gorevId: string): string | null {
  if (c.kaynak === 'genel') return null;
  const onbilgi = onbilgiAyir(readFileSync(c.dosya, 'utf8'));
  if (onbilgi === null) return null;
  const tanim: Record<string, unknown> = { description: c.aciklama !== '' ? c.aciklama : c.ad, prompt: onbilgi.govde.trim(), tools: ['Read', 'Glob', 'Grep'] };
  if (c.model !== undefined && c.model !== '') tanim.model = c.model;
  const klasor = yol('veri', 'ajan-tanimlari');
  mkdirSync(klasor, { recursive: true });
  const dosya = join(klasor, `${gorevId.replace(/[^a-zA-Z0-9-]/g, '')}.json`);
  writeFileSync(dosya, JSON.stringify({ [c.ad]: tanim }), 'utf8');
  return dosya;
}

export function projeAjaniDosyasiSil(dosya: string | null): void {
  if (dosya === null) return;
  try {
    rmSync(dosya, { force: true });
  } catch {
    // Silinemeyen tanım dosyası bir sonraki aynı adlı görevde üzerine yazılır.
  }
}
