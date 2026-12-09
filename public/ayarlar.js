// Ayarlar penceresi: eşzamanlılık, görev bütçesi, zaman aşımı, varsayılan model, Claude yolu.
// Sınırlar src/bina/sema.ts ile aynıdır. Kayıt PUT /api/bina ile tüm binayı yazar.
import { istek } from './api.js';
import { el } from './yardimci.js';
import { SES_OLAYLARI, sesOlaylariOku, sesOlaylariYaz } from './ucboyut/ses.js';
import { alan, binaYaz, dugmeSatiri, hataGoster, hataTemizle, metinGirdisi, pencereKur, yolGecerli } from './form-ortak.js';

const MODELLER = [['sonnet', 'Sonnet'], ['opus', 'Opus'], ['haiku', 'Haiku']];

function sayiGirdisi(alt, ust, adim) {
  return el('input', { type: 'number', min: alt, max: ust, step: adim, inputmode: 'decimal' });
}

export function ayarlarKur(durum, eylem) {
  const dugme = document.getElementById('ayarlar-ac');
  const { pencere, baslik, hata, form } = pencereKur('ayarlar-diyalog');
  baslik.textContent = 'Ayarlar';
  const esZamanli = sayiGirdisi(1, 6, 1);
  const butce = sayiGirdisi(0.05, 20, 0.05);
  const zamanAsimi = sayiGirdisi(1, 120, 1);
  const model = el('select', { 'aria-label': 'Varsayılan model' });
  const claudeYolu = metinGirdisi(260);
  const kaydet = el('button', { type: 'submit', sinif: 'dugme birincil', metin: 'Kaydet' });
  // Ses seçimi bu bilgisayarın tarayıcısında saklanır, bina.json'a yazılmaz.
  const sesKutulari = SES_OLAYLARI.map(([ad, etiket]) => {
    const kutu = el('input', { type: 'checkbox' });
    kutu.addEventListener('change', () => sesOlaylariYaz(Object.fromEntries(sesKutulari.map(([a, k]) => [a, k.checked]))));
    return [ad, kutu, etiket];
  });
  const yedekBilgi = el('p', { sinif: 'ikincil', role: 'status' });
  const dosyaSec = el('input', { type: 'file', accept: '.json', hidden: true });
  const yedekIndir = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Yedek indir (.json)' });
  const yedekYukle = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Yedekten yükle' });

  form.append(
    alan('Aynı anda çalışan görev sayısı', esZamanli, '1 ile 6 arası tam sayı.'),
    alan('Görev başına bütçe (dolar)', butce, '0,05 ile 20 arası.'),
    alan('Görev zaman aşımı (dakika)', zamanAsimi, '1 ile 120 arası tam sayı.'),
    alan('Varsayılan model', model, 'Çalışanın dosyasında model yazmıyorsa bu kullanılır.'),
    alan('Claude yolu', claudeYolu, 'İsteğe bağlı, mutlak yol (ör. C:\\Users\\ad\\.local\\bin\\claude.exe). Boşsa Gökdelen kendisi bulur.'),
    el('p', { sinif: 'ikincil', metin: 'Pro abonelikte dolar tutarı tahmindir; asıl sınır 5 saatlik ve haftalık kullanım.' }),
    el('fieldset', { sinif: 'ses-olaylari' }, el('legend', { metin: 'Ses çıkaran olaylar (Ses: Açık iken)' }),
      ...sesKutulari.map(([, kutu, etiket]) => el('label', { sinif: 'satir' }, kutu, el('span', { metin: etiket })))),
    el('div', { sinif: 'yedek-kutu' }, el('strong', { metin: 'Bina, hafıza ve kural yedeği' }), el('div', { sinif: 'satir' }, yedekIndir, yedekYukle, dosyaSec), yedekBilgi),
    dugmeSatiri(kaydet, el('button', { type: 'button', sinif: 'dugme', metin: 'Vazgeç', tikla: () => pencere.close() })),
  );
  let islemde = false;

  function ac() {
    if (durum.bina === null) return;
    const a = durum.bina.ayarlar;
    hataTemizle(hata);
    esZamanli.value = String(a.esZamanliGorev);
    butce.value = String(a.gorevButcesiUsd);
    zamanAsimi.value = String(a.zamanAsimiDakika);
    model.replaceChildren();
    const secenekler = [...MODELLER];
    // bina.json elle başka bir model adıyla yazılmışsa o da seçenek olarak kalır, kayıtta bozulmaz.
    if (!secenekler.some(([d]) => d === a.varsayilanModel)) secenekler.push([a.varsayilanModel, a.varsayilanModel]);
    for (const [deger, metin] of secenekler) model.append(el('option', { value: deger, metin }));
    model.value = a.varsayilanModel;
    claudeYolu.value = a.claudeYolu ?? '';
    const secim = sesOlaylariOku();
    for (const [ad, kutu] of sesKutulari) kutu.checked = secim[ad];
    pencere.showModal();
    esZamanli.focus();
  }

  function sayiHatasi(girdi, etiket, alt, ust, tamSayi) {
    const v = girdi.value.trim() === '' ? NaN : Number(girdi.value);
    if (!Number.isFinite(v) || (tamSayi && !Number.isInteger(v)) || v < alt || v > ust) {
      return `${etiket} ${alt} ile ${ust} arasında ${tamSayi ? 'tam sayı' : 'sayı'} olmalı.`;
    }
    return null;
  }

  form.addEventListener('submit', async (olay) => {
    olay.preventDefault();
    if (islemde) return;
    const hatalar = [
      sayiHatasi(esZamanli, 'Aynı anda çalışan görev sayısı', 1, 6, true),
      sayiHatasi(butce, 'Görev bütçesi', 0.05, 20, false),
      sayiHatasi(zamanAsimi, 'Zaman aşımı', 1, 120, true),
    ].filter((h) => h !== null);
    const yol = claudeYolu.value.trim();
    if (yol !== '' && !yolGecerli(yol)) hatalar.push('Claude yolu sürücü harfiyle başlayan mutlak bir Windows yolu olmalı, ya da boş bırakılmalı.');
    if (hatalar.length > 0) return hataGoster(hata, hatalar);

    islemde = true;
    kaydet.disabled = true;
    hataTemizle(hata);
    try {
      const bina = structuredClone(durum.bina);
      bina.ayarlar = {
        esZamanliGorev: Number(esZamanli.value),
        gorevButcesiUsd: Number(butce.value),
        zamanAsimiDakika: Number(zamanAsimi.value),
        varsayilanModel: model.value,
      };
      if (yol !== '') bina.ayarlar.claudeYolu = yol;
      const sonuc = await binaYaz(bina);
      pencere.close();
      await eylem.binaDegisti(sonuc, undefined);
    } catch (e) {
      hataGoster(hata, e);
    } finally {
      islemde = false;
      kaydet.disabled = false;
    }
  });

  yedekIndir.addEventListener('click', async () => {
    yedekBilgi.textContent = 'Yedek hazırlanıyor...';
    try {
      const veri = await istek('GET', '/api/yedek');
      const tarih = new Date().toISOString().slice(0, 10);
      const blob = new Blob([JSON.stringify(veri, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `gokdelen-yedek-${tarih}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
      yedekBilgi.textContent = 'Yedek indirildi.';
    } catch (e) {
      hataGoster(hata, e);
      yedekBilgi.textContent = '';
    }
  });

  yedekYukle.addEventListener('click', () => { dosyaSec.value = ''; dosyaSec.click(); });
  dosyaSec.addEventListener('change', async () => {
    const dosya = dosyaSec.files?.[0];
    if (!dosya) return;
    if (!confirm('Seçilen yedek mevcut bina, kat hafızaları ve kuralların üstüne yazılacak. Devam edilsin mi?')) return;
    yedekBilgi.textContent = 'Geri yükleniyor...';
    hataTemizle(hata);
    try {
      const ham = JSON.parse(await dosya.text());
      const sonuc = await istek('POST', '/api/yedek', ham);
      yedekBilgi.textContent = `Geri yüklendi (${sonuc.geriYuklenen.hafiza} hafıza, ${sonuc.geriYuklenen.kural} kural).`;
      await eylem.binaDegisti(sonuc, undefined);
    } catch (e) {
      hataGoster(hata, e);
      yedekBilgi.textContent = '';
    }
  });

  dugme.addEventListener('click', ac);
  return { ac };
}
