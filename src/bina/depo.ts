import { mkdirSync, readFileSync, renameSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { yol } from '../yollar.ts';
import type { Bina } from '../tipler.ts';
import { binaDogrula } from './sema.ts';
import { varsayilanBina } from './varsayilan.ts';

// Demo sürümünde varsayılan odalar repo içindeki örnek çalışma klasörlerine bağlanır.
export function demoKlasoru(): string {
  return fileURLToPath(new URL('../../demo-workspaces', import.meta.url));
}

// bina.json okunamadı ya da geçersiz. `mesaj` Türkçe tek cümledir, `hatalar` ayrıntıyı taşır.
export class BinaHatasi extends Error {
  dosya: string;
  hatalar: string[];
  constructor(mesaj: string, dosya: string, hatalar: string[] = []) {
    super(mesaj);
    this.name = 'BinaHatasi';
    this.dosya = dosya;
    this.hatalar = hatalar;
  }
}

export function binaDosyasi(): string {
  return yol('bina', 'bina.json');
}

// Bozuk dosyaya asla yazılmaz: okuma hatası BinaHatasi olarak çıkar, dosya olduğu gibi kalır.
export function binaOku(): Bina {
  const dosya = binaDosyasi();
  let ham: string;
  try {
    ham = readFileSync(dosya, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') {
      const bina = varsayilanBina(demoKlasoru());
      binaYaz(bina);
      return bina;
    }
    throw new BinaHatasi('Bina dosyası okunamadı.', dosya);
  }
  let veri: unknown;
  try {
    veri = JSON.parse(ham.charCodeAt(0) === 0xfeff ? ham.slice(1) : ham);
  } catch {
    throw new BinaHatasi('Bina dosyası geçerli JSON değil.', dosya);
  }
  const sonuc = binaDogrula(veri);
  if ('hatalar' in sonuc) throw new BinaHatasi('Bina dosyası şemaya uymuyor.', dosya, sonuc.hatalar);
  return sonuc.bina;
}

// Önce doğrular, sonra aynı klasörde geçici dosyaya yazıp yeniden adlandırır.
// Yarım yazılmış bir bina.json hiçbir zaman oluşmaz.
export function binaYaz(b: Bina): void {
  const dosya = binaDosyasi();
  const sonuc = binaDogrula(b);
  if ('hatalar' in sonuc) throw new BinaHatasi('Bina geçersiz, yazılmadı.', dosya, sonuc.hatalar);
  mkdirSync(dirname(dosya), { recursive: true });
  const gecici = `${dosya}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    writeFileSync(gecici, JSON.stringify(sonuc.bina, null, 2) + '\n', 'utf8');
    renameSync(gecici, dosya);
  } catch (e) {
    try {
      unlinkSync(gecici);
    } catch {
      // Geçici dosya hiç oluşmamış olabilir.
    }
    throw e;
  }
}

// Her odanın diskte bulunmayan klasörleri. Anahtar oda id'sidir.
export function klasorDurumu(b: Bina): Record<string, { eksik: string[] }> {
  const durum: Record<string, { eksik: string[] }> = {};
  for (const kat of b.katlar) {
    for (const oda of kat.odalar) {
      durum[oda.id] = {
        eksik: oda.klasorler.filter((k) => {
          try {
            return !statSync(k).isDirectory();
          } catch {
            return true;
          }
        }),
      };
    }
  }
  return durum;
}
