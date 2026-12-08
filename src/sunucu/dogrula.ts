// Girdi doğrulama yardımcıları. Hata mesajları Türkçe tek cümledir ve doğrudan
// istemciye döner, bu yüzden içine kullanıcı girdisi konmaz. Alan adı koddan gelir.

export class DogrulamaHatasi extends Error {
  kod: number;
  constructor(mesaj: string, kod: number = 400) {
    super(mesaj);
    this.name = 'DogrulamaHatasi';
    this.kod = kod;
  }
}

export function metin(deger: unknown, alan: string, enFazla: number): string {
  if (typeof deger !== 'string') throw new DogrulamaHatasi(`"${alan}" metin olmalı.`);
  if (deger.trim().length === 0) throw new DogrulamaHatasi(`"${alan}" boş olamaz.`);
  if (deger.length > enFazla) throw new DogrulamaHatasi(`"${alan}" en fazla ${enFazla} karakter olabilir.`);
  if (deger.includes('\0')) throw new DogrulamaHatasi(`"${alan}" geçersiz karakter içeriyor.`);
  return deger;
}

export function secim<T extends string>(deger: unknown, alan: string, izinli: readonly T[]): T {
  const bulunan = izinli.find((s) => s === deger);
  if (bulunan === undefined) {
    throw new DogrulamaHatasi(`"${alan}" şu değerlerden biri olmalı: ${izinli.join(', ')}.`);
  }
  return bulunan;
}

export function dizi<T>(
  deger: unknown,
  alan: string,
  enFazla: number,
  oge: (v: unknown, alan: string) => T,
): T[] {
  if (!Array.isArray(deger)) throw new DogrulamaHatasi(`"${alan}" liste olmalı.`);
  if (deger.length > enFazla) throw new DogrulamaHatasi(`"${alan}" en fazla ${enFazla} öğe içerebilir.`);
  return deger.map((v: unknown, i: number) => oge(v, `${alan}[${i}]`));
}
