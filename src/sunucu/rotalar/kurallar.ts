import { kaliciyaTasi, kuralSil, kurallariOku } from '../../ogrenme/kurallar.ts';
import { DogrulamaHatasi, metin } from '../dogrula.ts';
import type { IstekBaglami, Rota } from '../http.ts';

// Adresteki çalışan adı: çözülür, 1-60 karakter olmalı. Bozuk % kodu 400 verir.
function calisanOku(ctx: IstekBaglami): string {
  let ad: string;
  try {
    ad = decodeURIComponent(ctx.eslesme[1] ?? '');
  } catch {
    throw new DogrulamaHatasi('Çalışan adı geçersiz.');
  }
  return metin(ad, 'calisan', 60);
}

// Sıra 0 tabanlıdır. Sayı değilse ya da çok büyükse bulunamaz sayılır.
function siraOku(ctx: IstekBaglami, yer: number): number {
  const n = Number(ctx.eslesme[yer]);
  if (!Number.isSafeInteger(n)) throw new DogrulamaHatasi('Kural bulunamadı.', 404);
  return n;
}

export const kuralRotalari: Rota[] = [
  {
    yontem: 'GET',
    desen: /^\/api\/kurallar\/([^/]+)$/,
    isle: async (ctx) => {
      ctx.json(200, kurallariOku(calisanOku(ctx)));
    },
  },
  {
    yontem: 'DELETE',
    desen: /^\/api\/kurallar\/([^/]+)\/(kalici|tek-seferlik)\/(\d{1,9})$/,
    isle: async (ctx) => {
      const calisan = calisanOku(ctx);
      kuralSil(calisan, ctx.eslesme[2] === 'kalici' ? 'kalici' : 'tek-seferlik', siraOku(ctx, 3));
      ctx.json(200, kurallariOku(calisan));
    },
  },
  {
    // Tek seferlik listesindeki kuralı kalıcıya çevirir.
    yontem: 'POST',
    desen: /^\/api\/kurallar\/([^/]+)\/kalici\/(\d{1,9})$/,
    isle: async (ctx) => {
      const calisan = calisanOku(ctx);
      kaliciyaTasi(calisan, siraOku(ctx, 2));
      ctx.json(200, kurallariOku(calisan));
    },
  },
];
