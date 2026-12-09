// Her katta 2x2 bölmeli 4 ayrı departman odası için gerçekçi mimari malzeme profili
// ve oda içi alan odaklı ofis mobilyaları (neon/oyun görünümü olmadan).
import { cerceveTabloDokusu } from './departman-panolar.js';

export const KAT_MIMARI = {
  okul: { zemin: 'mese' },
  kariyer: { zemin: 'haliTas' },
  muhendislik: { zemin: 'beton' },
  gelistirme: { zemin: 'haliKoyu' },
  tasarim: { zemin: 'mese' },
  pazarlama: { zemin: 'haliBordo' },
  sosyal: { zemin: 'haliLacivert' },
  finans: { zemin: 'haliAda' },
  operasyon: { zemin: 'haliZeytin' },
  hukuk: { zemin: 'ceviz' },
  arastirma: { zemin: 'mese' },
  standart: { zemin: 'haliTas' },
};

export function katMimariBilgisi(katTema) {
  return KAT_MIMARI[katTema] || KAT_MIMARI.standart;
}

// 9.8m x 9.8m departman odasının dış köşe/yan alanına gerçekçi uzmanlık mobilyası kurar.
// (cx, cz) odanın özel köşe merkezidir (yaklaşık sx * 7.4, sz * 7.6).
export function odaOzelDekorKur(secenek) {
  const { THREE, g, katTema, sx, sz, mat, metalMat, kutu, katOrnek } = secenek;
  const animasyonlar = [];
  const cx = sx * 7.4;
  const cz = sz * 7.6;

  if (katTema === 'gelistirme') {
    // Mat siyah 19" sunucu kabinleri ve sade durum LED'leri.
    const ledler = [];
    for (const d of [-0.45, 0.45]) {
      kutu(g, 0.72, 2.15, 0.8, cx + d, 1.38, cz, mat('#1f242c', { metalness: 0.5, roughness: 0.4 }));
      for (let r = 0; r < 5; r++) {
        const led = kutu(g, 0.08, 0.03, 0.02, cx + d - 0.2, 0.68 + r * 0.3, cz - sz * 0.41, new THREE.MeshBasicMaterial({ color: r % 2 === 0 ? '#4ade80' : '#93c5fd' }), false);
        ledler.push({ mesh: led, faz: r + d });
      }
    }
    animasyonlar.push((t) => { for (const l of ledler) l.mesh.visible = Math.sin(t * 3 + l.faz) > -0.4; });
  } else if (katTema === 'tasarim') {
    // Doğal ahşap çizim masası ve çerçeveli sanat baskısı.
    kutu(g, 1.85, 0.07, 1.0, cx, 1.04, cz, mat('#c9ae8b', { roughness: 0.55 }));
    for (const [dx, dz] of [[-0.82, -0.42], [0.82, -0.42], [-0.82, 0.42], [0.82, 0.42]]) {
      kutu(g, 0.06, 0.7, 0.06, cx + dx, 0.68, cz + dz, mat('#b59772', { roughness: 0.6 }));
    }
    const tablo = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 0.96),
      new THREE.MeshStandardMaterial({ map: cerceveTabloDokusu(THREE, 'sanat'), roughness: 0.75 }),
    );
    tablo.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    tablo.position.set(sx * 0.15, 1.85, sz * 7.6);
    g.add(tablo);
  } else if (katTema === 'pazarlama') {
    // Kampanya toplantı masası ve mantar pano.
    kutu(g, 1.8, 0.07, 1.0, cx, 1.02, cz, mat('#9e7a54', { roughness: 0.55 }));
    kutu(g, 0.16, 0.68, 0.16, cx, 0.66, cz, metalMat);
    const pano = new THREE.Mesh(
      new THREE.PlaneGeometry(1.6, 1.0),
      new THREE.MeshStandardMaterial({ map: cerceveTabloDokusu(THREE, 'mantar'), roughness: 0.9 }),
    );
    pano.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    pano.position.set(sx * 0.15, 1.85, sz * 7.6);
    g.add(pano);
  } else if (katTema === 'sosyal') {
    // Mat siyah tripodlu stüdyo kamerası ve yumuşak difüzör paneli.
    for (const [dx, dz, rx, rz] of [[-0.24, 0.24, 0.22, 0.2], [0.24, 0.24, 0.22, -0.2], [0, -0.26, -0.24, 0]]) {
      const b = kutu(g, 0.035, 1.18, 0.035, cx - sx * 0.45 + dx, 0.86, cz + dz, metalMat);
      b.rotation.set(rx, 0, rz);
    }
    const kam = kutu(g, 0.3, 0.22, 0.42, cx - sx * 0.45, 1.48, cz, '#20242c');
    kutu(g, 0.04, 1.35, 0.04, cx + sx * 0.7, 0.98, cz, metalMat);
    kutu(g, 0.68, 0.48, 0.08, cx + sx * 0.7, 1.75, cz, '#22262e');
    kutu(g, 0.62, 0.42, 0.02, cx + sx * 0.7, 1.75, cz - sz * 0.05, new THREE.MeshBasicMaterial({ color: '#fff7ea' }), false);
    animasyonlar.push((t) => { kam.rotation.y = Math.sin(t * 0.5) * 0.14; });
  } else if (katTema === 'finans') {
    // Ceviz yönetim masası ve 2 deri koltuk.
    kutu(g, 2.2, 0.08, 1.15, cx, 1.02, cz, mat('#4e3322', { roughness: 0.4 }));
    kutu(g, 0.18, 0.68, 0.55, cx - 0.7, 0.66, cz, metalMat);
    kutu(g, 0.18, 0.68, 0.55, cx + 0.7, 0.66, cz, metalMat);
    katOrnek.ekle('koltuk', cx - 0.6, 0.32, cz - sz * 0.95, sz > 0 ? 0 : Math.PI, 0.85);
    katOrnek.ekle('koltuk', cx + 0.6, 0.32, cz - sz * 0.95, sz > 0 ? 0 : Math.PI, 0.85);
  } else if (katTema === 'operasyon') {
    // Çelik arşiv rafı ve düzenli klasör kutuları.
    kutu(g, 1.65, 1.95, 0.55, cx, 1.28, cz, mat('#40464e', { metalness: 0.5, roughness: 0.45 }));
    for (let r = 0; r < 3; r++) {
      kutu(g, 0.42, 0.28, 0.38, cx - 0.44 + r * 0.44, 0.82 + (r % 2) * 0.55, cz, mat('#c7b89c', { roughness: 0.85 }));
    }
  } else if (katTema === 'hukuk') {
    // Ceviz hukuk masası, ciltli kanun kitapları, pirinç terazi ve yeşil banker lambası.
    kutu(g, 1.85, 0.92, 0.88, cx, 0.76, cz, mat('#4c2e1f', { roughness: 0.42 }));
    const pirinc = new THREE.MeshStandardMaterial({ color: '#bfa15a', roughness: 0.32, metalness: 0.78 });
    const direk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.45, 10), pirinc);
    direk.position.set(cx - 0.55, 1.44, cz);
    const kol = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.46, 8), pirinc);
    kol.rotation.z = Math.PI / 2;
    kol.position.set(cx - 0.55, 1.62, cz);
    g.add(direk, kol);
    kutu(g, 0.04, 0.26, 0.04, cx + 0.48, 1.35, cz, pirinc);
    const abajur = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.14, 0.11, 12),
      new THREE.MeshStandardMaterial({ color: '#1f6f4a', emissive: '#14492f', emissiveIntensity: 0.6, roughness: 0.25 }),
    );
    abajur.position.set(cx + 0.48, 1.52, cz);
    g.add(abajur);
    ['#6b2727', '#26384d', '#244532', '#6e522d'].forEach((renk, i) => {
      kutu(g, 0.28, 0.065, 0.22, cx, 1.25 + i * 0.066, cz, renk);
    });
  } else if (katTema === 'okul' || katTema === 'arastirma') {
    // Okul ve Araştırma için ahşap kütüphane okuma masası, makale yığını ve sıcak bitki.
    kutu(g, 1.9, 0.07, 1.0, cx, 1.02, cz, mat('#8c6844', { roughness: 0.58 }));
    kutu(g, 0.12, 0.68, 0.12, cx - 0.75, 0.66, cz, metalMat);
    kutu(g, 0.12, 0.68, 0.12, cx + 0.75, 0.66, cz, metalMat);
    if (katTema === 'arastirma') {
      ['#f4f1ea', '#e6e2d8', '#335c67'].forEach((renk, i) => {
        kutu(g, 0.34, 0.055, 0.25, cx - 0.35 + i * 0.42, 1.08, cz, renk);
      });
    }
    katOrnek.ekle('bitki', cx + sx * 1.3, 0.32, cz + sz * 0.9, 0, 0.92);
  } else {
    katOrnek.ekle('kanepe', cx, 0.32, cz, sz > 0 ? Math.PI : 0, 0.85);
    katOrnek.ekle('bitki', cx + sx * 1.4, 0.32, cz + sz * 0.8, 0, 0.92);
  }

  return animasyonlar;
}

