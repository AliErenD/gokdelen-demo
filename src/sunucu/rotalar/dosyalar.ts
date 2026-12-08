import { readdirSync, statSync } from 'node:fs';
import type { Dirent } from 'node:fs';
import { win32 } from 'node:path';
import { BinaHatasi, binaOku } from '../../bina/depo.ts';
import type { Oda } from '../../tipler.ts';
import { DogrulamaHatasi } from '../dogrula.ts';
import { sunucuLogu } from '../http.ts';
import type { Rota } from '../http.ts';
import { yolOdadaMi } from '../yolKontrol.ts';

const ENFAZLA_OGE = 500;
const ENFAZLA_YOL = 1000;
const ENFAZLA_ARA_DERINLIK = 4;
const ENFAZLA_ARA_TARAMA = 1500;
const ENFAZLA_ARA_SONUC = 5;
const GIZLI_KLASORLER = new Set(['node_modules', '.git', '.venv']);

interface Oge {
  ad: string;
  yol: string;
  klasor: boolean;
  boyut: number;
}

function odaBul(odaId: string): Oda | undefined {
  try {
    return binaOku().katlar.flatMap((k) => k.odalar).find((o) => o.id === odaId);
  } catch (e) {
    if (!(e instanceof BinaHatasi)) throw e;
    sunucuLogu('bina-hatasi', e.message);
    throw new DogrulamaHatasi('bina.json okunamadı. Dosyayı düzeltip sayfayı yenileyin.', 500);
  }
}

function klasorMu(yol: string): boolean {
  try {
    return statSync(yol).isDirectory();
  } catch {
    return false;
  }
}

// Yol boşken: odanın klasörleri kök olarak gelir. Diskte olmayan klasör atlanır.
function kokler(oda: Oda): Oge[] {
  return oda.klasorler
    .filter((k) => klasorMu(k))
    .map((k) => ({ ad: win32.basename(k) || k, yol: k, klasor: true, boyut: 0 }));
}

function gizliMi(ad: string): boolean {
  return ad.startsWith('.') || GIZLI_KLASORLER.has(ad.toLowerCase());
}

// Bir öğenin klasör olup olmadığı. Bağlantılar (junction, symlink) yalnız hedefi odanın
// içindeyse gösterilir (stat bile atılmaz), sonra hedefe bakılarak türü belirlenir.
// Dışarı giden ya da hedefi okunamayan bağlantı null döner ve listeden düşer.
function klasorTuru(d: Dirent, tam: string, oda: Oda): boolean | null {
  if (!d.isSymbolicLink()) return d.isDirectory();
  if (yolOdadaMi(tam, oda) === null) return null;
  try {
    return statSync(tam).isDirectory();
  } catch {
    return null;
  }
}

// Tek seviye listeler. Öğe yolu, istenen klasörün altına eklenir (gerçek yol değil).
function listele(gercek: string, istenen: string, oda: Oda): { ogeler: Oge[]; kesildi: boolean } {
  const adaylar: { ad: string; tam: string; klasor: boolean }[] = [];
  for (const d of readdirSync(gercek, { withFileTypes: true })) {
    if (gizliMi(d.name)) continue;
    const tam = win32.join(gercek, d.name);
    const klasor = klasorTuru(d, tam, oda);
    if (klasor !== null) adaylar.push({ ad: d.name, tam, klasor });
  }
  adaylar.sort((a, b) => (a.klasor === b.klasor ? a.ad.localeCompare(b.ad, 'tr') : a.klasor ? -1 : 1));
  const ogeler: Oge[] = [];
  for (const a of adaylar) {
    // Stat'ı patlayan öğe atlanır ve sayıma girmez.
    let boyut = 0;
    try {
      const st = statSync(a.tam);
      boyut = a.klasor ? 0 : st.size;
    } catch {
      continue;
    }
    if (ogeler.length >= ENFAZLA_OGE) return { ogeler, kesildi: true };
    ogeler.push({ ad: a.ad, yol: win32.join(istenen, a.ad), klasor: a.klasor, boyut });
  }
  return { ogeler, kesildi: false };
}

