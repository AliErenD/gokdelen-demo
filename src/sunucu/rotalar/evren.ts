// Yaşayan evren uçları. Hiçbiri kendiliğinden Claude çağırmaz. Yalnız not onayı,
// mevcut görev yolu (servis.gorevVer) ile yeni bir görev açar.
import { binaOku } from '../../bina/depo.ts';
import { odaCalisanlari } from '../../calisanlar/tarayici.ts';
import { ajanDurumlari, katRuhu } from '../../evren/durum.ts';
import { gunlukYaz } from '../../evren/gunluk.ts';
import { kararYaz, kararlariOku, notAdaylari, notBul, notMetni } from '../../evren/notlar.ts';
import { sehirDurumu, sehirOku, sehirYaz } from '../../evren/sehir.ts';
import { katUyarilari, olayEkle, olaySil, takvimOku, tarihGecerli } from '../../evren/takvim.ts';
import type { GorevDeposu } from '../../gorevler/db.ts';
import type { Servis } from '../../gorevler/servis.ts';
import type { Bina, Gorev } from '../../tipler.ts';
import { DogrulamaHatasi } from '../dogrula.ts';
import type { IstekBaglami, Rota } from '../http.ts';

// Kişisel kullanım için yeter. Daha eski görevler kıdem sayımına girmez.
const GOREV_PENCERESI = 5000;
const KIMLIK_DESENI = /^[A-Za-z0-9-]{1,64}$/;

function gorevler(depo: GorevDeposu): Gorev[] {
  return depo.listele({ limit: GOREV_PENCERESI });
}

function odaAdlariKur(bina: Bina): (odaId: string) => string[] {
  const onbellek = new Map<string, string[]>();
  return (odaId) => {
    const mevcut = onbellek.get(odaId);
    if (mevcut !== undefined) return mevcut;
    const oda = bina.katlar.flatMap((k) => k.odalar).find((o) => o.id === odaId);
    const adlar = oda === undefined ? [] : odaCalisanlari(oda).calisanlar.map((c) => c.ad);
    onbellek.set(odaId, adlar);
    return adlar;
  };
}

function bugunTarihi(simdi: number): string {
  const d = new Date(simdi);
  const iki = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
}

function kimlik(ctx: IstekBaglami): string {
  let ham = '';
  try {
    ham = decodeURIComponent(ctx.eslesme[1] ?? '');
  } catch {
    throw new DogrulamaHatasi('Bulunamadı.', 404);
  }
  if (!KIMLIK_DESENI.test(ham)) throw new DogrulamaHatasi('Bulunamadı.', 404);
  return ham;
}

export function evrenRotalari(s: { servis: Servis; depo: GorevDeposu; saat?: () => number }): Rota[] {
  const { servis, depo } = s;
  const saat = s.saat ?? Date.now;
  return [
    {
      yontem: 'GET',
      desen: /^\/api\/evren$/,
      isle: async (ctx) => {
        const simdi = saat();
        const bina = binaOku();
        const liste = gorevler(depo);
        const ajanlar = ajanDurumlari(liste, simdi);
        const katIdleri = bina.katlar.map((k) => k.id);
        const uyarilar = katUyarilari(takvimOku(), katIdleri, simdi);
        const katlar: Record<string, unknown> = {};
        for (const id of katIdleri) {
          katlar[id] = { ruh: katRuhu(ajanlar.filter((a) => a.katId === id)), uyari: uyarilar[id] ?? null };
        }
        const notlar = notAdaylari(liste, odaAdlariKur(bina), kararlariOku(), simdi);
        ctx.json(200, { simdi, ajanlar, katlar, notlar, sehir: sehirDurumu(simdi) });
      },
    },
    {
      yontem: 'GET',
      desen: /^\/api\/evren\/gunluk$/,
      isle: async (ctx) => {
        const ham = ctx.url.searchParams.get('tarih');
        const tarih = ham === null || ham === '' ? bugunTarihi(saat()) : ham;
        if (!tarihGecerli(tarih)) throw new DogrulamaHatasi('"tarih" YYYY-AA-GG biçiminde olmalı.');
        const bina = binaOku();
        const katAdlari = new Map(bina.katlar.map((k) => [k.id, k.ad]));
        ctx.json(200, { gunluk: gunlukYaz(gorevler(depo), tarih, katAdlari, takvimOku()) });
      },
    },
    {
      yontem: 'GET',
      desen: /^\/api\/evren\/takvim$/,
      isle: async (ctx) => ctx.json(200, { olaylar: takvimOku() }),
    },
    {
      yontem: 'POST',
      desen: /^\/api\/evren\/takvim$/,
      isle: async (ctx) => {
        const katlar = binaOku().katlar.map((k) => k.id);
        ctx.json(201, { olay: olayEkle(await ctx.govde(), katlar) });
      },
    },
    {
      yontem: 'DELETE',
      desen: /^\/api\/evren\/takvim\/([^/]+)$/,
      isle: async (ctx) => {
        olaySil(kimlik(ctx));
        ctx.json(200, { tamam: true });
      },
    },
    {
      yontem: 'GET',
      desen: /^\/api\/evren\/sehir$/,
      isle: async (ctx) => ctx.json(200, { projeler: sehirOku() }),
    },
    {
      yontem: 'PUT',
      desen: /^\/api\/evren\/sehir$/,
      isle: async (ctx) => ctx.json(200, { projeler: sehirYaz(await ctx.govde()) }),
    },
    {
      yontem: 'POST',
      desen: /^\/api\/evren\/notlar\/([^/]+)\/onayla$/,
      isle: async (ctx) => {
        await ctx.govde();
        const { not, gorev } = notBul(gorevler(depo), odaAdlariKur(binaOku()), kimlik(ctx), saat());
        const yeni = servis.gorevVer({ odaId: not.odaId, calisan: not.kime, metin: notMetni(not, gorev.sonuc), dosyalar: [] });
        kararYaz({ gorevId: not.gorevId, karar: 'onaylandi', yeniGorevId: yeni.id, zaman: saat() });
        ctx.json(201, { gorev: yeni });
      },
    },
    {
      yontem: 'POST',
      desen: /^\/api\/evren\/notlar\/([^/]+)\/reddet$/,
      isle: async (ctx) => {
        await ctx.govde();
        const { not } = notBul(gorevler(depo), odaAdlariKur(binaOku()), kimlik(ctx), saat());
        kararYaz({ gorevId: not.gorevId, karar: 'reddedildi', yeniGorevId: null, zaman: saat() });
        ctx.json(200, { tamam: true });
      },
    },
  ];
}
