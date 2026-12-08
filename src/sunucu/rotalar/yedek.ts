// Bina, kat hafızaları ve kalıcı kurallar için tek dosya JSON yedekleme ve geri yükleme.
// Hiçbir yedek içeriği loga yazılmaz; her dosya atomik geçici adla kaydedilir.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { binaOku, binaYaz, klasorDurumu } from '../../bina/depo.ts';
import { binaDogrula } from '../../bina/sema.ts';
import { DogrulamaHatasi } from '../dogrula.ts';
import type { Rota } from '../http.ts';
import { yol } from '../../yollar.ts';

const HAFIZA_SINIRI = 12000;
const KURAL_SINIRI = 50000;
const DOSYA_AD_DESENI = /^[a-zA-Z0-9._ -]{1,80}$/;

function atomikYaz(hedef: string, icerik: string): void {
  mkdirSync(dirname(hedef), { recursive: true });
  const gecici = `${hedef}.${randomBytes(4).toString('hex')}.tmp`;
  writeFileSync(gecici, icerik, 'utf8');
  renameSync(gecici, hedef);
}

// CON, NUL, COM1 gibi Windows aygıt adları dosya adı olarak kullanılamaz.
const AYGIT_ADI_DESENI = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])(\.|$)/i;

function guvenliDosyaAdiMi(ad: string): boolean {
  return DOSYA_AD_DESENI.test(ad) && !ad.includes('..') && !AYGIT_ADI_DESENI.test(ad) && !/[. ]$/.test(ad);
}

export const yedekRotalari: Rota[] = [
  {
    yontem: 'GET',
    desen: /^\/api\/yedek$/,
    isle: async (ctx) => {
      const bina = binaOku();
      const hafizalar: Record<string, string> = {};
      for (const kat of bina.katlar) {
        const dosya = yol('bina', 'katlar', kat.id, 'kat-hafizasi.md');
        if (existsSync(dosya)) {
          try {
            hafizalar[kat.id] = readFileSync(dosya, 'utf8');
          } catch {
            // Okunamayan dosya atlanır.
          }
        }
      }
      const kurallar: Record<string, string> = {};
      const kurallarKok = yol('bina', 'kurallar');
      if (existsSync(kurallarKok)) {
        for (const ad of readdirSync(kurallarKok)) {
          if (!ad.endsWith('.md')) continue;
          const anahtar = ad.slice(0, -3);
          if (!guvenliDosyaAdiMi(anahtar)) continue;
          try {
            kurallar[anahtar] = readFileSync(join(kurallarKok, ad), 'utf8');
          } catch {
            // Okunamayan dosya atlanır.
          }
        }
      }
      ctx.json(200, { surum: 1, tarih: new Date().toISOString(), bina, hafizalar, kurallar });
    },
  },
  {
    yontem: 'POST',
    desen: /^\/api\/yedek$/,
    isle: async (ctx) => {
      const govde = await ctx.govde();
      if (typeof govde !== 'object' || govde === null || Array.isArray(govde)) {
        throw new DogrulamaHatasi('Yedek dosyası geçerli bir JSON nesnesi olmalı.');
      }
      const kayit = govde as Record<string, unknown>;
      const dogrulama = binaDogrula(kayit.bina);
      if ('hatalar' in dogrulama) {
        ctx.json(400, { hata: dogrulama.hatalar[0] ?? 'Yedekteki bina verisi geçersiz.', hatalar: dogrulama.hatalar });
        return;
      }
      const katIdleri = new Set(dogrulama.bina.katlar.map((k) => k.id));

      const hafizaGirdi = kayit.hafizalar ?? {};
      if (typeof hafizaGirdi !== 'object' || hafizaGirdi === null || Array.isArray(hafizaGirdi)) {
        throw new DogrulamaHatasi('"hafizalar" nesne olmalı.');
      }
      const kuralGirdi = kayit.kurallar ?? {};
      if (typeof kuralGirdi !== 'object' || kuralGirdi === null || Array.isArray(kuralGirdi)) {
        throw new DogrulamaHatasi('"kurallar" nesne olmalı.');
      }

      const yazilacakHafiza: Array<[string, string]> = [];
      for (const [katId, metin] of Object.entries(hafizaGirdi as Record<string, unknown>)) {
        if (!katIdleri.has(katId)) continue;
        if (typeof metin !== 'string' || metin.length > HAFIZA_SINIRI) {
          throw new DogrulamaHatasi(`Kat hafızası geçersiz veya ${HAFIZA_SINIRI} karakteri aşıyor.`);
        }
        yazilacakHafiza.push([katId, metin]);
      }

      const yazilacakKural: Array<[string, string]> = [];
      for (const [ad, metin] of Object.entries(kuralGirdi as Record<string, unknown>)) {
        if (!guvenliDosyaAdiMi(ad)) throw new DogrulamaHatasi('Yedekte geçersiz kural dosya adı var.');
        if (typeof metin !== 'string' || metin.length > KURAL_SINIRI) {
          throw new DogrulamaHatasi('Kural metni geçersiz veya çok uzun.');
        }
        yazilacakKural.push([ad, metin]);
      }

      binaYaz(dogrulama.bina);
      for (const [katId, metin] of yazilacakHafiza) atomikYaz(yol('bina', 'katlar', katId, 'kat-hafizasi.md'), metin);
      for (const [ad, metin] of yazilacakKural) atomikYaz(yol('bina', 'kurallar', `${ad}.md`), metin);

      ctx.json(200, {
        bina: dogrulama.bina,
        klasorDurumu: klasorDurumu(dogrulama.bina),
        geriYuklenen: { hafiza: yazilacakHafiza.length, kural: yazilacakKural.length },
      });
    },
  },
];
