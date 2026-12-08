// Sağ panel: inceleme paneli görünümü. Üyelerin durumu, özet, çıktı dosyası adı ve toplamlar.
// Sunucudan gelen her metin yalnız textContent ile basılır (sonuç metni untrusted'tır).
import { istek } from './api.js';
import { bosalt, durumRozeti, el, maliyetMetni, sayiMetni, tokenToplami } from './yardimci.js';

const PANEL_DURUMLARI = {
  uyeler: 'Üyeler çalışıyor',
  ozet: 'Özet yazılıyor',
  bitti: 'Panel bitti',
};
const OZET_YOK = 'Özet yazılamadı.';
const YENILEME_GECIKMESI_MS = 150;

// Yol Windows ya da düz ad olabilir: yalnız dosya adı gösterilir.
function dosyaAdi(yol) {
  const parcalar = String(yol).split(/[\\/]/);
  return parcalar[parcalar.length - 1] ?? '';
}

export function panelGorunumKur(durum, eylem) {
  const kok = document.getElementById('panel-gorunum');
  const baslik = document.getElementById('panel-baslik');
  const ust = document.getElementById('panel-ust');
  const sayilar = document.getElementById('panel-sayilar');
  const dosya = document.getElementById('panel-dosya');
  const uyeListesi = document.getElementById('panel-uyeler');
  const ozetSatir = document.getElementById('panel-ozet-satir');
  const ozetMetin = document.getElementById('panel-ozet-metin');
  const gezgin = document.getElementById('panel-gezgin');
  const uyari = document.getElementById('panel-uyari');
  let veri = null; // son gelen { panelId, baslik, durum, uyeler, ozet, ciktiDosyasi, toplam }
  let zamanlayici = null;
  let eylemde = false;

  function gorevSatiri(g, etiket) {
    return el(
      'li',
      {},
      el(
        'button',
        { type: 'button', sinif: 'panel-uye', title: 'Bu görevin sonucunu aç', tikla: () => eylem.gorevAc(g.id) },
        durumRozeti(g.durum),
        el('span', { sinif: 'panel-uye-ad', metin: etiket }),
        el('span', { sinif: 'panel-uye-sayi', metin: `${sayiMetni(tokenToplami(g.kullanim))} token` }),
      ),
    );
  }

  function ciz() {
    if (veri === null || veri.panelId !== durum.acikPanelId) {
      baslik.textContent = 'Panel yükleniyor...';
      bosalt(ust);
      sayilar.textContent = '';
      dosya.textContent = '';
      bosalt(uyeListesi);
      bosalt(ozetSatir);
      ozetMetin.hidden = true;
      gezgin.disabled = true;
      return;
    }
    baslik.textContent = veri.baslik;
    bosalt(ust);
    ust.append(
      el('span', { sinif: 'durum', metin: PANEL_DURUMLARI[veri.durum] ?? String(veri.durum) }),
      el('span', { sinif: 'ust-bilgi', metin: `Özetleyici: ${veri.ozetleyici}` }),
    );
    sayilar.textContent = `${sayiMetni(veri.toplam.token)} token · ${maliyetMetni(veri.toplam.maliyetUsd)}`;
    dosya.textContent = dosyaAdi(veri.ciktiDosyasi);
    bosalt(uyeListesi);
    for (const g of veri.uyeler) uyeListesi.append(gorevSatiri(g, g.calisan));
    bosalt(ozetSatir);
    const ozet = veri.ozet;
    if (ozet !== null) {
      ozetSatir.append(gorevSatiri(ozet, ozet.calisan));
      ozetMetin.hidden = false;
      if (ozet.durum === 'bitti') ozetMetin.textContent = ozet.sonuc;
      else if (ozet.durum === 'hata') ozetMetin.textContent = OZET_YOK;
      else ozetMetin.textContent = 'Özet yazılıyor, henüz metin yok.';
    } else if (veri.durum === 'bitti') {
      ozetMetin.hidden = false;
      ozetMetin.textContent = OZET_YOK;
    } else {
      ozetMetin.hidden = false;
      ozetMetin.textContent = 'Özet, bütün üyeler bitince başlar.';
    }
    gezgin.disabled = eylemde;
  }

  async function yukle() {
    const id = durum.acikPanelId;
    if (id === null) return;
    try {
      const sonuc = await istek('GET', `/api/paneller/${encodeURIComponent(id)}`);
      // Bu arada başka panele geçildiyse eski cevap atılır.
      if (durum.acikPanelId !== id) return;
      veri = sonuc;
      uyari.textContent = '';
    } catch (e) {
      if (durum.acikPanelId === id) uyari.textContent = e.message;
    }
    if (durum.acikPanelId === id) ciz();
  }

  // Panelin görevlerinden biri değişince çağrılır. Art arda gelen olaylar tek istekte toplanır.
  function yenile() {
    if (durum.acikPanelId === null) return;
    clearTimeout(zamanlayici);
    zamanlayici = setTimeout(yukle, YENILEME_GECIKMESI_MS);
  }

  function goster() {
    kok.hidden = false;
    if (veri === null || veri.panelId !== durum.acikPanelId) uyari.textContent = '';
    ciz();
    yukle();
  }

  function gizle() {
    kok.hidden = true;
  }

  gezgin.addEventListener('click', async () => {
    // Panel dosyasını her üye görevi taşır. Gezgin rotası görev kimliğiyle çalışır.
    const g = veri?.uyeler[0];
    if (g === undefined || eylemde) return;
    eylemde = true;
    uyari.textContent = '';
    ciz();
    try {
      await istek('POST', `/api/gorevler/${encodeURIComponent(g.id)}/gezgin`, {});
    } catch (e) {
      uyari.textContent = e.message;
    } finally {
      eylemde = false;
      ciz();
    }
  });

  return { goster, gizle, yenile };
}
