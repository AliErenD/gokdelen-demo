// 2x2 kare gökdelen kurucusu: her fiziksel katta 4 ayrı departman odası,
// odalar arasında kapılı gerçek bölme duvarları (+ biçiminde) ve tam merkezde cam asansör.
import { asansorKur } from './asansor.js';
import { katMimariBilgisi, odaOrtakDekorKur, odaOzelDekorKur } from './departman-dekor.js';
import { departmanPanoDokusu } from './departman-panolar.js';
import { ikonikCatiKur, katDisIskeletKur } from './dis-mimari.js';
import {
  EKIP,
  ekipDuvarDokusu,
  ekipMasaDokusu,
  kariyerPanoDokusu,
  lobiPanoOlustur,
  monitorEkraniKur,
  okulTahtaDokusu,
  tabelaDokusu,
} from './dokular.js';
import { mimariMalzemelerKur } from './malzemeler.js';
import { aracMaketiKur, ornekToplayiciOlustur } from './modeller.js';
import { renkGecerli } from '../yardimci.js';

export const BINA_OLCU = { W: 20.0, D: 20.0, H: 4.0, LOBI: 4.6 };

// 4 köşe kadranı (çizime birebir uygun): Ön-Sol, Ön-Sağ, Arka-Sağ, Arka-Sol.
const KADRANLAR = [
  { sx: -1, sz: 1 },
  { sx: 1, sz: 1 },
  { sx: 1, sz: -1 },
  { sx: -1, sz: -1 },
];

export function katTemasiBul(kat) {
  const anahtar = `${kat.id} ${kat.ad}`.toLocaleLowerCase('tr');
  if (anahtar.includes('okul') || anahtar.includes('ders')) return 'okul';
  if (anahtar.includes('kariyer') || anahtar.includes('cv')) return 'kariyer';
  if (anahtar.includes('muh') || anahtar.includes('müh')) return 'muhendislik';
  if (anahtar.includes('gelistir') || anahtar.includes('geliştir') || anahtar.includes('dev')) return 'gelistirme';
  if (anahtar.includes('tasarim') || anahtar.includes('tasarım') || anahtar.includes('design')) return 'tasarim';
  if (anahtar.includes('pazar') || anahtar.includes('mktg')) return 'pazarlama';
  if (anahtar.includes('sosyal') || anahtar.includes('icerik') || anahtar.includes('içerik')) return 'sosyal';
  if (anahtar.includes('finans') || anahtar.includes('finance')) return 'finans';
  if (anahtar.includes('operasyon') || anahtar.includes('ops')) return 'operasyon';
  if (anahtar.includes('hukuk') || anahtar.includes('legal') || anahtar.includes('sozlesme')) return 'hukuk';
  if (anahtar.includes('arastir') || anahtar.includes('araştır') || anahtar.includes('makale')) return 'arastirma';
  return 'standart';
}

export function ekipOdasiMi(oda) {
  const anahtar = `${oda.id} ${oda.ad}`.toLocaleLowerCase('tr');
  return anahtar.includes('gunes') || anahtar.includes('güneş') || anahtar.includes('ekip') || oda.calisanlar.includes('*proje');
}

// Departmanları 4'erli fiziksel katlara ayırır (en üst katta Mühendislik, Okul, Kariyer, 4. ekip).
function fizikselKatlaraBol(katlar) {
  const sirali = [...katlar];
  const oncelik = ['muhendislik', 'okul', 'kariyer', 'arastirma'];
  const ust = [];
  for (const id of oncelik) {
    const bul = sirali.find((k) => k.id === id);
    if (bul) ust.push(bul);
  }
  const kalan = sirali.filter((k) => !ust.includes(k));
  const duzenli = [...ust, ...kalan];
  const gruplar = [];
  for (let i = 0; i < duzenli.length; i += 4) gruplar.push(duzenli.slice(i, i + 4));
  if (gruplar.length === 0) gruplar.push([]);
  return gruplar.reverse(); // Alttan üste: 0 en alt fiziksel kat, son eleman en üst kat.
}

