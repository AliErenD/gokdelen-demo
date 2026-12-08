import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { yol } from '../yollar.ts';
import type { Gorev } from '../tipler.ts';

const BASLIK_SINIRI = 60;
const DENEME_SINIRI = 1000;

export function tarih(zaman: number): string {
  const d = new Date(zaman);
  const iki = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${iki(d.getMonth() + 1)}-${iki(d.getDate())}`;
}

// Windows dosya adında yasak karakterleri, kontrol karakterlerini ve sondaki nokta/boşluğu temizler.
export function baslikTemizle(baslik: string): string {
  const temiz = baslik
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, BASLIK_SINIRI)
    .replace(/[. ]+$/, '');
  return temiz === '' ? 'gorev' : temiz;
}

function govdeKur(g: Gorev): string {
  const k = g.kullanim;
  const maliyet = g.maliyetUsd === null ? 'bilinmiyor' : `${g.maliyetUsd} USD`;
  return [
    `# ${baslikTemizle(g.baslik)}`,
    '',
    `Çalışan: ${g.calisan}`,
    `Oda: ${g.odaId}`,
    `Model: ${g.model}`,
    `Token: girdi ${k.girdi}, çıktı ${k.cikti}, önbellek yazma ${k.onbellekYazma}, önbellek okuma ${k.onbellekOkuma}`,
    `Maliyet: ${maliyet}`,
    '',
    '---',
    '',
    g.sonuc,
    '',
  ].join('\n');
}

// ciktilar\<katId> altında yeni bir dosya açar ve yolunu döner. Aynı ad varsa " (2)", " (3)"
// eklenir, sonEk bundan sonra gelir. 'wx' bayrağı var olan dosyanın üstüne yazmaz.
export function ciktiDosyaAc(katId: string, taban: string, sonEk: string, icerik: string): string {
  const klasor = yol('ciktilar', katId);
  mkdirSync(klasor, { recursive: true });
  for (let n = 1; n <= DENEME_SINIRI; n++) {
    const dosya = join(klasor, n === 1 ? `${taban}${sonEk}.md` : `${taban} (${n})${sonEk}.md`);
    try {
      writeFileSync(dosya, icerik, { encoding: 'utf8', flag: 'wx' });
      return dosya;
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'EEXIST') throw e;
    }
  }
  throw new Error('Çıktı dosyası için boş ad bulunamadı.');
}

// Sonuç metnini ciktilar\<katId>\<tarih> <başlık>.md olarak yazar ve dosyanın yolunu döner.
export function ciktiYaz(g: Gorev): string {
  return ciktiDosyaAc(g.katId, `${tarih(g.bitis ?? g.olusturma)} ${baslikTemizle(g.baslik)}`, '', govdeKur(g));
}
