// 3D sahne üstü 2D arayüz katmanları: CCTV başlık, robot üstü uzmanlık balonu (E-06),
// hızlı eylem kartı (K-06), ekip projesi uzman vardiya listesi (F-04) ve durum lejantı (P-06).
import { bosalt, durumEtiketi, el } from '../yardimci.js';

const DURUM_LEJANT = [
  ['calisiyor', '#3ddc84', '► çalışıyor'],
  ['sirada', '#f5c542', '# sırada'],
  ['bitti', '#5aa9ff', '✓ bitti'],
  ['hata', '#ff5d5d', '! hata'],
  ['kesildi', '#ff9b42', '|| kesildi'],
  ['bos', '#7a8396', '○ boşta'],
];

export function arayuz3DKur(secenek) {
  const { kap, durum, eylem, enGuncelGorev, kameraAl, binaAl, saatAl, vardiyaSlotunaAl, duvarKontrol } = secenek;
  let sonSaniye = '';
  let seciliRobot = null;

  const yukleniyor = el('div', { sinif: 'sahne-yukleniyor', metin: '3D Gökdelen yükleniyor...' });
  const vinyet = el('div', { sinif: 'cctv-vinyet' });
  const flasKatmani = el('div', { sinif: 'cctv-flas' });
  const cctvUst = el('div', { sinif: 'cctv-ust', hidden: true });
  const kayitSatir = el('div', { sinif: 'cctv-kayit' });
  const cctvDugmeler = el('div', { sinif: 'cctv-dugmeler' });
  cctvUst.append(kayitSatir, cctvDugmeler);

  const ipucu = el('div', {
    sinif: 'sahne-ipucu',
    metin: 'Sürükle: döndür · Tekerlek: yaklaş · Kat etiketine tıkla: CCTV kamerası · Robota tıkla: görev ver · Mavi ve sarı ışın gerçek dosya okumasıdır, boştaki yürüyüş süstür',
  });
  const balon = el('div', { sinif: 'robot-balon', hidden: true });
  const kart = el('div', { sinif: 'robot-kart', hidden: true });
  const vardiyaKutu = el('div', { sinif: 'vardiya-kutu', hidden: true });

  // 2x2 güvenlik kamerası duvarı katmanı (K-01).
  const duvarIzgara = el('div', { sinif: 'duvar-izgara', hidden: true });
  const duvarHucreler = [];
  for (let i = 0; i < 4; i++) {
    const baslik = el('span', { sinif: 'duvar-etiket' });
    const hucre = el(
      'button',
      {
        type: 'button',
        sinif: 'duvar-hucre',
        tikla: () => {
          const katId = hucre.dataset.katId;
          if (katId) duvarKontrol.hucreSec(katId);
        },
      },
      baslik,
    );
    duvarHucreler.push({ hucre, baslik });
    duvarIzgara.append(hucre);
  }
  const duvarSayfaMetin = el('span', { sinif: 'duvar-sayfa' });
  const duvarBar = el(
    'div',
    { sinif: 'duvar-bar', hidden: true },
    el('button', { type: 'button', sinif: 'cctv-dugme', metin: 'Önceki', tikla: () => duvarKontrol.sayfaDegistir(-1) }),
    duvarSayfaMetin,
    el('button', { type: 'button', sinif: 'cctv-dugme', metin: 'Sonraki', tikla: () => duvarKontrol.sayfaDegistir(1) }),
    el('button', { type: 'button', sinif: 'cctv-dugme', metin: 'Duvarı kapat', tikla: () => duvarKontrol.kapat() }),
  );

  const lejant = el(
    'div',
    { sinif: 'sahne-lejant', 'aria-label': 'Durum göstergeleri' },
    DURUM_LEJANT.map(([, renk, yazi]) => {
      const n = el('span', { sinif: 'lejant-nokta' });
      n.style.background = renk;
      return el('span', { sinif: 'lejant-oge' }, n, el('span', { metin: yazi }));
    }),
  );

  kap.append(yukleniyor, vinyet, flasKatmani, duvarIzgara, duvarBar, cctvUst, ipucu, balon, kart, vardiyaKutu, lejant);

  function kartiKapat() {
    kart.hidden = true;
    seciliRobot = null;
  }

  function vardiyaKapat() {
    vardiyaKutu.hidden = true;
  }

  function hepsiniKapat() {
    kartiKapat();
    vardiyaKapat();
    balon.hidden = true;
  }

  function robotKartiAc(rob, ekranX, ekranY) {
    vardiyaKapat();
    seciliRobot = rob;
    const g = enGuncelGorev(rob.odaId, rob.ad);
    bosalt(kart);
    const ust = el(
      'div',
      { sinif: 'robot-kart-ust' },
      el('strong', { metin: rob.ad }),
      el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'x', 'aria-label': 'Kapat', tikla: kartiKapat }),
    );
    const altBilgi = el('div', { sinif: 'ikincil', metin: `${rob.kaynak} · ${g ? durumEtiketi(g.durum) : 'Boşta'}` });
    const aciklama = rob.aciklama ? el('p', { sinif: 'robot-kart-aciklama', metin: rob.aciklama.slice(0, 110) }) : null;
    const arac = g && g.durum === 'calisiyor' && durum.canliArac.has(g.id)
      ? el('p', { sinif: 'arac-satiri', metin: durum.canliArac.get(g.id) })
      : null;

    const dugmeler = el(
      'div',
      { sinif: 'robot-kart-dugmeler' },
      el('button', {
        type: 'button',
        sinif: 'dugme birincil kucuk',
        metin: 'Görev ver',
        tikla: () => {
          eylem.odaVeCalisanSec(rob.katId, rob.odaId, rob.ad);
          kartiKapat();
          document.getElementById('kutu-metin')?.focus();
        },
      }),
      g && (g.durum === 'calisiyor' || g.durum === 'sirada') && el('button', {
        type: 'button',
        sinif: 'dugme kirmizi kucuk',
        metin: 'Görevi durdur',
        tikla: () => {
          eylem.gorevIptal(g.id);
          kartiKapat();
        },
      }),
      g && el('button', {
        type: 'button',
        sinif: 'dugme kucuk',
        metin: 'Son sonucu aç',
        tikla: () => {
          eylem.gorevAc(g.id);
          kartiKapat();
        },
      }),
      el('button', {
        type: 'button',
        sinif: 'dugme kucuk',
        metin: 'Masaya odaklan',
        tikla: () => {
          const kam = kameraAl();
          const b = binaAl();
          if (kam && b) kam.masaOdakla(b, rob, saatAl().elapsedTime);
          kartiKapat();
        },
      }),
      el('button', {
        type: 'button',
        sinif: 'dugme kucuk',
        metin: 'Kurallar',
        tikla: () => {
          eylem.kurallariAc(rob.ad);
          kartiKapat();
        },
      }),
    );

    kart.append(ust, altBilgi, aciklama, arac, dugmeler);
    kart.hidden = false;
    const sol = Math.max(12, Math.min(kap.clientWidth - 290, ekranX + 12));
    const ustY = Math.max(54, Math.min(kap.clientHeight - 180, ekranY - 20));
    kart.style.left = `${sol}px`;
    kart.style.top = `${ustY}px`;
  }

  function vardiyaAc(katId, odaId, odaAd) {
    kartiKapat();
    const bilgi = durum.calisanlar.get(odaId);
    const liste = bilgi?.calisanlar ?? [];
    bosalt(vardiyaKutu);
    const ara = el('input', { type: 'search', sinif: 'vardiya-ara', placeholder: 'Proje uzmanı ara...' });
    const ul = el('ul', { sinif: 'vardiya-liste' });

    function doldur(sorgu) {
      bosalt(ul);
      const q = sorgu.trim().toLocaleLowerCase('tr');
      for (const c of liste) {
        if (q && !c.ad.toLocaleLowerCase('tr').includes(q) && !(c.aciklama || '').toLocaleLowerCase('tr').includes(q)) continue;
        const g = enGuncelGorev(odaId, c.ad);
        const btn = el(
          'button',
          {
            type: 'button',
            sinif: 'vardiya-satir',
            tikla: () => {
              eylem.odaVeCalisanSec(katId, odaId, c.ad);
              vardiyaSlotunaAl(odaId, c);
              vardiyaKapat();
              document.getElementById('kutu-metin')?.focus();
            },
          },
          el('span', { sinif: 'vardiya-ad', metin: c.ad }),
          el('span', { sinif: 'ikincil', metin: g ? durumEtiketi(g.durum) : 'Boşta' }),
        );
        ul.append(el('li', {}, btn));
      }
      if (ul.childNodes.length === 0) ul.append(el('li', { sinif: 'ikincil', metin: 'Eşleşen uzman yok.' }));
    }

    ara.addEventListener('input', () => doldur(ara.value));
    const baslik = el(
      'div',
      { sinif: 'robot-kart-ust' },
      el('strong', { metin: `Proje ekibi · ${odaAd} (${liste.length} uzman)` }),
      el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'x', 'aria-label': 'Kapat', tikla: vardiyaKapat }),
    );
    doldur('');
    vardiyaKutu.append(baslik, ara, ul);
    vardiyaKutu.hidden = false;
    ara.focus();
  }

  function cctvArayuzCiz() {
    const kam = kameraAl();
    const binaVeri = binaAl();
    if (!kam || !binaVeri) return;
    const mod = kam.modAl();
    const icerde = mod !== 'bina';
    cctvUst.hidden = !icerde;
    ipucu.hidden = icerde;
    vinyet.classList.toggle('acik', mod === 'kamera' && kam.kamNoAl() !== 2);

    const aktifKat = kam.aktifKatAl();
    const aktifKayit = binaVeri.katKayitlari.find((k) => k.kat.id === aktifKat) || null;
    const kusbakisi = icerde && kam.kamNoAl() === 2;
    if (binaVeri.lobiEtiket) binaVeri.lobiEtiket.classList.toggle('gizli', icerde);
    for (const k of binaVeri.katKayitlari) {
      k.katEtiket.classList.toggle('gizli', icerde);
      const ayniKat = aktifKayit !== null && k.fizikselSira === aktifKayit.fizikselSira;
      const gosterOda = icerde && (k.kat.id === aktifKat || (kusbakisi && ayniKat));
      const gosterAd = icerde && k.kat.id === aktifKat;
      for (const e of k.odaEt) e.classList.toggle('gorunur', gosterOda);
      for (const e of k.adEt) e.classList.toggle('gorunur', gosterAd);
    }

    bosalt(cctvDugmeler);
    if (!icerde) return;
    const secim = el('select', { sinif: 'cctv-secim', 'aria-label': 'Kat seç' });
    for (const kat of durum.bina?.katlar ?? []) {
      const opt = el('option', { value: kat.id, metin: kat.ad });
      if (kat.id === aktifKat) opt.selected = true;
      secim.append(opt);
    }
    const lobiOpt = el('option', { value: '__lobi__', metin: 'Lobi' });
    if (aktifKat === '__lobi__') lobiOpt.selected = true;
    secim.append(lobiOpt);
    secim.addEventListener('change', () => {
      const yeniId = secim.value;
      if (yeniId !== '__lobi__') eylem.katSec(yeniId);
      kam.kataGir(binaVeri, yeniId, 0, saatAl().elapsedTime);
    });
    cctvDugmeler.append(secim);

    if (aktifKat !== '__lobi__') {
      const kamNo = kam.kamNoAl();
      cctvDugmeler.append(
        el('button', {
          type: 'button',
          sinif: 'cctv-dugme',
          metin: `Kamera ${(kamNo % 2) + 1}/2`,
          tikla: () => kam.kataGir(binaVeri, aktifKat, (kamNo + 1) % 2, saatAl().elapsedTime),
        }),
        el('button', {
          type: 'button',
          sinif: kamNo === 2 ? 'cctv-dugme aktif' : 'cctv-dugme',
          metin: 'Kuşbakışı (4 Oda)',
          tikla: () => kam.kataGir(binaVeri, aktifKat, kamNo === 2 ? 0 : 2, saatAl().elapsedTime),
        }),
      );
    }
    cctvDugmeler.append(
      el('button', {
        type: 'button',
        sinif: 'cctv-dugme',
        metin: '2x2 Duvar',
        tikla: () => duvarKontrol.ac(),
      }),
      el('button', {
        type: 'button',
        sinif: 'cctv-dugme',
        metin: 'Binaya dön',
        tikla: () => {
          hepsiniKapat();
          kam.binayaDon(binaVeri, saatAl().elapsedTime);
        },
      }),
    );
    sonSaniye = '';
  }

  function duvarGuncelle(acikMi, sayfa, toplamSayfa, ogeler) {
    duvarIzgara.hidden = !acikMi;
    duvarBar.hidden = !acikMi;
    if (acikMi) {
      cctvUst.hidden = true;
      ipucu.hidden = true;
      vinyet.classList.remove('acik');
      lejant.hidden = true;
      duvarSayfaMetin.textContent = `Sayfa ${sayfa + 1} / ${toplamSayfa}`;
      duvarHucreler.forEach(({ hucre, baslik }, idx) => {
        const oge = ogeler[idx] || null;
        if (!oge) {
          hucre.dataset.katId = '';
          hucre.classList.add('bos');
          baslik.textContent = 'Boş kanal';
          baslik.style.borderLeft = '4px solid #35446b';
          return;
        }
        hucre.dataset.katId = oge.id;
        hucre.classList.remove('bos');
        let aktif = 0;
        for (const g of durum.gorevler.values()) if (g.katId === oge.id && g.durum === 'calisiyor') aktif += 1;
        baslik.textContent = `KAMERA · ${oge.ad}${aktif > 0 ? ` · ${aktif} çalışıyor` : ''}`;
        baslik.style.borderLeft = `4px solid ${oge.renk}`;
      });
    } else {
      lejant.hidden = false;
      cctvArayuzCiz();
    }
  }

  function cctvSaatGuncelle() {
    const kam = kameraAl();
    const binaVeri = binaAl();
    if (!kam || !binaVeri) return;
    const mod = kam.modAl();
    if (mod === 'bina') return;
    const saatMetin = new Date().toLocaleTimeString('tr-TR');
    const imza = `${mod}|${kam.aktifKatAl()}|${kam.kamNoAl()}|${kam.elleMi()}|${saatMetin}`;
    if (imza === sonSaniye) return;
    sonSaniye = imza;
    const katId = kam.aktifKatAl();
    const katAd = katId === '__lobi__' ? 'LOBİ' : (durum.bina?.katlar.find((k) => k.id === katId)?.ad ?? '').toLocaleUpperCase('tr');
    const kamAd = katId === '__lobi__' ? 'LOBİ KAMERA' : ['ODA KÖŞESİ', 'İÇ AÇI', 'KUŞBAKIŞI (4 ODA)'][kam.kamNoAl()];
    bosalt(kayitSatir);
    const nokta = el('span', { sinif: 'kayit-nokta' });
    const baslik = el('span', { metin: ` KAYIT  ${kamAd} · ${katAd} · ${saatMetin}` });
    const ipucuAlt = el('div', {
      sinif: 'kayit-ipucu',
      metin: mod === 'omuz'
        ? 'Masa odağı · Esc: kameraya dön'
        : kam.elleMi()
          ? 'Elle kontrol · çift tık: otomatik tarama · Esc: binaya dön'
          : 'Sürükle/ok tuşları: çevir · C: kamera · V: kuşbakışı · Esc: binaya dön',
    });
    kayitSatir.append(nokta, baslik, ipucuAlt);
  }

  function balonGoster(yazi, x, y) {
    if (!yazi) { balon.hidden = true; return; }
    balon.textContent = yazi;
    balon.style.left = `${Math.min(kap.clientWidth - 280, x + 14)}px`;
    balon.style.top = `${Math.max(52, y - 34)}px`;
    balon.hidden = false;
  }

  return {
    yukleniyor,
    flasKatmani,
    robotKartiAc,
    vardiyaAc,
    cctvArayuzCiz,
    cctvSaatGuncelle,
    duvarGuncelle,
    balonGoster,
    balonGizle: () => { balon.hidden = true; },
    hepsiniKapat,
    acikKutuVarMi: () => !kart.hidden || !vardiyaKutu.hidden,
    seciliRobotAl: () => seciliRobot,
  };
}
