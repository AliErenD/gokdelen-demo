// Sağ panel: seçili görevin sonucu, devam et, kaldığı yerden sürdür, terminalde aç, çıktıyı göster.
// Sonuç metni untrusted'tır: yalnız textContent ile basılır, görünüm CSS white-space: pre-wrap ile gelir.
import { istek } from './api.js';
import { markdownCiz } from './markdown.js';
import { panelGorunumKur } from './panel-gorunum.js';
import { bosalt, durumRozeti, el, maliyetMetni, odaEtiketi, sayiMetni, tokenToplami, zamanMetni } from './yardimci.js';

// Terminal ajanın konuşmasını sürdürmez, görevin klasöründe yeni bir oturum açar.
const DUZELT_BILGISI = 'Düzeltme gönderildi, kural olarak sınıflanıyor.';
const TERMINAL_UYARISI = "Terminalde görevin klasöründe yeni bir Claude Code oturumu açılır. Ajanın bu görevdeki konuşması oraya taşınmaz. Claude her işlem için senden izin ister ve internete çıkamaz.";

export function sonucPanelKur(durum, eylem) {
  const bos = document.getElementById('sonuc-bos');
  const icerik = document.getElementById('sonuc-icerik');
  const baslik = document.getElementById('sonuc-baslik');
  const ust = document.getElementById('sonuc-ust');
  const sayilar = document.getElementById('sonuc-sayilar');
  const arac = document.getElementById('sonuc-arac');
  const metin = document.getElementById('sonuc-metin');
  const mdKap = document.getElementById('sonuc-md');
  const surdurKutusu = document.getElementById('sonuc-surdur');
  const surdurDugme = document.getElementById('surdur-dugme');
  const devamMetin = document.getElementById('devam-metin');
  const devamDugme = document.getElementById('devam-dugme');
  const devamUyari = document.getElementById('devam-uyari');
  const duzeltMetin = document.getElementById('duzelt-metin');
  const duzeltDugme = document.getElementById('duzelt-dugme');
  const duzeltUyari = document.getElementById('duzelt-uyari');
  const duzeltBilgi = document.getElementById('duzelt-bilgi');
  const eylemKutusu = document.getElementById('sonuc-eylemler');
  const durdurDugme = el('button', { type: 'button', sinif: 'dugme kirmizi', metin: 'Görevi durdur', hidden: true });
  const kopyalaDugme = el('button', { type: 'button', sinif: 'dugme', metin: 'Kopyala', hidden: true });
  const gorunumDugme = el('button', { type: 'button', sinif: 'dugme', metin: 'Düz metin', hidden: true });
  const terminalDugme = el('button', { type: 'button', sinif: 'dugme', metin: 'Terminalde aç', hidden: true });
  const gezginDugme = el('button', { type: 'button', sinif: 'dugme', metin: 'Çıktı dosyasını göster', hidden: true });
  const devirDugme = el('button', { type: 'button', sinif: 'dugme', metin: 'Başka kata devret', hidden: true });
  const panelDugme = el('button', { type: 'button', sinif: 'dugme', metin: 'Panel görünümüne dön', hidden: true });
  const eylemUyari = el('span', { sinif: 'uyari', role: 'alert' });
  eylemKutusu.append(durdurDugme, kopyalaDugme, gorunumDugme, panelDugme, devirDugme, gezginDugme, terminalDugme, eylemUyari);
  const panelGorunum = panelGorunumKur(durum, eylem);
  let gosterilenId = null;
  let islemde = false;
  let eylemde = false;
  let bicimli = true;

  function acik() {
    return durum.acikGorevId === null ? undefined : durum.gorevler.get(durum.acikGorevId);
  }

  function metniGuncelle(g) {
    const bitmis = g.durum === 'bitti' || g.durum === 'hata';
    let m;
    if (bitmis) m = g.sonuc;
    else if (g.durum === 'kesildi') m = durum.canliMetin.get(g.id) ?? g.sonuc;
    else m = durum.canliMetin.get(g.id) ?? '';
    if (m === '' && g.durum === 'sirada') m = 'Sırada bekliyor.';
    else if (m === '' && g.durum === 'calisiyor') m = 'Çalışıyor, henüz metin yok.';
    metin.textContent = m;
    if (mdKap) {
      if (bicimli) {
        markdownCiz(mdKap, m);
        mdKap.hidden = false;
        metin.hidden = true;
      } else {
        mdKap.hidden = true;
        metin.hidden = false;
      }
    }
  }

  function aracGuncelle(g) {
    const satir = g.durum === 'calisiyor' ? (durum.canliArac.get(g.id) ?? null) : null;
    arac.hidden = satir === null;
    arac.textContent = satir ?? '';
  }

  function kontrolleriGuncelle(g) {
    surdurKutusu.hidden = g.durum !== 'kesildi';
    const devamEdilemez = g.sessionId === null || g.durum === 'sirada' || g.durum === 'calisiyor';
    devamMetin.disabled = devamEdilemez || islemde;
    devamDugme.disabled = devamEdilemez || islemde;
    surdurDugme.disabled = islemde;
    // Düzelt, devam ile aynı koşulda açılır: görev bitmiş ve oturumu olmalı.
    duzeltMetin.disabled = devamEdilemez || islemde;
    duzeltDugme.disabled = devamEdilemez || islemde;
    duzeltMetin.title = devamMetin.title;
    if (devamUyari.textContent === '') {
      if (g.durum === 'sirada' || g.durum === 'calisiyor') devamMetin.title = 'Görev bitince devam edebilirsin.';
      else if (g.sessionId === null) devamMetin.title = 'Bu görevin konuşması yok, devam edilemez.';
      else devamMetin.title = '';
    }
  }

  // Düğmeler yalnız işe yarayacakları görevde görünür. Kutu boşsa tamamen gizlenir.
  function eylemleriGuncelle(g) {
    const aktif = g.durum === 'calisiyor' || g.durum === 'sirada';
    const metinVar = metin.textContent.trim() !== '';
    durdurDugme.hidden = !aktif;
    durdurDugme.disabled = eylemde;
    kopyalaDugme.hidden = !metinVar;
    gorunumDugme.hidden = !metinVar || !mdKap;
    gorunumDugme.textContent = bicimli ? 'Düz metin' : 'Biçimli';
    terminalDugme.hidden = aktif;
    gezginDugme.hidden = g.ciktiDosyasi === null;
    devirDugme.hidden = g.durum !== 'bitti' || (g.sonuc || '').trim() === '';
    panelDugme.hidden = g.panelId === null;
    terminalDugme.disabled = eylemde;
    gezginDugme.disabled = eylemde;
    eylemKutusu.hidden = durdurDugme.hidden && kopyalaDugme.hidden && terminalDugme.hidden && gezginDugme.hidden && devirDugme.hidden && panelDugme.hidden && eylemUyari.textContent === '';
  }

  function ciz() {
    // Panel açıksa sağ panelde panel görünümü durur.
    if (durum.acikPanelId !== null) {
      bos.hidden = true;
      icerik.hidden = true;
      gosterilenId = null;
      panelGorunum.goster();
      return;
    }
    panelGorunum.gizle();
    const g = acik();
    if (g === undefined) {
      bos.hidden = false;
      icerik.hidden = true;
      gosterilenId = null;
      return;
    }
    bos.hidden = true;
    icerik.hidden = false;
    if (gosterilenId !== g.id) {
      // Başka göreve geçildi: devam kutusu ve uyarı sıfırlanır.
      gosterilenId = g.id;
      devamMetin.value = '';
      devamUyari.textContent = '';
      duzeltMetin.value = '';
      duzeltUyari.textContent = '';
      duzeltBilgi.textContent = '';
      eylemUyari.textContent = '';
    }
    baslik.textContent = g.baslik;
    bosalt(ust);
    ust.append(
      durumRozeti(g.durum),
      el('span', { sinif: 'ust-bilgi', metin: `${g.calisan} · ${odaEtiketi(durum.bina, g.odaId)}` }),
      el('span', { sinif: 'ust-bilgi', metin: zamanMetni(g.olusturma) }),
    );
    sayilar.textContent = `${sayiMetni(tokenToplami(g.kullanim))} token · ${maliyetMetni(g.maliyetUsd)}`;
    aracGuncelle(g);
    metniGuncelle(g);
    kontrolleriGuncelle(g);
    eylemleriGuncelle(g);
  }

  // Canlı metin parçası geldi. Yalnız açık görev için çağrılır.
  function canliGuncelle() {
    const g = acik();
    if (g === undefined) return;
    aracGuncelle(g);
    metniGuncelle(g);
  }

  async function yeniGorevAc(yol, govde) {
    const g = acik();
    if (g === undefined || islemde) return;
    islemde = true;
    devamUyari.textContent = '';
    kontrolleriGuncelle(g);
    try {
      const sonuc = await istek('POST', yol, govde);
      devamMetin.value = '';
      eylem.gorevVerildi(sonuc.gorev);
    } catch (e) {
      devamUyari.textContent = e.message;
    } finally {
      islemde = false;
      const son = acik();
      if (son !== undefined) kontrolleriGuncelle(son);
    }
  }

  // Terminal ve Gezgin istekleri: sunucu yalnız { tamam: true } ya da { hata } döner.
  async function eylemIstegi(yol) {
    const g = acik();
    if (g === undefined || eylemde) return;
    eylemde = true;
    eylemUyari.textContent = '';
    eylemleriGuncelle(g);
    try {
      await istek('POST', `/api/gorevler/${encodeURIComponent(g.id)}/${yol}`, {});
    } catch (e) {
      eylemUyari.textContent = e.message;
    } finally {
      eylemde = false;
      const son = acik();
      if (son !== undefined) eylemleriGuncelle(son);
    }
  }

  function devamGonder() {
    const g = acik();
    if (g === undefined) return;
    const m = devamMetin.value.trim();
    if (m === '') {
      devamUyari.textContent = 'Devam metni boş.';
      return;
    }
    yeniGorevAc(`/api/gorevler/${encodeURIComponent(g.id)}/devam`, { metin: m });
  }

  // Not devam mesajı olarak gider, sunucu arka planda kural olarak sınıflar. Yeni görev açılır.
  async function duzeltGonder() {
    const g = acik();
    if (g === undefined || islemde) return;
    const m = duzeltMetin.value.trim();
    if (m === '') {
      duzeltUyari.textContent = 'Düzeltme notu boş.';
      return;
    }
    islemde = true;
    duzeltUyari.textContent = '';
    duzeltBilgi.textContent = '';
    kontrolleriGuncelle(g);
    try {
      const sonuc = await istek('POST', `/api/gorevler/${encodeURIComponent(g.id)}/duzelt`, { not: m });
      duzeltMetin.value = '';
      eylem.gorevVerildi(sonuc.gorev);
      // Yeni göreve geçilince alanlar sıfırlanır, bilgi bundan sonra yazılır.
      duzeltBilgi.textContent = DUZELT_BILGISI;
    } catch (e) {
      duzeltUyari.textContent = e.message;
    } finally {
      islemde = false;
      const son = acik();
      if (son !== undefined) kontrolleriGuncelle(son);
    }
  }

  duzeltDugme.addEventListener('click', duzeltGonder);
  duzeltMetin.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      duzeltGonder();
    }
  });
  devamDugme.addEventListener('click', devamGonder);
  devamMetin.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      devamGonder();
    }
  });
  durdurDugme.addEventListener('click', () => eylemIstegi('iptal'));
  kopyalaDugme.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(metin.textContent);
      kopyalaDugme.textContent = 'Kopyalandı';
      setTimeout(() => { kopyalaDugme.textContent = 'Kopyala'; }, 1500);
    } catch {
      eylemUyari.textContent = 'Panoya kopyalanamadı.';
    }
  });
  gorunumDugme.addEventListener('click', () => {
    bicimli = !bicimli;
    const g = acik();
    if (g !== undefined) {
      metniGuncelle(g);
      eylemleriGuncelle(g);
    }
  });
  terminalDugme.addEventListener('click', () => {
    // Uyarı onaylanmadan istek gitmez.
    if (confirm(TERMINAL_UYARISI)) eylemIstegi('terminal');
  });
  gezginDugme.addEventListener('click', () => eylemIstegi('gezgin'));
  devirDugme.addEventListener('click', () => {
    const g = acik();
    if (g !== undefined) eylem.devirPenceresiAc(g);
  });
  panelDugme.addEventListener('click', () => {
    const g = acik();
    if (g !== undefined && g.panelId !== null) eylem.panelAc(g.panelId);
  });
  surdurDugme.addEventListener('click', () => {
    const g = acik();
    if (g !== undefined) yeniGorevAc(`/api/gorevler/${encodeURIComponent(g.id)}/surdur`, {});
  });

  return { ciz, canliGuncelle, eylemKutusu, panelYenile: panelGorunum.yenile };
}
