// Prosedürel CanvasTexture dokuları: bina tabelası, ekip duvar ve masa teması,
// kat panoları, lobi durum duvarı ve masa monitörü canlı akış ekranları.

export const EKIP = {
  karbon: '#202220',
  koyu: '#141514',
  altin: '#E8C061',
  koyuAltin: '#B39244',
  bordo: '#4A0D0D',
  beyaz: '#FFFFFF',
};

function dokuYap(THREE, tuval) {
  const t = new THREE.CanvasTexture(tuval);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function tabelaDokusu(THREE, metin, parlamaRenk) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.font = '700 144px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = parlamaRenk;
  ctx.shadowBlur = 28;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(metin, 512, 134);
  return dokuYap(THREE, c);
}

// Gerçek PointLight yerine masa ve lamba altlarında kullanılan yumuşak ışık havuzu.
export function parlamaDokusu(THREE, renk) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, renk);
  g.addColorStop(0.45, renk + '55');
  g.addColorStop(1, renk + '00');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return dokuYap(THREE, c);
}

// Paralel altın çizgili araç amblemi ve ekip logosu.
function ekipAmblemCiz(ctx, cx, cy, olcek) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(olcek, olcek);
  // Yatay hız çizgilerinden oluşan aerodinamik araç profili.
  const cizgiler = [
    [-68, -28, 18, -28],
    [-86, -21, 34, -21],
    [-108, -14, 62, -14],
    [-124, -7, 94, -7],
    [-132, 0, 122, 0],
    [-128, 7, 132, 7],
    [-116, 14, 126, 14],
  ];
  ctx.strokeStyle = EKIP.altin;
  ctx.lineWidth = 4.2;
  ctx.lineCap = 'round';
  for (const [x1, y1, x2, y2] of cizgiler) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }
  // Kanopi kavisi vurgusu.
  ctx.strokeStyle = '#fff1c2';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-90, -16);
  ctx.quadraticCurveTo(-26, -42, 42, -12);
  ctx.stroke();

  ctx.fillStyle = EKIP.beyaz;
  ctx.font = '800 54px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText('EKİP', 0, 22);

  ctx.fillStyle = EKIP.altin;
  ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('PROJECT TEAM', 0, 82);
  ctx.font = '600 15px Consolas, monospace';
  ctx.fillText('DEMO', 0, 105);
  ctx.restore();
}

export function ekipDuvarDokusu(THREE, ajanSayisi) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 384;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#181918';
  ctx.fillRect(0, 0, 1024, 384);
  // İnce fotovoltaik ızgara arka plan.
  ctx.strokeStyle = 'rgba(232,192,97,0.08)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 1024; x += 32) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 384); ctx.stroke();
  }
  for (let y = 0; y < 384; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke();
  }
  // Altın çerçeve ve üst şerit.
  ctx.strokeStyle = EKIP.altin;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 1004, 364);
  ctx.fillStyle = EKIP.altin;
  ctx.fillRect(10, 10, 1004, 10);

  ekipAmblemCiz(ctx, 215, 130, 1.05);

  // Dikey altın ayraç.
  ctx.fillStyle = EKIP.koyuAltin;
  ctx.fillRect(425, 48, 3, 288);

  // Sağ taraf: "BUILD TEST SHIP." ve ekip özeti.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '800 54px "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = EKIP.beyaz;
  ctx.fillText('BUILD', 462, 118);
  // Bordo kutu içinde altın vurgu.
  ctx.fillStyle = EKIP.bordo;
  ctx.fillRect(640, 82, 200, 70);
  ctx.fillStyle = EKIP.altin;
  ctx.fillText('TEST', 658, 118);
  ctx.fillStyle = EKIP.beyaz;
  ctx.fillText('AND SHIP.', 462, 192);

  // Alt bilgi rozeti: vardiya sayısı.
  ctx.fillStyle = '#2a2c2a';
  ctx.fillRect(462, 252, 505, 76);
  ctx.strokeStyle = EKIP.altin;
  ctx.lineWidth = 2;
  ctx.strokeRect(462, 252, 505, 76);
  ctx.fillStyle = EKIP.altin;
  ctx.font = '700 22px Consolas, monospace';
  ctx.fillText(`EKİP · VARDİYA PANOSU (${ajanSayisi} UZMAN)`, 484, 282);
  ctx.fillStyle = '#d4d6d2';
  ctx.font = '500 18px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Tüm proje ajanlarını seçmek için bu panoya tıkla', 484, 312);
  return dokuYap(THREE, c);
}

