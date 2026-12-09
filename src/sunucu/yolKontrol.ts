import { realpathSync } from 'node:fs';
import type { Oda } from '../tipler.ts';

// Yalnız sürücü harfiyle başlayan mutlak yollar kabul edilir. Bu desen göreli yolları,
// sürücüye göreli yolları (C:dosya), köke göreli yolları (\dosya), UNC (\\sunucu\...)
// ve aygıt yollarını (\\?\ ve \\.\) tek seferde dışarıda bırakır.
const SURUCU_YOLU = /^[A-Za-z]:\\/;
// Aygıt adları (CON, NUL, COM1, LPT1...) uzantılı da olsa dosya değil aygıttır.
const AYGIT_ADI = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³]|conin\$|conout\$)(\..*)?$/i;

// Sürücü harfinden sonra ":" olan yol bir NTFS akışıdır (a.txt:gizli, a.txt::$DATA). Sonu nokta ya
// da boşlukla biten parça Windows'ta sessizce kırpılır. İkisi ve aygıt adları baştan reddedilir.
function bicimUygun(yol: string): boolean {
  if (yol.indexOf(':', 2) !== -1) return false;
  for (const parca of yol.slice(3).split('\\')) {
    if (parca === '' || parca === '.' || parca === '..') continue;
    if (parca.endsWith('.') || parca.endsWith(' ')) return false;
    if (AYGIT_ADI.test(parca.trim())) return false;
  }
  return true;
}

function coz(yol: string): string | null {
  try {
    return realpathSync.native(yol);
  } catch {
    return null;
  }
}

// Yalnız A-Z küçültülür. İki taraf da realpath çıktısıdır, yani adlar diskteki yazılışlarıyla
// gelir; geriye sürücü harfi gibi ASCII farkları kalır. toLowerCase() kullanılmaz: İ (U+0130)
// "i" + U+0307 olur, Kelvin işareti (U+212A) "k" olur. NTFS bunları ayrı ad sayar, yani
// yan yana duran iki ayrı klasör yanlışlıkla aynı sayılırdı.
function asciiKucuk(s: string): string {
  return s.replace(/[A-Z]/g, (c) => c.toLowerCase());
}

// Yol, odanın klasörlerinden birinin içindeyse (ya da klasörün kendisiyse) çözülmüş halini
// döner, değilse null. Karşılaştırma gerçek yollar (junction ve symlink çözülmüş) üzerinde
// yapılır, bu yüzden oda içinden dışarıyı gösteren bir bağlantı da reddedilir. Hata fırlatmaz.
export function yolOdadaMi(yol: string, oda: Oda): string | null {
  try {
    if (typeof yol !== 'string') return null;
    const duz = yol.replaceAll('/', '\\');
    if (!SURUCU_YOLU.test(duz) || !bicimUygun(duz)) return null;
    const hedef = coz(yol);
    if (hedef === null) return null;
    const hedefKucuk = asciiKucuk(hedef);
    for (const klasor of oda.klasorler) {
      const gercek = coz(klasor);
      if (gercek === null) continue;
      const taban = asciiKucuk(gercek).replace(/\\+$/, '');
      // Ayırıcı sınırı: C:\a\bc yolu C:\a\b klasörünün altında sayılmaz.
      if (hedefKucuk === taban || hedefKucuk.startsWith(taban + '\\')) return hedef;
    }
    return null;
  } catch {
    return null;
  }
}
