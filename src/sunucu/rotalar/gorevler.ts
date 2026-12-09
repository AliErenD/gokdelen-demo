import { claudeBul as claudeYoluBul } from '../../claude/bul.ts';
import type { GorevDeposu } from '../../gorevler/db.ts';
import { kapsamKontrol, odaHazirla } from '../../gorevler/servis.ts';
import type { Servis } from '../../gorevler/servis.ts';
import { gezgindeGoster, terminalAc } from '../../terminal/ac.ts';
import type { Bagimliliklar } from '../../terminal/ac.ts';
import type { Ayarlar, Gorev } from '../../tipler.ts';
import { DogrulamaHatasi, dizi, metin } from '../dogrula.ts';
import type { IstekBaglami, Rota } from '../http.ts';

const LIMIT_VARSAYILAN = 50;
const LIMIT_EN_FAZLA = 200;

function nesne(deger: unknown): Record<string, unknown> {
  if (typeof deger !== 'object' || deger === null || Array.isArray(deger)) {
    throw new DogrulamaHatasi('İstek gövdesi bir nesne olmalı.');
  }
  return deger as Record<string, unknown>;
}

function limitOku(ctx: IstekBaglami): number {
  const ham = ctx.url.searchParams.get('limit');
  if (ham === null || ham === '') return LIMIT_VARSAYILAN;
  const n = Number(ham);
  if (!Number.isInteger(n) || n < 1) throw new DogrulamaHatasi('"limit" 1 ya da daha büyük bir tam sayı olmalı.');
  return Math.min(n, LIMIT_EN_FAZLA);
}

// Adresteki id. Bozuk % kodu 500 değil 404 sonucu verir (aranan görev yoktur).
function idOku(ctx: IstekBaglami): string {
  try {
    return decodeURIComponent(ctx.eslesme[1] ?? '');
  } catch {
    throw new DogrulamaHatasi('Görev bulunamadı.', 404);
  }
}

// Testler gerçek pencere açmasın diye süreç başlatıcıyı ve yol bulucuları değiştirebilir.
export interface TerminalSecenekleri extends Bagimliliklar {
  claudeBul?: (ayarlar: Ayarlar) => string | null;
}

// Görev yoksa 404. Adresteki id'ye göre kayıtlı görevi döner.
function gorevAl(depo: GorevDeposu, ctx: IstekBaglami): Gorev {
  const g = depo.al(idOku(ctx));
  if (g === null) throw new DogrulamaHatasi('Görev bulunamadı.', 404);
  return g;
}

export function gorevRotalari(s: { servis: Servis; depo: GorevDeposu; terminal?: TerminalSecenekleri }): Rota[] {
  const { servis, depo } = s;
  const terminal = s.terminal ?? {};
  return [
    {
      yontem: 'POST',
      desen: /^\/api\/gorevler$/,
      isle: async (ctx) => {
        const g = nesne(await ctx.govde());
        const girdi: Parameters<Servis['gorevVer']>[0] = {
          odaId: metin(g.odaId, 'odaId', 100),
          calisan: metin(g.calisan, 'calisan', 100),
          metin: metin(g.metin, 'metin', 20000),
          dosyalar: g.dosyalar === undefined ? [] : dizi(g.dosyalar, 'dosyalar', 100, (v, alan) => metin(v, alan, 1000)),
        };
        if (g.model !== undefined) girdi.model = metin(g.model, 'model', 60);
        ctx.json(201, { gorev: servis.gorevVer(girdi) });
      },
    },
    {
      yontem: 'GET',
      desen: /^\/api\/gorevler$/,
      isle: async (ctx) => {
        const f: Parameters<GorevDeposu['listele']>[0] = { limit: limitOku(ctx) };
        const odaId = ctx.url.searchParams.get('odaId');
        if (odaId !== null && odaId !== '') f.odaId = odaId;
        ctx.json(200, { gorevler: depo.listele(f) });
      },
    },
    {
      yontem: 'GET',
      desen: /^\/api\/gorevler\/([^/]+)$/,
      isle: async (ctx) => {
        const gorev = depo.al(idOku(ctx));
        if (gorev === null) {
          ctx.json(404, { hata: 'Görev bulunamadı.' });
          return;
        }
        ctx.json(200, { gorev });
      },
    },
    {
      yontem: 'POST',
      desen: /^\/api\/gorevler\/([^/]+)\/devam$/,
      isle: async (ctx) => {
        const g = nesne(await ctx.govde());
        const yeni = servis.devamEt(idOku(ctx), metin(g.metin, 'metin', 20000));
        ctx.json(201, { gorev: yeni });
      },
    },
    {
      // Düzeltme notu devam mesajı olarak gider, sınıflama arka planda sürer.
      yontem: 'POST',
      desen: /^\/api\/gorevler\/([^/]+)\/duzelt$/,
      isle: async (ctx) => {
        const g = nesne(await ctx.govde());
        ctx.json(201, { gorev: servis.duzelt(idOku(ctx), metin(g.not, 'not', 20000)) });
      },
    },
    {
      yontem: 'POST',
      desen: /^\/api\/gorevler\/([^/]+)\/surdur$/,
      isle: async (ctx) => {
        ctx.json(201, { gorev: servis.surdur(idOku(ctx)) });
      },
    },
    {
      yontem: 'POST',
      desen: /^\/api\/gorevler\/([^/]+)\/iptal$/,
      isle: async (ctx) => {
        ctx.json(200, { gorev: servis.iptalEt(idOku(ctx)) });
      },
    },
    {
      // Görevin klasöründe Windows Terminal'de yeni bir Claude Code oturumu açar (ajanın oturumu sürdürülmez).
      yontem: 'POST',
      desen: /^\/api\/gorevler\/([^/]+)\/terminal$/,
      isle: async (ctx) => {
        nesne(await ctx.govde());
        const g = gorevAl(depo, ctx);
        if (g.durum === 'sirada' || g.durum === 'calisiyor') throw new DogrulamaHatasi('Görev henüz bitmedi.');
        const { bina, oda } = odaHazirla(g.odaId);
        kapsamKontrol(g, oda, 'terminalde açılamaz');
        // Claude yolu her istekte yeniden aranır, önbelleğe alınmaz.
        const claude = (terminal.claudeBul ?? claudeYoluBul)(bina.ayarlar);
        if (claude === null) throw new DogrulamaHatasi('Claude Code bulunamadı. Ayarlardan Claude yolunu gir.');
        terminalAc({ cwd: g.cwd, claude }, terminal);
        ctx.json(200, { tamam: true });
      },
    },
    {
      yontem: 'POST',
      desen: /^\/api\/gorevler\/([^/]+)\/gezgin$/,
      isle: async (ctx) => {
        nesne(await ctx.govde());
        const g = gorevAl(depo, ctx);
        if (g.ciktiDosyasi === null) throw new DogrulamaHatasi('Bu görevin çıktı dosyası yok.');
        gezgindeGoster(g.ciktiDosyasi, terminal);
        ctx.json(200, { tamam: true });
      },
    },
    {
      yontem: 'GET',
      desen: /^\/api\/ozet$/,
      isle: async (ctx) => {
        ctx.json(200, { ...depo.bugunOzet(), kota: servis.kotaDurumu() });
      },
    },
    {
      yontem: 'POST',
      desen: /^\/api\/gorevler\/([^/]+)\/yeniden$/,
      isle: async (ctx) => {
        nesne(await ctx.govde());
        ctx.json(201, { gorev: servis.yenidenDene(idOku(ctx)) });
      },
    },
  ];
}
