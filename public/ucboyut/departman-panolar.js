// Gerçekçi ofis duvar panoları, cam yazı tahtaları, çerçeveli tablolar ve
// mat kurumsal bilgi ekranları (neon/oyun görünümü olmadan mimari estetik).

function dokuYap(THREE, tuval) {
  const t = new THREE.CanvasTexture(tuval);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function camTahtaZemin(ctx, w, h, zemin, cerceveRenk) {
  ctx.fillStyle = zemin;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = cerceveRenk;
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, w - 8, h - 8);
}

// Çekirdek duvarlarına asılan sade, gerçekçi departman ve ekip panoları.
export function departmanPanoDokusu(THREE, katTema, katAd, ekipAd) {
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 256;
  const ctx = c.getContext('2d');

  if (katTema === 'gelistirme') {
    camTahtaZemin(ctx, 768, 256, '#f4f6f8', '#3c4552');
    ctx.fillStyle = '#1f2937';
    ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${katAd} · ${ekipAd}`, 32, 48);
    ctx.fillStyle = '#64748b';
    ctx.font = '600 14px Consolas, monospace';
    ctx.fillText('MİMARİ ŞEMA & SPRINT AKIŞI', 32, 74);
    const kutular = [['Planlama', '#e2e8f0'], ['Geliştirme', '#dbeafe'], ['Test / QA', '#fef3c7'], ['Canlı', '#dcfce7']];
    kutular.forEach(([ad, renk], i) => {
      const x = 32 + i * 178;
      ctx.fillStyle = renk;
      ctx.fillRect(x, 100, 160, 118);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, 100, 160, 118);
      ctx.fillStyle = '#1e293b';
      ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(ad, x + 12, 126);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x + 12, 144, 124, 12);
      ctx.fillRect(x + 12, 166, 98, 12);
      ctx.fillRect(x + 12, 188, 112, 12);
    });
  } else if (katTema === 'tasarim') {
    camTahtaZemin(ctx, 768, 256, '#f6f3ee', '#7a6f64');
    ctx.fillStyle = '#292524';
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText(`${katAd} · ${ekipAd}`, 36, 52);
    // Minimalist galeri renk kartelası ve tipografi örneği.
    const palet = ['#2c3539', '#7f675b', '#b89f8d', '#d8cfc4', '#5c6e68', '#8a5a55'];
    palet.forEach((renk, i) => {
      const x = 36 + i * 116;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, 86, 102, 132);
      ctx.strokeStyle = '#d6d3d1';
      ctx.lineWidth = 1;
      ctx.strokeRect(x, 86, 102, 132);
      ctx.fillStyle = renk;
      ctx.fillRect(x + 8, 94, 86, 86);
      ctx.fillStyle = '#44403c';
      ctx.font = '600 12px Consolas, monospace';
      ctx.fillText(renk.toUpperCase(), x + 12, 202);
    });
  } else if (katTema === 'pazarlama') {
    camTahtaZemin(ctx, 768, 256, '#f7f5f2', '#524747');
    ctx.fillStyle = '#2b2223';
    ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${katAd} · ${ekipAd}`, 34, 48);
    // Sade sunum grafiği ve dönüşüm hunisi.
    const barlar = [[82, '#8b4c4e'], [104, '#a6635a'], [128, '#c08261'], [152, '#5c7c66']];
    barlar.forEach(([h, r], i) => {
      ctx.fillStyle = r;
      ctx.fillRect(46 + i * 74, 224 - h, 46, h);
    });
    ctx.fillStyle = '#44403c';
    ctx.font = '600 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('KAMPANYA PERFORMANS ÖZETİ', 380, 96);
    ctx.fillStyle = '#57534e';
    ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Organik Trafik · Dönüşüm · A/B Testleri', 380, 128);
    ctx.fillStyle = '#e7e5e4';
    ctx.fillRect(380, 152, 340, 56);
    ctx.fillStyle = '#292524';
    ctx.font = '600 15px Consolas, monospace';
    ctx.fillText('SEO: AKTİF   CRO: +18.4%   HEDEF: Q4', 396, 186);
  } else if (katTema === 'sosyal') {
    camTahtaZemin(ctx, 768, 256, '#262d38', '#465063');
    ctx.fillStyle = '#f1f5f9';
    ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${katAd} · ${ekipAd}`, 34, 50);
    ctx.fillStyle = '#b91c1c';
    ctx.fillRect(610, 26, 120, 32);
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 15px Consolas, monospace';
    ctx.fillText('YAYIN HAZIR', 622, 47);
    const kartlar = ['VİDEO', 'METİN', 'SOSYAL', 'BÜLTEN'];
    kartlar.forEach((ad, i) => {
      const x = 34 + i * 176;
      ctx.fillStyle = '#333c4a';
      ctx.fillRect(x, 90, 160, 126);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '700 15px "Segoe UI", system-ui, sans-serif';
      ctx.fillText(ad, x + 14, 120);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(x + 14, 140, 128, 10);
      ctx.fillRect(x + 14, 162, 98, 10);
      ctx.fillRect(x + 14, 184, 114, 10);
    });
  } else if (katTema === 'finans') {
    camTahtaZemin(ctx, 768, 256, '#1c2420', '#5a6359');
    ctx.fillStyle = '#e8ece9';
    ctx.font = '700 25px Georgia, serif';
    ctx.fillText(`${katAd} · ${ekipAd}`, 34, 48);
    // Kurumsal finansal özet ekranı.
    ctx.strokeStyle = '#68a37f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(42, 198); ctx.lineTo(130, 178); ctx.lineTo(210, 186); ctx.lineTo(295, 142); ctx.lineTo(390, 116);
    ctx.stroke();
    const kpi = [['DCF DEĞERİ', '+18.4%'], ['EBITDA', '32.6%'], ['NAKİT AKIŞI', 'DENGELİ']];
    kpi.forEach(([b, d], i) => {
      const y = 78 + i * 52;
      ctx.fillStyle = '#25302b';
      ctx.fillRect(435, y, 295, 42);
      ctx.fillStyle = '#9ca8a1';
      ctx.font = '600 13px Consolas, monospace';
      ctx.fillText(b, 452, y + 26);
      ctx.fillStyle = '#d4b46a';
      ctx.font = '700 16px Consolas, monospace';
      ctx.fillText(d, 595, y + 26);
    });
  } else if (katTema === 'operasyon') {
    camTahtaZemin(ctx, 768, 256, '#f2f3ef', '#4b5248');
    ctx.fillStyle = '#222821';
    ctx.font = '700 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${katAd} · ${ekipAd}`, 34, 48);
    const adim = ['1. PLAN', '2. SOP', '3. KONTROL', '4. CANLIYA ALMA'];
    adim.forEach((a, i) => {
      const x = 34 + i * 176;
      ctx.fillStyle = i === 3 ? '#dce8d5' : '#e4e6e0';
      ctx.fillRect(x, 94, 162, 118);
      ctx.strokeStyle = '#6b7467';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, 94, 162, 118);
      ctx.fillStyle = '#1f291e';
      ctx.font = '700 14px Consolas, monospace';
      ctx.fillText(a, x + 12, 124);
      ctx.fillStyle = '#53624d';
      ctx.fillRect(x + 12, 146, 134, 10);
      ctx.fillRect(x + 12, 168, 104, 10);
    });
  } else if (katTema === 'hukuk') {
    camTahtaZemin(ctx, 768, 256, '#2b201b', '#8d734b');
    ctx.fillStyle = '#efe8dc';
    ctx.font = '700 28px Georgia, serif';
    ctx.fillText(`${katAd} · ${ekipAd}`, 40, 62);
    ctx.fillStyle = '#bfa270';
    ctx.fillRect(40, 82, 688, 2);
    ctx.fillStyle = '#d6cab8';
    ctx.font = '500 18px Georgia, serif';
    ctx.fillText('Sözleşme İnceleme · NDA · Risk Analizi · Uyumluluk', 40, 130);
    ctx.fillStyle = '#9c8c78';
    ctx.font = '500 15px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Kayıt ve Arşiv Bürosu · Salt Okunur İnceleme', 40, 174);
  } else if (katTema === 'arastirma') {
    camTahtaZemin(ctx, 768, 256, '#f4f6f5', '#2f6f6e');
    ctx.fillStyle = '#163838';
    ctx.font = '700 26px Georgia, serif';
    ctx.fillText(`${katAd} · ${ekipAd}`, 36, 52);
    ctx.fillStyle = '#2f6f6e';
    ctx.fillRect(36, 68, 696, 2);
    const adimlar = ['LİTERATÜR', 'YÖNTEM', 'BULGULAR', 'HAKEM'];
    adimlar.forEach((a, i) => {
      const x = 36 + i * 176;
      ctx.fillStyle = '#e6efef';
      ctx.fillRect(x, 94, 160, 118);
      ctx.strokeStyle = '#6c9898';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, 94, 160, 118);
      ctx.fillStyle = '#183f3f';
      ctx.font = '700 14px Consolas, monospace';
      ctx.fillText(a, x + 14, 124);
      ctx.fillStyle = '#5c7c7c';
      ctx.fillRect(x + 14, 146, 130, 10);
      ctx.fillRect(x + 14, 168, 104, 10);
    });
  } else {
    camTahtaZemin(ctx, 768, 256, '#f4f2ed', '#59616e');
    ctx.fillStyle = '#1e242c';
    ctx.font = '700 28px "Segoe UI", system-ui, sans-serif';
    ctx.fillText(`${katAd} · ${ekipAd}`, 36, 128);
  }
  return dokuYap(THREE, c);
}

