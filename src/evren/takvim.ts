// Takvim olayları veri/takvim.json dosyasında durur. Dosyayı yalnız bu modül yazar.
import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { yol } from '../yollar.ts';
import { DogrulamaHatasi, metin, secim } from '../sunucu/dogrula.ts';

export const OLAY_TURLERI = ['sinav', 'teslim', 'etkinlik'] as const;
export type OlayTuru = (typeof OLAY_TURLERI)[number];
export interface TakvimOlayi { id: string; tarih: string; baslik: string; tur: OlayTuru; katId: string | null; }
export type KatUyarisi = { tur: 'acil' | 'sinav' | 'etkinlik'; baslik: string; gunKaldi: number };

export const TAKVIM_SINIRI = 200;
const TARIH_DESENI = /^(\d{4})-(\d{2})-(\d{2})$/;
const ID_DESENI = /^[a-z0-9-]{2,40}$/;
const GUN_MS = 24 * 60 * 60 * 1000;

function dosya(): string {
  return yol('veri', 'takvim.json');
}

export function jsonYaz(hedef: string, veri: unknown): void {
  mkdirSync(dirname(hedef), { recursive: true });
  const gecici = `${hedef}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(gecici, JSON.stringify(veri, null, 2) + '\n', 'utf8');
  renameSync(gecici, hedef);
}

export function jsonOku(hedef: string): unknown {
  try {
    return JSON.parse(readFileSync(hedef, 'utf8'));
  } catch {
    return null;
  }
}

export function tarihGecerli(t: string): boolean {
  const m = TARIH_DESENI.exec(t);
  if (m === null) return false;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getFullYear() === Number(m[1]) && d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]);
}

function olayMi(v: unknown): v is TakvimOlayi {
  if (typeof v !== 'object' || v === null) return false;
  const o = v as Record<string, unknown>;
  return typeof o.id === 'string' && typeof o.tarih === 'string' && tarihGecerli(o.tarih)
    && typeof o.baslik === 'string' && OLAY_TURLERI.some((t) => t === o.tur)
    && (o.katId === null || typeof o.katId === 'string');
}

export function takvimOku(): TakvimOlayi[] {
  const veri = jsonOku(dosya());
  if (!Array.isArray(veri)) return [];
  return veri.filter(olayMi).sort((a, b) => a.tarih.localeCompare(b.tarih));
}

export function olayEkle(govde: unknown, katlar: string[]): TakvimOlayi {
  if (typeof govde !== 'object' || govde === null || Array.isArray(govde)) throw new DogrulamaHatasi('İstek gövdesi bir nesne olmalı.');
  const g = govde as Record<string, unknown>;
  const tarih = metin(g.tarih, 'tarih', 10);
  if (!tarihGecerli(tarih)) throw new DogrulamaHatasi('"tarih" YYYY-AA-GG biçiminde geçerli bir gün olmalı.');
  const baslik = metin(g.baslik, 'baslik', 80).trim();
  const tur = secim(g.tur, 'tur', OLAY_TURLERI);
  let katId: string | null = null;
  if (g.katId !== undefined && g.katId !== null && g.katId !== '') {
    const k = metin(g.katId, 'katId', 40);
    if (!ID_DESENI.test(k) || !katlar.includes(k)) throw new DogrulamaHatasi('Bu kat bulunamadı.', 404);
    katId = k;
  }
  const liste = takvimOku();
  if (liste.length >= TAKVIM_SINIRI) throw new DogrulamaHatasi(`Takvimde en fazla ${TAKVIM_SINIRI} olay olabilir.`);
  const olay: TakvimOlayi = { id: randomUUID(), tarih, baslik, tur, katId };
  jsonYaz(dosya(), [...liste, olay]);
  return olay;
}

export function olaySil(id: string): void {
  const liste = takvimOku();
  const kalan = liste.filter((o) => o.id !== id);
  if (kalan.length === liste.length) throw new DogrulamaHatasi('Olay bulunamadı.', 404);
  jsonYaz(dosya(), kalan);
}

// Bugünden olaya kalan tam gün. Geçmiş olay negatif döner.
export function gunFarki(tarih: string, simdi: number): number {
  const [y, a, g] = tarih.split('-').map(Number);
  const hedef = new Date(y ?? 0, (a ?? 1) - 1, g ?? 1).getTime();
  const bugun = new Date(simdi);
  bugun.setHours(0, 0, 0, 0);
  return Math.round((hedef - bugun.getTime()) / GUN_MS);
}

// Kat başına en önemli yaklaşan olay. Teslim 3 gün içinde "acil", sınav 7 gün içinde
// "sinav", etkinlik 2 gün içinde "etkinlik". katId'siz olay bütün katlara uygulanır.
export function katUyarilari(olaylar: TakvimOlayi[], katlar: string[], simdi: number): Record<string, KatUyarisi> {
  const oncelik = { acil: 3, sinav: 2, etkinlik: 1 } as const;
  const sonuc: Record<string, KatUyarisi> = {};
  for (const o of olaylar) {
    const kalan = gunFarki(o.tarih, simdi);
    if (kalan < 0) continue;
    const tur = o.tur === 'teslim' && kalan <= 3 ? 'acil' : o.tur === 'sinav' && kalan <= 7 ? 'sinav' : o.tur === 'etkinlik' && kalan <= 2 ? 'etkinlik' : null;
    if (tur === null) continue;
    for (const katId of o.katId === null ? katlar : [o.katId]) {
      const mevcut = sonuc[katId];
      if (mevcut === undefined || oncelik[tur] > oncelik[mevcut.tur] || (oncelik[tur] === oncelik[mevcut.tur] && kalan < mevcut.gunKaldi)) {
        sonuc[katId] = { tur, baslik: o.baslik, gunKaldi: kalan };
      }
    }
  }
  return sonuc;
}
