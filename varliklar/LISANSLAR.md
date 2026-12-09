# Yerel 3D varlıklar ve lisanslar

Bu klasördeki tüm dosyalar çalışma zamanında internete bağlanmadan yerel sunucudan (`/varliklar/...`) sunulur.

## Kütüphaneler (`varliklar/kutuphane/`)

- **Three.js r170** (`three.module.min.js`, `OrbitControls.js`, `CSS2DRenderer.js`, `GLTFLoader.js`, `SkeletonUtils.js`, `RoomEnvironment.js`, `BufferGeometryUtils.js`): **MIT Lisansı** (tam metin: `varliklar/kutuphane/LICENSE-THREE.txt`). Eklentilerdeki `three` importları çevrimdışı CSP uyumu için yerel göreli yola çevrilmiştir.
- **Three.js r170 görüntü işleme ve gökyüzü modülleri** (`EffectComposer.js`, `Pass.js`, `RenderPass.js`, `ShaderPass.js`, `MaskPass.js`, `GTAOPass.js`, `UnrealBloomPass.js`, `OutputPass.js`, `SMAAPass.js`, `CopyShader.js`, `OutputShader.js`, `GTAOShader.js`, `PoissonDenoiseShader.js`, `LuminosityHighPassShader.js`, `SMAAShader.js`, `SimplexNoise.js`, `Sky.js`): **MIT Lisansı**, npm `three@0.170.0` paketinin `examples/jsm` klasöründen 9 Aralık 2026'da alındı. Importlar yerel göreli yola çevrildi, başka değişiklik yok.

## Dokular (`varliklar/dokular/`)

- **Poly Haven dokuları** (`herringbone_parquet`, `walnut_veneer`, `marble_tiles`, `concrete_floor_worn_001`, `painted_plaster_wall`, `dirty_carpet`, `aerial_grass_rock`, `asphalt_02`; 1K JPG renk, normal ve pürüzlülük haritaları): **CC0 1.0 Universal (Kamu Malı)**, https://polyhaven.com adresinden 9 Aralık 2026'da indirildi.

## 3D Modeller (`varliklar/modeller/`)

- **Poly Haven mobilyaları** (`metal_office_desk`, `modern_arm_chair_01`, `sofa_02`, `coffee_table_round_01`, `drawer_cabinet`, `wooden_bookshelf_worn`, `potted_plant_04`, `desk_lamp_arm_01`): **CC0 1.0 Universal (Kamu Malı)**.
- **RobotExpressive.glb** (yazar: Tomás Laulhé, Three.js resmi örnek varlığı): **CC0 1.0 Universal (Kamu Malı)**.
