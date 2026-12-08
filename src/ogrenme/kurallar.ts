import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { yol } from '../yollar.ts';
import { DogrulamaHatasi } from '../sunucu/dogrula.ts';

// Spec §8. Her çalışanın kuralları `bina\kurallar\<calisan>.md` dosyasındadır. Dosya düz metindir,
// elle de düzenlenebilir: "## Kalıcı kurallar" ve "## Tek seferlik" başlıkları altındaki
// "- " ile başlayan her satır bir kuraldır. Tanınmayan satırlar yeniden yazımda olduğu gibi kalır.

export type KuralTuru = 'kalici' | 'tek-seferlik';
export interface Kurallar { kalici: string[]; tekSeferlik: string[] }

const KALICI_BASLIK = '## Kalıcı kurallar';
const TEK_BASLIK = '## Tek seferlik';
const PROMPT_BASLIGI = 'Proje sahibinin kalıcı kuralları:';
const PROMPT_KURAL_SAYISI = 15;
const METIN_SINIRI = 300;
const AD_SINIRI = 100;
const CIHAZ_ADI = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const YASAKLI_KARAKTER = /[<>:"/\\|?*\u0000-\u001f]/g;
const TARIH_ONEKI = /^\d{4}-\d{2}-\d{2} · /;
const NOT_AYRACI = ' ← "';

type ParcaTuru = 'giris' | 'kalici' | 'tek' | 'diger';
interface Parca { tur: ParcaTuru; satirlar: string[] }

function ceviriKuralTuru(tur: KuralTuru): ParcaTuru {
  return tur === 'kalici' ? 'kalici' : 'tek';
}

// Çalışan adından dosya adı. Windows'ta yasak karakterler '-' olur, sondaki nokta ve boşluk atılır.
// Cihaz adları (con, nul, com1 ...) ve boş sonuç reddedilir. null: bu ad için dosya olamaz.
function dosyaAdi(calisan: string): string | null {
  if (typeof calisan !== 'string' || calisan.length > AD_SINIRI) return null;
  const ad = calisan.replace(YASAKLI_KARAKTER, '-').replace(/[. ]+$/, '');
  if (ad === '' || ad.trim() === '') return null;
  // "con.txt" de cihaz adıdır: uzantıdan önceki kısma bakılır.
  if (CIHAZ_ADI.test(ad.split('.')[0]?.trim() ?? '')) return null;
  return ad;
}

function dosyaYolu(calisan: string): string | null {
  const ad = dosyaAdi(calisan);
  return ad === null ? null : yol('bina', 'kurallar', `${ad}.md`);
}

// Dosya yoksa null. Başka bir okuma hatası olduğu gibi atılır: yazan işlevler dosyayı ezmesin.
function ham(dosya: string): string | null {
  try {
    const m = readFileSync(dosya, 'utf8');
    return m.charCodeAt(0) === 0xfeff ? m.slice(1) : m;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw e;
  }
}

function ayristir(metin: string): Parca[] {
  const parcalar: Parca[] = [{ tur: 'giris', satirlar: [] }];
  const satirlar = metin === '' ? [] : metin.replace(/\r?\n$/, '').split(/\r?\n/);
  for (const satir of satirlar) {
    const baslik = /^##\s+(.*?)\s*$/.exec(satir);
    if (baslik !== null) {
      const ad = (baslik[1] ?? '').toLocaleLowerCase('tr');
      const tur: ParcaTuru = ad === 'kalıcı kurallar' ? 'kalici' : ad === 'tek seferlik' ? 'tek' : 'diger';
      parcalar.push({ tur, satirlar: [satir] });
    } else {
      parcalar[parcalar.length - 1]?.satirlar.push(satir);
    }
  }
  return parcalar;
}

function birlestir(parcalar: Parca[]): string {
  const m = parcalar.flatMap((p) => p.satirlar).join('\n');
  return m.endsWith('\n') ? m : m + '\n';
}

function kuralMi(satir: string): boolean {
  return satir.startsWith('- ');
}

function kuralSatirlari(parcalar: Parca[], tur: ParcaTuru): string[] {
  return parcalar.filter((p) => p.tur === tur).flatMap((p) => p.satirlar.filter(kuralMi));
}

function listele(parcalar: Parca[]): Kurallar {
  const al = (tur: ParcaTuru): string[] => kuralSatirlari(parcalar, tur).map((s) => s.slice(2).trim());
  return { kalici: al('kalici'), tekSeferlik: al('tek') };
}

function yeniDosya(calisan: string): Parca[] {
  return ayristir(`# ${tekSatir(calisan, AD_SINIRI)} için kurallar\n\n${KALICI_BASLIK}\n\n${TEK_BASLIK}\n`);
}

// Satır sonları ve kontrol karakterleri boşluk olur, en fazla `sinir` karakter kalır.
function tekSatir(metin: string, sinir: number = METIN_SINIRI): string {
  let s = String(metin).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (s.length > sinir) {
    s = s.slice(0, sinir);
    // Yarım kalan vekil çiftin ilk yarısı atılır.
    const son = s.charCodeAt(s.length - 1);
    if (son >= 0xd800 && son <= 0xdbff) s = s.slice(0, -1);
    s = s.trim();
  }
  return s;
}

function bugun(): string {
  const t = new Date();
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
}

// Aynı klasörde geçici dosyaya yazıp yeniden adlandırır: yarım yazılmış kural dosyası oluşmaz.
function atomikYaz(dosya: string, metin: string): void {
  mkdirSync(yol('bina', 'kurallar'), { recursive: true });
  const gecici = `${dosya}.${process.pid}.${randomBytes(4).toString('hex')}.tmp`;
  try {
    writeFileSync(gecici, metin, 'utf8');
    renameSync(gecici, dosya);
  } catch (e) {
    try {
      unlinkSync(gecici);
    } catch {
      // Geçici dosya hiç oluşmamış olabilir.
    }
    throw e;
  }
}

function satiriEkle(parcalar: Parca[], tur: ParcaTuru, satir: string): void {
  let hedef: Parca | undefined;
  for (const p of parcalar) if (p.tur === tur) hedef = p;
  if (hedef === undefined) {
    const son = parcalar[parcalar.length - 1];
    if (son !== undefined && son.satirlar.some((s) => s.trim() !== '') && son.satirlar[son.satirlar.length - 1]?.trim() !== '') son.satirlar.push('');
    hedef = { tur, satirlar: [tur === 'kalici' ? KALICI_BASLIK : TEK_BASLIK] };
    parcalar.push(hedef);
  }
  let son = hedef.satirlar.length - 1;
  while (son > 0 && hedef.satirlar[son]?.trim() === '') son -= 1;
  hedef.satirlar.splice(son + 1, 0, satir);
}

// `sira`, o türdeki kural satırları arasındaki 0 tabanlı yerdir. Bulunamazsa null.
function satiriCikar(parcalar: Parca[], tur: ParcaTuru, sira: number): string | null {
  if (!Number.isInteger(sira) || sira < 0) return null;
  let say = 0;
  for (const p of parcalar) {
    if (p.tur !== tur) continue;
    for (let i = 0; i < p.satirlar.length; i++) {
      const satir = p.satirlar[i] ?? '';
      if (!kuralMi(satir)) continue;
      if (say === sira) {
        p.satirlar.splice(i, 1);
        return satir;
      }
      say += 1;
    }
  }
  return null;
}

const KURAL_YOK = 'Kural bulunamadı.';

function yazilacakParcalar(calisan: string): { dosya: string; parcalar: Parca[] } {
  const dosya = dosyaYolu(calisan);
  if (dosya === null) throw new DogrulamaHatasi('Bu çalışan adı kural dosyası için kullanılamaz.');
  const metin = ham(dosya);
  return { dosya, parcalar: metin === null ? yeniDosya(calisan) : ayristir(metin) };
}

// Çalışanın kuralları. Dosya yoksa, okunamıyorsa ya da ad geçersizse iki liste de boştur.
// Her öğe, satırın "- " sonrasıdır (tarih ve özgün not dahil).
export function kurallariOku(calisan: string): Kurallar {
  try {
    const dosya = dosyaYolu(calisan);
    if (dosya === null) return { kalici: [], tekSeferlik: [] };
    const metin = ham(dosya);
    return metin === null ? { kalici: [], tekSeferlik: [] } : listele(ayristir(metin));
  } catch {
    return { kalici: [], tekSeferlik: [] };
  }
}

export function kuralEkle(calisan: string, tur: KuralTuru, kural: string, ozgunNot: string): void {
  const not = tekSatir(ozgunNot).replace(/"/g, "'");
  const metin = tekSatir(kural) || tekSatir(ozgunNot);
  if (metin === '') throw new DogrulamaHatasi('Kural metni boş olamaz.');
  const { dosya, parcalar } = yazilacakParcalar(calisan);
  satiriEkle(parcalar, ceviriKuralTuru(tur), `- ${bugun()} · ${metin}${NOT_AYRACI}${not}"`);
  atomikYaz(dosya, birlestir(parcalar));
}

export function kuralSil(calisan: string, tur: KuralTuru, sira: number): void {
  const dosya = dosyaYolu(calisan);
  const metin = dosya === null ? null : ham(dosya);
  if (dosya === null || metin === null) throw new DogrulamaHatasi(KURAL_YOK, 404);
  const parcalar = ayristir(metin);
  if (satiriCikar(parcalar, ceviriKuralTuru(tur), sira) === null) throw new DogrulamaHatasi(KURAL_YOK, 404);
  atomikYaz(dosya, birlestir(parcalar));
}

// Tek seferlik listesindeki kuralı kalıcı listenin sonuna taşır. Satır (tarih ve not) değişmez.
export function kaliciyaTasi(calisan: string, sira: number): void {
  const dosya = dosyaYolu(calisan);
  const metin = dosya === null ? null : ham(dosya);
  if (dosya === null || metin === null) throw new DogrulamaHatasi(KURAL_YOK, 404);
  const parcalar = ayristir(metin);
  const satir = satiriCikar(parcalar, 'tek', sira);
  if (satir === null) throw new DogrulamaHatasi(KURAL_YOK, 404);
  satiriEkle(parcalar, 'kalici', satir);
  atomikYaz(dosya, birlestir(parcalar));
}

// Satırdan yalnız kural cümlesi kalır: baştaki tarih ve sondaki özgün not atılır.
function kuralCumlesi(oge: string): string {
  let m = oge.replace(TARIH_ONEKI, '');
  const i = m.lastIndexOf(NOT_AYRACI);
  if (i > 0 && m.endsWith('"')) m = m.slice(0, i);
  return m.trim();
}

// Her görevin --append-system-prompt metnine giren bölüm. En yeni 15 kalıcı kural, dosya sırasına göre.
// Kural yoksa boş metin döner.
export function kuralMetni(calisan: string): string {
  const cumleler = kurallariOku(calisan).kalici.map(kuralCumlesi).filter((m) => m !== '');
  if (cumleler.length === 0) return '';
  return [PROMPT_BASLIGI, ...cumleler.slice(-PROMPT_KURAL_SAYISI).map((m) => `- ${m}`)].join('\n');
}
