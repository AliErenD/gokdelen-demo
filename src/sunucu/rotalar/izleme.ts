// Kontrol Merkezi ucu. Yalnız okur; görev başlatmaz, Claude çağırmaz.
// Anahtar kontrolü http.ts'te /api/* için rota eşleşmesinden önce yapılır.
import type { GorevDeposu } from '../../gorevler/db.ts';
import type { KotaDurumu } from '../../gorevler/dayaniklilik.ts';
import { izlemeOzeti } from '../../izleme/ozet.ts';
import type { Rota } from '../http.ts';

// İstatistikler son 1000 görevden hesaplanır; kişisel kullanımda bu aylarca iş demektir.
export const IZLEME_PENCERESI = 1000;

export function izlemeRotalari(s: { depo: GorevDeposu; esZamanliSinir: () => number; saat?: () => number; kota?: () => KotaDurumu }): Rota[] {
  const saat = s.saat ?? Date.now;
  function sinir(): number {
    try {
      const n = s.esZamanliSinir();
      return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 1;
    } catch {
      // Bina okunamazsa kuyruk da tek tek çalışır (Kuyruk sınıfı aynı varsayımı yapar).
      return 1;
    }
  }
  return [
    {
      yontem: 'GET',
      desen: /^\/api\/izleme$/,
      isle: async (ctx) => {
        const gorevler = s.depo.listele({ limit: IZLEME_PENCERESI });
        ctx.json(200, { izleme: izlemeOzeti(gorevler, { simdi: saat(), esZamanliSinir: sinir() }), bugun: s.depo.bugunOzet(), kota: s.kota?.() ?? null });
      },
    },
  ];
}
