// Gökdelen Günlüğü: bir günün görevlerinden kodla yazılan gazete. Claude çağrılmaz.
// Görev metni ve sonucu gazeteye girmez, yalnız başlık, ajan ve kat adı girer.
import type { Gorev } from '../tipler.ts';
import { KIDEM_ESIKLERI, kidemBul } from './durum.ts';
import { gunFarki } from './takvim.ts';
import type { TakvimOlayi } from './takvim.ts';

export interface Haber { tur: 'manset' | 'basari' | 'hata' | 'terfi' | 'takvim' | 'sakin'; metin: string; }
export interface Gunluk {
  tarih: string;
  manset: string;
  haberler: Haber[];
  sayilar: { gorev: number; bitti: number; hata: number; maliyetUsd: number };
}

const OLAY_ADI = { sinav: 'sınav', teslim: 'teslim', etkinlik: 'etkinlik' } as const;

function gunAraligi(tarih: string): [number, number] {
  const [y, a, g] = tarih.split('-').map(Number);
  const bas = new Date(y ?? 0, (a ?? 1) - 1, g ?? 1).getTime();
  const son = new Date(y ?? 0, (a ?? 1) - 1, (g ?? 1) + 1).getTime();
  return [bas, son];
}

function enCok<T>(sayac: Map<T, number>): [T, number] | null {
  let en: [T, number] | null = null;
  for (const [k, n] of sayac) if (en === null || n > en[1]) en = [k, n];
  return en;
}

function artir<T>(m: Map<T, number>, k: T): void {
  m.set(k, (m.get(k) ?? 0) + 1);
}

export function gunlukYaz(gorevler: Gorev[], tarih: string, katAdlari: Map<string, string>, olaylar: TakvimOlayi[]): Gunluk {
  const [bas, son] = gunAraligi(tarih);
  const gunun = gorevler.filter((g) => g.olusturma >= bas && g.olusturma < son);
  const bitti = gunun.filter((g) => g.durum === 'bitti');
  const hatali = gunun.filter((g) => g.durum === 'hata' || g.durum === 'kesildi');
  const maliyetUsd = Number(gunun.reduce((t, g) => t + (g.maliyetUsd ?? 0), 0).toFixed(4));
  const haberler: Haber[] = [];
  const katAdi = (id: string): string => katAdlari.get(id) ?? id;

  const katSayac = new Map<string, number>();
  for (const g of gunun) artir(katSayac, g.katId);
  const enKat = enCok(katSayac);

  let manset: string;
  if (gunun.length === 0) {
    manset = 'Gökdelende sessiz bir gün';
    haberler.push({ tur: 'sakin', metin: 'Bugün hiç görev verilmedi. Robotlar masalarında kahve içti.' });
  } else if (enKat !== null) {
    manset = `${katAdi(enKat[0])} günün en yoğun katı: ${enKat[1]} görev`;
  } else {
    manset = `${gunun.length} görev`;
  }

  const ajanSayac = new Map<string, number>();
  for (const g of bitti) artir(ajanSayac, g.calisan);
  const yildiz = enCok(ajanSayac);
  if (yildiz !== null) {
    haberler.push({ tur: 'basari', metin: `Günün çalışanı ${yildiz[0]}: ${yildiz[1]} görevi bitirdi.` });
  }
  // Ajan başına tek satır: kaç iş bitirdiği ve ilk üç başlık.
  const ajanIsleri = new Map<string, Gorev[]>();
  for (const g of bitti) ajanIsleri.set(g.calisan, [...(ajanIsleri.get(g.calisan) ?? []), g]);
  for (const [ad, isler] of [...ajanIsleri].slice(0, 6)) {
    const ilk = isler[0] as Gorev;
    const basliklar = isler.slice(0, 3).map((g) => g.baslik).join(', ') + (isler.length > 3 ? ', ...' : '');
    const ne = isler.length === 1 ? 'bitirdi' : `${isler.length} iş bitirdi`;
    haberler.push({ tur: 'basari', metin: `${ad} (${katAdi(ilk.katId)}) ${ne}: ${basliklar}` });
  }
  for (const g of hatali.slice(0, 3)) {
    haberler.push({ tur: 'hata', metin: `${g.calisan} (${katAdi(g.katId)}) takıldı: ${g.baslik}` });
  }

  // Terfi: o günün sonunda kıdemi, günün başındakinden yüksek olan ajanlar.
  const onceki = new Map<string, number>();
  const sonra = new Map<string, number>();
  for (const g of gorevler) {
    if (g.durum !== 'bitti') continue;
    if (g.olusturma < bas) artir(onceki, g.calisan);
    if (g.olusturma < son) artir(sonra, g.calisan);
  }
  for (const [ad, n] of sonra) {
    const eski = onceki.get(ad) ?? 0;
    if (kidemBul(n) !== kidemBul(eski) && KIDEM_ESIKLERI.some(([esik]) => esik > 0 && eski < esik && n >= esik)) {
      haberler.push({ tur: 'terfi', metin: `${ad} terfi etti, artık ${kidemBul(n)}.` });
    }
  }

  for (const o of olaylar) {
    const kalan = gunFarki(o.tarih, bas);
    if (kalan < 0 || kalan > 7) continue;
    const yer = o.katId === null ? 'bütün bina' : katAdi(o.katId);
    const ne = kalan === 0 ? 'bugün' : `${kalan} gün sonra`;
    haberler.push({ tur: 'takvim', metin: `${o.baslik} (${OLAY_ADI[o.tur]}, ${yer}) ${ne}.` });
  }

  return { tarih, manset, haberler, sayilar: { gorev: gunun.length, bitti: bitti.length, hata: hatali.length, maliyetUsd } };
}
