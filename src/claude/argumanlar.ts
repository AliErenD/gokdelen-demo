export interface ArgumanGirdisi {
  calisan: string;
  ek: string;
  model: string;
  ekKlasorler: string[];
  butceUsd: number;
  resume?: string;
}

const ARACLAR = 'Read,Glob,Grep';
const YASAKLI_ARACLAR = 'Bash,Write,Edit,NotebookEdit,WebFetch,WebSearch,Agent';

// Spec 6.2 sırası. Her değer ayrı bir argüman olur, kabuk tırnağı yoktur (süreç kabuksuz başlar).
// Prompt buraya girmez, stdin ile gider. --system-prompt ve --no-session-persistence bilerek yok.
export function argumanlarKur(g: ArgumanGirdisi): string[] {
  const a = ['-p', '--output-format', 'stream-json', '--verbose', '--agent', g.calisan, '--append-system-prompt', g.ek];
  if (g.model !== '') a.push('--model', g.model);
  a.push('--tools', ARACLAR, '--allowedTools', ARACLAR, '--disallowedTools', YASAKLI_ARACLAR);
  for (const klasor of g.ekKlasorler) a.push('--add-dir', klasor);
  a.push('--max-budget-usd', String(g.butceUsd), '--strict-mcp-config');
  if (g.resume !== undefined && g.resume !== '') a.push('--resume', g.resume);
  return a;
}
