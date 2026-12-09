// Ana 3D sahne yöneticisi: yerel Three.js yükleme, gerçek SSE eşitleme,
// ışın seçimi, klavye kısayolları ve WebGL çökme koruması (P-07).
import { durumEtiketi } from '../yardimci.js';
import { arayuz3DKur } from './arayuz-3d.js';
import { atmosferSistemiKur } from './atmosfer.js';
import { baloncukSistemiKur } from './baloncuk.js';
import { binaKur } from './bina-kur.js';
import { duvarCizimYap, gorevYukBilgisi, panelKoreografiEsitle, siraHaritasiKur } from './duvar-ve-panel.js';
import { efektSistemiKur } from './efektler.js';
import { evrenSistemiKur } from './evren-3d.js';
import { gokyuzuKur } from './gokyuzu.js';
import { islemeKur, kaliteKaydet, kaliteRendererUygula, kayitliKalite } from './isleme.js';
import { kameraSistemiKur } from './kamera.js';
import { karakterSistemiKur } from './karakterler.js';
import { cevreKur } from './cevre.js';
import { modelleriYukle } from './modeller.js';
import { pbrDokulariYukle } from './pbr-dokular.js';
import { surukleBirakKur } from './surukle-birak.js';

function odakInputtaMi() {
  const e = document.activeElement;
  if (!e) return false;
  const ad = e.tagName;
  return ad === 'INPUT' || ad === 'TEXTAREA' || ad === 'SELECT' || e.isContentEditable;
}

function binaImzasi(bina, calisanlar) {
  if (!bina) return '';
  return bina.katlar
    .map((k) => `${k.id}:${k.ad}:${k.renk}:${k.odalar.map((o) => `${o.id}:${o.ad}:${(calisanlar.get(o.id)?.calisanlar ?? []).map((c) => c.ad).join(',')}`).join(';')}`)
    .join('|');
}

