import { win32 } from 'node:path';
import type { Ayarlar, Bina, Kat, Oda } from '../tipler.ts';

// bina.json şeması. Hata mesajları Türkçedir ve konum belirtir (ör. "katlar[1].odalar[0].klasorler").
// Mesajlara kullanıcı girdisi konmaz. Tek istisna, biçimi doğrulanmış id'lerdir.

const ID_DESENI = /^[a-z0-9-]{2,40}$/;
const RENK_DESENI = /^#[0-9A-Fa-f]{6}$/;
const SURUCU_DESENI = /^[A-Za-z]:\\/;
// Sürücü harfinden sonra Windows'ta dosya adında geçemeyen karakterler ve denetim karakterleri.
const YASAK_YOL_DESENI = /[<>:"|?*\u0000-\u001f]/;
const MODEL_DESENI = /^[A-Za-z0-9._\[\]-]{1,60}$/;

export const PROJE_CALISANI = '*proje';

const ENFAZLA_KAT = 20;
const ENFAZLA_ODA = 50;
const ENFAZLA_KLASOR = 20;
const ENFAZLA_CALISAN = 50;
const ENFAZLA_HATA = 50;
const ENFAZLA_YOL_UZUNLUGU = 260;

type Nesne = Record<string, unknown>;

function nesneMi(v: unknown): v is Nesne {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function karakterSayisi(s: string): number {
  return [...s].length;
}

function etiket(id: unknown): string {
  return typeof id === 'string' && ID_DESENI.test(id) ? id : '?';
}

// Klasör karşılaştırması: büyük/küçük harf duyarsız, sondaki \ yok sayılır.
export function klasorAnahtari(yol: string): string {
  return win32.normalize(yol).replace(/[\\/]+$/, '').toLowerCase();
}

export function mutlakWindowsYolu(deger: string): boolean {
  if (!SURUCU_DESENI.test(deger) || !win32.isAbsolute(deger)) return false;
  if (deger.length > ENFAZLA_YOL_UZUNLUGU) return false;
  return !YASAK_YOL_DESENI.test(deger.slice(2));
}

class Toplayici {
  liste: string[] = [];
  ekle(mesaj: string): void {
    if (this.liste.length < ENFAZLA_HATA) this.liste.push(mesaj);
  }
}

function idOku(deger: unknown, konum: string, h: Toplayici): string | null {
  if (typeof deger !== 'string' || !ID_DESENI.test(deger)) {
    h.ekle(`${konum} 2-40 karakter olmalı; yalnız küçük harf (a-z), rakam ve tire kullanılabilir.`);
    return null;
  }
  return deger;
}

function adOku(deger: unknown, konum: string, h: Toplayici): string | null {
  if (typeof deger !== 'string' || deger.trim().length === 0) {
    h.ekle(`${konum} boş olamaz.`);
    return null;
  }
  if (karakterSayisi(deger) > 40 || /[\u0000-\u001f]/.test(deger)) {
    h.ekle(`${konum} en fazla 40 karakter olmalı ve denetim karakteri içermemeli.`);
    return null;
  }
  return deger;
}

function odaOku(
  ham: unknown,
  konum: string,
  h: Toplayici,
  odaIdleri: Map<string, string>,
  klasorSahipleri: Map<string, { konum: string; id: string }>,
): Oda | null {
  if (!nesneMi(ham)) {
    h.ekle(`${konum} bir nesne olmalı.`);
    return null;
  }
  const id = idOku(ham.id, `${konum}.id`, h);
  if (id !== null) {
    const onceki = odaIdleri.get(id);
    if (onceki !== undefined) h.ekle(`${konum}.id, ${onceki} ile aynı ("${id}"). Oda id'leri bütün binada benzersiz olmalı.`);
    else odaIdleri.set(id, konum);
  }
  const ad = adOku(ham.ad, `${konum}.ad`, h);

  let klasorler: string[] | null = null;
  if (!Array.isArray(ham.klasorler)) {
    h.ekle(`${konum}.klasorler liste olmalı.`);
  } else if (ham.klasorler.length === 0) {
    h.ekle(`${konum}.klasorler boş olamaz.`);
  } else if (ham.klasorler.length > ENFAZLA_KLASOR) {
    h.ekle(`${konum}.klasorler en fazla ${ENFAZLA_KLASOR} klasör içerebilir.`);
  } else {
    klasorler = [];
    ham.klasorler.forEach((k: unknown, i: number) => {
      const kk = `${konum}.klasorler[${i}]`;
      if (typeof k !== 'string' || !mutlakWindowsYolu(k)) {
        h.ekle(`${kk} sürücü harfiyle başlayan mutlak bir Windows yolu olmalı (ör. C:\\Klasor).`);
        return;
      }
      klasorler?.push(k);
      const anahtar = klasorAnahtari(k);
      const sahip = klasorSahipleri.get(anahtar);
      if (sahip === undefined) {
        klasorSahipleri.set(anahtar, { konum, id: etiket(ham.id) });
      } else if (sahip.konum === konum) {
        h.ekle(`${kk} aynı odada iki kez yazılmış.`);
      } else {
        h.ekle(`${kk} (${konum} odası) ile ${sahip.konum} odası aynı klasörü kullanıyor (odalar: ${etiket(ham.id)} ve ${sahip.id}). Bir klasör en fazla bir odada olabilir.`);
      }
    });
  }

  let calisanlar: string[] | null = null;
  if (!Array.isArray(ham.calisanlar)) {
    h.ekle(`${konum}.calisanlar liste olmalı.`);
  } else if (ham.calisanlar.length > ENFAZLA_CALISAN) {
    h.ekle(`${konum}.calisanlar en fazla ${ENFAZLA_CALISAN} çalışan içerebilir.`);
  } else {
    calisanlar = [];
    ham.calisanlar.forEach((c: unknown, i: number) => {
      const uygun =
        typeof c === 'string' &&
        (c === PROJE_CALISANI || (c.trim().length > 0 && karakterSayisi(c) <= 60 && !/[\u0000-\u001f]/.test(c)));
      if (!uygun) h.ekle(`${konum}.calisanlar[${i}] "*proje" ya da 1-60 karakterlik bir çalışan adı olmalı.`);
      else calisanlar?.push(c);
    });
  }

  if (id === null || ad === null || klasorler === null || calisanlar === null) return null;
  return { id, ad, klasorler, calisanlar };
}

function katOku(
  ham: unknown,
  konum: string,
  h: Toplayici,
  katIdleri: Map<string, string>,
  odaIdleri: Map<string, string>,
  klasorSahipleri: Map<string, { konum: string; id: string }>,
): Kat | null {
  if (!nesneMi(ham)) {
    h.ekle(`${konum} bir nesne olmalı.`);
    return null;
  }
  const id = idOku(ham.id, `${konum}.id`, h);
  if (id !== null) {
    const onceki = katIdleri.get(id);
    if (onceki !== undefined) h.ekle(`${konum}.id, ${onceki} ile aynı ("${id}"). Kat id'leri benzersiz olmalı.`);
    else katIdleri.set(id, konum);
  }
  const ad = adOku(ham.ad, `${konum}.ad`, h);
  let renk: string | null = null;
  if (typeof ham.renk !== 'string' || !RENK_DESENI.test(ham.renk)) {
    h.ekle(`${konum}.renk #RRGGBB biçiminde olmalı (ör. #4C7A57).`);
  } else {
    renk = ham.renk;
  }

  let odalar: Oda[] | null = null;
  if (!Array.isArray(ham.odalar)) {
    h.ekle(`${konum}.odalar liste olmalı.`);
  } else if (ham.odalar.length > ENFAZLA_ODA) {
    h.ekle(`${konum}.odalar en fazla ${ENFAZLA_ODA} oda içerebilir.`);
  } else {
    odalar = [];
    let eksik = false;
    ham.odalar.forEach((o: unknown, i: number) => {
      const oda = odaOku(o, `${konum}.odalar[${i}]`, h, odaIdleri, klasorSahipleri);
      if (oda === null) eksik = true;
      else odalar?.push(oda);
    });
    if (eksik) odalar = null;
  }

  if (id === null || ad === null || renk === null || odalar === null) return null;
  return { id, ad, renk, odalar };
}

function ayarOku(ham: unknown, h: Toplayici): Ayarlar | null {
  if (!nesneMi(ham)) {
    h.ekle('ayarlar bir nesne olmalı.');
    return null;
  }
  let hata = false;
  const sayi = (alan: string, alt: number, ust: number, tamSayi: boolean): number => {
    const v = ham[alan];
    if (typeof v !== 'number' || !Number.isFinite(v) || (tamSayi && !Number.isInteger(v)) || v < alt || v > ust) {
      h.ekle(`ayarlar.${alan} ${alt} ile ${ust} arasında ${tamSayi ? 'tam sayı' : 'sayı'} olmalı.`);
      hata = true;
      return alt;
    }
    return v;
  };
  const esZamanliGorev = sayi('esZamanliGorev', 1, 6, true);
  const gorevButcesiUsd = sayi('gorevButcesiUsd', 0.05, 20, false);
  const zamanAsimiDakika = sayi('zamanAsimiDakika', 1, 120, true);

  let varsayilanModel = '';
  if (typeof ham.varsayilanModel !== 'string' || !MODEL_DESENI.test(ham.varsayilanModel)) {
    h.ekle('ayarlar.varsayilanModel 1-60 karakter olmalı; harf, rakam, nokta, tire, alt çizgi ve köşeli parantez kullanılabilir.');
    hata = true;
  } else {
    varsayilanModel = ham.varsayilanModel;
  }

  let claudeYolu: string | undefined;
  if (ham.claudeYolu !== undefined) {
    if (typeof ham.claudeYolu !== 'string' || !mutlakWindowsYolu(ham.claudeYolu)) {
      h.ekle('ayarlar.claudeYolu mutlak bir Windows yolu olmalı.');
      hata = true;
    } else {
      claudeYolu = ham.claudeYolu;
    }
  }

  if (hata) return null;
  const ayar: Ayarlar = { esZamanliGorev, gorevButcesiUsd, zamanAsimiDakika, varsayilanModel };
  if (claudeYolu !== undefined) ayar.claudeYolu = claudeYolu;
  return ayar;
}

export function binaDogrula(veri: unknown): { bina: Bina } | { hatalar: string[] } {
  const h = new Toplayici();
  if (!nesneMi(veri)) return { hatalar: ['Bina bir nesne olmalı.'] };

  if (veri.surum !== 1) h.ekle('surum 1 olmalı.');

  const katIdleri = new Map<string, string>();
  const odaIdleri = new Map<string, string>();
  const klasorSahipleri = new Map<string, { konum: string; id: string }>();
  let katlar: Kat[] | null = null;
  if (!Array.isArray(veri.katlar)) {
    h.ekle('katlar liste olmalı.');
  } else if (veri.katlar.length > ENFAZLA_KAT) {
    h.ekle(`katlar en fazla ${ENFAZLA_KAT} kat içerebilir.`);
  } else {
    katlar = [];
    let eksik = false;
    veri.katlar.forEach((k: unknown, i: number) => {
      const kat = katOku(k, `katlar[${i}]`, h, katIdleri, odaIdleri, klasorSahipleri);
      if (kat === null) eksik = true;
      else katlar?.push(kat);
    });
    if (eksik) katlar = null;
  }
  const ayarlar = ayarOku(veri.ayarlar, h);

  if (h.liste.length > 0 || katlar === null || ayarlar === null) {
    return { hatalar: h.liste.length > 0 ? h.liste : ['Bina geçersiz.'] };
  }
  return { bina: { surum: 1, katlar, ayarlar } };
}
