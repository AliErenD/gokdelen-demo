// Sevimli kübik Claude-Buddy 3D karakter sistemi: yuvarlak köşeli turuncu kafa,
// göz kırpma, rol şapkaları/gözlükleri/kıyafetleri, hareketli eller, kıvılcım çizgileri
// ve sessizlik alarmı (C-02, C-03, E-01, P-06). Tamamen prosedürel Three.js (MIT).
import { isEtiketi } from './is-etiketi.js';
import { EKIP } from './dokular.js';

export const DURUM_RENK = {
  calisiyor: '#3ddc84',
  sirada: '#f5c542',
  bitti: '#5aa9ff',
  hata: '#ff5d5d',
  kesildi: '#ff9b42',
  bos: '#7a8396',
};

function adOzet(ad) {
  let h = 0;
  for (let i = 0; i < ad.length; i++) h = (h * 31 + ad.charCodeAt(i)) >>> 0;
  return h;
}

// Ajan adına ve kat temasına göre karakter kıyafet/şapka/gözlük profili seçer.
export function karakterProfiliBul(ad, katTema) {
  const a = (ad || '').toLocaleLowerCase('tr');
  if (katTema === 'ekip') {
    const varyant = adOzet(ad) % 3;
    return {
      kiyafet: EKIP.koyu,
      vurgu: EKIP.altin,
      takim: false,
      sapka: varyant === 2 ? 'baret' : 'ekip',
      sapkaRenk: varyant === 2 ? EKIP.altin : '#1c1e1c',
      gozluk: varyant === 0 ? 'gunes' : varyant === 1 ? 'kare' : 'yok',
      kulaklik: varyant !== 2,
      biyik: false,
      atki: false,
    };
  }
  if (a.includes('ders-hocasi') || a.includes('akademisyen') || a.includes('hafiza') || a.includes('claude-mem') || a.includes('dcf') || a.includes('is-vakasi') || a.includes('icerik-strateji') || a.includes('ai-seo') || a.includes('ars-makale') || a.includes('ars-hakem')) {
    return { kiyafet: '#2b2826', vurgu: '#c84b31', takim: true, sapka: 'profesor', sapkaRenk: '#f4f2ee', gozluk: 'yuvarlak', kulaklik: false, biyik: true, atki: false };
  }
  if (a.includes('ceo') || a.includes('psikoloji') || a.includes('emsal')) {
    return { kiyafet: '#1c1e24', vurgu: '#d43f3a', takim: true, sapka: 'sac', sapkaRenk: '#221d1a', gozluk: 'gunes', kulaklik: false, biyik: false, atki: false };
  }
  if (a.includes('redaktor') || a.includes('gorsel') || a.includes('canvas') || a.includes('skill') || a.includes('cro')) {
    return { kiyafet: '#b83232', vurgu: '#f3e5c8', takim: false, sapka: 'ressam', sapkaRenk: '#c93232', gozluk: 'yok', kulaklik: false, biyik: false, atki: true };
  }
  if (a.includes('ik-uzmani') || a.includes('uyumluluk') || a.includes('compliance')) {
    return { kiyafet: '#242730', vurgu: '#f0a030', takim: true, sapka: 'topuz', sapkaRenk: '#27201d', gozluk: 'kare', kulaklik: false, biyik: false, atki: false };
  }
  if (a.includes('isveren') || a.includes('sozlesme') || a.includes('risk')) {
    return { kiyafet: '#1f232c', vurgu: '#4f8cff', takim: true, sapka: 'sac', sapkaRenk: '#221d1a', gozluk: 'kare', kulaklik: false, biyik: false, atki: false };
  }
  if (a.includes('electrical') || a.includes('bms') || a.includes('mcp') || a.includes('olay-analiz') || a.includes('hardware') || a.includes('power')) {
    return { kiyafet: '#252932', vurgu: '#f5b82e', takim: false, sapka: 'baret', sapkaRenk: '#f7bd2c', gozluk: 'yok', kulaklik: false, biyik: false, atki: false };
  }
  if (a.includes('embedded') || a.includes('firmware') || a.includes('ats') || a.includes('test') || a.includes('seo-denetim') || a.includes('nda') || a.includes('tablo')) {
    return { kiyafet: '#23252c', vurgu: '#f09849', takim: false, sapka: 'yok', sapkaRenk: '#23252c', gozluk: 'gunes', kulaklik: true, biyik: false, atki: false };
  }
  if (a.includes('soru-uretici') || a.includes('superpowers') || a.includes('arayuz') || a.includes('animasyon') || katTema === 'tasarim') {
    return { kiyafet: '#6f3bb8', vurgu: '#b88cff', takim: false, sapka: 'bere', sapkaRenk: '#8847d9', gozluk: 'yok', kulaklik: true, biyik: false, atki: false };
  }
  if (a.includes('odev-kontrol') || a.includes('context7') || a.includes('sosyal') || a.includes('eposta') || a.includes('sql') || katTema === 'sosyal') {
    return { kiyafet: '#245dc4', vurgu: '#6ea8ff', takim: false, sapka: 'sapka', sapkaRenk: '#2a6ce0', gozluk: a.includes('metin') ? 'kare' : 'yok', kulaklik: true, biyik: false, atki: false };
  }
  if (a.includes('hukuk') || katTema === 'hukuk') {
    return { kiyafet: '#1e2028', vurgu: '#e2e6ef', takim: true, sapka: 'peruk', sapkaRenk: '#f4f2ee', gozluk: 'kare', kulaklik: false, biyik: false, atki: false };
  }
  if (a.includes('fin-') || a.includes('ops-') || katTema === 'finans' || katTema === 'operasyon') {
    const bereMi = adOzet(ad) % 2 === 0;
    return { kiyafet: '#2c7d3f', vurgu: '#66d97a', takim: false, sapka: bereMi ? 'bere' : 'sapka', sapkaRenk: '#36994d', gozluk: bereMi ? 'kare' : 'yok', kulaklik: !bereMi, biyik: false, atki: false };
  }
  if (a.includes('paz-') || katTema === 'pazarlama') {
    return { kiyafet: '#c43b3b', vurgu: '#ff9066', takim: false, sapka: 'sapka', sapkaRenk: '#d9443e', gozluk: 'yok', kulaklik: false, biyik: false, atki: true };
  }
  // Genel katlar için dengeli renkli çeşitlilik.
  const havuz = [
    { kiyafet: '#6f3bb8', sapka: 'bere', sapkaRenk: '#8847d9', gozluk: 'yok', kulaklik: true },
    { kiyafet: '#245dc4', sapka: 'sapka', sapkaRenk: '#2a6ce0', gozluk: 'kare', kulaklik: true },
    { kiyafet: '#2c7d3f', sapka: 'bere', sapkaRenk: '#36994d', gozluk: 'kare', kulaklik: false },
    { kiyafet: '#252830', sapka: 'yok', sapkaRenk: '#252830', gozluk: 'gunes', kulaklik: true },
    { kiyafet: '#c43b3b', sapka: 'ressam', sapkaRenk: '#d9443e', gozluk: 'yok', kulaklik: false },
  ];
  const sec = havuz[adOzet(ad) % havuz.length];
  return { ...sec, vurgu: '#f09849', takim: false, biyik: false, atki: false };
}

