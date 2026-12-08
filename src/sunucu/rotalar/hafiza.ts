// Kat hafızası (kat-hafizasi.md) okuma ve kaydetme rotaları (I-03).
// Metin içeriği asla loglara yazılmaz.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { binaOku } from '../../bina/depo.ts';
import { yol } from '../../yollar.ts';
import { DogrulamaHatasi } from '../dogrula.ts';
import type { Rota } from '../http.ts';

const ID_DESENI = /^[a-z0-9-]{2,40}$/;
export const HAFIZA_SINIRI = 12000;

function katDogrula(katId: string): string {
  if (!ID_DESENI.test(katId)) throw new DogrulamaHatasi('Kat kimliği geçersiz.', 400);
  const bina = binaOku();
  if (!bina.katlar.some((k) => k.id === katId)) throw new DogrulamaHatasi('Bu kat bulunamadı.', 404);
  return yol('bina', 'katlar', katId, 'kat-hafizasi.md');
}

function hafizaOku(dosya: string): string {
  try {
    return readFileSync(dosya, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw e;
  }
}

function hafizaYaz(dosya: string, metin: string): void {
  mkdirSync(dirname(dosya), { recursive: true });
  const gecici = `${dosya}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(gecici, metin, 'utf8');
  renameSync(gecici, dosya);
}

export const hafizaRotalari: Rota[] = [
  {
    yontem: 'GET',
    desen: /^\/api\/katlar\/([^/]+)\/hafiza$/,
    isle: async (ctx) => {
      const katId = decodeURIComponent(ctx.eslesme[1] ?? '');
      const dosya = katDogrula(katId);
      const metin = hafizaOku(dosya);
      ctx.json(200, { katId, metin, sinir: HAFIZA_SINIRI });
    },
  },
  {
    yontem: 'PUT',
    desen: /^\/api\/katlar\/([^/]+)\/hafiza$/,
    isle: async (ctx) => {
      const katId = decodeURIComponent(ctx.eslesme[1] ?? '');
      const dosya = katDogrula(katId);
      const govde = await ctx.govde();
      if (typeof govde !== 'object' || govde === null || typeof (govde as { metin?: unknown }).metin !== 'string') {
        throw new DogrulamaHatasi('"metin" metin olmalı.', 400);
      }
      const metin = (govde as { metin: string }).metin;
      if (metin.length > HAFIZA_SINIRI) {
        throw new DogrulamaHatasi(`Kat hafızası en fazla ${HAFIZA_SINIRI} karakter olabilir.`, 400);
      }
      hafizaYaz(dosya, metin);
      ctx.json(200, { tamam: true, katId, karakterSayisi: metin.length });
    },
  },
];
