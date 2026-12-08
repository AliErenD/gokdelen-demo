// 7 yeni departman katını ve 42 salt okur uzmanı Gökdelen'e kurar.
// Var olan ajan dosyalarının ve katların üstüne yazmaz.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { binaOku, binaYaz } from '../src/bina/depo.ts';
import { binaDogrula } from '../src/bina/sema.ts';
import { yeniCalisanYaz } from '../src/calisanlar/yeni.ts';
import { DogrulamaHatasi } from '../src/sunucu/dogrula.ts';
import { klasorleriHazirla, yol } from '../src/yollar.ts';
import { DEPARTMANLAR } from '../public/ucboyut/departman-veri.js';

klasorleriHazirla();
const bina = binaOku();
let kurulanAjan = 0;
let atlananAjan = 0;
let eklenenKat = 0;

for (const dep of DEPARTMANLAR) {
  const calismaKlasoru = yol('calisma', dep.id);
  mkdirSync(calismaKlasoru, { recursive: true });
  const benioku = join(calismaKlasoru, 'BENIOKU.md');
  if (!existsSync(benioku)) {
    writeFileSync(
      benioku,
      `# ${dep.ad}\n\n${dep.alt}\n\nBu klasöre inceletmek istediğin belgeleri koyabilir ya da Gökdelen içinde "Odayı düzenle" ile başka bir klasör bağlayabilirsin.\n`,
      'utf8',
    );
  }

  const ajanAdlari: string[] = [];
  for (const [ad, aciklama, talimat] of dep.ajanlar) {
    ajanAdlari.push(ad);
    try {
      yeniCalisanYaz({ ad, aciklama, talimat, model: 'sonnet', araclar: ['Read', 'Glob', 'Grep'] });
      kurulanAjan += 1;
    } catch (e) {
      if (e instanceof DogrulamaHatasi && e.kod === 409) atlananAjan += 1;
      else throw e;
    }
  }

  if (!bina.katlar.some((k) => k.id === dep.id)) {
    bina.katlar.push({
      id: dep.id,
      ad: dep.ad,
      renk: dep.renk,
      odalar: [{ id: `${dep.id}-ana`, ad: `${dep.ad} Odası`, klasorler: [calismaKlasoru], calisanlar: ajanAdlari }],
    });
    eklenenKat += 1;
  }
}

const sonuc = binaDogrula(bina);
if ('hatalar' in sonuc) {
  console.error('Bina doğrulanamadı:', sonuc.hatalar);
  process.exit(1);
}
binaYaz(sonuc.bina);
console.log(`Tamamlandı: ${eklenenKat} yeni kat, ${kurulanAjan} yeni ajan (${atlananAjan} zaten vardı). Toplam kat: ${sonuc.bina.katlar.length}`);