export function ekipMasaDokusu(THREE) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#232523';
  ctx.fillRect(0, 0, 512, 256);
  // Karbon fiber çapraz çizgi dokusu.
  ctx.strokeStyle = 'rgba(255,255,255,0.035)';
  ctx.lineWidth = 2;
  for (let i = -256; i < 768; i += 14) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 256, 256); ctx.stroke();
  }
  ctx.fillStyle = EKIP.altin;
  ctx.fillRect(0, 238, 512, 18);
  ctx.fillStyle = EKIP.bordo;
  ctx.fillRect(16, 238, 72, 18);
  ctx.fillStyle = EKIP.altin;
  ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('EKİP', 494, 224);
  return dokuYap(THREE, c);
}

export function gunesPaneliDokusu(THREE) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0d1930';
  ctx.fillRect(0, 0, 256, 512);
  ctx.strokeStyle = '#33538a';
  ctx.lineWidth = 2;
  for (let x = 0; x <= 256; x += 32) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
  }
  for (let y = 0; y <= 512; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
  }
  ctx.strokeStyle = EKIP.altin;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 248, 504);
  return dokuYap(THREE, c);
}

export function okulTahtaDokusu(THREE) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#1b3026';
  ctx.fillRect(0, 0, 768, 256);
  ctx.strokeStyle = '#8b6844';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 758, 246);
  ctx.fillStyle = '#e7efe6';
  ctx.font = '600 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('DERS · ÇALIŞMA TAHTASI', 34, 52);
  ctx.fillStyle = 'rgba(231,239,230,0.78)';
  ctx.font = '500 22px Consolas, monospace';
  ctx.fillText('V(t) = L · di/dt    |    A·x = b', 34, 112);
  ctx.fillText('H(s) = ωn² / (s² + 2ζωns + ωn²)', 34, 158);
  ctx.fillStyle = '#9fd8b5';
  ctx.font = '500 20px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('Ders Hocası · Soru Üretici · Ödev Kontrol', 34, 212);
  return dokuYap(THREE, c);
}

export function kariyerPanoDokusu(THREE) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#141d2e';
  ctx.fillRect(0, 0, 768, 256);
  ctx.strokeStyle = '#f0a030';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 752, 240);
  ctx.fillStyle = '#f8d08b';
  ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
  ctx.fillText('KARİYER · 6 UZMAN İNCELEME PANELİ', 34, 54);
  const etiketler = ['ATS', 'İK', 'İŞVEREN', 'AKADEMİ', 'CEO', 'REDAKTÖR'];
  const yuk = [110, 92, 122, 86, 102, 118];
  etiketler.forEach((ad, i) => {
    const x = 44 + i * 116;
    ctx.fillStyle = 'rgba(240,160,48,0.22)';
    ctx.fillRect(x, 86, 86, 118);
    ctx.fillStyle = i === 5 ? '#5aa9ff' : '#f0a030';
    ctx.fillRect(x, 204 - yuk[i], 86, yuk[i]);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ad, x + 43, 228);
  });
  return dokuYap(THREE, c);
}

