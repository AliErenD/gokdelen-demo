// Fiziksel gökyüzü (Preetham modeli, three.js Sky) ve gökyüzünden üretilen ortam ışığı.
// Gündüz camlar ve metaller gerçek gökyüzünü yansıtır. Gece gökyüzü gizlenir, yıldızlar ve
// iç mekân ortam haritası kalır.

// Güneşin geldiği yön: ay ışığı (DirectionalLight) (-22, y, 22) konumunda, yani kuzeybatı.
const GUNES_AZIMUT = 135;

export async function gokyuzuKur({ THREE, scene, renderer, geceOrtami }) {
  const { Sky } = await import('/varliklar/kutuphane/Sky.js');
  // Kamera uzak düzlemi 400; kutunun köşesi (170 * 1.73 = 294) bunun içinde kalır.
  const gok = new Sky();
  gok.scale.setScalar(340);
  gok.renderOrder = -1;
  scene.add(gok);

  // Ortam haritası ayrı sahnede, PMREM küp kamerasının uzak düzlemi (100) içinde üretilir.
  const ortamSahnesi = new THREE.Scene();
  const ortamGok = new Sky();
  ortamGok.scale.setScalar(60);
  ortamSahnesi.add(ortamGok);
  const pm = new THREE.PMREMGenerator(renderer);
  let ortamRT = null;
  const gunes = new THREE.Vector3();

  // p: { yukseklik (derece), bulaniklik, rayleigh, gece, ortamGuc }
  function ayarla(p) {
    const phi = THREE.MathUtils.degToRad(90 - p.yukseklik);
    const theta = THREE.MathUtils.degToRad(GUNES_AZIMUT);
    gunes.setFromSphericalCoords(1, phi, theta);
    for (const u of [gok.material.uniforms, ortamGok.material.uniforms]) {
      u.sunPosition.value.copy(gunes);
      u.turbidity.value = p.bulaniklik;
      u.rayleigh.value = p.rayleigh;
      u.mieCoefficient.value = 0.005;
      u.mieDirectionalG.value = 0.8;
    }
    gok.visible = !p.gece;
    if (ortamRT) {
      ortamRT.dispose();
      ortamRT = null;
    }
    if (p.gece) {
      scene.environment = geceOrtami;
    } else {
      ortamRT = pm.fromScene(ortamSahnesi, 0.03);
      scene.environment = ortamRT.texture;
    }
    scene.environmentIntensity = p.ortamGuc;
  }

  return { ayarla, gunesYonu: () => gunes.clone() };
}