function yuvarlakKutu(THREE, w, h, d, r = 0.08, p = 4) {
  const s = new THREE.Shape();
  const hw = w / 2 - r;
  const hh = h / 2 - r;
  s.moveTo(-hw, -hh - r);
  s.lineTo(hw, -hh - r);
  s.quadraticCurveTo(hw + r, -hh - r, hw + r, -hh);
  s.lineTo(hw + r, hh);
  s.quadraticCurveTo(hw + r, hh + r, hw, hh + r);
  s.lineTo(-hw, hh + r);
  s.quadraticCurveTo(-hw - r, hh + r, -hw - r, hh);
  s.lineTo(-hw - r, -hh);
  s.quadraticCurveTo(-hw - r, -hh - r, -hw, -hh - r);
  const g = new THREE.ExtrudeGeometry(s, {
    depth: Math.max(0.02, d - r * 2),
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments: p,
    curveSegments: 6,
  });
  g.center();
  return g;
}

function kaideVeHalkaKur(THREE, eb, x, z) {
  const grup = new THREE.Group();
  grup.position.set(x, 0.32, z);

  // Sıcak altın-ahşap yuvarlak altlık (referans görseldeki gibi).
  const altlik = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.46, 0.06, 26),
    new THREE.MeshStandardMaterial({ color: '#c48a3a', roughness: 0.48, metalness: 0.2 }),
  );
  altlik.position.y = 0.03;
  altlik.receiveShadow = true;
  grup.add(altlik);

  const disMat = new THREE.MeshBasicMaterial({ color: DURUM_RENK.bos, toneMapped: false });
  const ana = new THREE.Mesh(new THREE.TorusGeometry(0.49, 0.032, 8, 36), disMat);
  ana.rotation.x = Math.PI / 2;
  ana.position.y = 0.04;
  grup.add(ana);

  const parcaMat = new THREE.MeshBasicMaterial({ color: DURUM_RENK.calisiyor, toneMapped: false });
  const parca = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.024, 6, 18, Math.PI * 1.15), parcaMat);
  parca.rotation.x = Math.PI / 2;
  parca.position.y = 0.04;
  parca.visible = false;
  grup.add(parca);

  const uyariMat = new THREE.MeshBasicMaterial({ color: DURUM_RENK.hata, toneMapped: false });
  const uyari = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.2, 3), uyariMat);
  uyari.position.set(0, 1.62, 0);
  uyari.visible = false;
  grup.add(uyari);

  eb.add(grup);
  return { grup, disMat, parca, parcaMat, uyari, uyariMat };
}

