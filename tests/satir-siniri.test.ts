import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const kok = fileURLToPath(new URL('..', import.meta.url));

function dosyalar(klasor: string): string[] {
  let cikti: string[] = [];
  let ogeler: string[];
  try {
    ogeler = readdirSync(klasor);
  } catch {
    return cikti;
  }
  for (const ad of ogeler) {
    if (ad === 'node_modules' || ad.startsWith('.')) continue;
    const tam = join(klasor, ad);
    if (statSync(tam).isDirectory()) cikti = cikti.concat(dosyalar(tam));
    else cikti.push(tam);
  }
  return cikti;
}

function satirSayisi(metin: string): number {
  if (metin.length === 0) return 0;
  const parcalar = metin.split(/\r?\n/);
  return metin.endsWith('\n') ? parcalar.length - 1 : parcalar.length;
}

test('src, public ve tests altındaki hiçbir dosya 600 satırı geçmez', () => {
  const gecenler: string[] = [];
  for (const alt of ['src', 'public', 'tests']) {
    for (const dosya of dosyalar(join(kok, alt))) {
      const n = satirSayisi(readFileSync(dosya, 'utf8'));
      if (n > 600) gecenler.push(`${dosya} (${n} satır)`);
    }
  }
  assert.deepEqual(gecenler, []);
});

test('public içinde HTML enjekte eden API kullanılmaz', () => {
  const yasak = /innerHTML|outerHTML|insertAdjacentHTML|document\.write/;
  const bulunanlar: string[] = [];
  for (const dosya of dosyalar(join(kok, 'public'))) {
    if (yasak.test(readFileSync(dosya, 'utf8'))) bulunanlar.push(dosya);
  }
  assert.deepEqual(bulunanlar, []);
});