// Odanın izinli klasörlerinde dosya adıyla sınırlı arama yapar (I-01 sürükle-bırak).
function dosyaAdiAra(oda: Oda, arananAd: string): { ad: string; yol: string }[] {
  const hedef = arananAd.toLocaleLowerCase('tr');
  const sonuc: { ad: string; yol: string }[] = [];
  let taranan = 0;

  function gez(gercek: string, gorunen: string, derinlik: number): void {
    if (derinlik > ENFAZLA_ARA_DERINLIK || taranan >= ENFAZLA_ARA_TARAMA || sonuc.length >= ENFAZLA_ARA_SONUC) return;
    let girdiler: Dirent[];
    try {
      girdiler = readdirSync(gercek, { withFileTypes: true });
    } catch {
      return;
    }
    for (const d of girdiler) {
      if (taranan >= ENFAZLA_ARA_TARAMA || sonuc.length >= ENFAZLA_ARA_SONUC) return;
      if (gizliMi(d.name)) continue;
      taranan += 1;
      const tam = win32.join(gercek, d.name);
      const tur = klasorTuru(d, tam, oda);
      if (tur === null) continue;
      const yeniGorunen = win32.join(gorunen, d.name);
      if (tur) {
        gez(tam, yeniGorunen, derinlik + 1);
      } else if (d.name.toLocaleLowerCase('tr') === hedef) {
        sonuc.push({ ad: d.name, yol: yeniGorunen });
      }
    }
  }

  for (const kok of oda.klasorler) {
    if (sonuc.length >= ENFAZLA_ARA_SONUC) break;
    if (!klasorMu(kok)) continue;
    const gercek = yolOdadaMi(kok, oda);
    if (gercek !== null) gez(gercek, kok.replaceAll('/', '\\'), 0);
  }
  return sonuc;
}

export const dosyaRotalari: Rota[] = [
  {
    yontem: 'GET',
    desen: /^\/api\/dosyalar\/ara$/,
    isle: async (ctx) => {
      const odaId = ctx.url.searchParams.get('odaId');
      if (odaId === null || odaId === '') throw new DogrulamaHatasi('"odaId" gerekli.');
      const ad = (ctx.url.searchParams.get('ad') ?? '').trim();
      if (ad === '' || ad.length > 200 || ad.includes('/') || ad.includes('\\') || ad.includes('..')) {
        throw new DogrulamaHatasi('Geçerli bir dosya adı gerekli.');
      }
      const oda = odaBul(odaId);
      if (oda === undefined) {
        ctx.json(404, { hata: 'Böyle bir oda yok.' });
        return;
      }
      ctx.json(200, { eslesmeler: dosyaAdiAra(oda, ad) });
    },
  },
  {
    yontem: 'GET',
    desen: /^\/api\/dosyalar$/,
    isle: async (ctx) => {
      const odaId = ctx.url.searchParams.get('odaId');
      if (odaId === null || odaId === '') throw new DogrulamaHatasi('"odaId" gerekli.');
      const yol = ctx.url.searchParams.get('yol') ?? '';
      if (yol.length > ENFAZLA_YOL) throw new DogrulamaHatasi('"yol" çok uzun.');
      const oda = odaBul(odaId);
      if (oda === undefined) {
        ctx.json(404, { hata: 'Böyle bir oda yok.' });
        return;
      }
      if (yol === '') {
        ctx.json(200, { ogeler: kokler(oda), kesildi: false });
        return;
      }
      const gercek = yolOdadaMi(yol, oda);
      if (gercek === null) {
        ctx.json(400, { hata: 'Bu klasör odanın içinde değil ya da bulunamadı.' });
        return;
      }
      if (!klasorMu(gercek)) {
        ctx.json(400, { hata: 'Bu yol bir klasör değil.' });
        return;
      }
      try {
        ctx.json(200, listele(gercek, yol.replaceAll('/', '\\'), oda));
      } catch (e) {
        sunucuLogu('klasor-okunamadi', e instanceof Error ? e.name : 'bilinmeyen');
        ctx.json(400, { hata: 'Klasör okunamadı.' });
      }
    },
  },
];
