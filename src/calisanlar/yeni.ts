import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DogrulamaHatasi, metin, secim } from '../sunucu/dogrula.ts';
import { genelAjanKlasoru } from './tarayici.ts';

export const ARACLAR = ['Read', 'Glob', 'Grep'] as const;
export const MODELLER = ['sonnet', 'opus', 'haiku'] as const;

export interface YeniCalisanGirdi {
  ad: string;
  aciklama: string;
  talimat: string;
  model?: (typeof MODELLER)[number];
  araclar: (typeof ARACLAR)[number][];
}

const AD_DESENI = /^[a-z0-9-]{3,48}$/;
// Windows bu adlarda dosya açmaz, aygıta yazar (con.md, nul.md gibi).
const ayrilmisAd = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/;

// Açıklama tırnakla başlayıp aynı tırnakla bitiyorsa ya da tek başına | ya da > ise
// okuyucu onu tırnak ya da blok sanar. Böyle durumda dıştan tek bir tırnak çifti eklenir.
function aciklamaYaz(aciklama: string): string {
  const ilk = aciklama[0];
  const tirnakli = (ilk === '"' || ilk === "'") && aciklama.length >= 2 && aciklama.endsWith(ilk);
  if (!tirnakli && !/^[|>][+-]?$/.test(aciklama)) return aciklama;
  const dis = aciklama.includes('"') ? "'" : '"';
  return `${dis}${aciklama}${dis}`;
}

// Yeni çalışan dosyasını genel ajan klasörüne yazar ve yolunu döner. Var olan dosyaya
// asla yazılmaz ('wx' bayrağı yarış durumunda da korur).
export function yeniCalisanYaz(girdi: YeniCalisanGirdi): string {
  if (typeof girdi.ad !== 'string' || !AD_DESENI.test(girdi.ad) || ayrilmisAd.test(girdi.ad)) {
    throw new DogrulamaHatasi('"ad" küçük harf, rakam ve tire içermeli, 3-48 karakter olmalı.');
  }
  const aciklama = metin(girdi.aciklama, 'aciklama', 300).trim();
  if (/[\r\n]/.test(aciklama)) throw new DogrulamaHatasi('"aciklama" tek satır olmalı.');
  const talimat = metin(girdi.talimat, 'talimat', 20000).trim();
  const model = girdi.model === undefined ? undefined : secim(girdi.model, 'model', MODELLER);
  if (!Array.isArray(girdi.araclar) || girdi.araclar.length === 0) {
    throw new DogrulamaHatasi('"araclar" en az bir araç içermeli.');
  }
  const araclar = [...new Set(girdi.araclar.map((a) => secim(a, 'araclar', ARACLAR)))];

  const satirlar = ['---', `name: ${girdi.ad}`, `description: ${aciklamaYaz(aciklama)}`, `tools: ${araclar.join(', ')}`];
  if (model !== undefined) satirlar.push(`model: ${model}`);
  satirlar.push('---', '', talimat, '');

  const klasor = genelAjanKlasoru();
  const dosya = join(klasor, `${girdi.ad}.md`);
  mkdirSync(klasor, { recursive: true });
  try {
    writeFileSync(dosya, satirlar.join('\n'), { encoding: 'utf8', flag: 'wx' });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'EEXIST') {
      throw new DogrulamaHatasi('Bu adda bir çalışan dosyası zaten var, üzerine yazılmadı.', 409);
    }
    throw e;
  }
  return dosya;
}
