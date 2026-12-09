// Görüntü işleme hattı: ortam kapatma (GTAO), seçici ışık taşması (bloom), AgX ton eşleme,
// SMAA kenar yumuşatma ve fotoğraf çekimi. Kalite "pil" iken hat kapanır, sahne doğrudan çizilir.
// Sıra: sahne -> GTAO -> bloom -> OutputPass (ton eşleme ve sRGB burada, bir kez) -> SMAA.

const KOK = '/varliklar/kutuphane/';

// Kaliteye göre ayarlar. Pil: hat yok. Dengeli: az örnekli GTAO. Yüksek: tam örnek.
const AYAR = {
  pil: null,
  dengeli: { aoOrnek: 8, pdOrnek: 8, bloom: 0.32 },
  yuksek: { aoOrnek: 16, pdOrnek: 16, bloom: 0.38 },
};

export async function islemeKur({ THREE, renderer, scene, camera }) {
  const [ec, rp, gt, ub, op, sm] = await Promise.all([
    import(`${KOK}EffectComposer.js`),
    import(`${KOK}RenderPass.js`),
    import(`${KOK}GTAOPass.js`),
    import(`${KOK}UnrealBloomPass.js`),
    import(`${KOK}OutputPass.js`),
    import(`${KOK}SMAAPass.js`),
  ]);

  renderer.toneMapping = THREE.NeutralToneMapping;
  const boyut = new THREE.Vector2();
  renderer.getSize(boyut);

  const composer = new ec.EffectComposer(renderer);
  const renderPass = new rp.RenderPass(scene, camera);
  const aoPass = new gt.GTAOPass(scene, camera, boyut.x, boyut.y);
  aoPass.output = gt.GTAOPass.OUTPUT.Default;
  aoPass.blendIntensity = 1;
  // userData.aoDisi olan nesneler (saydam yaprak kartları) normal geçişinde gizlenir;
  // yoksa kartların tam kareleri gölge lekesi bırakır. Görünürlük kütüphanenin önbelleğinden geri gelir.
  const gizlemeOnce = aoPass.overrideVisibility.bind(aoPass);
  aoPass.overrideVisibility = () => {
    gizlemeOnce();
    scene.traverse((o) => { if (o.userData.aoDisi) o.visible = false; });
  };
  // Yarıçap metre cinsinden: masa altı, duvar dibi ve robot ayağı kararır, oda ortası kararmaz.
  aoPass.updateGtaoMaterial({ radius: 0.55, distanceExponent: 1.4, thickness: 1.2, scale: 1, samples: 8 });
  aoPass.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 8 });
  // Eşik doğrusal HDR değeri: yalnız tavan lambası, ekran ve gece penceresi gibi 1'i geçen yüzeyler taşar.
  const bloomPass = new ub.UnrealBloomPass(new THREE.Vector2(boyut.x, boyut.y), 0.32, 0.55, 1.25);
  const outPass = new op.OutputPass();
  const smaaPass = new sm.SMAAPass(boyut.x * renderer.getPixelRatio(), boyut.y * renderer.getPixelRatio());
  composer.addPass(renderPass);
  composer.addPass(aoPass);
  composer.addPass(bloomPass);
  composer.addPass(outPass);
  composer.addPass(smaaPass);

  let kalite = 'dengeli';
  let acik = true;

  function kaliteAyarla(yeni) {
    kalite = AYAR[yeni] === undefined ? 'dengeli' : yeni;
    const a = AYAR[kalite];
    acik = a !== null;
    if (!acik) return;
    aoPass.updateGtaoMaterial({ samples: a.aoOrnek });
    aoPass.updatePdMaterial({ samples: a.pdOrnek });
    bloomPass.strength = a.bloom;
  }

  function boyutAyarla(w, h) {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
  }

  function ciz(kamera = camera) {
    if (!acik) {
      renderer.render(scene, kamera);
      return;
    }
    renderPass.camera = kamera;
    aoPass.camera = kamera;
    composer.render();
  }

  // Aynı görev içinde çizip hemen okur, bu yüzden preserveDrawingBuffer gerekmez.
  function fotografCek(kamera = camera) {
    ciz(kamera);
    return new Promise((coz) => renderer.domElement.toBlob((b) => coz(b), 'image/png'));
  }

  // Gece ve gündüz için bloom gücü: gece pencereler ve lambalar daha çok taşar.
  function geceAyarla(gece) {
    const a = AYAR[kalite];
    if (!a) return;
    bloomPass.strength = gece ? a.bloom * 1.5 : a.bloom;
    bloomPass.radius = gece ? 0.45 : 0.55;
    bloomPass.threshold = gece ? 1.0 : 1.25;
  }

  return { ciz, boyutAyarla, kaliteAyarla, fotografCek, geceAyarla, acikMi: () => acik };
}

const KALITE_ANAHTAR = 'gokdelen-kalite';

export function kayitliKalite() {
  try {
    const k = localStorage.getItem(KALITE_ANAHTAR);
    return k === 'yuksek' || k === 'pil' ? k : 'dengeli';
  } catch {
    return 'dengeli';
  }
}

export function kaliteKaydet(k) {
  try { localStorage.setItem(KALITE_ANAHTAR, k); } catch { /* depolama kapalı olabilir */ }
}

// Piksel oranı, gölge ve gölge çözünürlüğü. Dönen değer kareler arası en kısa süre (ms).
export function kaliteRendererUygula(renderer, kalite, gunesIsigi) {
  const dpr = window.devicePixelRatio || 1;
  let minKareMs = 22;
  let golgeBoyut = 2048;
  if (kalite === 'yuksek') {
    renderer.setPixelRatio(Math.min(2, dpr));
    renderer.shadowMap.enabled = true;
    minKareMs = 0;
    golgeBoyut = 4096;
  } else if (kalite === 'pil') {
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = false;
    minKareMs = 40;
    golgeBoyut = 1024;
  } else {
    renderer.setPixelRatio(Math.min(1.5, dpr));
    renderer.shadowMap.enabled = true;
  }
  if (gunesIsigi) {
    gunesIsigi.castShadow = renderer.shadowMap.enabled;
    if (gunesIsigi.shadow.mapSize.x !== golgeBoyut) {
      gunesIsigi.shadow.mapSize.set(golgeBoyut, golgeBoyut);
      gunesIsigi.shadow.map?.dispose();
      gunesIsigi.shadow.map = null;
    }
  }
  return minKareMs;
}