export function sahne3DKur(kap, durum, eylem, ses, yedek2DGec) {
  let hazir = false;
  let acik = true;
  let THREE = null;
  let BufferGeometryUtils = null;
  let CSS2DObject = null;
  let renderer = null;
  let etiketRenderer = null;
  let scene = null;
  let camera = null;
  let duvarKamera = null;
  let ayIsigi = null;
  let isleme = null;
  let balonlar = null;
  let controls = null;
  let sablonlar = null;
  let robotSistemi = null;
  let efektler = null;
  let atmosfer = null;
  let evren = null;
  let binaVeri = null;
  let kameraYoneticisi = null;
  let saat = null;
  let sonImza = '';
  let baglamKaybiSayisi = 0;
  let duvarModu = false;
  let duvarSayfa = 0;
  let kalite = kayitliKalite();
  let minKareMs = kalite === 'pil' ? 40 : kalite === 'dengeli' ? 22 : 0;
  let sonKareMs = 0;
  const sonOlayZamanlari = new Map();

  const hareketSorgu = window.matchMedia('(prefers-reduced-motion: reduce)');
  const hareketAzalt = () => hareketSorgu.matches;

  function enGuncelGorev(odaId, calisanAd) {
    let en = null;
    for (const g of durum.gorevler.values()) {
      if (g.odaId !== odaId || g.calisan !== calisanAd) continue;
      if (en === null) { en = g; continue; }
      const pG = g.durum === 'calisiyor' ? 3 : g.durum === 'sirada' ? 2 : 1;
      const pE = en.durum === 'calisiyor' ? 3 : en.durum === 'sirada' ? 2 : 1;
      if (pG > pE || (pG === pE && g.olusturma > en.olusturma)) en = g;
    }
    return en;
  }

  function vardiyaSlotunaAl(odaId, calisan) {
    if (!binaVeri) return;
    const odaKaydi = binaVeri.vardiyaOdalari.get(odaId);
    if (!odaKaydi || odaKaydi.robotlar.length === 0) return;
    if (odaKaydi.robotlar.some((r) => r.ad === calisan.ad)) return;
    const aday = odaKaydi.robotlar.find((r) => r.durum === 'bos' || r.durum === 'bitti') || odaKaydi.robotlar[odaKaydi.robotlar.length - 1];
    aday.kimlikGuncelle(calisan);
    durumlariEsitle();
  }

  function duvarKanallari() {
    const liste = (durum.bina?.katlar ?? []).map((k) => ({ id: k.id, ad: k.ad, renk: k.renk }));
    liste.push({ id: '__lobi__', ad: 'Lobi', renk: '#8796bd' });
    return liste;
  }

  function duvarGorunumuTazele() {
    if (!hazir) return;
    const kanallar = duvarKanallari();
    const toplamSayfa = Math.max(1, Math.ceil(kanallar.length / 4));
    duvarSayfa = ((duvarSayfa % toplamSayfa) + toplamSayfa) % toplamSayfa;
    const ogeler = kanallar.slice(duvarSayfa * 4, duvarSayfa * 4 + 4);
    if (etiketRenderer) etiketRenderer.domElement.hidden = duvarModu;
    arayuz.duvarGuncelle(duvarModu, duvarSayfa, toplamSayfa, ogeler);
    eylem.duvarDurumDegisti?.(duvarModu);
  }

  function duvarAyarla(yeniAcik) {
    if (!hazir || !binaVeri) return;
    duvarModu = Boolean(yeniAcik);
    if (duvarModu) arayuz.hepsiniKapat();
    duvarGorunumuTazele();
  }

  const arayuz = arayuz3DKur({
    kap,
    durum,
    eylem,
    enGuncelGorev,
    kameraAl: () => kameraYoneticisi,
    binaAl: () => binaVeri,
    saatAl: () => saat,
    vardiyaSlotunaAl,
    duvarKontrol: {
      ac: () => duvarAyarla(true),
      kapat: () => duvarAyarla(false),
      sayfaDegistir: (delta) => {
        duvarSayfa += delta;
        duvarGorunumuTazele();
      },
      hucreSec: (katId) => {
        duvarAyarla(false);
        if (katId !== '__lobi__') eylem.katSec(katId);
        kameraYoneticisi.kataGir(binaVeri, katId, 0, saat.elapsedTime);
      },
    },
  });

  function durumlariEsitle() {
    if (!binaVeri || !robotSistemi) return;
    let aktifToplam = 0;
    for (const g of durum.gorevler.values()) if (g.durum === 'calisiyor') aktifToplam += 1;

    for (const k of binaVeri.katKayitlari) {
      let toplamCalisan = 0;
      let aktifKat = 0;
      for (const o of k.kat.odalar) toplamCalisan += (durum.calisanlar.get(o.id)?.calisanlar ?? []).length;
      for (const g of durum.gorevler.values()) if (g.katId === k.kat.id && g.durum === 'calisiyor') aktifKat += 1;
      const aktifMetin = aktifKat > 0 ? `, ${aktifKat} çalışıyor` : '';
      k.katEtiket.textContent = `${k.kat.ad} · ${toplamCalisan} çalışan${aktifMetin}`;
    }

    for (const [odaId] of binaVeri.vardiyaOdalari) {
      const liste = durum.calisanlar.get(odaId)?.calisanlar ?? [];
      for (const c of liste) {
        const g = enGuncelGorev(odaId, c.ad);
        if (g && (g.durum === 'calisiyor' || g.durum === 'sirada')) vardiyaSlotunaAl(odaId, c);
      }
    }

    const siraHaritasi = siraHaritasiKur(durum.gorevler);
    const butceUsd = durum.bina?.ayarlar?.gorevButcesiUsd ?? 2;
    for (const rob of robotSistemi.liste()) {
      const g = enGuncelGorev(rob.odaId, rob.ad);
      const d = g ? g.durum : 'bos';
      const arac = g ? durum.canliArac.get(g.id) : null;
      const metin = g ? durum.canliMetin.get(g.id) : '';
      const olayMs = g ? (sonOlayZamanlari.get(g.id) ?? g.baslama ?? g.olusturma) : 0;
      robotSistemi.durumUygula(rob, d, arac, metin, olayMs, gorevYukBilgisi(g, metin, butceUsd, siraHaritasi));
    }

    if (evren) evren.esitle(binaVeri, robotSistemi.liste());
    panelKoreografiEsitle(binaVeri, durum, robotSistemi);

    const sonlar = [...durum.gorevler.values()].sort((a, b) => b.olusturma - a.olusturma).slice(0, 3);
    binaVeri.lobiPano.guncelle(durum.ozet, aktifToplam, sonlar);
    if (duvarModu) duvarGorunumuTazele();
  }

  function binayiYenidenKur() {
    if (!hazir || !durum.bina) return;
    if (binaVeri) {
      scene.remove(binaVeri.kok);
      binaVeri.temizle();
      robotSistemi.temizle();
      if (efektler) efektler.temizle();
      if (balonlar) balonlar.temizle();
    }
    const aktifAdlar = new Set();
    for (const g of durum.gorevler.values()) if (g.durum === 'calisiyor' || g.durum === 'sirada') aktifAdlar.add(g.calisan);

    binaVeri = binaKur({
      THREE,
      BufferGeometryUtils,
      CSS2DObject,
      sablonlar,
      robotSistemi,
      bina: durum.bina,
      calisanlar: durum.calisanlar,
      aktifAdlar,
      seciliAd: durum.calisan,
      katTikla: (katId) => {
        arayuz.hepsiniKapat();
        if (katId !== '__lobi__') eylem.katSec(katId);
        kameraYoneticisi.kataGir(binaVeri, katId, 0, saat.elapsedTime);
      },
    });
    scene.add(binaVeri.kok);
    if (ayIsigi) {
      const yuk = binaVeri.toplamYuk || 24;
      ayIsigi.position.set(-22, yuk + 24, 22);
      ayIsigi.shadow.camera.top = yuk + 10;
      ayIsigi.shadow.camera.bottom = -14;
      ayIsigi.shadow.camera.far = yuk + 95;
      ayIsigi.shadow.camera.updateProjectionMatrix();
    }
    kameraYoneticisi.disHedefAyarla(binaVeri.binaOrtaY, binaVeri.toplamYuk);
    durumlariEsitle();
    if (duvarModu) duvarGorunumuTazele();
    else arayuz.cctvArayuzCiz();
  }

  function boyutGuncelle() {
    if (!renderer || !camera || !etiketRenderer) return;
    const w = Math.max(1, kap.clientWidth);
    const h = Math.max(1, kap.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    etiketRenderer.setSize(w, h);
    if (isleme) isleme.boyutAyarla(w, h);
  }

  function etkilesimleriBagla() {
    const ray = new THREE.Raycaster();
    const fare = new THREE.Vector2();
    let basla = null;
    let sonTik = 0;

    function isinAt(e) {
      if (!binaVeri) return null;
      const r = renderer.domElement.getBoundingClientRect();
      fare.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(fare, camera);
      const vur = ray.intersectObjects(binaVeri.tiklanir, true)[0];
      return vur ? { vur, rx: e.clientX - r.left, ry: e.clientY - r.top } : null;
    }

    renderer.domElement.addEventListener('pointerdown', (e) => { basla = [e.clientX, e.clientY]; });
    renderer.domElement.addEventListener('pointerup', (e) => {
      if (!basla || Math.hypot(e.clientX - basla[0], e.clientY - basla[1]) > 5) return;
      const sonuc = isinAt(e);
      if (!sonuc) { arayuz.hepsiniKapat(); return; }
      const u = sonuc.vur.object.userData;
      if (u.tip === 'calisan') {
        const rob = robotSistemi.liste().find((r) => r.odaId === u.odaId && r.ad === u.ad);
        if (!rob) return;
        const simdi = Date.now();
        if (simdi - sonTik < 340 && arayuz.seciliRobotAl() === rob) {
          kameraYoneticisi.masaOdakla(binaVeri, rob, saat.elapsedTime);
          arayuz.hepsiniKapat();
        } else {
          eylem.odaVeCalisanSec(rob.katId, rob.odaId, rob.ad);
          arayuz.robotKartiAc(rob, sonuc.rx, sonuc.ry);
        }
        sonTik = simdi;
      } else if (u.tip === 'vardiya') {
        arayuz.vardiyaAc(u.katId, u.odaId, u.odaAd);
      } else if (u.tip === 'hafiza') {
        eylem.katHafizaAc(u.katId, u.katAd);
      } else if (u.tip === 'ciktilar') {
        eylem.katArsivAc(u.katId, u.katAd);
      } else if (u.tip === 'lobi') {
        eylem.sonucCekmeceAc();
      }
    });

    renderer.domElement.addEventListener('pointermove', (e) => {
      if (!acik || !binaVeri || e.buttons !== 0) { arayuz.balonGizle(); return; }
      const sonuc = isinAt(e);
      if (!sonuc || !sonuc.vur.object.userData.tip) {
        arayuz.balonGizle();
        renderer.domElement.style.cursor = 'grab';
        return;
      }
      renderer.domElement.style.cursor = 'pointer';
      const u = sonuc.vur.object.userData;
      let yazi = '';
      if (u.tip === 'calisan') {
        const rob = robotSistemi.liste().find((r) => r.odaId === u.odaId && r.ad === u.ad);
        if (rob) {
          const g = enGuncelGorev(rob.odaId, rob.ad);
          if (g && g.durum === 'calisiyor') {
            const sn = Math.max(0, Math.round((Date.now() - (rob.sonOlayMs || Date.now())) / 1000));
            yazi = `${rob.ad} · ${durum.canliArac.get(g.id) ?? 'Çalışıyor'}${sn >= 45 ? ` (sessiz ${sn} sn)` : ''}`;
          } else if (rob.aciklama) {
            yazi = `${rob.ad} · ${rob.aciklama.slice(0, 62)}`;
          } else {
            yazi = `${rob.ad} · ${g ? durumEtiketi(g.durum) : 'Boşta'}${evren ? evren.robotNotu(rob) : ''}`;
          }
        }
      } else if (u.tip === 'vardiya') {
        yazi = `Proje ekibi ${u.odaAd} · Tüm proje ajanlarını açmak için tıkla`;
      } else if (u.tip === 'hafiza') {
        yazi = `${u.katAd} · Kat hafızasını düzenle (kat-hafizasi.md)`;
      } else if (u.tip === 'ciktilar') {
        yazi = `${u.katAd} · Çıktılar arşivi (tamamlanan raporlar)`;
      } else if (u.tip === 'lobi') {
        yazi = 'Lobi günlük özet · Sonuç çekmecesini aç';
      }
      arayuz.balonGoster(yazi, sonuc.rx, sonuc.ry);
    });

    document.addEventListener('keydown', (e) => {
      if (!acik || !hazir || !binaVeri || odakInputtaMi()) return;
      if (kameraYoneticisi.okTusu(e.key)) { e.preventDefault(); return; }
      if (e.key === 'Escape') {
        if (duvarModu) duvarAyarla(false);
        else if (arayuz.acikKutuVarMi()) arayuz.hepsiniKapat();
        else if (kameraYoneticisi.modAl() === 'omuz') kameraYoneticisi.kataGir(binaVeri, kameraYoneticisi.aktifKatAl(), 0, saat.elapsedTime);
        else if (kameraYoneticisi.modAl() !== 'bina') kameraYoneticisi.binayaDon(binaVeri, saat.elapsedTime);
      } else if (e.key === '0') {
        duvarAyarla(!duvarModu);
      } else if ((e.key === 'c' || e.key === 'C') && kameraYoneticisi.modAl() === 'kamera' && kameraYoneticisi.aktifKatAl() !== '__lobi__') {
        kameraYoneticisi.kataGir(binaVeri, kameraYoneticisi.aktifKatAl(), (kameraYoneticisi.kamNoAl() + 1) % 2, saat.elapsedTime);
      } else if ((e.key === 'v' || e.key === 'V') && kameraYoneticisi.modAl() === 'kamera' && kameraYoneticisi.aktifKatAl() !== '__lobi__') {
        const no = kameraYoneticisi.kamNoAl();
        kameraYoneticisi.kataGir(binaVeri, kameraYoneticisi.aktifKatAl(), no === 2 ? 0 : 2, saat.elapsedTime);
      } else if (e.key >= '1' && e.key <= '9') {
        const kat = durum.bina?.katlar[Number(e.key) - 1];
        if (kat) { eylem.katSec(kat.id); kameraYoneticisi.kataGir(binaVeri, kat.id, 0, saat.elapsedTime); }
      } else if (e.key === ' ') {
        e.preventDefault();
        document.getElementById('kutu-metin')?.focus();
      }
    });
  }

  function dongu(simdiMs) {
    requestAnimationFrame(dongu);
    if (!acik || !hazir || document.hidden) return;
    if (minKareMs > 0 && simdiMs - sonKareMs < minKareMs) return;
    sonKareMs = simdiMs;

    const dt = Math.min(saat.getDelta(), 0.05);
    const t = saat.elapsedTime;
    if (!duvarModu) {
      kameraYoneticisi.guncelle(dt, t);
      arayuz.flasKatmani.style.opacity = String(kameraYoneticisi.flasAl() * 0.45);
    }
    if (binaVeri) {
      binaVeri.anten.visible = hareketAzalt() ? true : Math.sin(t * 3) > 0;
      if (!hareketAzalt() && binaVeri.dekorAnimasyonlari) {
        for (const fn of binaVeri.dekorAnimasyonlari) fn(t);
      }
      robotSistemi.guncelle(
        dt,
        t,
        kameraYoneticisi.aktifKatAl(),
        duvarModu || kameraYoneticisi.modAl() === 'bina',
        hareketAzalt(),
        () => ses.sessizlikUyarisi(),
      );
      if (evren) evren.guncelle(t, kameraYoneticisi.aktifKatAl(), duvarModu || kameraYoneticisi.modAl() === 'bina', hareketAzalt(), robotSistemi.liste());
      if (binaVeri.asansor) binaVeri.asansor.guncelle(dt, t, hareketAzalt());
      if (efektler) efektler.guncelle(dt, hareketAzalt());
      if (atmosfer) atmosfer.periyodikKontrol();
      if (!duvarModu) arayuz.cctvSaatGuncelle();
    }
    if (duvarModu && binaVeri) {
      const ogeler = duvarKanallari().slice(duvarSayfa * 4, duvarSayfa * 4 + 4);
      duvarCizimYap({ THREE, renderer, scene, duvarKamera, binaVeri, kameraYoneticisi, kap, ogeler, t, hareketAzalt: hareketAzalt() });
    } else {
      isleme.ciz(camera);
      etiketRenderer.render(scene, camera);
    }
  }

  function kaliteUygula() {
    if (!renderer) return;
    minKareMs = kaliteRendererUygula(renderer, kalite, ayIsigi);
    if (isleme) isleme.kaliteAyarla(kalite);
    boyutGuncelle();
  }

  function kaliteAyarla(yeni) {
    kalite = yeni === 'yuksek' || yeni === 'pil' ? yeni : 'dengeli';
    kaliteKaydet(kalite);
    kaliteUygula();
  }

  async function baslat() {
    try {
      const [tMod, ocMod, cssMod, gltfMod, envMod, bgMod] = await Promise.all([
        import('/varliklar/kutuphane/three.module.min.js'),
        import('/varliklar/kutuphane/OrbitControls.js'),
        import('/varliklar/kutuphane/CSS2DRenderer.js'),
        import('/varliklar/kutuphane/GLTFLoader.js'),
        import('/varliklar/kutuphane/RoomEnvironment.js'),
        import('/varliklar/kutuphane/BufferGeometryUtils.js'),
      ]);
      THREE = tMod;
      BufferGeometryUtils = bgMod;
      CSS2DObject = cssMod.CSS2DObject;

      const w = Math.max(1, kap.clientWidth);
      const h = Math.max(1, kap.clientHeight);
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'default' });
      renderer.setPixelRatio(Math.min(1.75, window.devicePixelRatio || 1));
      renderer.setSize(w, h);
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.NeutralToneMapping;
      renderer.toneMappingExposure = 1.22;
      renderer.domElement.className = 'sahne-tuval';
      kap.prepend(renderer.domElement);

      renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        baglamKaybiSayisi += 1;
        if (baglamKaybiSayisi >= 2) yedek2DGec('3D görünüm grafik bağlamını kaybetti, 2D görünüme geçildi. Görevlerin etkilenmedi.');
      });

      etiketRenderer = new cssMod.CSS2DRenderer();
      etiketRenderer.setSize(w, h);
      etiketRenderer.domElement.className = 'sahne-etiketler';
      kap.insertBefore(etiketRenderer.domElement, arayuz.yukleniyor);

      scene = new THREE.Scene();
      scene.background = new THREE.Color('#0a1022');
      scene.fog = new THREE.Fog('#0a1022', 120, 400);
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(new envMod.RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.36;
      pm.dispose();
      const [gokyuzu] = await Promise.all([
        gokyuzuKur({ THREE, scene, renderer, geceOrtami: scene.environment }),
        pbrDokulariYukle(THREE, renderer),
      ]);

      camera = new THREE.PerspectiveCamera(36, w / h, 0.1, 400);
      duvarKamera = new THREE.PerspectiveCamera(60, w / h, 0.1, 220);
      camera.position.set(28, 19, 33);
      controls = new ocMod.OrbitControls(camera, renderer.domElement);
      controls.target.set(0, 8, 0);
      controls.enableDamping = true;
      controls.autoRotate = !hareketAzalt();
      controls.autoRotateSpeed = 0.35;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.minDistance = 8;
      controls.maxDistance = 120;
      isleme = await islemeKur({ THREE, renderer, scene, camera });

      const hemiIsik = new THREE.HemisphereLight('#8aa4e6', '#1c243a', 0.72);
      scene.add(hemiIsik);
      ayIsigi = new THREE.DirectionalLight('#dce5ff', 1.65);
      ayIsigi.position.set(-22, 48, 22);
      ayIsigi.castShadow = true;
      ayIsigi.shadow.mapSize.set(1024, 1024);
      Object.assign(ayIsigi.shadow.camera, { left: -24, right: 24, top: 48, bottom: -14, near: 1, far: 140 });
      ayIsigi.shadow.bias = -0.0005;
      ayIsigi.shadow.normalBias = 0.02;
      scene.add(ayIsigi);
      const cevre = cevreKur(THREE, scene);
      atmosfer = atmosferSistemiKur({ scene, renderer, hemiIsik, ayIsigi, yildizlar: cevre.yildizlar, gokyuzu, degisti: (p) => { isleme.geceAyarla(p.gece); cevre.geceAyarla?.(p.gece); } });

      const yuklenen = await modelleriYukle(THREE, gltfMod.GLTFLoader);
      sablonlar = yuklenen.sablonlar;
      robotSistemi = karakterSistemiKur(THREE);
      efektler = efektSistemiKur(THREE, scene);
      balonlar = baloncukSistemiKur(CSS2DObject);
      evren = evrenSistemiKur(THREE, scene, CSS2DObject);
      if (durum.evren) evren.veriAyarla(durum.evren);
      surukleBirakKur({ THREE, kap, domElement: renderer.domElement, camera, binaAl: () => binaVeri, robotSistemiAl: () => robotSistemi, eylem, ses });
      kaliteUygula();
      kameraYoneticisi = kameraSistemiKur({
        THREE,
        camera,
        controls,
        domElement: renderer.domElement,
        ses,
        hareketAzalt,
        degisimBildir: () => {
          durum.kameraKatId = kameraYoneticisi ? kameraYoneticisi.aktifKatAl() : null;
          if (evren && kameraYoneticisi) evren.icerdeAyarla(kameraYoneticisi.modAl() !== 'bina');
          arayuz.cctvArayuzCiz();
          eylem.kameraDegisti?.();
        },
      });
      saat = new THREE.Clock();
      etkilesimleriBagla();
      new ResizeObserver(() => boyutGuncelle()).observe(kap);
      arayuz.yukleniyor.hidden = true;
      hazir = true;
      senkronizeEt();
      dongu();
    } catch {
      arayuz.yukleniyor.hidden = true;
      yedek2DGec('3D görünüm bu oturumda açılamadı, 2D görünüme geçildi. Görevlerin etkilenmedi.');
    }
  }

  function senkronizeEt() {
    if (!hazir || !durum.bina) return;
    const imza = binaImzasi(durum.bina, durum.calisanlar);
    if (imza !== sonImza) {
      sonImza = imza;
      binayiYenidenKur();
    } else {
      durumlariEsitle();
    }
  }

  function olayBildir(olay) {
    if (olay.tur === 'arac' || olay.tur === 'metin') sonOlayZamanlari.set(olay.gorevId, Date.now());
    else if (olay.tur === 'gorev' && olay.gorev) sonOlayZamanlari.set(olay.gorev.id, Date.now());

    if (efektler && binaVeri && robotSistemi) {
      if (olay.tur === 'arac') {
        const g = durum.gorevler.get(olay.gorevId);
        const kayit = g ? binaVeri.katKayitlari.find((k) => k.kat.id === g.katId) : null;
        const rob = kayit ? kayit.robotlar.find((r) => r.odaId === g.odaId && r.ad === g.calisan) : null;
        if (kayit && rob) {
          const kaynak = kayit.odaRafPoz.get(g.odaId) || kayit.hafizaDolapPoz;
          const hedef = new THREE.Vector3(rob.evX, kayit.y0 + 1.15, rob.evZ - 0.85);
          const renk = olay.ad === 'Glob' || olay.ad === 'Grep' ? '#f5c542' : '#5fd8ff';
          efektler.okumaAkisiTetikle(kaynak, hedef, renk, g.id);
        }
      } else if (olay.tur === 'gorev' && olay.durumDegisti && (olay.gorev?.durum === 'bitti' || olay.gorev?.durum === 'hata')) {
        const g = olay.gorev;
        const kayit = binaVeri.katKayitlari.find((k) => k.kat.id === g.katId);
        const rob = kayit ? kayit.robotlar.find((r) => r.odaId === g.odaId && r.ad === g.calisan) : null;
        if (rob) balonlar.goster(rob.kok, g.durum === 'bitti' ? 'Bitti' : 'Hata verdi', g.durum);
        if (kayit && rob && g.durum === 'bitti') {
          const masa = new THREE.Vector3(rob.evX, kayit.y0 + 1.2, rob.evZ - 0.8);
          efektler.ciktiAkisiTetikle(masa, kayit.ciktiDolapPoz, kayit.ciktiParlama);
        }
      }
    }
    durumlariEsitle();
  }

  function gorunurlukAyarla(yeniAcik) {
    acik = yeniAcik;
    if (acik) {
      boyutGuncelle();
      senkronizeEt();
    } else {
      duvarAyarla(false);
      arayuz.hepsiniKapat();
    }
  }

  function katOdakla(katId) {
    if (!hazir || !binaVeri || !kameraYoneticisi) return;
    if (duvarModu) duvarAyarla(false);
    if (katId === null) kameraYoneticisi.binayaDon(binaVeri, saat.elapsedTime);
    else kameraYoneticisi.kataGir(binaVeri, katId, 0, saat.elapsedTime);
  }

  function asansorDevret(kaynakKatId, hedefKatId) {
    if (!binaVeri?.asansor) return;
    const k1 = binaVeri.katKayitlari.find((k) => k.kat.id === kaynakKatId);
    const k2 = binaVeri.katKayitlari.find((k) => k.kat.id === hedefKatId);
    if (k1 && k2) binaVeri.asansor.devirBaslat(k1.y0, k2.y0);
  }

  baslat();

  return {
    senkronizeEt,
    olayBildir,
    gorunurlukAyarla,
    katOdakla,
    asansorDevret,
    atmosferAyarla: (mod) => atmosfer?.ayarla(mod),
    evrenUygula: (v) => { if (evren) { evren.veriAyarla(v); durumlariEsitle(); } },
    duvarDegistir: () => duvarAyarla(!duvarModu),
    duvarAcikMi: () => duvarModu,
    kaliteAyarla,
    kaliteAl: () => kalite,
    fotografCek: () => (hazir && !duvarModu ? isleme.fotografCek(camera) : Promise.resolve(null)),
    boyutGuncelle,
    hazirMi: () => hazir,
  };
}
