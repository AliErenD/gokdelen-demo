// Yaşayan evrenin 3D katmanı: ruh haline göre robot duruşu, kıdem rozeti, izindeki ajan,
// takvim uyarı lambası ve gökdelenin çevresindeki proje binaları (şehir).
// Veri sunucudaki /api/evren ucundan gelir. Burada rastgele durum üretilmez.

const ROZET_RENK = { Uzman: '#c07a3a', 'Kıdemli': '#c9d1dc', Usta: '#f5c542' };
export const RUH_ADI = { neseli: 'neşeli', sakin: 'sakin', yorgun: 'yorgun', uzgun: 'üzgün' };
const UYARI_RENK = { acil: '#ff5d5d', sinav: '#f5c542', etkinlik: '#6ea8ff' };
const UYARI_ADI = { acil: 'Teslim', sinav: 'Sınav', etkinlik: 'Etkinlik' };

// Şehir binalarının yerleri: parkın ve bulvarın dışında, mevcut silüet bloklarına çarpmayan noktalar.
const SEHIR_YERLERI = [[-36, -8], [36, -8], [0, -40], [-15, -38], [15, -38], [-22, 46], [22, 46], [0, 48]];

function anahtar(odaId, ad) {
  return `${odaId}\u0000${ad}`;
}

// Son işi yarım saatten eski bir "bitti" robot da boşta sayılır: kutlama bitmiştir.
const KUTLAMA_MS = 30 * 60 * 1000;
function bostaMi(r, b) {
  if (r.durum === 'bos') return true;
  return r.durum === 'bitti' && b.sonGorevMs != null && Date.now() - b.sonGorevMs > KUTLAMA_MS;
}

function gunMetni(n) {
  return n === 0 ? 'bugün' : `${n} gün`;
}