function sapkaEkle(THREE, kafa, profil) {
  const m = new THREE.MeshStandardMaterial({ color: profil.sapkaRenk, roughness: 0.62 });
  if (profil.sapka === 'bere') {
    const kubbe = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), m);
    kubbe.scale.set(1.06, 0.82, 0.94);
    kubbe.position.y = 0.14;
    const katlama = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.055, 8, 20), m);
    katlama.rotation.x = Math.PI / 2;
    katlama.position.y = 0.17;
    const ponpon = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), m);
    ponpon.position.y = 0.39;
    kafa.add(kubbe, katlama, ponpon);
  } else if (profil.sapka === 'sapka' || profil.sapka === 'ekip') {
    const kubbe = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), m);
    kubbe.scale.set(1.05, 0.72, 0.95);
    kubbe.position.y = 0.15;
    const siper = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.27, 0.032, 16, 1, false, -0.9, 1.8), m);
    siper.position.set(0, 0.16, 0.13);
    kafa.add(kubbe, siper);
    if (profil.sapka === 'ekip') {
      const altin = new THREE.MeshStandardMaterial({ color: EKIP.altin, roughness: 0.3, metalness: 0.55 });
      const serit = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.44), altin);
      serit.position.set(0, 0.33, 0.04);
      kafa.add(serit);
    }
  } else if (profil.sapka === 'baret') {
    const baretMat = new THREE.MeshStandardMaterial({ color: profil.sapkaRenk, roughness: 0.32, metalness: 0.1 });
    const kubbe = new THREE.Mesh(new THREE.SphereGeometry(0.29, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), baretMat);
    kubbe.scale.set(1.06, 0.8, 0.98);
    kubbe.position.y = 0.15;
    const kenar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.33, 0.035, 20), baretMat);
    kenar.position.set(0, 0.16, 0.03);
    const sirt = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.42), baretMat);
    sirt.position.set(0, 0.35, 0);
    kafa.add(kubbe, kenar, sirt);
  } else if (profil.sapka === 'ressam') {
    const bere = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10), m);
    bere.scale.set(1.18, 0.42, 1.05);
    bere.position.set(-0.04, 0.25, -0.02);
    bere.rotation.z = 0.18;
    const sap = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.07, 6), m);
    sap.position.set(-0.06, 0.36, -0.02);
    kafa.add(bere, sap);
  } else if (profil.sapka === 'profesor') {
    for (const [sx, sy, sz, sr] of [[-0.26, 0.06, 0, 0.11], [0.26, 0.06, 0, 0.11], [-0.21, 0.2, -0.04, 0.1], [0.21, 0.2, -0.04, 0.1], [0, 0.24, -0.08, 0.12]]) {
      const tutam = new THREE.Mesh(new THREE.SphereGeometry(sr, 10, 8), m);
      tutam.position.set(sx, sy, sz);
      kafa.add(tutam);
    }
  } else if (profil.sapka === 'peruk') {
    for (const sx of [-0.27, 0.27]) {
      for (let i = 0; i < 3; i++) {
        const bukle = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), m);
        bukle.position.set(sx, 0.18 - i * 0.11, -0.02);
        kafa.add(bukle);
      }
    }
    const tepe = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.13, 0.38), m);
    tepe.position.set(0, 0.23, -0.02);
    kafa.add(tepe);
  } else if (profil.sapka === 'sac' || profil.sapka === 'topuz') {
    const ust = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), m);
    ust.scale.set(1.06, 0.62, 0.96);
    ust.position.set(0, 0.15, -0.01);
    kafa.add(ust);
    if (profil.sapka === 'topuz') {
      const topuz = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), m);
      topuz.position.set(0, 0.29, -0.18);
      kafa.add(topuz);
    }
  }
}

