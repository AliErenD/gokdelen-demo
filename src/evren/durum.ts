// Evrenin durumu görev geçmişinden hesaplanır. Rastgele değer yoktur, Claude çağrılmaz.
import type { Gorev } from '../tipler.ts';

export type Ruh = 'neseli' | 'sakin' | 'yorgun' | 'uzgun';
export type Kidem = 'Stajyer' | 'Uzman' | 'Kıdemli' | 'Usta';
export type Hal = 'yeni' | 'aktif' | 'izinde';

export interface AjanDurumu {
  odaId: string;
  katId: string;
  ad: string;
  ruh: Ruh;
  enerji: number;
  kidem: Kidem;
  hal: Hal;
  toplamBitti: number;
  bugun: number;
  sonGorevMs: number | null;
}

const GUN_MS = 24 * 60 * 60 * 1000;
export const IZIN_GUNU = 30;
export const KIDEM_ESIKLERI: Array<[number, Kidem]> = [[50, 'Usta'], [20, 'Kıdemli'], [5, 'Uzman'], [0, 'Stajyer']];

export function kidemBul(bitti: number): Kidem {
  for (const [esik, ad] of KIDEM_ESIKLERI) if (bitti >= esik) return ad;
  return 'Stajyer';
}

export function gunBasi(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function anahtar(odaId: string, ad: string): string {
  return `${odaId}\u0000${ad}`;
}

// Kurallar sırayla bakılır: önce üzüntü (son 7 günde hata çoğunlukta), sonra yorgunluk
// (bugün 4+ görev), sonra neşe (son 7 günde 3+ başarı, hiç hata yok).
export function ruhBul(bugun: number, yediGunBitti: number, yediGunHata: number): Ruh {
  if (yediGunHata >= 2 && yediGunHata > yediGunBitti) return 'uzgun';
  if (bugun >= 4) return 'yorgun';
  if (yediGunBitti >= 3 && yediGunHata === 0) return 'neseli';
  return 'sakin';
}

export function ajanDurumlari(gorevler: Gorev[], simdi: number): AjanDurumu[] {
  const bugunBasi = gunBasi(simdi);
  const yediGunOnce = simdi - 7 * GUN_MS;
  const harita = new Map<string, { katId: string; odaId: string; ad: string; bitti: number; bugun: number; b7: number; h7: number; son: number | null }>();
  for (const g of gorevler) {
    const k = anahtar(g.odaId, g.calisan);
    let s = harita.get(k);
    if (s === undefined) {
      s = { katId: g.katId, odaId: g.odaId, ad: g.calisan, bitti: 0, bugun: 0, b7: 0, h7: 0, son: null };
      harita.set(k, s);
    }
    if (g.durum === 'bitti') s.bitti += 1;
    if (g.olusturma >= bugunBasi) s.bugun += 1;
    if (g.olusturma >= yediGunOnce) {
      if (g.durum === 'bitti') s.b7 += 1;
      if (g.durum === 'hata' || g.durum === 'kesildi') s.h7 += 1;
    }
    if (s.son === null || g.olusturma > s.son) s.son = g.olusturma;
  }
  const sonuc: AjanDurumu[] = [];
  for (const s of harita.values()) {
    const izinde = s.son !== null && simdi - s.son > IZIN_GUNU * GUN_MS;
    sonuc.push({
      odaId: s.odaId,
      katId: s.katId,
      ad: s.ad,
      ruh: izinde ? 'sakin' : ruhBul(s.bugun, s.b7, s.h7),
      enerji: Math.max(10, Math.min(100, 100 - s.bugun * 15)),
      kidem: kidemBul(s.bitti),
      hal: izinde ? 'izinde' : 'aktif',
      toplamBitti: s.bitti,
      bugun: s.bugun,
      sonGorevMs: s.son,
    });
  }
  return sonuc;
}

// Kattaki en sık "sakin dışı" ruh. Eşitlikte üzgün > yorgun > neşeli. Hiçbiri yoksa sakin.
export function katRuhu(ajanlar: AjanDurumu[]): Ruh {
  const sayi: Record<Ruh, number> = { neseli: 0, sakin: 0, yorgun: 0, uzgun: 0 };
  for (const a of ajanlar) if (a.hal === 'aktif') sayi[a.ruh] += 1;
  let en: Ruh = 'sakin';
  for (const r of ['uzgun', 'yorgun', 'neseli'] as const) {
    if (sayi[r] > 0 && (en === 'sakin' || sayi[r] > sayi[en])) en = r;
  }
  return en;
}
