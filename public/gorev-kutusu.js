// Alt bölüm: görev kutusu. Kime, model, dosya seçici, metin, gönder. İnceleme paneli sekmesi de burada.
import { adres, istek } from './api.js';
import { sablonlariBul } from './sablonlar.js';
import { bosalt, boyutMetni, el, klasorEksik, odaEtiketi } from './yardimci.js';

const EN_FAZLA_DOSYA = 20;
const EN_AZ_UYE = 2;
const EN_FAZLA_UYE = 6;
const UYE_UYARISI = 'Panel için 2 ile 6 arasında çalışan seç.';
// Çoğu iş için 2-3 üye yeter. Üstünde gönderirken onay istenir, çünkü her üye ayrı bir Claude çağrısıdır.
const ONERILEN_UYE = 3;

// Panel n üye ve 1 özet çağrısı yapar.
export function panelCagriMetni(uyeSayisi) {
  if (uyeSayisi === 0) return '0 seçili';
  return `${uyeSayisi} seçili, ${uyeSayisi + 1} Claude çağrısı (${uyeSayisi} üye ve 1 özet)`;
}

export function gorevKutusuKur(durum, eylem) {
  const kutu = document.getElementById('kutu');
  const odaEtiket = document.getElementById('kutu-oda');
  const calisanSecimi = document.getElementById('kutu-calisan');
  const modelSecimi = document.getElementById('kutu-model');
  const cipler = document.getElementById('kutu-cipler');
  const dosyaAc = document.getElementById('dosya-ac');
  const agac = document.getElementById('dosya-agaci');
  const agacKok = document.getElementById('agac-kok');
  const agacMesaj = document.getElementById('agac-mesaj');
  const agacKapat = document.getElementById('agac-kapat');
  const sablonKap = document.getElementById('kutu-sablonlar');
  const metin = document.getElementById('kutu-metin');
  const uyari = document.getElementById('kutu-uyari');
  const gonder = document.getElementById('gonder');
  const sekmeTek = document.getElementById('sekme-tek');
  const sekmePanel = document.getElementById('sekme-panel');
  const alanCalisan = document.getElementById('alan-calisan');
  const alanModel = document.getElementById('alan-model');
  const panelSecim = document.getElementById('panel-secim');
  const panelKutular = document.getElementById('panel-kutular');
  const panelSayac = document.getElementById('panel-sayac');
  const panelOzetleyici = document.getElementById('panel-ozetleyici');

  // Seçilen dosyalar: tam yol -> görünen ad. Sıra korunur.
  const secilenler = new Map();
  let agacOdaId = null;
  let bildirimSoruldu = false;
  let gonderiliyor = false;
  let mod = 'tek'; // 'tek' ya da 'panel'
  let secilenUyeler = []; // seçim sırası korunur: son seçilen varsayılan özetleyicidir

  function uyariYaz(m) {
    uyari.textContent = m;
  }

  function kapaliMi() {
    return durum.odaId === null || klasorEksik(durum, durum.odaId);
  }

  function ciplerCiz() {
    bosalt(cipler);
    for (const [yol, ad] of secilenler) {
      cipler.append(
        el(
          'span',
          { sinif: 'cip', title: yol },
          el('span', { metin: ad }),
          el('button', {
            type: 'button',
            sinif: 'cip-sil',
            metin: 'x',
            'aria-label': `${ad} dosyasını kaldır`,
            tikla: () => {
              secilenler.delete(yol);
              ciplerCiz();
              agacIsaretleriniYenile();
            },
          }),
        ),
      );
    }
  }

  function dosyaEkle(oge) {
    if (secilenler.has(oge.yol)) return;
    if (secilenler.size >= EN_FAZLA_DOSYA) {
      uyariYaz(`En fazla ${EN_FAZLA_DOSYA} dosya seçilebilir.`);
      return;
    }
    uyariYaz('');
    secilenler.set(oge.yol, oge.ad);
    ciplerCiz();
    agacIsaretleriniYenile();
  }

  function agacIsaretleriniYenile() {
    for (const d of agac.querySelectorAll('button.agac-dosya')) {
      d.classList.toggle('secili', secilenler.has(d.dataset.yol));
    }
  }

  // Bir klasörün tek seviyesini listeler. Alt klasörler tıklanınca tembel yüklenir.
  async function seviyeYukle(ul, yol, odaId) {
    ul.append(el('li', { sinif: 'ikincil', metin: 'Yükleniyor...' }));
    let sonuc;
    try {
      sonuc = await istek('GET', adres('/api/dosyalar', { odaId, yol }));
    } catch (e) {
      bosalt(ul);
      ul.append(el('li', { sinif: 'uyari', metin: e.message }));
      return;
    }
    if (odaId !== durum.odaId) return;
    bosalt(ul);
    if (sonuc.ogeler.length === 0) ul.append(el('li', { sinif: 'ikincil', metin: 'Boş klasör.' }));
    for (const oge of sonuc.ogeler) ul.append(ogeSatiri(oge, odaId));
    if (sonuc.kesildi) ul.append(el('li', { sinif: 'ikincil', metin: 'Çok öğe var, yalnız ilk 500 tanesi gösteriliyor.' }));
    agacIsaretleriniYenile();
  }

  function ogeSatiri(oge, odaId) {
    if (!oge.klasor) {
      const d = el(
        'button',
        { type: 'button', sinif: 'agac-dosya', title: oge.yol, tikla: () => dosyaEkle(oge) },
        el('span', { sinif: 'agac-ad', metin: oge.ad }),
        el('span', { sinif: 'agac-boyut', metin: boyutMetni(oge.boyut) }),
      );
      d.dataset.yol = oge.yol;
      d.draggable = true;
      d.addEventListener('dragstart', (ev) => {
        ev.dataTransfer?.setData('application/x-gokdelen-dosya', JSON.stringify({ odaId, ad: oge.ad, yol: oge.yol }));
      });
      return el('li', {}, d);
    }
    const alt = el('ul', { sinif: 'agac alt', hidden: true });
    let yuklendi = false;
    const dugme = el('button', {
      type: 'button',
      sinif: 'agac-klasor',
      metin: oge.ad,
      'aria-expanded': 'false',
      title: oge.yol,
      tikla: () => {
        const acik = alt.hidden;
        alt.hidden = !acik;
        dugme.setAttribute('aria-expanded', acik ? 'true' : 'false');
        dugme.classList.toggle('acik', acik);
        if (acik && !yuklendi) {
          yuklendi = true;
          seviyeYukle(alt, oge.yol, odaId);
        }
      },
    });
    return el('li', {}, dugme, alt);
  }

  function agaciAc() {
    if (kapaliMi()) return;
    agac.hidden = false;
    if (agacOdaId !== durum.odaId) {
      agacOdaId = durum.odaId;
      bosalt(agacKok);
      agacMesaj.textContent = 'Bir klasöre tıkla, içindekiler açılır. Dosyaya tıklayınca seçilir.';
      seviyeYukle(agacKok, '', durum.odaId);
    }
  }

  function agaciKapat() {
    agac.hidden = true;
  }

  function odaDegisti() {
    secilenUyeler = [];
    secilenler.clear();
    ciplerCiz();
    bosalt(agacKok);
    agacOdaId = null;
    agaciKapat();
  }

  let sonOda = null;
  let panelKapali = false;

  function uyeSec(ad, secili) {
    secilenUyeler = secilenUyeler.filter((a) => a !== ad);
    if (secili && secilenUyeler.length < EN_FAZLA_UYE) secilenUyeler.push(ad);
    if (uyari.textContent === UYE_UYARISI) uyariYaz('');
    panelDurumunuYenile();
  }

  // Kutular yerinde kalır (klavye odağı kaybolmasın). Dolunca seçilmemiş kutular kapanır.
  function panelDurumunuYenile() {
    const dolu = secilenUyeler.length >= EN_FAZLA_UYE;
    for (const k of panelKutular.querySelectorAll('input')) k.disabled = panelKapali || (dolu && !k.checked);
    panelSayac.textContent = panelCagriMetni(secilenUyeler.length);
  }

  // Üye onay kutuları ve özetleyici listesi.
  function panelCiz(liste, kapali) {
    panelKapali = kapali;
    secilenUyeler = secilenUyeler.filter((ad) => liste.some((c) => c.ad === ad));
    bosalt(panelKutular);
    for (const c of liste) {
      const kutu = el('input', { type: 'checkbox', value: c.ad });
      kutu.checked = secilenUyeler.includes(c.ad);
      kutu.addEventListener('change', () => uyeSec(c.ad, kutu.checked));
      panelKutular.append(el('label', { sinif: 'panel-kutu' }, kutu, el('span', { metin: c.ad })));
    }
    panelDurumunuYenile();
    const onceki = panelOzetleyici.value;
    bosalt(panelOzetleyici);
    panelOzetleyici.append(el('option', { value: '', metin: 'Son seçilen' }));
    for (const c of liste) panelOzetleyici.append(el('option', { value: c.ad, metin: c.ad }));
    panelOzetleyici.value = liste.some((c) => c.ad === onceki) ? onceki : '';
  }

  function modSec(yeni) {
    mod = yeni;
    uyariYaz('');
    ciz();
  }

  function ciz() {
    if (sonOda !== durum.odaId) {
      sonOda = durum.odaId;
      odaDegisti();
    }
    const eksik = durum.odaId !== null && klasorEksik(durum, durum.odaId);
    odaEtiket.textContent = durum.odaId === null ? '' : odaEtiketi(durum.bina, durum.odaId);
    const bilgi = durum.odaId === null ? undefined : durum.calisanlar.get(durum.odaId);
    const liste = bilgi === undefined ? [] : bilgi.calisanlar;
    bosalt(calisanSecimi);
    for (const c of liste) {
      const o = el('option', { value: c.ad, metin: c.ad });
      if (c.ad === durum.calisan) o.selected = true;
      calisanSecimi.append(o);
    }
    const kapali = eksik || liste.length === 0 || gonderiliyor;
    const panelMi = mod === 'panel';
    sekmeTek.classList.toggle('aktif', !panelMi);
    sekmePanel.classList.toggle('aktif', panelMi);
    sekmeTek.setAttribute('aria-selected', panelMi ? 'false' : 'true');
    sekmePanel.setAttribute('aria-selected', panelMi ? 'true' : 'false');
    alanCalisan.hidden = panelMi;
    alanModel.hidden = panelMi;
    panelSecim.hidden = !panelMi;
    panelCiz(liste, kapali);
    for (const e of [calisanSecimi, modelSecimi, dosyaAc, metin, gonder, panelOzetleyici]) e.disabled = kapali;
    if (sablonKap) {
      bosalt(sablonKap);
      const aktifKat = durum.bina?.katlar.find((k) => k.id === durum.katId);
      const list = sablonlariBul(aktifKat?.id, aktifKat?.ad);
      for (const [etiket, istem] of list) {
        sablonKap.append(
          el('button', {
            type: 'button',
            sinif: 'sablon-cip',
            metin: etiket,
            disabled: kapali,
            tikla: () => {
              metin.value = istem;
              metin.focus();
            },
          }),
        );
      }
    }
    if (eksik) uyariYaz('Klasör bulunamadı. Bu oda için görev verilemez.');
    else if (uyari.textContent === 'Klasör bulunamadı. Bu oda için görev verilemez.') uyariYaz('');
    if (eksik) agaciKapat();
  }

  async function gorevGonder() {
    if (gonderiliyor || kapaliMi()) return;
    const panelMi = mod === 'panel';
    const govde = {
      odaId: durum.odaId,
      metin: metin.value.trim(),
      dosyalar: [...secilenler.keys()],
    };
    if (panelMi) {
      if (secilenUyeler.length < EN_AZ_UYE || secilenUyeler.length > EN_FAZLA_UYE) {
        uyariYaz(UYE_UYARISI);
        return;
      }
      if (secilenUyeler.length > ONERILEN_UYE && !confirm(`Bu panel ${secilenUyeler.length + 1} Claude çağrısı yapar (${secilenUyeler.length} üye ve 1 özet). Çoğu iş için 2-3 üye yeter. Yine de gönderilsin mi?`)) return;
      govde.calisanlar = [...secilenUyeler];
      if (panelOzetleyici.value !== '') govde.ozetleyici = panelOzetleyici.value;
    } else {
      govde.calisan = calisanSecimi.value;
      if (govde.calisan === '') {
        uyariYaz('Önce bir çalışan seç.');
        return;
      }
    }
    if (govde.metin === '') {
      uyariYaz('Görev metni boş.');
      return;
    }
    if (!panelMi && modelSecimi.value !== '') govde.model = modelSecimi.value;
    // İzin ilk görevde sorulur. Tarayıcı bunu yalnız kullanıcı hareketinin içinde kabul eder.
    if (!bildirimSoruldu && 'Notification' in window) {
      bildirimSoruldu = true;
      if (Notification.permission === 'default') Notification.requestPermission().catch(() => {});
    }
    gonderiliyor = true;
    uyariYaz('');
    ciz();
    try {
      const sonuc = await istek('POST', panelMi ? '/api/paneller' : '/api/gorevler', govde);
      metin.value = '';
      secilenler.clear();
      ciplerCiz();
      agacIsaretleriniYenile();
      agaciKapat();
      if (panelMi) eylem.panelVerildi(sonuc);
      else eylem.gorevVerildi(sonuc.gorev);
    } catch (e) {
      uyariYaz(e.message);
    } finally {
      gonderiliyor = false;
      ciz();
      metin.focus();
    }
  }

  sekmeTek.addEventListener('click', () => modSec('tek'));
  sekmePanel.addEventListener('click', () => modSec('panel'));
  calisanSecimi.addEventListener('change', () => eylem.calisanSec(calisanSecimi.value));
  dosyaAc.addEventListener('click', () => (agac.hidden ? agaciAc() : agaciKapat()));
  agacKapat.addEventListener('click', agaciKapat);
  gonder.addEventListener('click', gorevGonder);
  metin.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      gorevGonder();
    }
  });

  function metinHazirla(icerik) {
    modSec('tek');
    metin.value = icerik;
    metin.focus();
    metin.setSelectionRange(icerik.length, icerik.length);
  }

  return { ciz, kutu, dosyaEkle, metinHazirla };
}
