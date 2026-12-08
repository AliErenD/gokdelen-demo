import { readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, win32 } from 'node:path';
import type { Calisan, Oda } from '../tipler.ts';
import { onbilgiAyir } from './onbilgi.ts';

type Tarama = { calisanlar: Calisan[]; uyarilar: string[] };

// Gerçek klasör `~/.claude/agents`. Testlerde GOKDELEN_AJAN_KLASORU ile değişir.
export function genelAjanKlasoru(): string {
  const ozel = process.env.GOKDELEN_AJAN_KLASORU;
  if (ozel !== undefined && ozel !== '') return ozel;
  return join(homedir(), '.claude', 'agents');
}

// Klasördeki *.md dosyalarını okur. Klasör yoksa boş döner (bir odanın .claude/agents klasörü
// olmayabilir). Dosyalar yalnız okunur. Uyarılar dosyayı kısa adıyla anar, tam yol yazmaz.
export function ajanlariTara(klasor: string, kaynak: string): Tarama {
  const calisanlar: Calisan[] = [];
  const uyarilar: string[] = [];
  let adlar: string[];
  try {
    adlar = readdirSync(klasor, { withFileTypes: true })
      .filter((d) => d.isFile() && d.name.toLowerCase().endsWith('.md'))
      .map((d) => d.name)
      .sort();
  } catch (e) {
    const kod = (e as NodeJS.ErrnoException).code;
    if (kod !== 'ENOENT' && kod !== 'ENOTDIR') uyarilar.push(`"${win32.basename(klasor)}" klasörü okunamadı.`);
    return { calisanlar, uyarilar };
  }

  const gorulen = new Set<string>();
  for (const dosyaAdi of adlar) {
    const dosya = join(klasor, dosyaAdi);
    let icerik: string;
    try {
      icerik = readFileSync(dosya, 'utf8');
    } catch {
      uyarilar.push(`${dosyaAdi} dosyası okunamadı, atlandı.`);
      continue;
    }
    const onbilgi = onbilgiAyir(icerik);
    if (onbilgi === null) {
      uyarilar.push(`${dosyaAdi} dosyasında ön bilgi bloğu yok ya da kapanmıyor, atlandı.`);
      continue;
    }
    const ad = onbilgi.alanlar.name;
    if (ad === undefined || ad === '') {
      uyarilar.push(`${dosyaAdi} dosyasında name alanı yok, atlandı.`);
      continue;
    }
    if (gorulen.has(ad)) {
      uyarilar.push(`${dosyaAdi} dosyası, aynı klasörde başka bir dosyayla aynı adı taşıyor, atlandı.`);
      continue;
    }
    gorulen.add(ad);
    const calisan: Calisan = { ad, aciklama: onbilgi.alanlar.description ?? '', kaynak, dosya };
    const model = onbilgi.alanlar.model;
    if (model !== undefined && model !== '') calisan.model = model;
    calisanlar.push(calisan);
  }
  return { calisanlar, uyarilar };
}

// Odanın listesindeki adları genel klasörde arar. "*proje" odanın ilk klasöründeki
// .claude/agents ajanlarının hepsini ekler. Eksik klasör ya da dosya hata değil uyarıdır.
export function odaCalisanlari(oda: Oda): Tarama {
  const calisanlar: Calisan[] = [];
  const uyarilar: string[] = [];
  let genel: Calisan[] | null = null;
  const eklenen = new Set<string>();

  for (const ad of oda.calisanlar) {
    if (eklenen.has(ad)) continue;
    eklenen.add(ad);

    if (ad === '*proje') {
      const klasor = oda.klasorler[0];
      let klasorVar = false;
      try {
        klasorVar = klasor !== undefined && statSync(klasor).isDirectory();
      } catch {
        klasorVar = false;
      }
      if (klasor === undefined || !klasorVar) {
        uyarilar.push(`Oda klasörü bulunamadı${klasor === undefined ? '' : ': ' + win32.basename(klasor)}, proje çalışanları listelenemedi.`);
        continue;
      }
      const proje = ajanlariTara(join(klasor, '.claude', 'agents'), win32.basename(klasor));
      calisanlar.push(...proje.calisanlar);
      uyarilar.push(...proje.uyarilar);
      continue;
    }

    // Genel klasördeki bozuk dosyaların uyarıları /api/calisanlar/tumu ekranında görünür.
    genel ??= ajanlariTara(genelAjanKlasoru(), 'genel').calisanlar;
    const bulunan = genel.find((c) => c.ad === ad);
    if (bulunan === undefined) uyarilar.push(`"${ad}" çalışanının dosyası genel klasörde bulunamadı.`);
    else calisanlar.push(bulunan);
  }
  return { calisanlar, uyarilar };
}
