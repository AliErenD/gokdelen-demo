import { ajanCalismaKlasoru } from '../claude/ajanOrtami.ts';
import { AJAN_AYARLARI } from '../claude/argumanlar.ts';
import { calistir } from '../claude/calistir.ts';

// Spec §8: düzeltme notunu ayrı, kısa ve araçsız bir Haiku çağrısı sınıflar.

export interface Siniflama { tur: 'kalici' | 'tek-seferlik'; kural: string }
export type KomutBulucu = () => { dosya: string; onArgs: string[] } | null;

const ZAMAN_ASIMI_MS = 60000;
const KURAL_SINIRI = 300;
// Hiçbir araç yok: --tools '' araç listesini boşaltır, okuma araçları ayrıca yasaklanır.
// --agent, --allowedTools, --append-system-prompt ve --system-prompt bilerek yok.
const YASAKLI_ARACLAR = 'Bash,Write,Edit,NotebookEdit,WebFetch,WebSearch,Agent,Read,Glob,Grep,mcp__*';
const YONERGE =
  'Aşağıda bir görevin başlığı ve proje sahibinin sonuca yazdığı düzeltme notu var. ' +
  'Not, ileride bu çalışanın yapacağı her görevde geçerli olması gereken kalıcı bir kural mı, ' +
  'yoksa yalnız bu göreve ait tek seferlik bir istek mi, karar ver.\n' +
  'Cevap olarak yalnız şu biçimde tek bir JSON yaz, başka hiçbir metin yazma:\n' +
  '{"tur":"kalici" ya da "tek-seferlik","kural":"<tek cümle>"}\n' +
  '"kural" alanı notu, başka birinin de anlayacağı tek bir Türkçe emir cümlesine çevirir.';

export function siniflaIstem(not: string, gorevBasligi: string): { args: string[]; stdin: string } {
  const args = [
    '-p', '--output-format', 'stream-json', '--verbose', '--model', 'haiku',
    '--tools', '', '--disallowedTools', YASAKLI_ARACLAR,
    '--strict-mcp-config', '--max-budget-usd', '0.05', '--no-session-persistence',
    '--setting-sources', 'user', '--settings', AJAN_AYARLARI, '--disable-slash-commands',
    '--permission-mode', 'dontAsk', '--permission-prompts', 'none', '--max-turns', '1',
  ];
  const stdin = `${YONERGE}\n\nGörev başlığı: ${gorevBasligi}\nDüzeltme notu: ${not}\n`;
  return { args, stdin };
}

function tekSatir(metin: string): string {
  return metin.replace(/\s+/g, ' ').trim().slice(0, KURAL_SINIRI).trim();
}

// Cevaptaki ilk geçerli {...} bloğunu bulur (çit içinde ya da metne gömülü olabilir). Kural
// metninde `}` geçebileceği için her kapanış parantezi sırayla denenir.
function ilkNesne(metin: string): unknown {
  const bas = metin.indexOf('{');
  if (bas === -1) return null;
  for (let son = metin.indexOf('}', bas); son !== -1; son = metin.indexOf('}', son + 1)) {
    try {
      return JSON.parse(metin.slice(bas, son + 1));
    } catch {
      // Sonraki kapanış parantezi denenir.
    }
  }
  return null;
}

// Geçersiz cevapta tek-seferlik döner ve kural notun kendisi olur. `not` verilmezse cevap metni kullanılır.
export function siniflaCevap(metin: string, not: string = metin): Siniflama {
  const yedek: Siniflama = { tur: 'tek-seferlik', kural: tekSatir(not) };
  const nesne = ilkNesne(String(metin));
  if (typeof nesne !== 'object' || nesne === null || Array.isArray(nesne)) return yedek;
  const { tur, kural } = nesne as { tur?: unknown; kural?: unknown };
  if (tur !== 'kalici' && tur !== 'tek-seferlik') return yedek;
  if (typeof kural !== 'string' || tekSatir(kural) === '') return yedek;
  return { tur, kural: tekSatir(kural) };
}

// Sınıflama çağrısını çalıştırır ve Claude'un ham cevap metnini döner. Claude bulunamazsa, çağrı
// hata verirse ya da süre dolarsa null döner. `iptalKayit`, çalışan sürecin iptal işlevini alır.
export async function siniflaCalistir(
  komutBul: KomutBulucu,
  not: string,
  gorevBasligi: string,
  iptalKayit?: (iptal: () => void) => void,
): Promise<string | null> {
  const komut = komutBul();
  if (komut === null) return null;
  const { args, stdin } = siniflaIstem(not, gorevBasligi);
  // Oturum diske yazılmaz ve süreç ajanlarla aynı boş klasörde başlar.
  const surec = calistir({ komut, args, cwd: ajanCalismaKlasoru(), stdin, zamanAsimiMs: ZAMAN_ASIMI_MS, olay: () => {}, izinliAraclar: [] });
  iptalKayit?.(surec.iptal);
  const r = await surec.bitti;
  return r.durum === 'bitti' ? r.metin : null;
}
