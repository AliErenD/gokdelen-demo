import { binaOku, binaYaz, BinaHatasi, klasorDurumu } from '../../bina/depo.ts';
import { binaDogrula } from '../../bina/sema.ts';
import { sunucuLogu } from '../http.ts';
import type { IstekBaglami, Rota } from '../http.ts';

function binaHatasiCevabi(ctx: IstekBaglami, e: unknown): void {
  if (!(e instanceof BinaHatasi)) throw e;
  sunucuLogu('bina-hatasi', e.message);
  ctx.json(500, { hata: 'bina.json okunamadı. Dosyayı düzeltip sayfayı yenileyin.' });
}

export const binaRotalari: Rota[] = [
  {
    yontem: 'GET',
    desen: /^\/api\/bina$/,
    isle: async (ctx) => {
      try {
        const bina = binaOku();
        ctx.json(200, { bina, klasorDurumu: klasorDurumu(bina) });
      } catch (e) {
        binaHatasiCevabi(ctx, e);
      }
    },
  },
  {
    yontem: 'PUT',
    desen: /^\/api\/bina$/,
    isle: async (ctx) => {
      const sonuc = binaDogrula(await ctx.govde());
      if ('hatalar' in sonuc) {
        ctx.json(400, { hata: 'Bina geçersiz, ayrıntı hatalar listesinde.', hatalar: sonuc.hatalar });
        return;
      }
      try {
        binaYaz(sonuc.bina);
        ctx.json(200, { bina: sonuc.bina, klasorDurumu: klasorDurumu(sonuc.bina) });
      } catch (e) {
        binaHatasiCevabi(ctx, e);
      }
    },
  },
];