export function lobiPanoOlustur(THREE) {
  const tuval = document.createElement('canvas');
  tuval.width = 512;
  tuval.height = 256;
  const doku = dokuYap(THREE, tuval);
  function guncelle(ozet, aktifSayi, sonlar) {
    const ctx = tuval.getContext('2d');
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#5a78b8';
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, 500, 244);
    ctx.fillStyle = '#9ec5ff';
    ctx.font = '700 22px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('GÖKDELEN · GÜNLÜK DURUM', 24, 38);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 20px Consolas, monospace';
    ctx.fillText(`Bugün: ${ozet.adet} görev   Aktif: ${aktifSayi}`, 24, 76);
    ctx.fillStyle = '#9aa8c7';
    ctx.font = '500 16px Consolas, monospace';
    const token = Number(ozet.token || 0).toLocaleString('tr-TR');
    ctx.fillText(`Toplam token: ${token}`, 24, 104);
    ctx.fillStyle = '#334166';
    ctx.fillRect(24, 120, 464, 2);
    ctx.font = '500 16px "Segoe UI", system-ui, sans-serif';
    const satirlar = sonlar.slice(0, 3);
    if (satirlar.length === 0) {
      ctx.fillStyle = '#7e8da8';
      ctx.fillText('Henüz tamamlanan görev yok.', 24, 156);
    } else {
      satirlar.forEach((s, i) => {
        ctx.fillStyle = s.durum === 'hata' ? '#ff7b72' : s.durum === 'calisiyor' ? '#3ddc84' : '#dbe6ff';
        const yazi = `${s.calisan}: ${s.baslik}`.slice(0, 46);
        ctx.fillText(yazi, 24, 154 + i * 32);
      });
    }
    doku.needsUpdate = true;
  }
  guncelle({ adet: 0, token: 0 }, 0, []);
  return { doku, guncelle };
}

// Çalışan monitörü: okunan dosya veya akan metin geldiğinde güncellenir.
export function monitorEkraniKur(THREE, ekipMi) {
  const tuval = document.createElement('canvas');
  tuval.width = 256;
  tuval.height = 128;
  const doku = dokuYap(THREE, tuval);
  let sonImza = '';

  function ciz(durum, aracSatiri, metinSonu) {
    const imza = `${durum}|${aracSatiri || ''}|${(metinSonu || '').slice(-40)}`;
    if (imza === sonImza) return;
    sonImza = imza;
    const ctx = tuval.getContext('2d');
    ctx.fillStyle = ekipMi ? '#151614' : '#0d1424';
    ctx.fillRect(0, 0, 256, 128);
    if (durum === 'calisiyor') {
      const araniyor = (aracSatiri || '').startsWith('Arıyor:');
      const vurgu = araniyor ? '#f5c542' : ekipMi ? EKIP.altin : '#5fd8ff';
      ctx.fillStyle = vurgu;
      ctx.fillRect(0, 0, 256, 22);
      ctx.fillStyle = '#09101c';
      ctx.font = '700 13px Consolas, monospace';
      ctx.fillText((aracSatiri || 'ÇALIŞIYOR').slice(0, 28), 8, 15);
      ctx.fillStyle = vurgu;
      const satirlar = (metinSonu || '').trim().split(/\r?\n/).slice(-4);
      if (satirlar.length > 0 && satirlar[0] !== '') {
        ctx.font = '500 12px Consolas, monospace';
        satirlar.forEach((s, i) => ctx.fillText(s.slice(0, 31), 8, 42 + i * 20));
      } else {
        for (let i = 0; i < 4; i++) {
          ctx.fillStyle = i % 2 === 0 ? vurgu + 'bb' : vurgu + '55';
          ctx.fillRect(10, 36 + i * 20, 140 + ((i * 37) % 90), 10);
        }
      }
    } else if (durum === 'bitti') {
      ctx.fillStyle = '#254a78';
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = '#d7ecff';
      ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('GÖREV TAMAM', 56, 68);
    } else if (durum === 'hata') {
      ctx.fillStyle = '#4a181c';
      ctx.fillRect(0, 0, 256, 128);
      ctx.fillStyle = '#ff9a9a';
      ctx.font = '700 18px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('HATA OLUŞTU', 58, 68);
    } else {
      ctx.strokeStyle = ekipMi ? 'rgba(232,192,97,0.35)' : 'rgba(120,160,230,0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(6, 6, 244, 116);
      ctx.fillStyle = ekipMi ? EKIP.altin : '#4d608a';
      ctx.font = '700 16px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ekipMi ? 'EKİP' : 'HAZIR', 128, 70);
      ctx.textAlign = 'left';
    }
    doku.needsUpdate = true;
  }

  ciz('bos', null, '');
  return { doku, ciz };
}
