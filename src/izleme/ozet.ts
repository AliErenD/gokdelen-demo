// Kontrol Merkezi özeti. Görev listesinden saf olarak hesaplanır, Claude çağırmaz.
// Görev metni, sonuç ve çalışma klasörü özete bilerek girmez: bu ekran yalnız durum gösterir.
import type { Gorev, GorevDurumu } from '../tipler.ts';

export interface AktifGorev {
  id: string;
  katId: string;
  odaId: string;
  calisan: string;
  baslik: string;
  durum: 'calisiyor' | 'sirada';
  olusturma: number;
  baslama: number | null;
  // Çalışan görevde başladığından, sıradaki görevde sıraya girdiğinden beri geçen süre.
  sureMs: number;
  panelId: string | null;
}

export interface AjanIstatistigi {
  ad: string;
  toplam: number;
  calisiyor: number;
  sirada: number;
  bitti: number;
  hata: number;
  kesildi: number;
  ortSureMs: number | null; // yalnız bitti olan ve başlama/bitiş zamanı olan görevlerden
  token: number;
  maliyetUsd: number;
  sonIs: number; // en son olay zamanı (eklenme, başlama ya da bitiş)
}

export type OlayTuru = 'eklendi' | 'basladi' | 'bitti' | 'hata' | 'kesildi';

export interface IzlemeOlayi {
  zaman: number;
  tur: OlayTuru;
  gorevId: string;
  calisan: string;
  odaId: string;
  baslik: string;
}

// Sahibinden iş bekleyen görev: hata ile bitti ya da yarıda kesildi, ardından devam, sürdürme ya da
// yeniden deneme görevi açılmadı.
export interface BekleyenGorev {
  id: string;
  calisan: string;
  odaId: string;
  baslik: string;
  durum: 'hata' | 'kesildi';
  zaman: number;
}

// Başarı oranı kesilen görevleri saymaz. p95, 20'den az biten görevde güvenilir olmadığı için null.
export interface Olcumler {
  basariOrani: number | null;
  p50SureMs: number | null;
  p95SureMs: number | null;
  basariliGorevBasinaUsd: number | null;
  onbellekPayi: number | null;
}

export interface IzlemeOzeti {
  simdi: number;
  esZamanliSinir: number;
  sayilar: Record<GorevDurumu, number> & { toplam: number };
  aktif: AktifGorev[];
  ajanlar: AjanIstatistigi[];
  olaylar: IzlemeOlayi[];
  bekleyen: BekleyenGorev[];
  olcumler: Olcumler;
}

export const OLAY_SINIRI = 40;
export const BEKLEYEN_SINIRI = 20;
export const P95_EN_AZ = 20;

// En yakın sıra yöntemi: sıralı listede ceil(p * n). öğe.
export function yuzdelik(sirali: number[], p: number): number | null {
  if (sirali.length === 0) return null;
  const i = Math.min(sirali.length, Math.max(1, Math.ceil(p * sirali.length))) - 1;
  return sirali[i] ?? null;
}

function olcumHesapla(gorevler: Gorev[]): Olcumler {
  const biten = gorevler.filter((g) => g.durum === 'bitti');
  const hata = gorevler.filter((g) => g.durum === 'hata').length;
  const sureler = biten.filter((g) => g.baslama !== null && g.bitis !== null).map((g) => Math.max(0, (g.bitis ?? 0) - (g.baslama ?? 0))).sort((a, b) => a - b);
  let maliyet = 0;
  let okuma = 0;
  let girdiToplam = 0;
  for (const g of gorevler) {
    maliyet += g.maliyetUsd ?? 0;
    okuma += g.kullanim.onbellekOkuma;
    girdiToplam += g.kullanim.girdi + g.kullanim.onbellekYazma + g.kullanim.onbellekOkuma;
  }
  return {
    basariOrani: biten.length + hata === 0 ? null : biten.length / (biten.length + hata),
    p50SureMs: yuzdelik(sureler, 0.5),
    p95SureMs: sureler.length < P95_EN_AZ ? null : yuzdelik(sureler, 0.95),
    basariliGorevBasinaUsd: biten.length === 0 ? null : maliyet / biten.length,
    onbellekPayi: girdiToplam === 0 ? null : okuma / girdiToplam,
  };
}

function bekleyenler(gorevler: Gorev[]): BekleyenGorev[] {
  const devamEdilen = new Set(gorevler.map((g) => g.ustGorevId).filter((id): id is string => id !== null));
  // Devam görevinin ustGorevId'si zincirin köküdür; kesilen ya da hatalı bir devam görevinin
  // ardından açılan görev de aynı köke bağlanır. Bu yüzden ayrıca daha yeni kardeş aranır.
  const sonKardes = new Map<string, number>();
  for (const g of gorevler) {
    const kok = g.ustGorevId ?? g.id;
    sonKardes.set(kok, Math.max(sonKardes.get(kok) ?? 0, g.olusturma));
  }
  return gorevler
    .filter((g) => (g.durum === 'hata' || g.durum === 'kesildi') && g.panelId === null)
    .filter((g) => !devamEdilen.has(g.id) && (sonKardes.get(g.ustGorevId ?? g.id) ?? 0) <= g.olusturma)
    .map((g): BekleyenGorev => ({ id: g.id, calisan: g.calisan, odaId: g.odaId, baslik: g.baslik, durum: g.durum === 'hata' ? 'hata' : 'kesildi', zaman: g.bitis ?? g.olusturma }))
    .sort((x, y) => y.zaman - x.zaman)
    .slice(0, BEKLEYEN_SINIRI);
}

