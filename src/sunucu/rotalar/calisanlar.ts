import { BinaHatasi, binaOku } from '../../bina/depo.ts';
import { ajanlariTara, genelAjanKlasoru, odaCalisanlari } from '../../calisanlar/tarayici.ts';
import { ARACLAR, MODELLER, yeniCalisanYaz } from '../../calisanlar/yeni.ts';
import type { YeniCalisanGirdi } from '../../calisanlar/yeni.ts';
import type { Calisan } from '../../tipler.ts';
import { DogrulamaHatasi, dizi, metin, secim } from '../dogrula.ts';
import { sunucuLogu } from '../http.ts';
import type { Rota } from '../http.ts';

function nesne(deger: unknown): Record<string, unknown> {
  if (typeof deger !== 'object' || deger === null || Array.isArray(deger)) {
    throw new DogrulamaHatasi('İstek gövdesi bir nesne olmalı.');
  }
  return deger as Record<string, unknown>;
}

export const calisanRotalari: Rota[] = [
  {
    yontem: 'GET',
    desen: /^\/api\/calisanlar$/,
    isle: async (ctx) => {
      const odaId = ctx.url.searchParams.get('odaId');
      if (odaId === null || odaId === '') throw new DogrulamaHatasi('"odaId" gerekli.');
      let oda;
      try {
        oda = binaOku().katlar.flatMap((k) => k.odalar).find((o) => o.id === odaId);
      } catch (e) {
        if (!(e instanceof BinaHatasi)) throw e;
        sunucuLogu('bina-hatasi', e.message);
        ctx.json(500, { hata: 'bina.json okunamadı. Dosyayı düzeltip sayfayı yenileyin.' });
        return;
      }
      if (oda === undefined) {
        ctx.json(404, { hata: 'Böyle bir oda yok.' });
        return;
      }
      ctx.json(200, odaCalisanlari(oda));
    },
  },
  {
    yontem: 'GET',
    desen: /^\/api\/calisanlar\/tumu$/,
    isle: async (ctx) => {
      ctx.json(200, ajanlariTara(genelAjanKlasoru(), 'genel'));
    },
  },
  {
    yontem: 'POST',
    desen: /^\/api\/calisanlar$/,
    isle: async (ctx) => {
      const g = nesne(await ctx.govde());
      const girdi: YeniCalisanGirdi = {
        ad: metin(g.ad, 'ad', 48),
        aciklama: metin(g.aciklama, 'aciklama', 300),
        talimat: metin(g.talimat, 'talimat', 20000),
        araclar: dizi(g.araclar, 'araclar', ARACLAR.length * 2, (v, alan) => secim(v, alan, ARACLAR)),
      };
      if (g.model !== undefined) girdi.model = secim(g.model, 'model', MODELLER);
      const dosya = yeniCalisanYaz(girdi);
      const calisan: Calisan = { ad: girdi.ad, aciklama: girdi.aciklama.trim(), kaynak: 'genel', dosya };
      if (girdi.model !== undefined) calisan.model = girdi.model;
      ctx.json(201, { calisan });
    },
  },
];
