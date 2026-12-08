import { existsSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { Ayarlar } from '../tipler.ts';

const EKLENTI = /^anthropic\.claude-code-(\d+(?:\.\d+)*)-win32-x64$/;

function dosyaVar(yol: string): boolean {
  try {
    return statSync(yol).isFile();
  } catch {
    return false;
  }
}

// Sürüm numaralarını parça parça sayı olarak karşılaştırır: 2.1.337 > 2.1.99.
function surumKarsilastir(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const fark = (a[i] ?? 0) - (b[i] ?? 0);
    if (fark !== 0) return fark;
  }
  return 0;
}

function eklentidenBul(kok: string): string | null {
  const klasor = join(kok, '.vscode', 'extensions');
  let adlar: string[];
  try {
    adlar = readdirSync(klasor);
  } catch {
    return null;
  }
  let enIyi: { surum: number[]; yol: string } | null = null;
  for (const ad of adlar) {
    const eslesme = EKLENTI.exec(ad);
    if (eslesme === null) continue;
    const yol = join(klasor, ad, 'resources', 'native-binary', 'claude.exe');
    if (!dosyaVar(yol)) continue; // exe'si olmayan sürüm klasörü atlanır
    const surum = eslesme[1].split('.').map(Number);
    if (enIyi === null || surumKarsilastir(surum, enIyi.surum) > 0) enIyi = { surum, yol };
  }
  return enIyi === null ? null : enIyi.yol;
}

function pathtenBul(): string | null {
  for (const klasor of (process.env.PATH ?? '').split(';')) {
    if (klasor === '') continue;
    const yol = join(klasor, 'claude.exe');
    if (dosyaVar(yol)) return yol;
  }
  return null;
}

// Sıra: ayarlardaki yol, VS Code eklentisindeki en yüksek sürüm, PATH. Önbellek yoktur.
export function claudeBul(ayarlar: Ayarlar, kok: string = homedir()): string | null {
  if (ayarlar.claudeYolu !== undefined && ayarlar.claudeYolu !== '' && existsSync(ayarlar.claudeYolu)) {
    return ayarlar.claudeYolu;
  }
  return eklentidenBul(kok) ?? pathtenBul();
}
