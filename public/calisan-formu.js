// Yeni çalışan formu (spec §5.2). Kaydedince ~/.claude/agents/<ad>.md yazılır, var olan dosyaya dokunulmaz.
// İstenirse çalışan açık odaya da eklenir (PUT /api/bina ile tüm bina yazılır).
import { istek } from './api.js';
import { el } from './yardimci.js';
import { SINIR, alan, binaYaz, dugmeSatiri, hataGoster, hataTemizle, metinGirdisi, pencereKur } from './form-ortak.js';

const AD_DESENI = /^[a-z0-9-]{3,48}$/;
const AYRILMIS_AD = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/;
const ACIKLAMA_SINIRI = 300;
const TALIMAT_SINIRI = 20000;
const ARACLAR = ['Read', 'Glob', 'Grep'];
const MODELLER = [['', 'Varsayılan (binanın ayarı)'], ['sonnet', 'Sonnet'], ['opus', 'Opus'], ['haiku', 'Haiku']];

// Kat ön eki: yeni ajan adları çakışmasın diye (spec §5.2).
export function onEk(katId) {
  if (katId === 'okul') return 'okul-';
  if (katId === 'kariyer') return 'kariyer-';
  if (katId === 'muhendislik') return 'muh-';
  return `${katId ?? ''}-`;
}

export function calisanFormuKur(durum, eylem) {
  const dugme = document.getElementById('calisan-yeni');
  const { pencere, baslik, hata, form } = pencereKur('calisan-diyalog');
  baslik.textContent = 'Yeni çalışan';
  const ad = metinGirdisi(48);
  const aciklama = metinGirdisi(ACIKLAMA_SINIRI);
  const talimat = el('textarea', { rows: 8, maxlength: TALIMAT_SINIRI, 'aria-label': 'Talimat metni' });
  const model = el('select', { 'aria-label': 'Model' }, MODELLER.map(([deger, metin]) => el('option', { value: deger, metin })));
  const araclar = ARACLAR.map((a) => ({ a, kutu: el('input', { type: 'checkbox', checked: true }) }));
  const odayaEkle = el('input', { type: 'checkbox', checked: true });
  const odayaEkleAlan = el('label', { sinif: 'panel-kutu' }, odayaEkle, el('span', { id: 'calisan-oda-etiket' }));
  const bilgi = el('p', { sinif: 'ikincil', role: 'status' });
  const kaydet = el('button', { type: 'submit', sinif: 'dugme birincil', metin: 'Kaydet' });
  const aracSatiri = el('fieldset', { sinif: 'panel-uyeler-secim' }, el('legend', { metin: 'Araçlar (yalnız okuma araçları)' }));
  for (const { a, kutu } of araclar) aracSatiri.append(el('label', { sinif: 'panel-kutu' }, kutu, el('span', { metin: a })));
  form.append(
    bilgi,
    alan('Ad', ad, 'Küçük harf, rakam ve tire, 3-48 karakter. Kat ön eki ile başlar.'),
    alan('Açıklama', aciklama, `Tek satır, en fazla ${ACIKLAMA_SINIRI} karakter.`),
    alan('Talimat', talimat, `Ajanın nasıl çalışacağını anlatan metin, en fazla ${TALIMAT_SINIRI} karakter.`),
    alan('Model', model),
    aracSatiri,
    odayaEkleAlan,
    dugmeSatiri(kaydet, el('button', { type: 'button', sinif: 'dugme', metin: 'Kapat', tikla: () => pencere.close() })),
  );
  let islemde = false;

  function alanlariSifirla() {
    ad.value = onEk(durum.katId);
    aciklama.value = '';
    talimat.value = '';
    model.value = '';
    for (const { kutu } of araclar) kutu.checked = true;
  }

  function ac() {
    hataTemizle(hata);
    bilgi.textContent = '';
    alanlariSifirla();
    const oda = durum.bina?.katlar.flatMap((k) => k.odalar).find((o) => o.id === durum.odaId);
    odayaEkleAlan.hidden = oda === undefined;
    odayaEkle.checked = oda !== undefined;
    document.getElementById('calisan-oda-etiket').textContent = oda === undefined ? '' : `Çalışanı "${oda.ad}" odasına da ekle`;
    pencere.showModal();
    ad.focus();
    ad.setSelectionRange(ad.value.length, ad.value.length);
  }

  function dogrula() {
    const hatalar = [];
    if (!AD_DESENI.test(ad.value) || AYRILMIS_AD.test(ad.value)) hatalar.push('Ad küçük harf, rakam ve tire içermeli, 3-48 karakter olmalı.');
    const a = aciklama.value;
    if (a.trim() === '') hatalar.push('Açıklama boş olamaz.');
    else if (a.length > ACIKLAMA_SINIRI || /[\r\n]/.test(a)) hatalar.push(`Açıklama tek satır olmalı, en fazla ${ACIKLAMA_SINIRI} karakter.`);
    const t = talimat.value;
    if (t.trim() === '') hatalar.push('Talimat boş olamaz.');
    else if (t.length > TALIMAT_SINIRI) hatalar.push(`Talimat en fazla ${TALIMAT_SINIRI} karakter olabilir.`);
    if (!araclar.some(({ kutu }) => kutu.checked)) hatalar.push('En az bir araç seçilmeli.');
    return hatalar;
  }

  form.addEventListener('submit', async (olay) => {
    olay.preventDefault();
    if (islemde) return;
    const hatalar = dogrula();
    if (hatalar.length > 0) return hataGoster(hata, hatalar);
    islemde = true;
    kaydet.disabled = true;
    hataTemizle(hata);
    bilgi.textContent = '';
    const girdi = { ad: ad.value, aciklama: aciklama.value.trim(), talimat: talimat.value, araclar: araclar.filter(({ kutu }) => kutu.checked).map(({ a }) => a) };
    if (model.value !== '') girdi.model = model.value;
    try {
      await istek('POST', '/api/calisanlar', girdi);
    } catch (e) {
      hataGoster(hata, e);
      islemde = false;
      kaydet.disabled = false;
      return;
    }
    // Dosya yazıldı. Odaya eklemek ayrı bir adım: o başarısız olursa dosya yine de oradadır.
    try {
      if (!odayaEkleAlan.hidden && odayaEkle.checked) {
        const bina = structuredClone(durum.bina);
        const oda = bina.katlar.flatMap((k) => k.odalar).find((o) => o.id === durum.odaId);
        if (oda === undefined) throw new Error('Oda bulunamadı.');
        if (oda.calisanlar.length >= SINIR.calisan) throw new Error(`Bir odada en fazla ${SINIR.calisan} çalışan olabilir.`);
        if (!oda.calisanlar.includes(girdi.ad)) oda.calisanlar.push(girdi.ad);
        const sonuc = await binaYaz(bina);
        pencere.close();
        await eylem.binaDegisti(sonuc, { katId: durum.katId, odaId: durum.odaId });
      } else {
        bilgi.textContent = `"${girdi.ad}" çalışanı kaydedildi. Hiçbir odaya eklenmedi.`;
        alanlariSifirla();
      }
    } catch (e) {
      hataGoster(hata, [`"${girdi.ad}" dosyası yazıldı ama odaya eklenemedi. Oda penceresinden ekleyebilirsin.`, ...(e.hatalar ?? [e.message])]);
    }
    islemde = false;
    kaydet.disabled = false;
  });

  dugme.addEventListener('click', ac);
  return { ac };
}
