// Ajan dosyalarının ön bilgisi (front matter) için küçük okuyucu. YAML kütüphanesi yoktur:
// yalnız `anahtar: değer` satırları, tek ya da çift tırnak ve `|` / `>` blok metni anlaşılır.

const BLOK_ISARETI = /^[|>][+-]?$/;

function tirnakSoy(deger: string): string {
  if (deger.length >= 2) {
    const ilk = deger[0];
    if ((ilk === '"' || ilk === "'") && deger[deger.length - 1] === ilk) return deger.slice(1, -1);
  }
  return deger;
}

// Metin `---` ile başlamıyorsa ya da blok kapanmıyorsa null döner. Çağıran uyarı verir.
export function onbilgiAyir(metin: string): { alanlar: Record<string, string>; govde: string } | null {
  const temiz = metin.charCodeAt(0) === 0xfeff ? metin.slice(1) : metin;
  const satirlar = temiz.split(/\r?\n/);
  if (satirlar[0]?.trimEnd() !== '---') return null;
  let bitis = -1;
  for (let i = 1; i < satirlar.length; i++) {
    if (satirlar[i]?.trimEnd() === '---') {
      bitis = i;
      break;
    }
  }
  if (bitis === -1) return null;

  const alanlar: Record<string, string> = {};
  for (let i = 1; i < bitis; i++) {
    const satir = satirlar[i] ?? '';
    if (satir.trim() === '' || satir.trimStart().startsWith('#')) continue;
    const ayrac = satir.indexOf(':');
    if (ayrac <= 0) continue;
    const anahtar = satir.slice(0, ayrac).trim();
    let deger = satir.slice(ayrac + 1).trim();
    if (BLOK_ISARETI.test(deger)) {
      const parcalar: string[] = [];
      while (i + 1 < bitis) {
        const sonraki = satirlar[i + 1] ?? '';
        if (sonraki.trim() !== '' && !/^\s/.test(sonraki)) break;
        if (sonraki.trim() !== '') parcalar.push(sonraki.trim());
        i += 1;
      }
      deger = parcalar.join(' ');
    } else {
      deger = tirnakSoy(deger);
    }
    if (anahtar !== '' && !(anahtar in alanlar)) alanlar[anahtar] = deger;
  }
  return { alanlar, govde: satirlar.slice(bitis + 1).join('\n') };
}