function tokenTopla(g: Gorev): number {
  const k = g.kullanim;
  return k.girdi + k.cikti + k.onbellekYazma + k.onbellekOkuma;
}

function aktifeCevir(g: Gorev, simdi: number): AktifGorev {
  const calisiyor = g.durum === 'calisiyor';
  const bas = calisiyor ? (g.baslama ?? g.olusturma) : g.olusturma;
  return {
    id: g.id, katId: g.katId, odaId: g.odaId, calisan: g.calisan, baslik: g.baslik,
    durum: calisiyor ? 'calisiyor' : 'sirada', olusturma: g.olusturma, baslama: g.baslama,
    sureMs: Math.max(0, simdi - bas), panelId: g.panelId,
  };
}

function olaylariCikar(g: Gorev): IzlemeOlayi[] {
  const temel = { gorevId: g.id, calisan: g.calisan, odaId: g.odaId, baslik: g.baslik };
  const liste: IzlemeOlayi[] = [{ ...temel, zaman: g.olusturma, tur: 'eklendi' }];
  if (g.baslama !== null) liste.push({ ...temel, zaman: g.baslama, tur: 'basladi' });
  if (g.bitis !== null && (g.durum === 'bitti' || g.durum === 'hata' || g.durum === 'kesildi')) {
    liste.push({ ...temel, zaman: g.bitis, tur: g.durum });
  }
  return liste;
}

const SIRA: Record<OlayTuru, number> = { bitti: 3, hata: 3, kesildi: 3, basladi: 2, eklendi: 1 };

export function izlemeOzeti(gorevler: Gorev[], s: { simdi: number; esZamanliSinir: number }): IzlemeOzeti {
  const sayilar = { sirada: 0, calisiyor: 0, bitti: 0, hata: 0, kesildi: 0, toplam: 0 };
  const ajanlar = new Map<string, AjanIstatistigi & { sureToplam: number; sureAdet: number }>();
  const olaylar: IzlemeOlayi[] = [];

  for (const g of gorevler) {
    if (g.durum in sayilar) sayilar[g.durum] += 1;
    sayilar.toplam += 1;

    let a = ajanlar.get(g.calisan);
    if (a === undefined) {
      a = { ad: g.calisan, toplam: 0, calisiyor: 0, sirada: 0, bitti: 0, hata: 0, kesildi: 0, ortSureMs: null, token: 0, maliyetUsd: 0, sonIs: 0, sureToplam: 0, sureAdet: 0 };
      ajanlar.set(g.calisan, a);
    }
    a.toplam += 1;
    if (g.durum in sayilar) a[g.durum] += 1;
    a.token += tokenTopla(g);
    a.maliyetUsd += g.maliyetUsd ?? 0;
    a.sonIs = Math.max(a.sonIs, g.olusturma, g.baslama ?? 0, g.bitis ?? 0);
    if (g.durum === 'bitti' && g.baslama !== null && g.bitis !== null) {
      a.sureToplam += Math.max(0, g.bitis - g.baslama);
      a.sureAdet += 1;
    }
    olaylar.push(...olaylariCikar(g));
  }

  const aktifler = gorevler.filter((g) => g.durum === 'calisiyor' || g.durum === 'sirada');
  const calisanlar = aktifler.filter((g) => g.durum === 'calisiyor').sort((x, y) => (x.baslama ?? x.olusturma) - (y.baslama ?? y.olusturma));
  const siradakiler = aktifler.filter((g) => g.durum === 'sirada').sort((x, y) => x.olusturma - y.olusturma);

  olaylar.sort((x, y) => y.zaman - x.zaman || SIRA[y.tur] - SIRA[x.tur]);

  return {
    simdi: s.simdi,
    esZamanliSinir: s.esZamanliSinir,
    sayilar,
    aktif: [...calisanlar, ...siradakiler].map((g) => aktifeCevir(g, s.simdi)),
    ajanlar: [...ajanlar.values()]
      .map(({ sureToplam, sureAdet, ...a }) => ({ ...a, ortSureMs: sureAdet === 0 ? null : Math.round(sureToplam / sureAdet) }))
      .sort((x, y) => y.toplam - x.toplam || y.sonIs - x.sonIs),
    olaylar: olaylar.slice(0, OLAY_SINIRI),
    bekleyen: bekleyenler(gorevler),
    olcumler: olcumHesapla(gorevler),
  };
}