// Her departman odasına ortak dolgu: masa kümesinin altında halı, dış cam boyunca büyük bitkiler,
// dolapların yanında iki koltuk ve sehpalı oturma köşesi. Kariyerde toplantı masası olduğu için
// oturma köşesi kurulmaz. Konumlar bina-kur.js'deki masa ızgarasına (x 3.1-8.0, z 2.5-4.9) göre.
export function odaOrtakDekorKur({ g, sx, sz, kutu, katOrnek, haliMat, katTema }) {
  if (haliMat) kutu(g, 7.4, 0.012, 4.6, sx * 5.55, 0.346, sz * 3.55, haliMat, false);
  for (const z of [1.6, 5.2]) katOrnek.ekle('bitki', sx * 9.25, 0.32, sz * z, z, 1.05);
  katOrnek.ekle('bitki', sx * 1.4, 0.32, sz * 9.2, 0.7, 0.95);
  if (katTema === 'kariyer') return;
  const yuz = sz > 0 ? 0 : Math.PI;
  katOrnek.ekle('koltuk', sx * 2.6, 0.32, sz * 7.9, yuz + sx * 0.5, 0.86);
  katOrnek.ekle('koltuk', sx * 4.2, 0.32, sz * 7.9, yuz - sx * 0.5, 0.86);
  katOrnek.ekle('sehpa', sx * 3.4, 0.32, sz * 7.0, 0, 0.8);
}
