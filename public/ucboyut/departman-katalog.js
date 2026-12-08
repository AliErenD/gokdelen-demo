// 7 hazır departman ve 42 uzman ajan şablonu kataloğu (salt okur: Read, Glob, Grep).
// Mevcut POST /api/calisanlar ve PUT /api/bina uçlarını kullanır, dosya sistemine doğrudan yazmaz.
import { istek } from '../api.js';
import { bosalt, el } from '../yardimci.js';
import { DEPARTMANLAR } from './departman-veri.js';

export { DEPARTMANLAR };

export function departmanKataloguKur(durum, eylem) {
  let aktifDep = DEPARTMANLAR[0].id;
  let mevcutAdlar = new Set();
  let secilenler = new Set();
  let islemde = false;

  const baslik = el('h2', { metin: 'Hazır Departman ve Ajan Kataloğu (42 Uzman)' });
  const kapatDugme = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Kapat' });
  const sekmeler = el('div', { sinif: 'kat-secici-satir' });
  const aciklama = el('p', { sinif: 'ikincil' });
  const kartlar = el('div', { sinif: 'katalog-grid' });
  const klasorGirdi = el('input', {
    type: 'text',
    sinif: 'katalog-klasor',
    placeholder: 'Yeni kat için tam klasör yolu (örnek: D:\\Projeler\\yeni-proje)',
  });
  const durumSatir = el('p', { sinif: 'ikincil', role: 'status' });
  const hataSatir = el('p', { sinif: 'uyari', role: 'alert' });
  const odayaEkleBtn = el('button', { type: 'button', sinif: 'dugme', metin: 'Seçilenleri açık odaya ekle' });
  const katEkleBtn = el('button', { type: 'button', sinif: 'dugme birincil', metin: 'Yeni kat olarak binaya ekle' });

  const diyalog = el(
    'dialog',
    { sinif: 'form-diyalog katalog-diyalog' },
    el('div', { sinif: 'kurallar-ust' }, baslik, kapatDugme),
    el('p', { sinif: 'ikincil', metin: 'Tüm şablon ajanlar yalnız okuma araçlarıyla (Read, Glob, Grep) kurulur, dosyalarına yazamaz.' }),
    sekmeler,
    aciklama,
    kartlar,
    el('div', { sinif: 'form-alan' }, el('label', { sinif: 'form-etiket', metin: 'Yeni kat olarak eklemek için klasör yolu' }), klasorGirdi),
    hataSatir,
    durumSatir,
    el('div', { sinif: 'satir form-dugmeler' }, odayaEkleBtn, katEkleBtn),
  );
  document.body.append(diyalog);

  function depBul() {
    return DEPARTMANLAR.find((d) => d.id === aktifDep) || DEPARTMANLAR[0];
  }

  function ciz() {
    const dep = depBul();
    bosalt(sekmeler);
    for (const d of DEPARTMANLAR) {
      const btn = el('button', {
        type: 'button',
        sinif: d.id === dep.id ? 'dugme kucuk birincil' : 'dugme kucuk',
        metin: d.ad,
        tikla: () => {
          aktifDep = d.id;
          secilenler = new Set(d.ajanlar.map(([ad]) => ad));
          hataSatir.textContent = '';
          durumSatir.textContent = '';
          ciz();
        },
      });
      btn.style.borderLeft = `4px solid ${d.renk}`;
      sekmeler.append(btn);
    }
    aciklama.textContent = `${dep.ad}: ${dep.alt}`;
    bosalt(kartlar);
    for (const [ad, ozet] of dep.ajanlar) {
      const kurulu = mevcutAdlar.has(ad);
      const kutu = el('input', { type: 'checkbox' });
      kutu.checked = secilenler.has(ad);
      kutu.disabled = islemde;
      kutu.addEventListener('change', () => {
        if (kutu.checked) secilenler.add(ad);
        else secilenler.delete(ad);
      });
      const rozet = kurulu ? el('span', { sinif: 'etiket-kaynak', metin: 'kurulu' }) : null;
      kartlar.append(
        el(
          'label',
          { sinif: 'katalog-kart' },
          el('div', { sinif: 'katalog-kart-ust' }, kutu, el('strong', { metin: ad }), rozet),
          el('span', { sinif: 'ikincil', metin: ozet }),
        ),
      );
    }
    odayaEkleBtn.disabled = islemde || durum.odaId === null;
    katEkleBtn.disabled = islemde;
  }

  async function ajanlariKur(dep) {
    const hedefler = dep.ajanlar.filter(([ad]) => secilenler.has(ad));
    if (hedefler.length === 0) throw new Error('En az bir çalışan seç.');
    const kurulanAdlar = [];
    for (const [ad, ozet, talimat] of hedefler) {
      if (!mevcutAdlar.has(ad)) {
        try {
          await istek('POST', '/api/calisanlar', {
            ad,
            aciklama: ozet,
            talimat,
            model: 'sonnet',
            araclar: ['Read', 'Glob', 'Grep'],
          });
          mevcutAdlar.add(ad);
        } catch (e) {
          // 409 aynı adda dosya zaten varsa sorun değil, devam edilir.
          if (!String(e.message).includes('zaten')) throw e;
          mevcutAdlar.add(ad);
        }
      }
      kurulanAdlar.push(ad);
    }
    return kurulanAdlar;
  }

  async function odayaEkle() {
    if (islemde || !durum.bina || durum.odaId === null) return;
    islemde = true;
    hataSatir.textContent = '';
    durumSatir.textContent = 'Ajanlar kuruluyor...';
    ciz();
    try {
      const adlar = await ajanlariKur(depBul());
      const yeniBina = structuredClone(durum.bina);
      for (const kat of yeniBina.katlar) {
        const oda = kat.odalar.find((o) => o.id === durum.odaId);
        if (!oda) continue;
        for (const ad of adlar) if (!oda.calisanlar.includes(ad)) oda.calisanlar.push(ad);
      }
      const sonuc = await istek('PUT', '/api/bina', yeniBina);
      durumSatir.textContent = `${adlar.length} uzman açık odaya eklendi.`;
      eylem.binaDegisti(sonuc, { katId: durum.katId, odaId: durum.odaId });
    } catch (e) {
      hataSatir.textContent = e.message;
      durumSatir.textContent = '';
    } finally {
      islemde = false;
      ciz();
    }
  }

  async function yeniKatEkle() {
    if (islemde || !durum.bina) return;
    const klasor = klasorGirdi.value.trim();
    if (klasor === '') {
      hataSatir.textContent = 'Yeni kat eklemek için bilgisayarından geçerli bir klasör yolu yaz.';
      return;
    }
    islemde = true;
    hataSatir.textContent = '';
    durumSatir.textContent = 'Departman katı ve ajanlar kuruluyor...';
    ciz();
    try {
      const dep = depBul();
      const adlar = await ajanlariKur(dep);
      const yeniBina = structuredClone(durum.bina);
      let katId = dep.id;
      let sayac = 2;
      while (yeniBina.katlar.some((k) => k.id === katId)) katId = `${dep.id}-${sayac++}`;
      const odaId = `${katId}-ana`;
      yeniBina.katlar.unshift({
        id: katId,
        ad: dep.ad,
        renk: dep.renk,
        odalar: [{ id: odaId, ad: `${dep.ad} Masası`, klasorler: [klasor], calisanlar: adlar }],
      });
      const sonuc = await istek('PUT', '/api/bina', yeniBina);
      durumSatir.textContent = `${dep.ad} katı (${adlar.length} uzman) binaya eklendi.`;
      eylem.binaDegisti(sonuc, { katId, odaId });
      diyalog.close();
    } catch (e) {
      hataSatir.textContent = e.message;
      durumSatir.textContent = '';
    } finally {
      islemde = false;
      ciz();
    }
  }

  async function ac() {
    hataSatir.textContent = '';
    durumSatir.textContent = '';
    secilenler = new Set(depBul().ajanlar.map(([ad]) => ad));
    try {
      const sonuc = await istek('GET', '/api/calisanlar/tumu');
      mevcutAdlar = new Set((sonuc.calisanlar ?? []).map((c) => c.ad));
    } catch {
      mevcutAdlar = new Set();
    }
    ciz();
    diyalog.showModal();
  }

  kapatDugme.addEventListener('click', () => diyalog.close());
  odayaEkleBtn.addEventListener('click', odayaEkle);
  katEkleBtn.addEventListener('click', yeniKatEkle);

  return { ac };
}
