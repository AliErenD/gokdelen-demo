// ajanlar/*.md dosyalarını genel ajan klasörüne (~/.claude/agents ya da GOKDELEN_AJAN_KLASORU) kopyalar.
// Var olan dosyanın üstüne asla yazmaz, atlar ve bunu söyler.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { genelAjanKlasoru } from '../src/calisanlar/tarayici.ts';

const kaynakKlasor = join(dirname(fileURLToPath(import.meta.url)), '..', 'ajanlar');
const hedefKlasor = genelAjanKlasoru();

const dosyalar = readdirSync(kaynakKlasor)
  .filter((d) => d.toLowerCase().endsWith('.md'))
  .sort();

mkdirSync(hedefKlasor, { recursive: true });

let hata = false;
for (const dosya of dosyalar) {
  try {
    // 'wx' bayrağı: hedef varsa EEXIST ile durur, yarış durumunda da üstüne yazmaz.
    writeFileSync(join(hedefKlasor, dosya), readFileSync(join(kaynakKlasor, dosya)), { flag: 'wx' });
    console.log(`${dosya}: kuruldu`);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') {
      console.log(`${dosya}: zaten var, atlandı`);
    } else {
      hata = true;
      console.log(`${dosya}: kurulamadı (${(e as NodeJS.ErrnoException).code ?? 'bilinmeyen hata'})`);
    }
  }
}
console.log(`Hedef klasör: ${hedefKlasor}`);
if (hata) process.exitCode = 1;
