// Ajan notları: biten bir görevden odadaki sıradaki ajana "gözden geçir" notu türetilir.
// Not kendiliğinden hiçbir şey çalıştırmaz. Kullanıcı onaylarsa mevcut görev yolu açılır.
import { yol } from '../yollar.ts';
import type { Gorev } from '../tipler.ts';
import { DogrulamaHatasi } from '../sunucu/dogrula.ts';
import { jsonOku, jsonYaz } from './takvim.ts';

export interface AjanNotu { gorevId: string; katId: string; odaId: string; kimden: string; kime: string; baslik: string; bitis: number; }
export interface NotKarari { gorevId: string; karar: 'onaylandi' | 'reddedildi'; yeniGorevId: string | null; zaman: number; }

export const NOT_PENCERESI_MS = 48 * 60 * 60 * 1000;
export const EN_FAZLA_NOT = 10;
const KARAR_SINIRI = 500;
export const SONUC_SINIRI = 6000;

function dosya(): string {
  return yol('veri', 'evren-notlar.json');
}

export function kararlariOku(): NotKarari[] {
  const v = jsonOku(dosya());
  if (!Array.isArray(v)) return [];
  return v.filter((k): k is NotKarari => typeof k === 'object' && k !== null && typeof (k as NotKarari).gorevId === 'string'
    && ((k as NotKarari).karar === 'onaylandi' || (k as NotKarari).karar === 'reddedildi'));
}

export function kararYaz(k: NotKarari): void {
  const liste = kararlariOku().filter((x) => x.gorevId !== k.gorevId);
  liste.push(k);
  jsonYaz(dosya(), liste.slice(-KARAR_SINIRI));
}

// Listede kimden'den sonraki ajan (sona gelince başa döner). Tek ajanlı odada not yok.
export function sonraGelenAjan(adlar: string[], kimden: string): string | null {
  const i = adlar.indexOf(kimden);
  if (i === -1 || adlar.length < 2) return null;
  return adlar[(i + 1) % adlar.length] ?? null;
}

export function notAdaylari(gorevler: Gorev[], odaAdlari: (odaId: string) => string[], kararlar: NotKarari[], simdi: number): AjanNotu[] {
  const karari = new Set(kararlar.map((k) => k.gorevId));
  // Nottan açılan görev yeniden not doğurmaz: zincir tek adımdır.
  const nottanAcilan = new Set(kararlar.map((k) => k.yeniGorevId).filter((x): x is string => x !== null));
  const sonuc: AjanNotu[] = [];
  // Her ajandan yalnız en son biten görev not adayıdır. O görev için karar verildiyse
  // ajanın daha eski görevleri yeniden öne çıkmaz.
  const bakilan = new Set<string>();
  const sirali = [...gorevler].sort((a, b) => (b.bitis ?? 0) - (a.bitis ?? 0));
  for (const g of sirali) {
    if (sonuc.length >= EN_FAZLA_NOT) break;
    if (g.durum !== 'bitti' || g.panelId !== null || g.ustGorevId !== null || g.bitis === null) continue;
    const ajan = `${g.odaId}\u0000${g.calisan}`;
    if (bakilan.has(ajan)) continue;
    bakilan.add(ajan);
    if (simdi - g.bitis > NOT_PENCERESI_MS || karari.has(g.id) || nottanAcilan.has(g.id)) continue;
    const kime = sonraGelenAjan(odaAdlari(g.odaId), g.calisan);
    if (kime === null) continue;
    sonuc.push({ gorevId: g.id, katId: g.katId, odaId: g.odaId, kimden: g.calisan, kime, baslik: g.baslik, bitis: g.bitis });
  }
  return sonuc;
}

export function notMetni(not: AjanNotu, sonuc: string): string {
  const kirpik = sonuc.length > SONUC_SINIRI ? `${sonuc.slice(0, SONUC_SINIRI)}\n[sonuç kısaltıldı]` : sonuc;
  return `${not.kimden} sana bir not bıraktı: "${not.baslik}" görevinin sonucunu gözden geçir. Eksik, hatalı ya da belirsiz yerleri madde madde yaz, doğru olanları kısaca onayla.\n\n${not.kimden} adlı ajanın sonucu:\n${kirpik}`;
}

export function notBul(gorevler: Gorev[], odaAdlari: (odaId: string) => string[], gorevId: string, simdi: number): { not: AjanNotu; gorev: Gorev } {
  const not = notAdaylari(gorevler, odaAdlari, kararlariOku(), simdi).find((n) => n.gorevId === gorevId);
  const gorev = gorevler.find((g) => g.id === gorevId);
  if (not === undefined || gorev === undefined) throw new DogrulamaHatasi('Not bulunamadı ya da süresi geçti.', 404);
  return { not, gorev };
}