function katCalisanlariniTopla(kat, calisanlar, aktifAdlar, seciliAd) {
  const hepsi = [];
  for (const oda of kat.odalar) {
    const ekip = ekipOdasiMi(oda);
    const liste = calisanlar.get(oda.id)?.calisanlar ?? [];
    const oncelikli = [];
    const ekle = (c) => { if (c && !oncelikli.some((x) => x.ad === c.ad)) oncelikli.push(c); };
    for (const c of liste) if (aktifAdlar.has(c.ad)) ekle(c);
    if (seciliAd) ekle(liste.find((c) => c.ad === seciliAd));
    for (const c of liste) ekle(c);
    const pay = ekip ? 3 : kat.odalar.length === 1 ? 6 : 2;
    for (const c of oncelikli.slice(0, pay)) hepsi.push({ cal: c, oda, ekip });
  }
  return hepsi.slice(0, 6);
}

export function binaKur(secenek) {
  const { THREE, BufferGeometryUtils, CSS2DObject, sablonlar, robotSistemi, bina, calisanlar, aktifAdlar, seciliAd, katTikla } = secenek;
  const { W, D, H, LOBI } = BINA_OLCU;
  const kok = new THREE.Group();
  const havuz = mimariMalzemelerKur(THREE);
  const M = havuz.malzemeler;

  const mat = (renk, ek) => new THREE.MeshStandardMaterial(Object.assign({ color: renk, roughness: 0.78 }, ek || {}));
  const kapiKasaMat = mat('#353b44', { metalness: 0.45, roughness: 0.4 });
  const kapiKanatMat = mat('#7c5838', { roughness: 0.52 });
  const kolMat = mat('#c8a75b', { metalness: 0.8, roughness: 0.25 });
  const ekipMasaMat = new THREE.MeshStandardMaterial({ map: ekipMasaDokusu(THREE), roughness: 0.45, metalness: 0.25 });
  const ekipAyakMat = mat('#222424', { metalness: 0.65, roughness: 0.35 });

  const lobiOrnek = ornekToplayiciOlustur(THREE, sablonlar);
  const tiklanir = [];
  const katKayitlari = [];
  const fizikselKatlar = [];
  const vardiyaOdalari = new Map();
  const etiketler = [];
  const dekorAnimasyonlari = [];

  function kutu(eb, w, h, d, x, y, z, m, golge = true) {
    const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), typeof m === 'string' ? mat(m) : m);
    k.position.set(x, y, z);
    k.castShadow = golge;
    k.receiveShadow = true;
    eb.add(k);
    return k;
  }

  function dikmeKur(hedefGrup, list) {
    if (list.length === 0) return null;
    const tek = BufferGeometryUtils.mergeGeometries(list, false);
    for (const dg of list) dg.dispose();
    const m = new THREE.Mesh(tek, M.aluminyum);
    hedefGrup.add(m);
    return m;
  }

  function etiketYap(eb, metin, sinif, x, y, z, renk) {
    const d = document.createElement('div');
    d.className = sinif;
    d.textContent = metin;
    if (renk) d.style.borderLeft = `4px solid ${renk}`;
    const o = new CSS2DObject(d);
    o.position.set(x, y, z);
    eb.add(o);
    etiketler.push(o);
    return d;
  }

  function dortCepheCamKur(eb, yuk, yAlt, dikmeListesi) {
    const yOrta = yAlt + yuk / 2;
    const camlar = [
      kutu(eb, W, yuk, 0.05, 0, yOrta, D / 2, M.camDis, false),
      kutu(eb, W, yuk, 0.05, 0, yOrta, -D / 2, M.camDis, false),
      kutu(eb, 0.05, yuk, D, W / 2, yOrta, 0, M.camDis, false),
      kutu(eb, 0.05, yuk, D, -W / 2, yOrta, 0, M.camDis, false),
    ];
    for (let x = -W / 2; x <= W / 2 + 0.01; x += 2.5) {
      for (const z of [D / 2, -D / 2]) {
        const dg = new THREE.BoxGeometry(0.09, yuk, 0.12);
        dg.translate(x, yOrta, z);
        dikmeListesi.push(dg);
      }
    }
    for (let z = -D / 2 + 2.5; z < D / 2 - 0.1; z += 2.5) {
      for (const x of [W / 2, -W / 2]) {
        const dg = new THREE.BoxGeometry(0.12, yuk, 0.09);
        dg.translate(x, yOrta, z);
        dikmeListesi.push(dg);
      }
    }
    return camlar;
  }

  // Odalar arası kapılı bölme duvarı (+ kolları: merkez asansörden dış cama 4 kol).
  function kapiDuvariKur(eb) {
    const duvarYuk = H - 0.32;
    const yOrta = 0.32 + duvarYuk / 2;
    const kapiYuk = 2.38;
    const ustYuk = duvarYuk - kapiYuk;

    for (let kol = 0; kol < 4; kol++) {
      const kolGrup = new THREE.Group();
      kolGrup.rotation.y = kol * (Math.PI / 2);
      eb.add(kolGrup);
      // 1. Parça: merkez asansör şaftından kapıya (r: 1.56..3.35).
      kutu(kolGrup, 0.18, duvarYuk, 1.8, 0, yOrta, 2.45, M.sivaAcik);
      // Kapı üst lentosu (r: 3.35..4.75).
      kutu(kolGrup, 0.18, ustYuk, 1.4, 0, 0.32 + kapiYuk + ustYuk / 2, 4.05, M.sivaAcik);
      // Kapı kasası (sol, sağ ve üst çerçeve).
      kutu(kolGrup, 0.22, kapiYuk, 0.08, 0, 0.32 + kapiYuk / 2, 3.37, kapiKasaMat, false);
      kutu(kolGrup, 0.22, kapiYuk, 0.08, 0, 0.32 + kapiYuk / 2, 4.73, kapiKasaMat, false);
      kutu(kolGrup, 0.22, 0.08, 1.42, 0, 0.32 + kapiYuk - 0.04, 4.05, kapiKasaMat, false);
      // Yarı açık ahşap ve buzlu camlı geçiş kapısı kanadı.
      const mentese = new THREE.Group();
      mentese.position.set(0, 0.32, 3.42);
      mentese.rotation.y = 0.62;
      kutu(mentese, 0.06, kapiYuk - 0.06, 1.24, 0, (kapiYuk - 0.06) / 2, 0.62, kapiKanatMat);
      kutu(mentese, 0.07, 0.85, 0.65, 0, 1.45, 0.62, M.camIc, false);
      kutu(mentese, 0.14, 0.04, 0.12, 0, 1.05, 1.08, kolMat, false);
      kolGrup.add(mentese);
      // 2. Parça: kapıdan dış cam cepheye (r: 4.75..9.95).
      kutu(kolGrup, 0.18, duvarYuk, 5.2, 0, yOrta, 7.35, M.sivaAcik);
    }
  }

  // ---- LOBİ (360 DERECE CAM + MERKEZİ ASANSÖR + DANIŞMA) ----
  const lobi = new THREE.Group();
  kok.add(lobi);
  kutu(lobi, W + 0.5, 0.35, D + 0.5, 0, 0.175, 0, M.traverten);
  const lobiDikme = [];
  dortCepheCamKur(lobi, LOBI - 0.35, 0.35, lobiDikme);
  dikmeKur(lobi, lobiDikme);

  const danisma = kutu(lobi, 3.8, 1.05, 0.88, 0, 0.88, 4.6, M.ceviz);
  danisma.userData = { tip: 'lobi' };
  tiklanir.push(danisma);

  const lobiPano = lobiPanoOlustur(THREE);
  const lobiEkran = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 1.8),
    new THREE.MeshBasicMaterial({ map: lobiPano.doku }),
  );
  lobiEkran.position.set(0, 2.7, 1.62);
  lobiEkran.userData = { tip: 'lobi' };
  lobi.add(lobiEkran);
  tiklanir.push(lobiEkran);

  kutu(lobi, 6.0, 0.12, 2.2, 0, 3.25, D / 2 + 1.1, M.aluminyum);
  for (const { sx, sz } of KADRANLAR) {
    lobiOrnek.ekle('kanepe', sx * 5.6, 0.35, sz * 6.4, sz > 0 ? Math.PI : 0);
    lobiOrnek.ekle('sehpa', sx * 5.6, 0.35, sz * 5.0, 0);
    lobiOrnek.ekle('bitki', sx * 8.2, 0.35, sz * 8.2, 0);
  }
  lobiOrnek.kur(lobi);

  const lobiEtiket = etiketYap(lobi, 'Lobi', 'e-kat', -W / 2 - 1.2, 2.1, D / 2, '#9aa6ba');
  lobiEtiket.addEventListener('pointerdown', (e) => e.stopPropagation());
  lobiEtiket.addEventListener('click', () => katTikla('__lobi__'));

  // ---- FİZİKSEL KATLAR (HER KATTA 2x2 = 4 AYRI DEPARTMAN ODASI) ----
  const gruplar = fizikselKatlaraBol(bina.katlar);
  const masaYukseklik = (sablonlar.masa?.userData.boyut.y ?? 0.74) + 0.3;

  gruplar.forEach((grupKatlar, fizikselSira) => {
    const y0 = LOBI + fizikselSira * H;
    const g = new THREE.Group();
    g.position.y = y0;
    kok.add(g);

    kutu(g, W + 0.46, 0.32, D + 0.46, 0, 0.16, 0, M.spandrel);
    kapiDuvariKur(g);

    const katOrnek = ornekToplayiciOlustur(THREE, sablonlar);
    const katDikme = [];
    const disCamlar = dortCepheCamKur(g, H - 0.32, 0.32, katDikme);
    const dikmeMesh = dikmeKur(g, katDikme);
    const finMat = mat('#d6dce3', { metalness: 0.42, roughness: 0.35 });
    const disIskelet = katDisIskeletKur({ THREE, BufferGeometryUtils, g, sira: fizikselSira, alMat: M.aluminyum, finMat });

    KADRANLAR.forEach(({ sx, sz }, qIdx) => {
      const kat = grupKatlar[qIdx] || null;
      // Tavan gömme ofis LED armatürleri (4 odanın tamamı sıcak aydınlatmalı).
      kutu(g, 3.6, 0.04, 0.32, sx * 5.2, H - 0.05, sz * 3.5, new THREE.MeshBasicMaterial({ color: '#fff3e0' }), false);
      kutu(g, 3.6, 0.04, 0.32, sx * 5.2, H - 0.05, sz * 7.0, new THREE.MeshBasicMaterial({ color: '#fff3e0' }), false);

      if (!kat) {
        // Boş kalan köşe bölmesi: ortak toplantı veya kütüphane salonu (yeni kat eklenince otomatik dolar).
        kutu(g, 9.75, 0.03, 9.75, sx * 5.0, 0.325, sz * 5.0, M.traverten, false);
        kutu(g, 2.6, 0.08, 1.3, sx * 5.4, 1.02, sz * 5.4, M.ceviz);
        kutu(g, 0.2, 0.7, 0.7, sx * 5.4, 0.66, sz * 5.4, M.aluminyum);
        katOrnek.ekle('koltuk', sx * 4.4, 0.32, sz * 4.2, sz > 0 ? 0 : Math.PI, 0.88);
        katOrnek.ekle('koltuk', sx * 6.4, 0.32, sz * 4.2, sz > 0 ? 0 : Math.PI, 0.88);
        katOrnek.ekle('bitki', sx * 8.4, 0.32, sz * 8.4, 0);
        return;
      }

      const katRenk = renkGecerli(kat.renk) ? kat.renk : '#4f8cff';
      const katTema = katTemasiBul(kat);
      const mimari = katMimariBilgisi(katTema);
      const odaEt = [];
      const adEt = [];
      const katRobotlari = [];
      const odaRafPoz = new Map();
      const toplantiKoltuklari = [];
      const toplantiKagitlari = [];
      let toplantiAltinHalka = null;

      // Kadran zemini (her departmana özgü gerçekçi PBR malzeme) ve köşe vurgu çıtası.
      const ekipKat = kat.odalar.some((o) => ekipOdasiMi(o));
      kutu(g, 9.75, 0.03, 9.75, sx * 5.0, 0.325, sz * 5.0, ekipKat ? M.karbonZemin : (M[mimari.zemin] || M.haliTas), false);
      const citaMat = new THREE.MeshStandardMaterial({ color: katRenk, roughness: 0.45, metalness: 0.2 });
      kutu(g, 9.8, 0.06, 0.05, sx * 5.0, 0.3, sz * (D / 2 + 0.25), citaMat, false);
      kutu(g, 0.05, 0.06, 9.8, sx * (W / 2 + 0.25), 0.3, sz * 5.0, citaMat, false);

      // İç bölme duvarı (z = 0 kolu, r: 4.8..9.8) üzerinde departman panosu / tahtası.
      const ekipOda = kat.odalar.find((o) => ekipOdasiMi(o));
      const panoX = sx * 7.3;
      const panoZ = sz * 0.14;
      const panoRot = sz > 0 ? 0 : Math.PI;
      if (ekipOda) {
        const tumEkip = calisanlar.get(ekipOda.id)?.calisanlar ?? [];
        const pano = new THREE.Mesh(
          new THREE.PlaneGeometry(4.4, 1.65),
          new THREE.MeshStandardMaterial({ map: ekipDuvarDokusu(THREE, tumEkip.length), roughness: 0.45 }),
        );
        pano.position.set(panoX, 1.9, panoZ);
        pano.rotation.y = panoRot;
        pano.userData = { tip: 'vardiya', katId: kat.id, odaId: ekipOda.id, odaAd: ekipOda.ad };
        g.add(pano);
        tiklanir.push(pano);

        const aracMaket = aracMaketiKur(THREE);
        aracMaket.position.set(sx * 7.6, 0.35, sz * 7.6);
        aracMaket.rotation.y = sx > 0 ? -0.45 : 0.45;
        aracMaket.traverse((m) => { m.userData = { tip: 'vardiya', katId: kat.id, odaId: ekipOda.id, odaAd: ekipOda.ad }; });
        g.add(aracMaket);
        tiklanir.push(aracMaket);
      } else {
        const panoDoku = katTema === 'okul'
          ? okulTahtaDokusu(THREE)
          : katTema === 'kariyer'
            ? kariyerPanoDokusu(THREE)
            : departmanPanoDokusu(THREE, katTema, kat.ad, kat.odalar[0]?.ad || kat.ad);
        const pano = new THREE.Mesh(
          new THREE.PlaneGeometry(4.4, 1.5),
          new THREE.MeshStandardMaterial({ map: panoDoku, roughness: 0.65 }),
        );
        pano.position.set(panoX, 1.9, panoZ);
        pano.rotation.y = panoRot;
        g.add(pano);
      }

      // Kitaplık rafı (z = 0 iç duvarında, kapıdan uzakta).
      katOrnek.ekle('raf', sx * 2.4, 0.32, sz * 0.55, panoRot, 0.8);
      for (const o of kat.odalar) odaRafPoz.set(o.id, new THREE.Vector3(sx * 2.4, y0 + 1.35, sz * 0.55));

      // Kariyer 6 kişilik yuvarlak inceleme paneli masası veya departmana özgü gerçekçi köşe mobilyası.
      if (katTema === 'kariyer') {
        const mx = sx * 6.4;
        const mz = sz * 7.5;
        const ust = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 0.08, 28), M.ceviz);
        ust.position.set(mx, 1.02, mz);
        const ayak = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.34, 0.7, 14), M.aluminyum);
        ayak.position.set(mx, 0.66, mz);
        g.add(ust, ayak);
        toplantiAltinHalka = new THREE.Mesh(
          new THREE.TorusGeometry(1.22, 0.035, 8, 36),
          new THREE.MeshBasicMaterial({ color: '#d4a64a' }),
        );
        toplantiAltinHalka.rotation.x = Math.PI / 2;
        toplantiAltinHalka.position.set(mx, 1.07, mz);
        toplantiAltinHalka.visible = false;
        g.add(toplantiAltinHalka);
        for (let a = 0; a < 6; a++) {
          const aci = (a / 6) * Math.PI * 2;
          const kx = mx + Math.cos(aci) * 1.56;
          const kz = mz + Math.sin(aci) * 1.56;
          katOrnek.ekle('koltuk', kx, 0.32, kz, -aci - Math.PI / 2, 0.82);
          toplantiKoltuklari.push({ x: kx, z: kz, bakX: mx, bakZ: mz });
          const kagit = kutu(g, 0.22, 0.03, 0.3, mx + Math.cos(aci) * 0.78, 1.08, mz + Math.sin(aci) * 0.78, '#f3f1eb', false);
          kagit.visible = false;
          toplantiKagitlari.push(kagit);
        }
      } else {
        if (!ekipOda) {
          dekorAnimasyonlari.push(...odaOzelDekorKur({ THREE, g, katTema, sx, sz, mat, metalMat: M.aluminyum, kutu, katOrnek }));
        }
        for (let a = 0; a < 6; a++) {
          const aci = (a / 6) * Math.PI * 2;
          toplantiKoltuklari.push({ x: sx * 6.4 + Math.cos(aci) * 1.4, z: sz * 7.4 + Math.sin(aci) * 1.4, bakX: sx * 6.4, bakZ: sz * 7.4 });
        }
      }

      // Halı yalnız sert zeminde (parke, beton, ceviz); halı zeminli odada ikinci halı olmaz.
      if (!ekipOda) {
        const sert = ['mese', 'beton', 'ceviz'].includes(mimari.zemin);
        odaOrtakDekorKur({ g, sx, sz, kutu, katOrnek, haliMat: sert ? M.haliKoyu : null, katTema });
      }

      // Odadaki çalışan masaları ve karakterleri (en fazla 6 masa, 2 sıra x 3 sütun).
      const yerlesecek = katCalisanlariniTopla(kat, calisanlar, aktifAdlar, seciliAd);
      const yuzAci = sz > 0 ? 0 : Math.PI;
      const ekipRobotlar = [];

      yerlesecek.forEach(({ cal, oda, ekip }, q) => {
        const kol = q % 3;
        const sat = Math.floor(q / 3);
        const mx = sx * (3.1 + kol * 2.45);
        const mz = sz * (2.5 + sat * 2.4);

        if (ekip) {
          kutu(g, 1.68, 0.07, 0.8, mx, masaYukseklik - 0.03, mz, ekipMasaMat);
          kutu(g, 0.07, masaYukseklik - 0.36, 0.66, mx - 0.76, (masaYukseklik + 0.28) / 2, mz, ekipAyakMat);
          kutu(g, 0.07, masaYukseklik - 0.36, 0.66, mx + 0.76, (masaYukseklik + 0.28) / 2, mz, ekipAyakMat);
        } else {
          katOrnek.ekle('masa', mx, 0.32, mz, yuzAci);
        }
        if (q % 2 === 0) katOrnek.ekle('lamba', mx - sx * 0.58, masaYukseklik, mz - sz * 0.1, 0.5);

        const ekran = monitorEkraniKur(THREE, ekip);
        const ekranMesh = new THREE.Mesh(
          new THREE.BoxGeometry(0.84, 0.46, 0.04),
          new THREE.MeshBasicMaterial({ map: ekran.doku }),
        );
        ekranMesh.position.set(mx, masaYukseklik + 0.35, mz + sz * 0.16);
        g.add(ekranMesh);
        kutu(g, 0.07, 0.26, 0.07, mx, masaYukseklik + 0.12, mz + sz * 0.18, M.aluminyum);

        // Masa yanı ince harcama/yük LED sütunu (C-06).
        kutu(g, 0.06, 0.44, 0.06, mx - sx * 0.6, masaYukseklik + 0.22, mz + sz * 0.14, '#242a34', false);
        const barMat = new THREE.MeshBasicMaterial({ color: '#4c5f7d' });
        const barMesh = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.38, 0.04), barMat);
        barMesh.position.set(mx - sx * 0.6, masaYukseklik + 0.03, mz + sz * 0.14);
        barMesh.scale.y = 0.08;
        g.add(barMesh);

        const rx = mx;
        const rz = mz - sz * 0.88;
        const adDiv = etiketYap(g, cal.ad, 'e-ad', rx, q % 2 === 0 ? 1.85 : 2.12, rz);
        adEt.push(adDiv);

        const rob = robotSistemi.olustur({
          eb: g,
          x: rx,
          z: rz,
          evYuz: yuzAci,
          katId: kat.id,
          odaId: oda.id,
          ad: cal.ad,
          katTema: ekip ? 'ekip' : katTema,
          ekran,
          harcamaBar: { mesh: barMesh, mat: barMat, tabanY: masaYukseklik + 0.03 },
          etiket: adDiv,
          aciklama: cal.aciklama,
          kaynak: cal.kaynak,
        });
        tiklanir.push(rob.kok);
        katRobotlari.push(rob);
        if (ekip) ekipRobotlar.push(rob);
      });

      if (ekipOda) {
        vardiyaOdalari.set(ekipOda.id, { robotlar: ekipRobotlar, tumCalisanlar: calisanlar.get(ekipOda.id)?.calisanlar ?? [] });
      }

      // Her departman odasının iç duvarında tıklanabilir Kat Hafızası ve Çıktılar Arşivi dolapları.
      const dolapRot = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      const hx = sx * 0.62;
      const hz = sz * 6.35;
      const hafizaKutu = kutu(g, 0.72, 1.25, 0.95, hx, 0.94, hz, new THREE.MeshBasicMaterial({ visible: false }), false);
      hafizaKutu.userData = { tip: 'hafiza', katId: kat.id, katAd: kat.ad };
      tiklanir.push(hafizaKutu);
      katOrnek.ekle('dolap', hx, 0.32, hz, dolapRot);
      kutu(g, 0.56, 0.06, 0.82, hx, 1.6, hz, mat('#6f5ea8', { roughness: 0.4 }), false);
      adEt.push(etiketYap(g, 'Kat hafızası', 'e-ad', hx, 1.95, hz));

      const cz2 = sz * 7.85;
      const ciktiKutu = kutu(g, 0.72, 1.25, 0.95, hx, 0.94, cz2, new THREE.MeshBasicMaterial({ visible: false }), false);
      ciktiKutu.userData = { tip: 'ciktilar', katId: kat.id, katAd: kat.ad };
      tiklanir.push(ciktiKutu);
      katOrnek.ekle('dolap', hx, 0.32, cz2, dolapRot);
      const ciktiParlama = kutu(g, 0.56, 0.06, 0.82, hx, 1.6, cz2, new THREE.MeshBasicMaterial({ color: '#4f82b8', transparent: true, opacity: 0.8 }), false);
      adEt.push(etiketYap(g, 'Çıktılar arşivi', 'e-ad', hx, 1.95, cz2));

      odaEt.push(etiketYap(g, `${kat.ad} Odası`, 'e-oda', sx * 5.2, 3.3, sz * 5.2, katRenk));
      const katEtiket = etiketYap(g, kat.ad, 'e-kat', sx * (W / 2 + 0.95), H * 0.56, sz * (D / 2 + 0.95), katRenk);
      katEtiket.addEventListener('pointerdown', (e) => e.stopPropagation());
      katEtiket.addEventListener('click', () => katTikla(kat.id));

      katKayitlari.push({
        kat,
        y0,
        sx,
        sz,
        fizikselSira,
        grup: g,
        katEtiket,
        odaEt,
        adEt,
        robotlar: katRobotlari,
        dikmeMesh,
        disIskelet,
        onCam: disCamlar[0],
        disCamlar,
        odaRafPoz,
        hafizaDolapPoz: new THREE.Vector3(hx, y0 + 1.2, hz),
        ciktiDolapPoz: new THREE.Vector3(hx, y0 + 1.2, cz2),
        ciktiParlama,
        toplantiKoltuklari,
        toplantiKagitlari,
        toplantiAltinHalka,
      });
    });

    katOrnek.kur(g);
    fizikselKatlar.push({ sira: fizikselSira, y0, grup: g, dikmeMesh, disIskelet, disCamlar });
  });

  // ---- ÇATI VE MERKEZİ CAM ASANSÖR ----
  const cati = new THREE.Group();
  const toplamYuk = LOBI + gruplar.length * H;
  const { anten, toplamTacYuk } = ikonikCatiKur({ THREE, cati, toplamYuk, M, tabelaDokusu });
  kok.add(cati);

  const asansor = asansorKur(THREE, kok, toplamYuk);
  const aktifKatIsigi = new THREE.PointLight('#fff1d6', 9, 22, 1.6);
  aktifKatIsigi.position.set(0, LOBI + 2.8, 0);
  kok.add(aktifKatIsigi);

  return {
    kok,
    cati,
    anten,
    asansor,
    lobiPano,
    lobiEtiket,
    aktifKatIsigi,
    katKayitlari,
    fizikselKatlar,
    tiklanir,
    vardiyaOdalari,
    dekorAnimasyonlari,
    toplamYuk: toplamTacYuk,
    binaOrtaY: toplamTacYuk * 0.44,
    temizle() {
      havuz.temizle();
      for (const e of etiketler) {
        if (e.element && e.element.parentNode) e.element.parentNode.removeChild(e.element);
      }
      kok.traverse((m) => {
        if (m.geometry) m.geometry.dispose();
        if (m.material) {
          const list = Array.isArray(m.material) ? m.material : [m.material];
          for (const mt of list) {
            if (mt.map) mt.map.dispose();
            mt.dispose();
          }
        }
      });
    },
  };
}