function gozlukVeKulaklikEkle(THREE, kafa, profil) {
  const siyah = new THREE.MeshStandardMaterial({ color: '#14161a', roughness: 0.25, metalness: 0.4 });
  if (profil.gozluk === 'gunes') {
    const sol = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.045), siyah);
    sol.position.set(-0.105, 0.03, 0.215);
    const sag = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.11, 0.045), siyah);
    sag.position.set(0.105, 0.03, 0.215);
    const kopru = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.032, 0.04), siyah);
    kopru.position.set(0, 0.045, 0.215);
    kafa.add(sol, sag, kopru);
  } else if (profil.gozluk === 'yuvarlak' || profil.gozluk === 'kare') {
    for (const gx of [-0.1, 0.1]) {
      if (profil.gozluk === 'yuvarlak') {
        const cerceve = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.015, 6, 18), siyah);
        cerceve.position.set(gx, 0.03, 0.218);
        kafa.add(cerceve);
      } else {
        // Temiz dört kenarlı kare gözlük çerçevesi.
        const g = new THREE.Group();
        g.position.set(gx, 0.03, 0.218);
        const ust = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.024), siyah); ust.position.y = 0.05;
        const alt = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.022, 0.024), siyah); alt.position.y = -0.05;
        const sol = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.024), siyah); sol.position.x = -0.064;
        const sag = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.11, 0.024), siyah); sag.position.x = 0.064;
        g.add(ust, alt, sol, sag);
        kafa.add(g);
      }
    }
    const kopru = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.025), siyah);
    kopru.position.set(0, 0.035, 0.218);
    kafa.add(kopru);
  }
  if (profil.biyik) {
    const biyikMat = new THREE.MeshStandardMaterial({ color: '#f4f2ee', roughness: 0.7 });
    for (const bx of [-0.065, 0.065]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), biyikMat);
      b.scale.set(1.4, 0.65, 0.75);
      b.position.set(bx, -0.09, 0.215);
      b.rotation.z = bx < 0 ? 0.22 : -0.22;
      kafa.add(b);
    }
  }
  if (profil.kulaklik) {
    const kulMat = new THREE.MeshStandardMaterial({ color: '#242830', roughness: 0.35, metalness: 0.5 });
    const pedMat = new THREE.MeshStandardMaterial({ color: profil.vurgu, roughness: 0.5 });
    const yay = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.026, 8, 22, Math.PI), kulMat);
    yay.position.set(0, 0.08, 0);
    kafa.add(yay);
    for (const kx of [-0.285, 0.285]) {
      const kup = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.075, 12), kulMat);
      kup.rotation.z = Math.PI / 2;
      kup.position.set(kx, 0.02, 0);
      const ped = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 14), pedMat);
      ped.rotation.y = Math.PI / 2;
      ped.position.set(kx + (kx < 0 ? -0.036 : 0.036), 0.02, 0);
      kafa.add(kup, ped);
    }
  }
}

