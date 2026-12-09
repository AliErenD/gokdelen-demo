// Poly Haven (CC0) fotoğraf tabanlı PBR dokuları: renk, normal ve pürüzlülük haritaları.
// Bir kez yüklenir, her malzeme kendi tekrar sayısıyla kopyasını alır (görüntü verisi paylaşılır).
// Bir dosya yüklenemezse o doku null kalır ve malzeme eski çizim dokusuyla devam eder.

const KOK = '/varliklar/dokular/';
// ad -> [dosya öneki, renk haritası var mı]
const SETLER = {
  parke: ['herringbone_parquet', true],
  ceviz: ['walnut_veneer', true],
  mermer: ['marble_tiles', true],
  beton: ['concrete_floor_worn_001', true],
  siva: ['painted_plaster_wall', false],
  hali: ['dirty_carpet', false],
  cim: ['aerial_grass_rock', true],
  asfalt: ['asphalt_02', true],
};

let onbellek = null;

export async function pbrDokulariYukle(THREE, renderer) {
  const yukleyici = new THREE.TextureLoader();
  const aniz = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const yukle = (dosya, renk) => yukleyici.loadAsync(KOK + dosya).then((t) => {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = renk ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = aniz;
    return t;
  }).catch(() => null);
  const sonuc = {};
  await Promise.all(Object.entries(SETLER).map(async ([ad, [onek, renkVar]]) => {
    const [map, normalMap, roughnessMap] = await Promise.all([
      renkVar ? yukle(`${onek}_diff.jpg`, true) : Promise.resolve(null),
      yukle(`${onek}_nor.jpg`, false),
      yukle(`${onek}_rough.jpg`, false),
    ]);
    sonuc[ad] = { map, normalMap, roughnessMap };
  }));
  onbellek = sonuc;
  return sonuc;
}

// Malzemeye uygulanacak haritalar (tekrar sayısıyla kopyalanmış). Yüklenmemişse null.
// kopyalar: temizlikte dispose edilmek üzere kopyaların eklendiği dizi.
export function pbrSeti(ad, tekrarX, tekrarY, kopyalar) {
  const s = onbellek?.[ad];
  if (!s || (!s.normalMap && !s.map)) return null;
  const sonuc = {};
  for (const anahtar of ['map', 'normalMap', 'roughnessMap']) {
    if (!s[anahtar]) continue;
    const k = s[anahtar].clone();
    k.repeat.set(tekrarX, tekrarY);
    k.needsUpdate = true;
    if (kopyalar) kopyalar.push(k);
    sonuc[anahtar] = k;
  }
  return sonuc;
}

// Var olan bir MeshStandardMaterial'a seti uygular. renkKoru: çizim dokusunu (map) bırakır,
// yalnız yüzey kabartısı ve pürüzlülük eklenir (halı, sıva). renk: haritanın çarpılacağı ton.
export function pbrUygula(malzeme, ad, tekrarX, tekrarY, kopyalar, { renkKoru = false, renk = '#ffffff', normalGuc = 0.7 } = {}) {
  const set = pbrSeti(ad, tekrarX, tekrarY, kopyalar);
  if (!set) return false;
  if (set.map && !renkKoru) {
    malzeme.map = set.map;
    malzeme.color.set(renk);
  }
  if (set.normalMap) {
    malzeme.normalMap = set.normalMap;
    malzeme.normalScale.set(normalGuc, normalGuc);
  }
  if (set.roughnessMap) {
    malzeme.roughnessMap = set.roughnessMap;
    malzeme.roughness = 1;
  }
  malzeme.needsUpdate = true;
  return true;
}
