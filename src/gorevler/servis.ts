import { randomUUID } from 'node:crypto';
import { win32 } from 'node:path';
import { BinaHatasi, binaOku, klasorDurumu } from '../bina/depo.ts';
import { klasorAnahtari } from '../bina/sema.ts';
import { kuralEkle } from '../ogrenme/kurallar.ts';
import { siniflaCalistir, siniflaCevap } from '../ogrenme/sinifla.ts';
import { odaCalisanlari } from '../calisanlar/tarayici.ts';
import { MODELLER } from '../calisanlar/yeni.ts';
import { ajanCalismaKlasoru, oturumAjanKlasorundeMi, projeAjaniDosyasi, projeAjaniDosyasiSil } from '../claude/ajanOrtami.ts';
import { ARACLAR, argumanlarKur } from '../claude/argumanlar.ts';
import { calistir } from '../claude/calistir.ts';
import { DogrulamaHatasi, metin as metinDogrula, secim } from '../sunucu/dogrula.ts';
import { sunucuLogu } from '../sunucu/http.ts';
import { yolOdadaMi } from '../sunucu/yolKontrol.ts';
import { yayinla } from '../sunucu/sse.ts';
import type { SseOlayi } from '../sunucu/sse.ts';
import type { Ayarlar, Bina, CalistirSonuc, Calisan, Gorev, Kat, Kullanim, Oda } from '../tipler.ts';
import { ciktiYaz } from './cikti.ts';
import type { GorevDeposu } from './db.ts';
import { GECICI_BEKLEMELER, GECICI_DENEME_SINIRI, KOTA_DENEME_SINIRI, KOTA_VARSAYILAN_BEKLEME_MS, bosKota, hataSinifi } from './dayaniklilik.ts';
import type { KotaDurumu } from './dayaniklilik.ts';
import { Kuyruk } from './kuyruk.ts';
import { promptEki } from './prompt.ts';

export interface GorevGirdisi {
  odaId: string;
  calisan: string;
  metin: string;
  dosyalar: string[];
  model?: string;
}

// Panel üyesi ya da özet görevi. metin, claude'a giden girdinin kendisidir. Görev kendi çıktı
// dosyasını yazmaz, ciktiDosyasi panel dosyasıdır.
export interface PanelGorevGirdisi {
  odaId: string;
  calisan: string;
  metin: string;
  baslik: string;
  panelId: string;
  ciktiDosyasi: string;
}

export interface ServisSecenekleri {
  depo: GorevDeposu;
  // null dönerse Claude bulunamamıştır: görev hata ile biter, süreç başlamaz.
  komutBul: () => { dosya: string; onArgs: string[] } | null;
  yayin?: (olay: SseOlayi) => void;
  sinir?: () => number;
  // Oturum ajan klasöründe kayıtlı mı (--resume ile sürdürülebilir mi). Testler değiştirir.
  oturumVarMi?: (sessionId: string) => boolean;
  // Geçici hatada yeniden deneme öncesi beklemeler (ms). Testler kısaltır.
  geciciBeklemeler?: readonly number[];
}

export interface Servis {
  gorevVer(girdi: GorevGirdisi): Gorev;
  devamEt(id: string, metin: string): Gorev;
  // Notu devamEt ile gönderir ve arka planda sınıflayıp kural dosyasına yazar (spec §8).
  duzelt(id: string, not: string): Gorev;
  // Bekleyen sınıflamaların bitmesini bekler. Testler ve kapanış için.
  ogrenmeBekle(): Promise<void>;
  surdur(id: string): Gorev;
  iptalEt(id: string): Gorev;
  acilistaKesilenleriIsaretle(): number;
  // Çalışan süreçleri kapatır ve sıradaki işleri başlatmaz. Kapanışta çağrılır.
  hepsiniDurdur(): void;
  panelGorevVer(girdi: PanelGorevGirdisi): Gorev;
  // panelId taşıyan bir görev bittiğinde (bitti ya da hata) çağrılacak işlev. Tek dinleyici.
  panelDinle(fn: (g: Gorev) => void): void;
  // Hata ile bitmiş görevi aynı metinle yeniden sıraya koyar.
  yenidenDene(id: string): Gorev;
  kotaDurumu(): KotaDurumu;
  kuyruk: Kuyruk;
}

