// Şehir: kullanıcının başka projeleri gökdelenin yanında küçük binalar olur.
// Klasörün yalnız dosya zamanlarına bakılır (stat), hiçbir dosyanın içeriği okunmaz.
import { randomUUID } from 'node:crypto';
import { readdirSync, statSync } from 'node:fs';
import { join, win32 } from 'node:path';
import { mutlakWindowsYolu } from '../bina/sema.ts';
import { DogrulamaHatasi, dizi, metin } from '../sunucu/dogrula.ts';
import { yol } from '../yollar.ts';
import { jsonOku, jsonYaz } from './takvim.ts';

export interface SehirProjesi { id: string; ad: string; klasor: string; }
export interface SehirBinasi { id: string; ad: string; durum: 'aktif' | 'sakin' | 'yok'; sonDegisiklikMs: number | null; }

export const SEHIR_SINIRI = 8;
export const AKTIF_PENCERE_MS = 24 * 60 * 60 * 1000;
const TARAMA_SINIRI = 3000;
const DERINLIK = 2;
const ONBELLEK_MS = 60 * 1000;

function dosya(): string {
  return yol('veri', 'sehir.json');
}

function projeMi(v: unknown): v is SehirProjesi {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Record<string, unknown>;
  return typeof p.id === 'string' && typeof p.ad === 'string' && typeof p.klasor === 'string' && mutlakWindowsYolu(p.klasor);
}

export function sehirOku(): SehirProjesi[] {
  const v = jsonOku(dosya());
  return Array.isArray(v) ? v.filter(projeMi).slice(0, SEHIR_SINIRI) : [];
}

// Sürücü kökü (C:\) kabul edilmez: tarama bütün diske yayılmasın.
export function klasorGecerli(k: string): boolean {
  if (!mutlakWindowsYolu(k)) return false;
  // "..\" ile üst klasöre çıkan yol kabul edilmez, kullanıcı gerçek yolu yazmalı.
  if (k.split(/[\\/]/).some((p) => p === '..' || p === '.')) return false;
  const normal = win32.normalize(k).replace(/[\\/]+$/, '');
  return normal.length > 2 && !/^[A-Za-z]:$/.test(normal);
}

export function sehirYaz(govde: unknown): SehirProjesi[] {
  if (typeof govde !== 'object' || govde === null || Array.isArray(govde)) throw new DogrulamaHatasi('İstek gövdesi bir nesne olmalı.');
  const ham = (govde as Record<string, unknown>).projeler;
  const projeler = dizi(ham, 'projeler', SEHIR_SINIRI, (v, alan) => {
    // alan "projeler[3]" biçimindedir. Kullanıcıya "4. proje" diye gösterilir.
    const sira = `${Number(/\[(\d+)\]/.exec(alan)?.[1] ?? 0) + 1}. proje`;
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new DogrulamaHatasi(`${sira} geçersiz.`);
    const p = v as Record<string, unknown>;
    const ad = metin(p.ad, `${sira} adı`, 40).trim();
    const klasor = metin(p.klasor, `${sira} klasörü`, 260).trim();
    if (!klasorGecerli(klasor)) throw new DogrulamaHatasi(`${sira}: klasör C:\\... gibi tam bir yol olmalı, yalnız sürücü (C:\\) olamaz.`);
    return { id: randomUUID(), ad, klasor };
  });
  jsonYaz(dosya(), projeler);
  onbellek.clear();
  return projeler;
}

// Klasörde DERINLIK seviyeye kadar en yeni değişiklik zamanı. Gizli klasörler ve node_modules atlanır.
export function sonDegisiklik(kok: string): number | null {
  let en: number | null = null;
  let sayilan = 0;
  const kuyruk: Array<[string, number]> = [[kok, 0]];
  try {
    en = statSync(kok).mtimeMs;
  } catch {
    return null;
  }
  while (kuyruk.length > 0 && sayilan < TARAMA_SINIRI) {
    const [klasor, derinlik] = kuyruk.shift() as [string, number];
    let ogeler;
    try {
      ogeler = readdirSync(klasor, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const o of ogeler) {
      if (sayilan >= TARAMA_SINIRI) break;
      if (o.name.startsWith('.') || o.name === 'node_modules') continue;
      if (o.isSymbolicLink()) continue;
      sayilan += 1;
      const tam = join(klasor, o.name);
      try {
        const m = statSync(tam).mtimeMs;
        if (en === null || m > en) en = m;
      } catch {
        continue;
      }
      if (o.isDirectory() && derinlik + 1 < DERINLIK) kuyruk.push([tam, derinlik + 1]);
    }
  }
  return en === null ? null : Math.round(en);
}

const onbellek = new Map<string, { zaman: number; deger: number | null }>();

export function sehirDurumu(simdi: number): SehirBinasi[] {
  return sehirOku().map((p) => {
    let kayit = onbellek.get(p.klasor);
    if (kayit === undefined || simdi - kayit.zaman > ONBELLEK_MS) {
      kayit = { zaman: simdi, deger: sonDegisiklik(p.klasor) };
      onbellek.set(p.klasor, kayit);
    }
    const son = kayit.deger;
    const durum = son === null ? 'yok' : simdi - son <= AKTIF_PENCERE_MS ? 'aktif' : 'sakin';
    return { id: p.id, ad: p.ad, durum, sonDegisiklikMs: son };
  });
}
