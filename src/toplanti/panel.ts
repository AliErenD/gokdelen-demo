import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { odaCalisanlari } from '../calisanlar/tarayici.ts';
import { baslikTemizle, ciktiDosyaAc, tarih } from '../gorevler/cikti.ts';
import type { GorevDeposu } from '../gorevler/db.ts';
import { DOSYA_BASLIGI, DOSYA_SINIRI, METIN_SINIRI, baslikKur, dosyalariCoz, odaHazirla } from '../gorevler/servis.ts';
import type { Servis } from '../gorevler/servis.ts';
import { DogrulamaHatasi, metin as metinDogrula } from '../sunucu/dogrula.ts';
import { sunucuLogu } from '../sunucu/http.ts';
import type { Gorev, Kullanim, Panel } from '../tipler.ts';

// Spec §7: tek paralel tur ve bir özet. Metinler değişmez.
export const UYE_TALIMATI = 'Bu bir inceleme paneli. Kendi uzmanlığının açısından değerlendir. Cevabını şu biçimde ver: Puan (0-10), En önemli 3 öneri, Kısa gerekçe.';
export const OZET_TALIMATI = 'Panel üyelerinin değerlendirmelerini birleştir. Üç başlık kullan: "Uyuşulan noktalar" (her maddede kaç üyenin katıldığını yaz), "Ayrılıklar" (her ayrılıkta hangi üyenin ne dediğini yaz), "Öncelikli eylemler" (tek liste). Üyelerin söylemediği bir şeyi ekleme.';
export const CEVAP_SINIRI = 6000;
const UYE_EN_AZ = 2;
const UYE_EN_COK = 6;
const YER_TUTAN = 'Panel sürüyor.\n';
const CEVAPSIZ = 'Bu üye cevap veremedi.';
const OZETSIZ = 'Özet yazılamadı.';
const KESILDI = '(kısaltıldı)';

export interface PanelGirdisi { odaId: string; calisanlar: string[]; ozetleyici?: string; metin: string; dosyalar: string[]; }
export interface PanelGorunumu { panelId: string; baslik: string; durum: string; ozetleyici: string; uyeler: Gorev[]; ozet: Gorev | null; ciktiDosyasi: string; toplam: { token: number; maliyetUsd: number | null }; }

function bitmisMi(g: Gorev): boolean {
  return g.durum === 'bitti' || g.durum === 'hata';
}

// 20.000 karakter sınırı yalnız kullanıcının metnine uygulanır. Üye cevapları özete 6.000 karakterle girer.
function kes(cevap: string): string {
  if (cevap.length <= CEVAP_SINIRI) return cevap;
  let son = CEVAP_SINIRI;
  // Yarım kalmış vekil çiftini bırakma.
  const kod = cevap.charCodeAt(son - 1);
  if (kod >= 0xd800 && kod <= 0xdbff) son -= 1;
  return `${cevap.slice(0, son)}\n${KESILDI}`;
}

// Özet görevinin girdisi: talimat, sonra her üyenin cevabı adının altında. cevap null ise üye hata vermiştir.
export function ozetGirdisiKur(uyeler: Array<{ calisan: string; cevap: string | null }>): string {
  const parcalar = uyeler.map((u) => `## ${u.calisan}\n${u.cevap === null ? CEVAPSIZ : kes(u.cevap)}`);
  return `${OZET_TALIMATI}\n\n${parcalar.join('\n\n')}`;
}

interface Toplam { token: number; kullanim: Kullanim; maliyetUsd: number | null; }

function toplamHesapla(gorevler: Gorev[]): Toplam {
  const kullanim: Kullanim = { girdi: 0, cikti: 0, onbellekYazma: 0, onbellekOkuma: 0 };
  let maliyet = 0;
  let bilinen = 0;
  for (const g of gorevler) {
    kullanim.girdi += g.kullanim.girdi;
    kullanim.cikti += g.kullanim.cikti;
    kullanim.onbellekYazma += g.kullanim.onbellekYazma;
    kullanim.onbellekOkuma += g.kullanim.onbellekOkuma;
    if (g.maliyetUsd !== null) {
      maliyet += g.maliyetUsd;
      bilinen += 1;
    }
  }
  const token = kullanim.girdi + kullanim.cikti + kullanim.onbellekYazma + kullanim.onbellekOkuma;
  return { token, kullanim, maliyetUsd: bilinen === 0 ? null : Math.round(maliyet * 1e6) / 1e6 };
}

interface Durum { hepsi: Gorev[]; uyeler: Gorev[]; ozet: Gorev | null; }

