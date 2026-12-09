// Görev bitince ya da hata verince robotun üstünde 6 saniye kalan 3D balon (rapor E5).
// Dış div'in transform'unu CSS2DRenderer her karede yazar; animasyon içteki span'dedir.

const SURE_MS = 6000;

export function baloncukSistemiKur(CSS2DObject) {
  const aktif = new Set();

  function kaldir(n) {
    if (!aktif.has(n)) return;
    aktif.delete(n);
    n.parent?.remove(n);
    n.element.remove();
  }

  // kok: robotun kök grubu. tur: 'bitti' | 'hata'.
  function goster(kok, metin, tur) {
    const dis = document.createElement('div');
    const ic = document.createElement('span');
    ic.className = `e-balon e-balon-${tur === 'hata' ? 'hata' : 'bitti'}`;
    ic.textContent = metin;
    dis.appendChild(ic);
    const n = new CSS2DObject(dis);
    n.position.set(0, 2.45, 0);
    kok.add(n);
    aktif.add(n);
    setTimeout(() => kaldir(n), SURE_MS);
  }

  function temizle() {
    for (const n of [...aktif]) kaldir(n);
  }

  return { goster, temizle };
}