// Gerçekçi tablo ve çerçeveli duvar baskıları (Tasarım, Hukuk, Mühendislik vb.).
export function cerceveTabloDokusu(THREE, stil) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 320;
  const ctx = c.getContext('2d');
  if (stil === 'sanat') {
    ctx.fillStyle = '#f2ede4';
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = '#c49a76';
    ctx.beginPath(); ctx.arc(170, 160, 88, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3b4a54';
    ctx.fillRect(230, 68, 165, 184);
    ctx.fillStyle = '#dfd8cc';
    ctx.beginPath(); ctx.arc(312, 160, 44, 0, Math.PI * 2); ctx.fill();
  } else if (stil === 'mantar') {
    ctx.fillStyle = '#b48a5f';
    ctx.fillRect(0, 0, 512, 320);
    const notlar = [[44, 42, '#f8f6f0'], [184, 52, '#f4ebd0'], [334, 38, '#eef2f5'], [82, 172, '#f5efe6'], [246, 168, '#f0f4ee']];
    for (const [x, y, r] of notlar) {
      ctx.fillStyle = r;
      ctx.fillRect(x, y, 114, 96);
      ctx.fillStyle = '#9b3b3b';
      ctx.beginPath(); ctx.arc(x + 57, y + 10, 5, 0, Math.PI * 2); ctx.fill();
    }
  } else {
    ctx.fillStyle = '#f5f6f8';
    ctx.fillRect(0, 0, 512, 320);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    for (let y = 32; y < 320; y += 32) {
      ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(492, y); ctx.stroke();
    }
    ctx.fillStyle = '#334155';
    ctx.font = '600 18px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('EKİP PLANLAMA TAHTASI', 28, 44);
  }
  return dokuYap(THREE, c);
}