function pencereDokusu(THREE) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, 64, 128);
  x.fillStyle = '#fff';
  for (let sy = 6; sy < 124; sy += 12) for (let sx = 6; sx < 60; sx += 14) x.fillRect(sx, sy, 8, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function evrenSistemiKur(THREE, scene, CSS2DObject) {
  let veri = null;
  const ajanlar = new Map();
  const rozetGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.02, 14);
  const lambaGeo = new THREE.SphereGeometry(0.22, 14, 10);
  const pencere = pencereDokusu(THREE);
  const lambalar = [];
  let sehirGrup = null;
  let sehirImza = '';
  const sehirEtiketleri = [];
  const sehirIsiklari = [];
  let icerde = false;

  function ajanBilgisi(rob) {
    return ajanlar.get(anahtar(rob.odaId, rob.ad)) ?? { ruh: 'sakin', kidem: 'Stajyer', hal: 'yeni', enerji: 100, toplamBitti: 0 };
  }

  function rozetAyarla(rob, kidem) {
    const govde = rob.parca.govde;
    let rozet = govde.userData.rozet;
    const renk = ROZET_RENK[kidem];
    if (!renk) {
      if (rozet) rozet.visible = false;
      return;
    }
    if (!rozet) {
      rozet = new THREE.Mesh(rozetGeo, new THREE.MeshStandardMaterial({ color: renk, metalness: 0.7, roughness: 0.3 }));
      rozet.rotation.x = Math.PI / 2;
      rozet.position.set(-0.11, 0.08, 0.17);
      govde.add(rozet);
      govde.userData.rozet = rozet;
    }
    rozet.material.color.set(renk);
    rozet.visible = true;
  }

  function lambalariTemizle() {
    for (const l of lambalar) {
      l.mesh.parent?.remove(l.mesh);
      l.mesh.material.dispose();
    }
    lambalar.length = 0;
  }

  // Durum eşitlemesinden sonra çağrılır: etiket metni ve sınıfları, rozet, kat uyarısı.
  function esitle(binaVeri, robotlar) {
    if (veri === null || !binaVeri) return;
    for (const rob of robotlar) {
      const b = ajanBilgisi(rob);
      rob.evren = b;
      rozetAyarla(rob, b.kidem);
      if (rob.etiket) {
        rob.etiket.classList.toggle('e-izinde', b.hal === 'izinde');
        rob.etiket.title = `${b.kidem} · ${RUH_ADI[b.ruh] ?? 'sakin'} · enerji ${b.enerji}`;
        if (b.hal === 'izinde' && bostaMi(rob, b)) rob.etiket.textContent = `${rob.ad} · izinde`;
      }
    }
    lambalariTemizle();
    for (const k of binaVeri.katKayitlari) {
      const kd = veri.katlar?.[k.kat.id];
      const u = kd?.uyari ?? null;
      for (const tur of ['acil', 'sinav', 'etkinlik']) k.katEtiket.classList.toggle(`e-uyari-${tur}`, u !== null && u.tur === tur);
      k.katEtiket.title = kd ? `Kat ruhu: ${RUH_ADI[kd.ruh] ?? 'sakin'}` : '';
      if (u === null) continue;
      k.katEtiket.textContent += ` · ${UYARI_ADI[u.tur]}: ${u.baslik} (${gunMetni(u.gunKaldi)})`;
      const mat = new THREE.MeshBasicMaterial({ color: UYARI_RENK[u.tur], transparent: true, opacity: 0.95, toneMapped: false });
      const mesh = new THREE.Mesh(lambaGeo, mat);
      mesh.position.set(k.sx * 10.6, 3.55, k.sz * 10.6);
      k.grup.add(mesh);
      lambalar.push({ mesh, hizli: u.tur === 'acil' });
    }
  }

  function sehirKur(binalar) {
    const imza = JSON.stringify(binalar.map((b) => [b.id, b.ad, b.durum]));
    if (imza === sehirImza) return;
    sehirImza = imza;
    if (sehirGrup) {
      scene.remove(sehirGrup);
      sehirGrup.traverse((m) => { m.geometry?.dispose(); m.material?.dispose(); });
      for (const e of sehirEtiketleri) e.element.remove();
    }
    sehirEtiketleri.length = 0;
    sehirIsiklari.length = 0;
    sehirGrup = new THREE.Group();
    binalar.slice(0, SEHIR_YERLERI.length).forEach((b, i) => {
      const [x, z] = SEHIR_YERLERI[i];
      const h = 9 + (i % 3) * 3.5;
      const aktif = b.durum === 'aktif';
      const yok = b.durum === 'yok';
      const mat = new THREE.MeshStandardMaterial({
        color: yok ? '#3b3f46' : '#2f3a52',
        roughness: 0.5,
        metalness: 0.3,
        emissive: aktif ? '#ffd27a' : '#8fb0ff',
        emissiveMap: pencere,
        emissiveIntensity: aktif ? 1.1 : yok ? 0 : 0.12,
        transparent: yok,
        opacity: yok ? 0.55 : 1,
      });
      const kule = new THREE.Mesh(new THREE.BoxGeometry(7, h, 7), mat);
      kule.position.set(x, h / 2, z);
      kule.castShadow = true;
      sehirGrup.add(kule);
      if (aktif) {
        const isik = new THREE.Mesh(lambaGeo, new THREE.MeshBasicMaterial({ color: '#ff6b5e', toneMapped: false }));
        isik.position.set(x, h + 0.4, z);
        sehirGrup.add(isik);
        sehirIsiklari.push(isik);
      }
      const d = document.createElement('div');
      d.className = `e-sehir e-sehir-${b.durum}${icerde ? ' gizli' : ''}`;
      d.textContent = `${b.ad} · ${aktif ? 'son 24 saatte iş var' : yok ? 'klasör bulunamadı' : 'sakin'}`;
      const etiket = new CSS2DObject(d);
      etiket.position.set(x, h + 1.4, z);
      sehirGrup.add(etiket);
      sehirEtiketleri.push(etiket);
    });
    scene.add(sehirGrup);
  }

  function veriAyarla(yeni) {
    veri = yeni;
    ajanlar.clear();
    for (const a of yeni?.ajanlar ?? []) ajanlar.set(anahtar(a.odaId, a.ad), a);
    sehirKur(Array.isArray(yeni?.sehir) ? yeni.sehir : []);
  }

  // Her karede, robot animasyonundan sonra: yalnız boştaki robotların duruşu ruha göre değişir.
  function guncelle(t, aktifKatId, disGorunum, hareketAzalt, robotlar) {
    for (const l of lambalar) l.mesh.material.opacity = hareketAzalt ? 0.95 : 0.35 + 0.6 * Math.abs(Math.sin(t * (l.hizli ? 5 : 2)));
    for (const s of sehirIsiklari) s.visible = hareketAzalt || Math.sin(t * 2.4) > -0.2;
    if (veri === null) return;
    for (const r of robotlar) {
      if (!disGorunum && r.katId !== aktifKatId) continue;
      const p = r.parca;
      const b = r.evren;
      if (!b || !bostaMi(r, b) || r.toplantiHedef) {
        p.govde.rotation.x = 0;
        continue;
      }
      const w = t + r.faz;
      if (r.durum === 'bitti') {
        // Eski "bitti" kutlamasının kaldırdığı elleri indir.
        p.solEl.position.y = -0.02;
        p.sagEl.position.y = -0.02;
        p.ic.position.y = 0;
      }
      if (b.hal === 'izinde') {
        p.kafa.rotation.set(0.5, 0, 0.15);
        p.ic.position.y = 0;
        p.govde.rotation.x = 0.15;
      } else if (b.ruh === 'yorgun') {
        p.kafa.rotation.x = 0.3;
        p.solEl.position.y = -0.08;
        p.sagEl.position.y = -0.08;
        p.govde.rotation.x = 0.08;
      } else if (b.ruh === 'uzgun') {
        p.kafa.rotation.set(0.38, hareketAzalt ? 0 : Math.sin(w * 0.5) * 0.05, 0);
        p.govde.rotation.x = 0.12;
        p.solEl.position.y = -0.1;
        p.sagEl.position.y = -0.1;
      } else if (b.ruh === 'neseli') {
        p.govde.rotation.x = 0;
        if (!hareketAzalt) {
          p.ic.position.y = Math.abs(Math.sin(w * 4)) * 0.07;
          const selam = Math.sin(w * 0.7) > 0.8;
          p.sagEl.position.y = selam ? 0.24 + Math.sin(w * 9) * 0.05 : -0.02;
        }
      } else {
        p.govde.rotation.x = 0;
      }
    }
  }

  // Kat içindeyken şehir etiketleri duvarın arkasından görünmesin.
  function icerdeAyarla(yeni) {
    icerde = Boolean(yeni);
    for (const e of sehirEtiketleri) e.element.classList.toggle('gizli', icerde);
  }

  function robotNotu(rob) {
    const b = rob.evren;
    if (!b) return '';
    return ` · ${b.kidem}, ${b.hal === 'izinde' ? 'izinde' : RUH_ADI[b.ruh] ?? 'sakin'}`;
  }

  return { veriAyarla, esitle, guncelle, robotNotu, icerdeAyarla };
}
