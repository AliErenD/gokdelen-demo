// Robotun üstündeki kısa iş etiketi (rapor E2): "Okuyor: C:\...\cell_frame.c" -> "Okuyor cell_frame.c".
// Yol yerine yalnız dosya adı gösterilir; uzun ad 22 karakterde kesilir. Araç satırı yoksa "Düşünüyor".

const SINIR = 22;

export function isEtiketi(aracSatiri) {
  if (typeof aracSatiri !== 'string' || aracSatiri.trim() === '') return 'Düşünüyor';
  const iki = aracSatiri.indexOf(':');
  const fiil = iki > 0 ? aracSatiri.slice(0, iki).trim() : aracSatiri.trim();
  const ham = iki > 0 ? aracSatiri.slice(iki + 1).trim() : '';
  const parcalar = ham.split(/[\\/]/).filter((p) => p !== '');
  let nesne = parcalar.length > 0 ? parcalar[parcalar.length - 1] : '';
  if (nesne.length > SINIR) nesne = `${nesne.slice(0, SINIR - 1)}…`;
  const kisaFiil = fiil.length > 12 ? fiil.slice(0, 12) : fiil;
  return nesne === '' ? kisaFiil : `${kisaFiil} ${nesne}`;
}