// Bir görevin çalışma anındaki ayarları. Görev açılırken sabitlenir.
interface Calisma {
  // Odanın bütün klasörleri, --add-dir ile verilir.
  klasorler: string[];
  calisanTanimi: Calisan;
  butceUsd: number;
  zamanAsimiMs: number;
  modelArgumani: string;
  resume?: string;
}

const CLAUDE_YOK = 'Claude Code bulunamadı. Ayarlardan Claude yolunu gir.';
const ZAMAN_ASIMI = 'Görev zaman aşımına uğradı.';
const BEKLENMEYEN = 'Görev çalıştırılırken beklenmeyen bir hata oldu.';
const SURDUR_MESAJI = 'Kaldığın yerden devam et.';
// Döngüye giren bir ajanı durdurur. Her araç çağrısı bir tur sayılır.
export const AJAN_TUR_SINIRI = 60;
const SONUC_OZET_SINIRI = 8000;
export const METIN_SINIRI = 20000;
export const DOSYA_SINIRI = 20;
export const DOSYA_BASLIGI = '\n\nİncelenecek dosyalar:\n';
const BASLIK_SINIRI = 70;

function sifirKullanim(): Kullanim {
  return { girdi: 0, cikti: 0, onbellekYazma: 0, onbellekOkuma: 0 };
}

export function baslikKur(metin: string): string {
  const satir = metin.split(/\r?\n/).find((s) => s.trim() !== '') ?? '';
  return satir.trim().slice(0, BASLIK_SINIRI);
}

function binaAl(): Bina {
  try {
    return binaOku();
  } catch (e) {
    if (!(e instanceof BinaHatasi)) throw e;
    sunucuLogu('bina-hatasi', e.message);
    throw new DogrulamaHatasi('bina.json okunamadı. Dosyayı düzeltip yeniden dene.', 500);
  }
}

// Oda id'leri bina boyunca tektir. Odanın klasörlerinden biri diskte yoksa görev açılmaz.
export function odaHazirla(odaId: string): { bina: Bina; kat: Kat; oda: Oda } {
  const bina = binaAl();
  for (const kat of bina.katlar) {
    const oda = kat.odalar.find((o) => o.id === odaId);
    if (oda === undefined) continue;
    const eksik = klasorDurumu(bina)[oda.id]?.eksik ?? [];
    if (eksik.length > 0) {
      throw new DogrulamaHatasi(`Bu odanın klasörü bulunamadı: ${win32.basename(eksik[0] ?? '')}`);
    }
    return { bina, kat, oda };
  }
  throw new DogrulamaHatasi('Böyle bir oda yok.', 404);
}

// Her dosya, odanın klasörlerinden birinin içinde olmalı (dosya ya da klasör olabilir). Hata
// mesajı yolu içermez. Çözülmüş yollar döner, aynı yol iki kez gelirse bir kez kalır.
export function dosyalariCoz(dosyalar: unknown[], oda: Oda): string[] {
  const gorulen = new Set<string>();
  const yollar: string[] = [];
  for (const d of dosyalar) {
    const cozulmus = typeof d === 'string' ? yolOdadaMi(d, oda) : null;
    if (cozulmus === null) throw new DogrulamaHatasi('Seçilen dosyalardan biri odanın klasörlerinde değil ya da bulunamadı.');
    const anahtar = cozulmus.toLowerCase();
    if (gorulen.has(anahtar)) continue;
    gorulen.add(anahtar);
    yollar.push(cozulmus);
  }
  return yollar;
}

