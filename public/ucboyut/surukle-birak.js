// 3D masaya dosya sürükleyip bırakma (I-01):
// Hem Gökdelen dosya ağacından hem Windows Gezgini'nden sürüklenen dosyaları
// oda klasörü güvenlik sınırını bozmadan hedefteki çalışana bağlar.
import { adres, istek } from '../api.js';
import { bosalt, el } from '../yardimci.js';

export const DOSYA_SURUKLE_TUR = 'application/x-gokdelen-dosya';

export function surukleBirakKur(secenek) {
  const { THREE, kap, domElement, camera, binaAl, robotSistemiAl, eylem, ses } = secenek;
  const ray = new THREE.Raycaster();
  const fare = new THREE.Vector2();

  const bildirimBandi = el('div', { sinif: 'birak-bant', hidden: true });
  kap.append(bildirimBandi);

  // Çoklu dosya eşleşmesinde (aynı dosya adı iki alt klasördeyse) kısa seçim penceresi.
  const secimBaslik = el('h3', { metin: 'Hangi dosyayı eklemek istiyorsun?' });
  const secimListe = el('div', { sinif: 'devir-secenekler' });
  const secimKapat = el('button', { type: 'button', sinif: 'dugme kucuk', metin: 'Vazgeç' });
  const secimDiyalog = el('dialog', { sinif: 'form-diyalog' }, secimBaslik, secimListe, secimKapat);
  document.body.append(secimDiyalog);
  secimKapat.addEventListener('click', () => secimDiyalog.close());

  let vurguluRobot = null;
  let mesajZamanlayici = null;

  function bantGoster(metin, kalici = false) {
    clearTimeout(mesajZamanlayici);
    bildirimBandi.textContent = metin;
    bildirimBandi.hidden = false;
    if (!kalici) {
      mesajZamanlayici = setTimeout(() => { bildirimBandi.hidden = true; }, 3200);
    }
  }

  function vurguTemizle() {
    if (vurguluRobot) {
      vurguluRobot.halka.disMat.color.set('#7a8396');
      vurguluRobot = null;
    }
  }

  function robotBul(e) {
    const binaVeri = binaAl();
    const robotSistemi = robotSistemiAl();
    if (!binaVeri || !robotSistemi) return null;
    const r = domElement.getBoundingClientRect();
    fare.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(fare, camera);
    const vur = ray.intersectObjects(binaVeri.tiklanir, true)[0];
    if (!vur || vur.object.userData?.tip !== 'calisan') return null;
    const u = vur.object.userData;
    return robotSistemi.liste().find((rob) => rob.odaId === u.odaId && rob.ad === u.ad) || null;
  }

  async function dosyayiBagla(rob, dosya) {
    await eylem.odaVeCalisanSec(rob.katId, rob.odaId, rob.ad);
    eylem.kutuDosyaEkle(dosya);
    ses.kameraTik();
    bantGoster(`${rob.ad} masasına eklendi: ${dosya.ad}`);
    document.getElementById('kutu-metin')?.focus();
  }

  domElement.addEventListener('dragover', (e) => {
    const turler = e.dataTransfer?.types || [];
    if (!turler.includes(DOSYA_SURUKLE_TUR) && !turler.includes('Files')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    const rob = robotBul(e);
    if (rob !== vurguluRobot) {
      vurguTemizle();
      vurguluRobot = rob;
    }
    if (rob) {
      rob.halka.disMat.color.set('#3ddc84');
      bantGoster(`Bırak: ${rob.ad} masasına dosya ekle`, true);
    } else {
      bantGoster('Dosyayı bağlamak için bir çalışanın masasına bırak', true);
    }
  });

  domElement.addEventListener('dragleave', (e) => {
    if (e.relatedTarget && kap.contains(e.relatedTarget)) return;
    vurguTemizle();
    bildirimBandi.hidden = true;
  });

  domElement.addEventListener('drop', async (e) => {
    const icVeri = e.dataTransfer?.getData(DOSYA_SURUKLE_TUR) || '';
    const disDosya = e.dataTransfer?.files?.[0] || null;
    if (!icVeri && !disDosya) return;
    e.preventDefault();
    const rob = robotBul(e);
    vurguTemizle();
    if (!rob) {
      bantGoster('Dosyayı doğrudan bir çalışanın üstüne bırak.');
      return;
    }

    if (icVeri) {
      try {
        const bilgi = JSON.parse(icVeri);
        if (bilgi.odaId !== rob.odaId) {
          bantGoster(`Bu dosya "${rob.ad}" odasına ait değil.`);
          return;
        }
        await dosyayiBagla(rob, { ad: bilgi.ad, yol: bilgi.yol });
      } catch {
        bantGoster('Dosya bilgisi okunamadı.');
      }
      return;
    }

    // Windows Gezgini'nden sürüklenen dosya: yalnız adı ile odanın izinli klasörlerinde aranır.
    try {
      const sonuc = await istek('GET', adres('/api/dosyalar/ara', { odaId: rob.odaId, ad: disDosya.name }));
      const list = sonuc.eslesmeler || [];
      if (list.length === 0) {
        bantGoster(`"${disDosya.name}" bu odanın izinli klasörlerinde bulunamadı.`);
      } else if (list.length === 1) {
        await dosyayiBagla(rob, list[0]);
      } else {
        bosalt(secimListe);
        for (const oge of list) {
          secimListe.append(
            el('button', {
              type: 'button',
              sinif: 'dugme',
              metin: oge.yol,
              tikla: () => {
                secimDiyalog.close();
                dosyayiBagla(rob, oge);
              },
            }),
          );
        }
        secimDiyalog.showModal();
      }
    } catch (err) {
      bantGoster(err.message || 'Dosya aranamadı.');
    }
  });
}
