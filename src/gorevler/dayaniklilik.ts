import type { CalistirSonuc } from '../tipler.ts';

// Hata sınıfları. kota: Claude kullanım sınırı doldu, kuyruk sıfırlanma saatine kadar durur ve görev
// yeniden sıraya girer. gecici: ağ ya da sunucu kaynaklı, kısa bir beklemeden sonra en çok
// GECICI_DENEME_SINIRI kez yeniden denenir. kalici: bütçe, zaman aşımı, güvenlik durdurması ve
// Claude'un kendi hatası; yeniden denenmez. iptal: kullanıcı durdurdu.
export type HataSinifi = 'kota' | 'gecici' | 'kalici' | 'iptal';

export const GECICI_DENEME_SINIRI = 2;
export const KOTA_DENEME_SINIRI = 3;
// Birinci ve ikinci yeniden deneme öncesi bekleme (ms).
export const GECICI_BEKLEMELER = [5000, 20000] as const;
// Sıfırlanma saati gelmezse kuyruk bu kadar bekler.
export const KOTA_VARSAYILAN_BEKLEME_MS = 15 * 60000;

const GECICI_DESEN = /overloaded|\b529\b|\b50[0234]\b|ECONNRESET|ETIMEDOUT|ECONNREFUSED|EAI_AGAIN|socket hang up|fetch failed|network|Connection error/i;
const KOTA_DESEN = /usage limit|rate limit|limit reached/i;

export function hataSinifi(r: CalistirSonuc): HataSinifi {
  if (r.durum === 'bitti') return 'kalici';
  if (r.hataMesaji === 'Görev iptal edildi.') return 'iptal';
  if (r.kota?.durum === 'rejected') return 'kota';
  if (r.guvenlik === true || r.durum === 'zamanAsimi') return 'kalici';
  const metin = `${r.hataMesaji ?? ''}\n${r.metin}`;
  if (r.hataMesaji === 'Görev bütçesi aşıldı.') return 'kalici';
  if (KOTA_DESEN.test(metin)) return 'kota';
  if (GECICI_DESEN.test(metin)) return 'gecici';
  return 'kalici';
}

export interface KotaDurumu {
  // Son rate_limit_event durumu: allowed, allowed_warning, rejected.
  durum: string;
  sifirlanma: number | null;
  // Kuyruk bu zamana kadar yeni görev başlatmaz. Duraklama yoksa null.
  duraklamaBitis: number | null;
}

export function bosKota(): KotaDurumu {
  return { durum: 'allowed', sifirlanma: null, duraklamaBitis: null };
}