// Eski görev, odanın bugünkü kapsamının dışına çıkamaz: klasör odadan çıkarılmış ya da
// çalışan odadan alınmışsa devam edilmez. Klasörler bina/sema.ts gibi karşılaştırılır.
// `eylem` hata cümlesinin sonudur ("devam edilemez", "terminal açılamaz").
export function kapsamKontrol(ust: Gorev, oda: Oda, eylem: string = 'devam edilemez'): void {
  const cwd = klasorAnahtari(ust.cwd);
  if (!oda.klasorler.some((k) => klasorAnahtari(k) === cwd)) {
    throw new DogrulamaHatasi(`Bu görevin klasörü artık odada değil, ${eylem}.`);
  }
  if (!odaCalisanlari(oda).calisanlar.some((c) => c.ad === ust.calisan)) {
    throw new DogrulamaHatasi(`Bu görevin çalışanı artık odada değil, ${eylem}.`);
  }
}

function ayarlardanSinir(): number {
  try {
    return binaOku().ayarlar.esZamanliGorev;
  } catch {
    return 2;
  }
}

export function servisKur(s: ServisSecenekleri): Servis {
  const { depo, komutBul } = s;
  const oturumVarMi = s.oturumVarMi ?? oturumAjanKlasorundeMi;
  const beklemeler = s.geciciBeklemeler ?? GECICI_BEKLEMELER;
  const yayin = s.yayin ?? yayinla;
  const kuyruk = new Kuyruk(s.sinir ?? ayarlardanSinir);
  const iptaller = new Map<string, () => void>();
  const iptalEdilenler = new Set<string>();
  const ogrenmeler = new Set<Promise<void>>();
  let kapali = false;
  let panelDinleyici: ((g: Gorev) => void) | null = null;
  let kota = bosKota();
  const denemeler = new Map<string, { gecici: number; kota: number }>();

  function kotaDurumu(): KotaDurumu {
    return { ...kota, duraklamaBitis: kuyruk.duraklamaBitis };
  }

  function kotaYayinla(): void {
    const k = kotaDurumu();
    yayin({ tur: 'kota', durum: k.durum, sifirlanma: k.sifirlanma, duraklamaBitis: k.duraklamaBitis });
  }

  // Akıştaki rate_limit_event. Durum değişince arayüze duyurulur.
  function kotaGeldi(k: { durum: string; sifirlanma: number | null }): void {
    const degisti = k.durum !== kota.durum;
    kota = { ...kota, durum: k.durum, sifirlanma: k.sifirlanma };
    if (degisti) kotaYayinla();
  }

  // Kota ya da geçici hatada görev yeniden sıraya girer. Görev "sirada" görünür.
  function yenidenSirala(id: string, c: Calisma, sinif: 'kota' | 'gecici', r: CalistirSonuc): void {
    const sayac = denemeler.get(id) ?? { gecici: 0, kota: 0 };
    sayac[sinif] += 1;
    denemeler.set(id, sayac);
    depo.guncelle(id, { durum: 'sirada', baslama: null, sessionId: c.resume ?? null });
    gorevDuyur(id);
    sunucuLogu('gorev-yeniden', `id=${id} sinif=${sinif} deneme=${sayac[sinif]}`);
    const is = (): Promise<void> => isYurut(id, c);
    if (sinif === 'kota') {
      const bitis = r.kota?.sifirlanma !== null && r.kota?.sifirlanma !== undefined && r.kota.sifirlanma > Date.now() ? r.kota.sifirlanma : Date.now() + KOTA_VARSAYILAN_BEKLEME_MS;
      kuyruk.duraklat(bitis);
      kotaYayinla();
      kuyruk.basaEkle(is);
      return;
    }
    const z = setTimeout(() => {
      if (!kapali) kuyruk.ekle(is);
    }, beklemeler[sayac.gecici - 1] ?? beklemeler[beklemeler.length - 1] ?? 0);
    z.unref();
  }

  function yenidenDene(id: string): Gorev {
    const ust = depo.al(id);
    if (ust === null) throw new DogrulamaHatasi('Görev bulunamadı.', 404);
    if (ust.durum !== 'hata') throw new DogrulamaHatasi('Yalnız hata ile biten görev yeniden denenebilir.');
    // Devam görevi üst görevin oturumunu sürdürür; kök görev baştan çalışır.
    return ebeveyndenAc(ust, ust.metin, ust.ustGorevId !== null ? ust.sessionId : null);
  }

  function gorevDuyur(id: string): void {
    const g = depo.al(id);
    if (g !== null) yayin({ tur: 'gorev', gorev: g });
  }

  // Görevi kaydeder ve kuyruğa koyar. Dönen kopya `sirada` anındaki halidir.
  function kuyrugaAl(g: Gorev, c: Calisma): Gorev {
    depo.ekle(g);
    const kopya = { ...g };
    yayin({ tur: 'gorev', gorev: kopya });
    kuyruk.ekle(() => isYurut(g.id, c));
    return kopya;
  }

  function modelSec(girdi: string | undefined, calisanModeli: string | undefined, ayarlar: Ayarlar): { kayit: string; arguman: string } {
    if (girdi !== undefined) return { kayit: girdi, arguman: girdi };
    // Ajan dosyası model veriyorsa karar ajanındır: --model verilmez, yalnız adı kaydedilir.
    if (calisanModeli !== undefined) return { kayit: calisanModeli, arguman: '' };
    return { kayit: ayarlar.varsayilanModel, arguman: ayarlar.varsayilanModel };
  }

  function yeniGorev(alan: Pick<Gorev, 'katId' | 'odaId' | 'calisan' | 'metin' | 'cwd' | 'model' | 'sessionId' | 'ustGorevId'>): Gorev {
    return {
      id: randomUUID(), ...alan, baslik: baslikKur(alan.metin), durum: 'sirada', kullanim: sifirKullanim(),
      maliyetUsd: null, araclar: [], sonuc: '', ciktiDosyasi: null, olusturma: Date.now(), baslama: null,
      bitis: null, panelId: null,
    };
  }

  function gorevVer(girdi: GorevGirdisi): Gorev {
    if (typeof girdi.odaId !== 'string' || girdi.odaId === '') throw new DogrulamaHatasi('"odaId" gerekli.');
    const metin = metinDogrula(girdi.metin, 'metin', METIN_SINIRI);
    const calisanAdi = metinDogrula(girdi.calisan, 'calisan', 100);
    const model = girdi.model === undefined ? undefined : secim(girdi.model, 'model', MODELLER);
    if (!Array.isArray(girdi.dosyalar)) throw new DogrulamaHatasi('"dosyalar" liste olmalı.');
    if (girdi.dosyalar.length > DOSYA_SINIRI) throw new DogrulamaHatasi(`En fazla ${DOSYA_SINIRI} dosya seçilebilir.`);
    const { bina, kat, oda } = odaHazirla(girdi.odaId);
    const calisan = odaCalisanlari(oda).calisanlar.find((c) => c.ad === calisanAdi);
    if (calisan === undefined) throw new DogrulamaHatasi('Bu çalışan bu odada görev alamaz.');
    const cwd = oda.klasorler[0];
    if (cwd === undefined) throw new DogrulamaHatasi('Bu odanın klasörü yok.');
    const yollar = dosyalariCoz(girdi.dosyalar, oda);
    // Dosyalar, görev metninin sonuna eklenir. Böylece kayıtlı metin dosyaları da taşır ve
    // sürdürülen görev aynı dosyaları görür. 20.000 karakter sınırı yalnız kullanıcının metnine uygulanır.
    const tamMetin = yollar.length === 0 ? metin : metin + DOSYA_BASLIGI + yollar.join('\n');
    const m = modelSec(model, calisan.model, bina.ayarlar);
    const g = yeniGorev({ katId: kat.id, odaId: oda.id, calisan: calisan.ad, metin: tamMetin, cwd, model: m.kayit, sessionId: null, ustGorevId: null });
    return kuyrugaAl(g, {
      klasorler: oda.klasorler,
      calisanTanimi: calisan,
      butceUsd: bina.ayarlar.gorevButcesiUsd,
      zamanAsimiMs: bina.ayarlar.zamanAsimiDakika * 60000,
      modelArgumani: m.arguman,
    });
  }

  // Panelin üye ve özet görevleri. Doğrulama panel katmanında yapılmıştır, burada yalnız oda ve
  // çalışan yeniden çözülür. Dosya listesi metnin içindedir.
  function panelGorevVer(girdi: PanelGorevGirdisi): Gorev {
    const { bina, kat, oda } = odaHazirla(girdi.odaId);
    const calisan = odaCalisanlari(oda).calisanlar.find((c) => c.ad === girdi.calisan);
    if (calisan === undefined) throw new DogrulamaHatasi('Bu çalışan bu odada görev alamaz.');
    const cwd = oda.klasorler[0];
    if (cwd === undefined) throw new DogrulamaHatasi('Bu odanın klasörü yok.');
    const m = modelSec(undefined, calisan.model, bina.ayarlar);
    const g = yeniGorev({ katId: kat.id, odaId: oda.id, calisan: calisan.ad, metin: girdi.metin, cwd, model: m.kayit, sessionId: null, ustGorevId: null });
    g.baslik = girdi.baslik;
    g.panelId = girdi.panelId;
    g.ciktiDosyasi = girdi.ciktiDosyasi;
    return kuyrugaAl(g, {
      klasorler: oda.klasorler,
      calisanTanimi: calisan,
      butceUsd: bina.ayarlar.gorevButcesiUsd,
      zamanAsimiMs: bina.ayarlar.zamanAsimiDakika * 60000,
      modelArgumani: m.arguman,
    });
  }

  // Ebeveyn görevden yeni bir görev açar. `resume` verilirse oturum sürdürülür, verilmezse
  // `metin` sıfırdan yeni bir çalıştırma olur.
  function ebeveyndenAc(ust: Gorev, metinGirdisi: string, resumeGirdisi: string | null): Gorev {
    const { bina, kat, oda } = odaHazirla(ust.odaId);
    kapsamKontrol(ust, oda);
    const calisan = odaCalisanlari(oda).calisanlar.find((c) => c.ad === ust.calisan);
    if (calisan === undefined) throw new DogrulamaHatasi('Bu görevin çalışanı artık odada değil, devam edilemez.');
    let metin = metinGirdisi;
    let resume = resumeGirdisi;
    // Eski sürümde oda klasöründe açılmış oturum burada bulunmaz. O zaman yeni oturum açılır ve
    // önceki soru ile cevap mesajın başına eklenir.
    if (resume !== null && !oturumVarMi(resume)) {
      metin = baglamliMetin(ust, metin);
      resume = null;
    }
    const g = yeniGorev({
      katId: kat.id, odaId: oda.id, calisan: ust.calisan, metin, cwd: ust.cwd, model: ust.model,
      sessionId: resume, ustGorevId: ust.ustGorevId ?? ust.id,
    });
    // Panel görevinin devamı panele bağlı kalır ve panel dosyasını paylaşır (kendi dosyasını yazmaz).
    if (ust.panelId !== null) {
      g.panelId = ust.panelId;
      g.ciktiDosyasi = ust.ciktiDosyasi;
    }
    const c: Calisma = {
      klasorler: oda.klasorler,
      calisanTanimi: calisan,
      butceUsd: bina.ayarlar.gorevButcesiUsd,
      zamanAsimiMs: bina.ayarlar.zamanAsimiDakika * 60000,
      // Kayıtlı ad bilinen bir model değilse ajan kendi modeliyle çalışır.
      modelArgumani: (MODELLER as readonly string[]).includes(ust.model) ? ust.model : '',
    };
    if (resume !== null) c.resume = resume;
    return kuyrugaAl(g, c);
  }

  function baglamliMetin(ust: Gorev, mesaj: string): string {
    const cevap = ust.sonuc.length > SONUC_OZET_SINIRI ? `${ust.sonuc.slice(0, SONUC_OZET_SINIRI)}\n[kısaltıldı]` : ust.sonuc;
    return `Önceki görevin sorusu:\n${ust.metin}\n\nO görevde verdiğin cevap:\n${cevap}\n\nYeni mesaj:\n${mesaj}`;
  }

  function devamEt(id: string, mesaj: string): Gorev {
    const ust = depo.al(id);
    if (ust === null) throw new DogrulamaHatasi('Görev bulunamadı.', 404);
    const metin = metinDogrula(mesaj, 'metin', METIN_SINIRI);
    if (ust.sessionId === null) throw new DogrulamaHatasi('Bu görevin oturumu yok, devam edilemez.');
    if (ust.durum === 'sirada' || ust.durum === 'calisiyor') throw new DogrulamaHatasi('Görev henüz bitmedi.');
    return ebeveyndenAc(ust, metin, ust.sessionId);
  }

  // Düzeltme notu, devam mesajıyla aynı anda gider. Sınıflama beklenmez: görev hemen döner.
  function duzelt(id: string, not: string): Gorev {
    const ust = depo.al(id);
    const yeni = devamEt(id, not);
    if (ust !== null) {
      const is: Promise<void> = ogren(ust.calisan, ust.baslik, not).finally(() => ogrenmeler.delete(is));
      ogrenmeler.add(is);
    }
    return yeni;
  }

  // Sınıflama başarısız olursa not tek seferlik kural olarak kaydedilir. Log yalnız hata türünü taşır,
  // not ve kural metni hiçbir zaman yazılmaz.
  async function ogren(calisan: string, baslik: string, not: string): Promise<void> {
    const anahtar = randomUUID();
    let sonuc = siniflaCevap('', not);
    try {
      const cevap = await siniflaCalistir(komutBul, not, baslik, (iptal) => iptaller.set(anahtar, iptal));
      if (cevap === null) sunucuLogu('siniflama-basarisiz', 'hata=claude-yok-ya-da-hata');
      else sonuc = siniflaCevap(cevap, not);
    } catch (e) {
      sunucuLogu('siniflama-basarisiz', `hata=${e instanceof Error ? e.name : 'bilinmeyen'}`);
    } finally {
      iptaller.delete(anahtar);
    }
    // Kapanışta ev klasörü kalkmış olabilir, bu yüzden yazılmaz.
    if (kapali) return;
    try {
      kuralEkle(calisan, sonuc.tur, sonuc.kural, not);
    } catch (e) {
      sunucuLogu('kural-yazilamadi', `hata=${e instanceof Error ? e.name : 'bilinmeyen'}`);
    }
  }

  async function ogrenmeBekle(): Promise<void> {
    while (ogrenmeler.size > 0) await Promise.allSettled([...ogrenmeler]);
  }

  // Hiç başlamamış (sıradayken kesilmiş) görev özgün metniyle yeniden çalışır. Kök görevde
  // oturum yoktur, --resume olmadan baştan başlar. Devam ve düzelt görevi üst görevin oturumunu
  // açılışta taşır, onun mesajı o oturuma --resume ile gider. Başlamış görevde oturum varsa
  // "kaldığın yerden" mesajı gider, yoksa özgün metin baştan çalışır.
  function surdur(id: string): Gorev {
    const ust = depo.al(id);
    if (ust === null) throw new DogrulamaHatasi('Görev bulunamadı.', 404);
    if (ust.durum !== 'kesildi') throw new DogrulamaHatasi('Yalnız kesilen görev sürdürülebilir.');
    if (ust.baslama === null) return ebeveyndenAc(ust, ust.metin, ust.sessionId);
    if (ust.sessionId === null) return ebeveyndenAc(ust, ust.metin, null);
    return ebeveyndenAc(ust, SURDUR_MESAJI, ust.sessionId);
  }

  function acilistaKesilenleriIsaretle(): number {
    let adet = 0;
    const simdi = Date.now();
    for (const durum of ['calisiyor', 'sirada'] as const) {
      for (const g of depo.durumdakiler(durum)) {
        depo.guncelle(g.id, { durum: 'kesildi', bitis: simdi });
        adet += 1;
      }
    }
    if (adet > 0) sunucuLogu('gorev-kesildi', `adet=${adet}`);
    return adet;
  }

  function iptalEt(id: string): Gorev {
    const mevcut = depo.al(id);
    if (mevcut === null) throw new DogrulamaHatasi('Görev bulunamadı.', 404);
    if (mevcut.durum !== 'sirada' && mevcut.durum !== 'calisiyor') {
      throw new DogrulamaHatasi('Yalnız sırada ya da çalışan bir görev durdurulabilir.');
    }
    iptalEdilenler.add(id);
    const durdur = iptaller.get(id);
    if (durdur !== undefined) durdur();
    const simdi = Date.now();
    const sonucMetni = mevcut.sonuc !== '' ? mevcut.sonuc : 'Görev kullanıcı tarafından durduruldu.';
    depo.guncelle(id, { durum: 'kesildi', bitis: simdi, sonuc: sonucMetni });
    sunucuLogu('gorev-iptal', `id=${id}`);
    gorevDuyur(id);
    return depo.al(id) ?? { ...mevcut, durum: 'kesildi', bitis: simdi, sonuc: sonucMetni };
  }

  function hepsiniDurdur(): void {
    kapali = true;
    for (const iptal of iptaller.values()) iptal();
  }

  // Sonuç satırını yazar. Log yalnız id, durum, süre, token ve hata türünü taşır.
  function bitir(id: string, baslangic: number, durum: 'bitti' | 'hata', sonuc: string, r: CalistirSonuc | null, ciktiYazilsin: boolean, hataTuru: string | null): void {
    const mevcut = depo.al(id);
    if (mevcut === null) return;
    const bitis = Date.now();
    const alanlar: Partial<Gorev> = { durum, sonuc, bitis };
    if (r !== null) {
      alanlar.kullanim = r.kullanim;
      let netMaliyet = r.maliyetUsd;
      const oturum = r.sessionId ?? mevcut.sessionId;
      // Devam et / Düzelt oturumlarında Claude birikimli toplam döndüğünde önceki adımların tutarı düşülür.
      if (netMaliyet !== null && mevcut.ustGorevId !== null && oturum !== null) {
        const onceki = depo.oturumMaliyeti(oturum, id);
        if (onceki > 0 && netMaliyet >= onceki) netMaliyet = Number((netMaliyet - onceki).toFixed(6));
      }
      alanlar.maliyetUsd = netMaliyet;
      alanlar.araclar = r.araclar;
      if (r.sessionId !== null) alanlar.sessionId = r.sessionId;
    }
    // Panel görevleri kendi dosyasını yazmaz, dosyayı panel yazar.
    if (ciktiYazilsin && mevcut.panelId === null) {
      try {
        alanlar.ciktiDosyasi = ciktiYaz({ ...mevcut, ...alanlar });
      } catch (e) {
        sunucuLogu('cikti-yazilamadi', `id=${id} hata=${e instanceof Error ? e.name : 'bilinmeyen'}`);
      }
    }
    depo.guncelle(id, alanlar);
    const k = alanlar.kullanim ?? mevcut.kullanim;
    const satir = `id=${id} durum=${durum} sureMs=${bitis - baslangic} girdi=${k.girdi} cikti=${k.cikti} onbellekYazma=${k.onbellekYazma} onbellekOkuma=${k.onbellekOkuma}`;
    sunucuLogu('gorev-bitti', hataTuru === null ? satir : `${satir} hata=${hataTuru}`);
    gorevDuyur(id);
    const son = depo.al(id);
    if (son !== null && son.panelId !== null && panelDinleyici !== null) {
      try {
        panelDinleyici(son);
      } catch (e) {
        sunucuLogu('panel-hatasi', `id=${id} hata=${e instanceof Error ? e.name : 'bilinmeyen'}`);
      }
    }
  }

  async function isYurut(id: string, c: Calisma): Promise<void> {
    if (kapali) return;
    if (iptalEdilenler.has(id)) {
      iptalEdilenler.delete(id);
      return;
    }
    const g = depo.al(id);
    if (g === null || g.durum !== 'sirada') return;
    const baslangic = Date.now();
    depo.guncelle(id, { durum: 'calisiyor', baslama: baslangic });
    gorevDuyur(id);
    let ajanDosyasi: string | null = null;
    try {
      const komut = komutBul();
      if (komut === null) {
        bitir(id, baslangic, 'hata', CLAUDE_YOK, null, false, 'claude-yok');
        return;
      }
      ajanDosyasi = projeAjaniDosyasi(c.calisanTanimi, id);
      const args = argumanlarKur({
        calisan: g.calisan,
        ek: `${promptEki(g.katId, g.calisan)}\n\nOda klasörleri (dosyaları bu klasörlerde ara):\n${c.klasorler.join('\n')}`,
        model: c.modelArgumani,
        klasorler: c.klasorler,
        butceUsd: c.butceUsd,
        maxTurns: AJAN_TUR_SINIRI,
        ...(ajanDosyasi === null ? {} : { ajanDosyasi }),
        ...(c.resume === undefined ? {} : { resume: c.resume }),
      });
      const surec = calistir({
        komut,
        args,
        cwd: ajanCalismaKlasoru(),
        stdin: g.metin,
        zamanAsimiMs: c.zamanAsimiMs,
        izinliAraclar: ARACLAR.split(','),
        kota: kotaGeldi,
        olay: (e) => {
          // Canlı metin parçaları yalnız yayınlanır, veritabanına yazılmaz.
          if (e.tur === 'baslangic') {
            depo.guncelle(id, { sessionId: e.sessionId });
            gorevDuyur(id);
          } else if (e.tur === 'arac') yayin({ tur: 'arac', gorevId: id, ad: e.ad, ozet: e.ozet });
          else if (e.tur === 'metin') yayin({ tur: 'metin', gorevId: id, parca: e.metin });
        },
      });
      iptaller.set(id, surec.iptal);
      let r: CalistirSonuc;
      try {
        r = await surec.bitti;
      } finally {
        iptaller.delete(id);
      }
      // Kapanışta ya da kullanıcı iptalinde görev durumunu ezme.
      if (kapali) return;
      if (iptalEdilenler.has(id)) {
        iptalEdilenler.delete(id);
        return;
      }
      if (r.durum !== 'bitti') {
        const sinif = hataSinifi(r);
        const sayac = denemeler.get(id) ?? { gecici: 0, kota: 0 };
        if ((sinif === 'kota' && sayac.kota < KOTA_DENEME_SINIRI) || (sinif === 'gecici' && sayac.gecici < GECICI_DENEME_SINIRI)) {
          yenidenSirala(id, c, sinif, r);
          return;
        }
      }
      denemeler.delete(id);
      if (r.durum === 'bitti') bitir(id, baslangic, 'bitti', r.metin, r, true, null);
      else if (r.durum === 'zamanAsimi') bitir(id, baslangic, 'hata', ZAMAN_ASIMI, r, false, 'zaman-asimi');
      else if (r.guvenlik === true) bitir(id, baslangic, 'hata', r.hataMesaji ?? 'Güvenlik kontrolü görevi durdurdu.', r, false, 'guvenlik');
      else bitir(id, baslangic, 'hata', r.metin !== '' ? r.metin : (r.hataMesaji ?? 'Görev hata ile bitti.'), r, r.metin !== '', 'claude-hatasi');
    } catch (e) {
      sunucuLogu('gorev-hatasi', `id=${id} hata=${e instanceof Error ? e.name : 'bilinmeyen'}`);
      if (!kapali) bitir(id, baslangic, 'hata', BEKLENMEYEN, null, false, 'beklenmeyen');
    } finally {
      projeAjaniDosyasiSil(ajanDosyasi);
    }
  }

  function panelDinle(fn: (g: Gorev) => void): void {
    panelDinleyici = fn;
  }

  return { gorevVer, panelGorevVer, panelDinle, devamEt, duzelt, ogrenmeBekle, surdur, iptalEt, acilistaKesilenleriIsaretle, hepsiniDurdur, yenidenDene, kotaDurumu, kuyruk };
}
