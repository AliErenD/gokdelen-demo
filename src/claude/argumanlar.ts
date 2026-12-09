export interface ArgumanGirdisi {
  calisan: string;
  ek: string;
  model: string;
  // Odanın bütün klasörleri. Süreç boş bir uygulama klasöründe başlar, odalar --add-dir ile gelir.
  klasorler: string[];
  butceUsd: number;
  maxTurns: number;
  // Proje (oda) ajanının tanım dosyası. Genel ajanlar ~/.claude/agents'tan kendiliğinden gelir.
  ajanDosyasi?: string;
  resume?: string;
}

export const ARACLAR = 'Read,Glob,Grep';
const YASAKLI_ARACLAR = 'Bash,Write,Edit,NotebookEdit,WebFetch,WebSearch,Agent,mcp__*';
// Hook'lar, claude.ai bağlayıcıları ve çalışma klasörleri dışındaki okumalar kapalı.
export const AJAN_AYARLARI = JSON.stringify({
  disableAllHooks: true,
  disableClaudeAiConnectors: true,
  permissions: { blockReadsOutsideWorkingDirectories: true },
});

// Her değer ayrı bir argüman olur, kabuk tırnağı yoktur (süreç kabuksuz başlar). Prompt buraya
// girmez, stdin ile gider. --system-prompt bilerek yok. --no-session-persistence yok, çünkü
// "devam et" oturumu --resume ile sürdürür.
export function argumanlarKur(g: ArgumanGirdisi): string[] {
  const a = ['-p', '--output-format', 'stream-json', '--verbose', '--agent', g.calisan, '--append-system-prompt', g.ek];
  if (g.model !== '') a.push('--model', g.model);
  a.push('--tools', ARACLAR, '--allowedTools', ARACLAR, '--disallowedTools', YASAKLI_ARACLAR);
  for (const klasor of g.klasorler) a.push('--add-dir', klasor);
  a.push('--max-budget-usd', String(g.butceUsd), '--strict-mcp-config');
  a.push('--setting-sources', 'user', '--settings', AJAN_AYARLARI, '--disable-slash-commands');
  a.push('--permission-mode', 'dontAsk', '--permission-prompts', 'none', '--max-turns', String(g.maxTurns));
  if (g.ajanDosyasi !== undefined && g.ajanDosyasi !== '') a.push('--agents', g.ajanDosyasi);
  if (g.resume !== undefined && g.resume !== '') a.push('--resume', g.resume);
  return a;
}