export function karakterSistemiKur(THREE) {
  const kafaGeo = yuvarlakKutu(THREE, 0.48, 0.42, 0.4, 0.085, 4);
  const govdeGeo = yuvarlakKutu(THREE, 0.44, 0.4, 0.32, 0.075, 3);
  const elGeo = new THREE.SphereGeometry(0.075, 10, 8);
  const ayakGeo = new THREE.BoxGeometry(0.13, 0.14, 0.2);
  const gozGeo = new THREE.CapsuleGeometry(0.028, 0.075, 4, 8);
  const kivilcimGeo = new THREE.CapsuleGeometry(0.016, 0.075, 3, 6);

  const turuncuMat = new THREE.MeshPhysicalMaterial({ color: '#e8834a', roughness: 0.38, metalness: 0, clearcoat: 0.8, clearcoatRoughness: 0.18, sheen: 0.2 });
  const gozMat = new THREE.MeshBasicMaterial({ color: '#18110d' });
  const ayakMat = new THREE.MeshStandardMaterial({ color: '#1a1816', roughness: 0.85 });
  const kivilcimMat = new THREE.MeshBasicMaterial({ color: '#ffc94a', toneMapped: false });

  const tumKarakterler = [];

  function gorunumKur(sarici, ad, katTema) {
    const ic = new THREE.Group();
    const profil = karakterProfiliBul(ad, katTema);
    const kiyafetMat = new THREE.MeshPhysicalMaterial({ color: profil.kiyafet, roughness: 0.78, sheen: 0.6, sheenRoughness: 0.55, sheenColor: profil.kiyafet });

    // Ayaklar.
    for (const ax of [-0.11, 0.11]) {
      const ayak = new THREE.Mesh(ayakGeo, ayakMat);
      ayak.position.set(ax, 0.11, 0.02);
      ayak.castShadow = true;
      ic.add(ayak);
    }

    // Gövde (hoodie ya da takım elbise).
    const govde = new THREE.Group();
    govde.position.y = 0.39;
    const govdeMesh = new THREE.Mesh(govdeGeo, kiyafetMat);
    govdeMesh.castShadow = true;
    govde.add(govdeMesh);

    if (profil.takim) {
      const gomlek = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.03), new THREE.MeshStandardMaterial({ color: '#f6f7fa', roughness: 0.5 }));
      gomlek.position.set(0, 0.06, 0.155);
      const kravat = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.2, 0.038), new THREE.MeshStandardMaterial({ color: profil.vurgu, roughness: 0.4 }));
      kravat.position.set(0, 0.03, 0.16);
      govde.add(gomlek, kravat);
    } else if (profil.atki) {
      const atki = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.055, 8, 18), new THREE.MeshStandardMaterial({ color: '#f3e5c8', roughness: 0.75 }));
      atki.rotation.x = Math.PI / 2;
      atki.position.y = 0.18;
      govde.add(atki);
    } else if (katTema === 'ekip') {
      const altin = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.055, 0.33), new THREE.MeshStandardMaterial({ color: EKIP.altin, roughness: 0.35, metalness: 0.5 }));
      altin.position.y = -0.02;
      govde.add(altin);
    }

    // İki sevimli hareketli el.
    const solEl = new THREE.Mesh(elGeo, turuncuMat);
    solEl.position.set(-0.22, -0.02, 0.19);
    const sagEl = new THREE.Mesh(elGeo, turuncuMat);
    sagEl.position.set(0.22, -0.02, 0.19);
    govde.add(solEl, sagEl);
    ic.add(govde);

    // Yuvarlak köşeli Claude-Buddy turuncu kafa.
    const kafa = new THREE.Group();
    kafa.position.y = 0.84;
    const kafaMesh = new THREE.Mesh(kafaGeo, turuncuMat);
    kafaMesh.castShadow = true;
    kafa.add(kafaMesh);

    const gozler = new THREE.Group();
    if (profil.gozluk !== 'gunes') {
      for (const gx of [-0.095, 0.095]) {
        const g = new THREE.Mesh(gozGeo, gozMat);
        g.position.set(gx, 0.03, 0.205);
        gozler.add(g);
      }
    }
    kafa.add(gozler);
    sapkaEkle(THREE, kafa, profil);
    gozlukVeKulaklikEkle(THREE, kafa, profil);

    // Çalışırken parlayan 3 küçük kıvılcım çizgisi (referanstaki "\ | /" çizgileri).
    const kivilcim = new THREE.Group();
    kivilcim.position.set(0.32, 0.26, 0.05);
    kivilcim.visible = false;
    for (const [kx, ky, aci] of [[-0.04, 0.12, -0.2], [0.06, 0.04, -0.75], [0.09, -0.07, -1.25]]) {
      const c = new THREE.Mesh(kivilcimGeo, kivilcimMat);
      c.position.set(kx, ky, 0);
      c.rotation.z = aci;
      kivilcim.add(c);
    }
    kafa.add(kivilcim);
    ic.add(kafa);
    sarici.add(ic);
    return { ic, govde, kafa, gozler, solEl, sagEl, kivilcim };
  }

  function olustur(secenek) {
    const { eb, x, z, evYuz = 0, katId, odaId, ad, katTema, ekran, harcamaBar, etiket, aciklama, kaynak } = secenek;
    const sarici = new THREE.Group();
    sarici.position.set(x, 0.35, z);
    sarici.rotation.y = evYuz;
    eb.add(sarici);

    let parca = gorunumKur(sarici, ad, katTema);
    const halka = kaideVeHalkaKur(THREE, eb, x, z);

    const kayit = {
      kok: sarici,
      halka,
      ekran,
      harcamaBar: harcamaBar || null,
      etiket,
      katId,
      odaId,
      ad,
      katTema,
      aciklama: aciklama || '',
      kaynak: kaynak || 'genel',
      durum: 'bos',
      aracSatiri: null,
      sonOlayMs: 0,
      alarmSeviye: 0,
      evYuz,
      hedefYuz: evYuz,
      evX: x,
      evZ: z,
      toplantiHedef: null,
      ozetleyiciMi: false,
      faz: Math.random() * Math.PI * 2,
      parca,
      kimlikGuncelle(yeniBilgi) {
        kayit.ad = yeniBilgi.ad;
        kayit.aciklama = yeniBilgi.aciklama || '';
        kayit.kaynak = yeniBilgi.kaynak || 'genel';
        if (kayit.etiket) kayit.etiket.textContent = yeniBilgi.ad;
        sarici.remove(kayit.parca.ic);
        kayit.parca = gorunumKur(sarici, kayit.ad, katTema);
        sarici.traverse((m) => { m.userData = { tip: 'calisan', katId, odaId, ad: kayit.ad }; });
      },
    };

    sarici.traverse((m) => { m.userData = { tip: 'calisan', katId, odaId, ad }; });
    tumKarakterler.push(kayit);
    return kayit;
  }

  function durumUygula(r, yeniDurum, aracSatiri, metinSonu, sonOlayMs, bilgi = {}) {
    r.durum = yeniDurum;
    r.aracSatiri = aracSatiri || null;
    if (sonOlayMs) r.sonOlayMs = sonOlayMs;
    const renk = DURUM_RENK[yeniDurum] || DURUM_RENK.bos;
    r.halka.disMat.color.set(renk);
    r.halka.parca.visible = yeniDurum === 'calisiyor';
    r.halka.parcaMat.color.set(renk);
    r.halka.uyari.visible = yeniDurum === 'hata' || yeniDurum === 'kesildi';
    r.halka.uyariMat.color.set(yeniDurum === 'hata' ? DURUM_RENK.hata : DURUM_RENK.kesildi);
    r.parca.kivilcim.visible = yeniDurum === 'calisiyor';
    r.hedefYuz = r.evYuz;
    if (r.etiket) {
      const sira = yeniDurum === 'sirada' && bilgi.siraNo > 0;
      const is = yeniDurum === 'calisiyor' ? isEtiketi(aracSatiri) : '';
      r.etiket.textContent = sira ? `${r.ad} · #${bilgi.siraNo} sırada` : is ? `${r.ad} · ${is}` : r.ad;
      r.etiket.classList.toggle('e-sira', sira);
      r.etiket.classList.toggle('e-is', is !== '');
    }
    if (r.harcamaBar) {
      const oran = Math.max(0.08, Math.min(1, bilgi.yukOrani ?? 0.08));
      r.harcamaBar.mesh.scale.y = oran;
      r.harcamaBar.mesh.position.y = r.harcamaBar.tabanY + 0.23 * oran;
      const barRenk = bilgi.butceAsimi
        ? '#ff5d5d'
        : yeniDurum === 'calisiyor'
          ? (oran > 0.65 ? '#f5c542' : '#5fd8ff')
          : yeniDurum === 'bitti'
            ? '#5aa9ff'
            : '#3a4c70';
      r.harcamaBar.mat.color.set(barRenk);
    }
    if (r.ekran) r.ekran.ciz(yeniDurum, aracSatiri, metinSonu);
  }

  // İnceleme paneli koreografisi (C-04): katılımcıları yuvarlak masa etrafına yürütür.
  function panelHedefAyarla(r, koltuk, ozetleyiciMi = false) {
    r.toplantiHedef = koltuk || null;
    r.ozetleyiciMi = Boolean(ozetleyiciMi);
  }

  function guncelle(dt, t, aktifKatId, disGorunum, hareketAzalt, sessizlikCagri) {
    const simdi = Date.now();
    for (const r of tumKarakterler) {
      if (!disGorunum && r.katId !== aktifKatId) continue;

      // Masa ile inceleme paneli koltuğu arasında yumuşak yürüyüş.
      const hx = r.toplantiHedef ? r.toplantiHedef.x : r.evX;
      const hz = r.toplantiHedef ? r.toplantiHedef.z : r.evZ;
      const dx = hx - r.kok.position.x;
      const dz = hz - r.kok.position.z;
      const mesafe = Math.hypot(dx, dz);
      let yuruyor = false;
      if (mesafe > 0.04) {
        if (hareketAzalt) {
          r.kok.position.x = hx;
          r.kok.position.z = hz;
        } else {
          const adim = Math.min(mesafe, dt * 2.6);
          r.kok.position.x += (dx / mesafe) * adim;
          r.kok.position.z += (dz / mesafe) * adim;
          yuruyor = true;
        }
        r.halka.grup.position.x = r.kok.position.x;
        r.halka.grup.position.z = r.kok.position.z;
      }

      const istenenYuz = yuruyor
        ? Math.atan2(dx, dz)
        : r.toplantiHedef
          ? Math.atan2(r.toplantiHedef.bakX - r.kok.position.x, r.toplantiHedef.bakZ - r.kok.position.z)
          : r.hedefYuz;
      let fark = istenenYuz - r.kok.rotation.y;
      while (fark > Math.PI) fark -= Math.PI * 2;
      while (fark < -Math.PI) fark += Math.PI * 2;
      if (Math.abs(fark) > 0.01) r.kok.rotation.y += fark * Math.min(1, dt * 7);

      const p = r.parca;
      if (!hareketAzalt) {
        const w = t + r.faz;
        // Doğal göz kırpma.
        const kirp = Math.sin(w * 0.85) > 0.985 ? 0.12 : 1;
        p.gozler.scale.y = kirp;

        if (yuruyor) {
          p.ic.position.y = Math.abs(Math.sin(t * 11 + r.faz)) * 0.075;
          p.kafa.rotation.set(0.05, 0, Math.sin(t * 11 + r.faz) * 0.06);
          p.solEl.position.y = -0.02 + Math.sin(t * 11 + r.faz) * 0.06;
          p.sagEl.position.y = -0.02 - Math.sin(t * 11 + r.faz) * 0.06;
        } else if (r.durum === 'calisiyor') {
          p.ic.position.y = Math.abs(Math.sin(w * 7.5)) * 0.035;
          p.kafa.rotation.x = 0.08 + Math.sin(w * 6) * 0.05;
          p.kafa.rotation.z = Math.sin(w * 3.5) * 0.04;
          p.solEl.position.y = -0.02 + Math.sin(w * 15) * 0.045;
          p.sagEl.position.y = -0.02 + Math.sin(w * 15 + Math.PI) * 0.045;
          p.kivilcim.scale.setScalar(0.85 + Math.sin(w * 10) * 0.2);
          r.halka.parca.rotation.z = t * 2.2;
        } else if (r.durum === 'sirada') {
          p.ic.position.y = Math.abs(Math.sin(w * 4.5)) * 0.05;
          p.kafa.rotation.set(0, Math.sin(w * 2) * 0.14, 0);
          p.sagEl.position.y = 0.24 + Math.sin(w * 8) * 0.06;
          p.solEl.position.y = -0.02;
        } else if (r.durum === 'bitti') {
          p.ic.position.y = Math.abs(Math.sin(w * 5)) * 0.06;
          p.kafa.rotation.set(-0.04, 0, Math.sin(w * 4) * 0.06);
          p.solEl.position.y = 0.22;
          p.sagEl.position.y = 0.22;
        } else if (r.durum === 'hata') {
          p.ic.position.y = 0;
          p.kafa.rotation.set(0.05, Math.sin(w * 9) * 0.26, 0);
          p.solEl.position.y = -0.06;
          p.sagEl.position.y = -0.06;
        } else {
          p.ic.position.y = Math.sin(w * 2.2) * 0.015;
          p.kafa.rotation.set(0, Math.sin(w * 0.9) * 0.12, 0);
          p.solEl.position.y = -0.02;
          p.sagEl.position.y = -0.02;
        }
      }

      if (r.durum === 'calisiyor') {
        const sessizSn = r.sonOlayMs > 0 ? (simdi - r.sonOlayMs) / 1000 : 0;
        const yeniSeviye = sessizSn >= 120 ? 2 : sessizSn >= 45 ? 1 : 0;
        if (yeniSeviye !== r.alarmSeviye) {
          r.alarmSeviye = yeniSeviye;
          if (yeniSeviye === 2 && sessizlikCagri) sessizlikCagri(r);
        }
        if (yeniSeviye === 1) {
          r.halka.disMat.color.set('#f5c542');
          r.halka.uyari.visible = true;
          r.halka.uyariMat.color.set('#f5c542');
        } else if (yeniSeviye === 2) {
          const nabiz = Math.sin(t * 7) > 0;
          r.halka.disMat.color.set(nabiz ? '#ff5d5d' : '#f5c542');
          r.halka.uyari.visible = true;
          r.halka.uyariMat.color.set('#ff5d5d');
        } else {
          r.halka.disMat.color.set(r.ozetleyiciMi ? '#ffd15c' : DURUM_RENK.calisiyor);
          r.halka.uyari.visible = false;
        }
      } else {
        r.alarmSeviye = 0;
      }
    }
  }

  return {
    olustur,
    durumUygula,
    panelHedefAyarla,
    guncelle,
    temizle: () => { tumKarakterler.length = 0; },
    liste: () => tumKarakterler,
  };
}
