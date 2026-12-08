import type { PanelServisi } from '../../toplanti/panel.ts';
import type { PanelGirdisi } from '../../toplanti/panel.ts';
import { DogrulamaHatasi, dizi, metin } from '../dogrula.ts';
import type { IstekBaglami, Rota } from '../http.ts';

function nesne(deger: unknown): Record<string, unknown> {
  if (typeof deger !== 'object' || deger === null || Array.isArray(deger)) {
    throw new DogrulamaHatasi('İstek gövdesi bir nesne olmalı.');
  }
  return deger as Record<string, unknown>;
}

// Adresteki id. Bozuk % kodu 404 verir (aranan panel yoktur).
function idOku(ctx: IstekBaglami): string {
  try {
    return decodeURIComponent(ctx.eslesme[1] ?? '');
  } catch {
    throw new DogrulamaHatasi('Panel bulunamadı.', 404);
  }
}

// Üye sayısı (2-6) ve çalışanların odada olması panel katmanında denetlenir. Burada yalnız biçim.
export function panelRotalari(s: { panel: PanelServisi }): Rota[] {
  const { panel } = s;
  return [
    {
      yontem: 'POST',
      desen: /^\/api\/paneller$/,
      isle: async (ctx) => {
        const g = nesne(await ctx.govde());
        const girdi: PanelGirdisi = {
          odaId: metin(g.odaId, 'odaId', 100),
          calisanlar: dizi(g.calisanlar, 'calisanlar', 20, (v, alan) => metin(v, alan, 100)),
          metin: metin(g.metin, 'metin', 20000),
          dosyalar: g.dosyalar === undefined ? [] : dizi(g.dosyalar, 'dosyalar', 100, (v, alan) => metin(v, alan, 1000)),
        };
        if (g.ozetleyici !== undefined) girdi.ozetleyici = metin(g.ozetleyici, 'ozetleyici', 100);
        ctx.json(201, panel.panelBaslat(girdi));
      },
    },
    {
      yontem: 'GET',
      desen: /^\/api\/paneller\/([^/]+)$/,
      isle: async (ctx) => {
        const p = panel.panelAl(idOku(ctx));
        if (p === null) {
          ctx.json(404, { hata: 'Panel bulunamadı.' });
          return;
        }
        ctx.json(200, p);
      },
    },
  ];
}