export function panelKur(s: { depo: GorevDeposu; servis: Servis }) {
  const { depo, servis } = s;

  // Panelin görevleri veritabanından okunur. Üye, panelId taşıyan kök görevdir (ustGorevId boş,
  // özet değil). Bir üye sürdürülmüşse (devam ya da kaldığı yerden) zincirin en yeni görevi sayılır.
  function durumOku(p: Panel): Durum {
    const hepsi = depo.listele({ panelId: p.id, limit: 1000 }).reverse();
    const sonu = (kok: string): Gorev | null => {
      let son: Gorev | null = null;
      for (const g of hepsi) if ((g.ustGorevId ?? g.id) === kok) son = g;
      return son;
    };
    const uyeler: Gorev[] = [];
    for (const k of hepsi) {
      if (k.ustGorevId !== null || k.id === p.ozetGorevId) continue;
      const son = sonu(k.id);
      if (son !== null) uyeler.push(son);
    }
    return { hepsi, uyeler, ozet: p.ozetGorevId === null ? null : sonu(p.ozetGorevId) };
  }

  function icerikKur(p: Panel, d: Durum): string {
    const t = toplamHesapla(d.hepsi);
    const k = t.kullanim;
    const ozetMetni = d.ozet !== null && d.ozet.durum === 'bitti' ? d.ozet.sonuc : OZETSIZ;
    const satirlar = [
      `# ${baslikTemizle(p.baslik)}`,
      '',
      `Oda: ${p.odaId}`,
      `Özetleyici: ${p.ozetleyici}`,
      '',
      '## Özet',
      '',
      ozetMetni,
      '',
    ];
    for (const u of d.uyeler) {
      satirlar.push(`## ${u.calisan}`, '', u.durum === 'bitti' ? u.sonuc : CEVAPSIZ, '');
    }
    satirlar.push(
      '---',
      '',
      `Toplam token: ${t.token} (girdi ${k.girdi}, çıktı ${k.cikti}, önbellek yazma ${k.onbellekYazma}, önbellek okuma ${k.onbellekOkuma})`,
      `Tahmini maliyet: ${t.maliyetUsd === null ? 'bilinmiyor' : `${t.maliyetUsd} USD`}`,
      '',
    );
    return satirlar.join('\n');
  }

  // Panel dosyasının üstüne yazar ve paneli bitirir.
  function bitir(p: Panel): void {
    const d = durumOku(p);
    try {
      writeFileSync(p.ciktiDosyasi, icerikKur(p, d), 'utf8');
    } catch (e) {
      sunucuLogu('panel-dosyasi-yazilamadi', `panel=${p.id} hata=${e instanceof Error ? e.name : 'bilinmeyen'}`);
    }
    depo.panelGuncelle(p.id, { durum: 'bitti' });
    const t = toplamHesapla(d.hepsi);
    const hatali = d.uyeler.filter((u) => u.durum !== 'bitti').length;
    sunucuLogu(
      'panel-bitti',
      `panel=${p.id} uye=${d.uyeler.length} hataliUye=${hatali} ozet=${d.ozet?.durum ?? 'yok'} token=${t.token} maliyetUsd=${t.maliyetUsd ?? 'bilinmiyor'}`,
    );
  }

  function ozetiBaslat(p: Panel, uyeler: Gorev[]): void {
    // Durum önce değişir: aynı panel için ikinci bir özet açılamaz.
    depo.panelGuncelle(p.id, { durum: 'ozet' });
    const girdi = ozetGirdisiKur(uyeler.map((u) => ({ calisan: u.calisan, cevap: u.durum === 'bitti' ? u.sonuc : null })));
    try {
      const g = servis.panelGorevVer({
        odaId: p.odaId, calisan: p.ozetleyici, metin: girdi, baslik: `Panel özeti: ${p.baslik}`, panelId: p.id, ciktiDosyasi: p.ciktiDosyasi,
      });
      depo.panelGuncelle(p.id, { ozetGorevId: g.id });
      sunucuLogu('panel-ozet-basladi', `panel=${p.id} gorev=${g.id}`);
    } catch (e) {
      sunucuLogu('panel-ozet-acilamadi', `panel=${p.id} hata=${e instanceof Error ? e.name : 'bilinmeyen'}`);
      bitir(depo.panelAl(p.id) ?? p);
    }
  }

  // Paneli veritabanındaki duruma göre bir adım ilerletir. Bir görev bitince ve sürdürülünce çağrılır.
  // Kesilen üye bitmiş sayılmaz: sürdürülene kadar özet beklenir. Panel bittikten sonra bir üyenin
  // ya da özetin devamı başarıyla biterse panel dosyası en yeni cevaplarla yeniden yazılır. Hata ile
  // biten devam dosyaya dokunmaz, eski cevap dosyada kalır.
  function ilerlet(panelId: string, biten?: Gorev): void {
    const p = depo.panelAl(panelId);
    if (p === null) return;
    if (p.durum === 'bitti') {
      if (biten !== undefined && biten.ustGorevId !== null && biten.durum === 'bitti') bitir(p);
      return;
    }
    const d = durumOku(p);
    if (p.durum === 'uyeler') {
      if (d.uyeler.length === 0 || !d.uyeler.every(bitmisMi)) return;
      // Hiçbir üye cevap vermediyse özetlenecek bir şey yoktur.
      if (d.uyeler.every((u) => u.durum !== 'bitti')) bitir(p);
      else ozetiBaslat(p, d.uyeler);
    } else if (d.ozet !== null && bitmisMi(d.ozet)) {
      bitir(p);
    }
  }

  // Claude bulunamazsa görev, panelGorevVer dönmeden eşzamanlı olarak hata ile biter. Dinleyici
  // bu yüzden mikro görev kuyruğuna ertelenir: panelBaslat ve ozetiBaslat bitince çalışır, panel
  // üyeleri eksikken ya da ozetGorevId yazılmadan ilerletilmez.
  servis.panelDinle((g) => {
    if (g.panelId === null || !bitmisMi(g)) return;
    const panelId = g.panelId;
    queueMicrotask(() => {
      try {
        ilerlet(panelId, g);
      } catch (e) {
        sunucuLogu('panel-hatasi', `panel=${panelId} hata=${e instanceof Error ? e.name : 'bilinmeyen'}`);
      }
    });
  });

  function panelBaslat(g: PanelGirdisi): { panelId: string; ciktiDosyasi: string; uyeler: Gorev[] } {
    if (typeof g.odaId !== 'string' || g.odaId === '') throw new DogrulamaHatasi('"odaId" gerekli.');
    const metin = metinDogrula(g.metin, 'metin', METIN_SINIRI);
    if (!Array.isArray(g.calisanlar)) throw new DogrulamaHatasi('"calisanlar" liste olmalı.');
    const adlar = g.calisanlar.map((a: unknown) => metinDogrula(a, 'calisanlar', 100));
    if (adlar.length < UYE_EN_AZ || adlar.length > UYE_EN_COK) throw new DogrulamaHatasi(`Panelde ${UYE_EN_AZ} ile ${UYE_EN_COK} arasında çalışan olmalı.`);
    if (new Set(adlar).size !== adlar.length) throw new DogrulamaHatasi('Aynı çalışan panelde iki kez yer alamaz.');
    const ozetleyici = g.ozetleyici === undefined ? (adlar[adlar.length - 1] ?? '') : metinDogrula(g.ozetleyici, 'ozetleyici', 100);
    if (!Array.isArray(g.dosyalar)) throw new DogrulamaHatasi('"dosyalar" liste olmalı.');
    if (g.dosyalar.length > DOSYA_SINIRI) throw new DogrulamaHatasi(`En fazla ${DOSYA_SINIRI} dosya seçilebilir.`);
    const { kat, oda } = odaHazirla(g.odaId);
    const odadakiler = odaCalisanlari(oda).calisanlar.map((c) => c.ad);
    if (!adlar.every((a) => odadakiler.includes(a))) throw new DogrulamaHatasi('Seçilen çalışanlardan biri bu odada görev alamaz.');
    if (!odadakiler.includes(ozetleyici)) throw new DogrulamaHatasi('Özetleyici bu odada görev alamaz.');
    const yollar = dosyalariCoz(g.dosyalar, oda);

    // Buradan sonra bir şey oluşur. Dosyalar metnin sonuna eklenir (tek görevle aynı biçim).
    const tamMetin = yollar.length === 0 ? metin : metin + DOSYA_BASLIGI + yollar.join('\n');
    const baslik = baslikKur(metin);
    const olusturma = Date.now();
    const ciktiDosyasi = ciktiDosyaAc(kat.id, `${tarih(olusturma)} ${baslikTemizle(baslik)}`, ' - panel', YER_TUTAN);
    const panelId = randomUUID();
    depo.panelEkle({ id: panelId, katId: kat.id, odaId: oda.id, baslik, ozetleyici, ciktiDosyasi, olusturma, durum: 'uyeler', ozetGorevId: null });
    const uyeler: Gorev[] = [];
    try {
      for (const ad of adlar) {
        uyeler.push(servis.panelGorevVer({ odaId: oda.id, calisan: ad, metin: `${tamMetin}\n\n${UYE_TALIMATI}`, baslik, panelId, ciktiDosyasi }));
      }
    } catch (e) {
      // Doğrulamadan sonra bir üye açılamazsa panel yarım kalmasın: dosya durumu söyler.
      sunucuLogu('panel-acilamadi', `panel=${panelId} hata=${e instanceof Error ? e.name : 'bilinmeyen'}`);
      depo.panelGuncelle(panelId, { durum: 'bitti' });
      writeFileSync(ciktiDosyasi, 'Panel başlatılamadı.\n', 'utf8');
      throw e;
    }
    sunucuLogu('panel-basladi', `panel=${panelId} uye=${uyeler.length}`);
    return { panelId, ciktiDosyasi, uyeler };
  }

  function panelAl(panelId: string): PanelGorunumu | null {
    const p = depo.panelAl(panelId);
    if (p === null) return null;
    const d = durumOku(p);
    const t = toplamHesapla(d.hepsi);
    return { panelId: p.id, baslik: p.baslik, durum: p.durum, ozetleyici: p.ozetleyici, uyeler: d.uyeler, ozet: d.ozet, ciktiDosyasi: p.ciktiDosyasi, toplam: { token: t.token, maliyetUsd: t.maliyetUsd } };
  }

  return { panelBaslat, panelAl, ilerlet };
}

export type PanelServisi = ReturnType<typeof panelKur>;
