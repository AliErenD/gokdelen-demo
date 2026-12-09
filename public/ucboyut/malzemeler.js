// Gerçekçi mimari PBR doku üreticisi: meşe parke, koyu ceviz, dokuma ofis halısı,
// brüt beton, traverten taş, akustik ahşap lambri. Dış şehir cepheleri cevre.js içinde.

import { pbrUygula } from './pbr-dokular.js';

function dokuOlustur(THREE, tuval, tekrarX = 1, tekrarY = 1) {
  const t = new THREE.CanvasTexture(tuval);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(tekrarX, tekrarY);
  t.anisotropy = 4;
  return t;
}

function ahsapDokuYap(THREE, baz, damar, derz, tekrarX, tekrarY) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baz;
  ctx.fillRect(0, 0, 512, 512);
  const tahtaYuk = 64;
  for (let s = 0; s < 8; s++) {
    const y = s * tahtaYuk;
    // Her tahtada hafif doğal ton farkı.
    ctx.fillStyle = s % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
    ctx.fillRect(0, y, 512, tahtaYuk);
    // İnce ahşap damar çizgileri.
    ctx.strokeStyle = damar;
    ctx.lineWidth = 1;
    for (let i = 0; i < 14; i++) {
      const yy = y + 4 + (i * 4.2);
      ctx.beginPath();
      ctx.moveTo(0, yy);
      ctx.bezierCurveTo(170, yy + ((s + i) % 3 - 1) * 2, 340, yy - ((s + i) % 2) * 2, 512, yy);
      ctx.stroke();
    }
    // Yatay ve şaşırtmalı dikey tahta birleşim derzi.
    ctx.fillStyle = derz;
    ctx.fillRect(0, y, 512, 2);
    const dikeyX = ((s * 187 + 90) % 440) + 32;
    ctx.fillRect(dikeyX, y, 2, tahtaYuk);
  }
  return dokuOlustur(THREE, c, tekrarX, tekrarY);
}

function haliDokuYap(THREE, baz, cizgi, nokta, tekrarX, tekrarY) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baz;
  ctx.fillRect(0, 0, 256, 256);
  // İnce ticari karo halı dokusu.
  ctx.fillStyle = nokta;
  for (let y = 0; y < 256; y += 4) {
    for (let x = (y % 8 === 0 ? 0 : 2); x < 256; x += 6) {
      ctx.fillRect(x, y, 2, 1);
    }
  }
  ctx.strokeStyle = cizgi;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(1, 1, 126, 126);
  ctx.strokeRect(129, 1, 126, 126);
  ctx.strokeRect(1, 129, 126, 126);
  ctx.strokeRect(129, 129, 126, 126);
  return dokuOlustur(THREE, c, tekrarX, tekrarY);
}

function tasBetonDokuYap(THREE, baz, leke, derz, tekrarX, tekrarY) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baz;
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 240; i++) {
    const x = (i * 73) % 512;
    const y = (i * 139) % 512;
    const w = 18 + (i % 40);
    const h = 10 + ((i * 7) % 24);
    ctx.fillStyle = i % 2 === 0 ? leke : 'rgba(255,255,255,0.025)';
    ctx.fillRect(x, y, w, h);
  }
  ctx.strokeStyle = derz;
  ctx.lineWidth = 2;
  for (let p = 0; p <= 512; p += 128) {
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(512, p); ctx.stroke();
  }
  return dokuOlustur(THREE, c, tekrarX, tekrarY);
}

function lambriDokuYap(THREE) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#25211e';
  ctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    ctx.fillStyle = x % 32 === 0 ? '#9c7852' : '#8f6c48';
    ctx.fillRect(x + 2, 0, 11, 256);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 2, 0, 2, 256);
  }
  return dokuOlustur(THREE, c, 3, 1);
}

// Tüm binanın paylaştığı gerçekçi mimari malzeme havuzu (düşük bellek, yüksek gerçekçilik).
export function mimariMalzemelerKur(THREE) {
  const dokular = {
    mese: ahsapDokuYap(THREE, '#9e7a54', 'rgba(65,42,22,0.16)', 'rgba(48,30,15,0.34)', 4, 2),
    ceviz: ahsapDokuYap(THREE, '#5c3c28', 'rgba(30,16,8,0.22)', 'rgba(20,10,5,0.45)', 4, 2),
    traverten: tasBetonDokuYap(THREE, '#cfc8bc', 'rgba(120,108,92,0.08)', 'rgba(95,86,74,0.22)', 4, 4),
    beton: tasBetonDokuYap(THREE, '#6b7078', 'rgba(20,24,28,0.07)', 'rgba(32,36,42,0.26)', 3, 2),
    karbonZemin: tasBetonDokuYap(THREE, '#2a2d30', 'rgba(0,0,0,0.12)', 'rgba(180,152,85,0.14)', 4, 2),
    haliKoyu: haliDokuYap(THREE, '#474d57', 'rgba(25,28,34,0.25)', 'rgba(255,255,255,0.035)', 5, 2),
    haliTas: haliDokuYap(THREE, '#7c766d', 'rgba(55,50,45,0.2)', 'rgba(255,255,255,0.04)', 5, 2),
    haliLacivert: haliDokuYap(THREE, '#3c495e', 'rgba(22,28,38,0.25)', 'rgba(255,255,255,0.035)', 5, 2),
    haliAda: haliDokuYap(THREE, '#48574f', 'rgba(24,32,28,0.25)', 'rgba(255,255,255,0.035)', 5, 2),
    haliBordo: haliDokuYap(THREE, '#5c4144', 'rgba(36,22,24,0.25)', 'rgba(255,255,255,0.035)', 5, 2),
    haliZeytin: haliDokuYap(THREE, '#4e5446', 'rgba(28,32,24,0.25)', 'rgba(255,255,255,0.035)', 5, 2),
    lambri: lambriDokuYap(THREE),
  };

  const malzemeler = {
    mese: new THREE.MeshStandardMaterial({ map: dokular.mese, roughness: 0.62, metalness: 0.04 }),
    ceviz: new THREE.MeshStandardMaterial({ map: dokular.ceviz, roughness: 0.52, metalness: 0.06 }),
    traverten: new THREE.MeshStandardMaterial({ map: dokular.traverten, roughness: 0.45, metalness: 0.05 }),
    beton: new THREE.MeshStandardMaterial({ map: dokular.beton, roughness: 0.82, metalness: 0.04 }),
    karbonZemin: new THREE.MeshStandardMaterial({ map: dokular.karbonZemin, roughness: 0.52, metalness: 0.18 }),
    haliKoyu: new THREE.MeshStandardMaterial({ map: dokular.haliKoyu, roughness: 0.94 }),
    haliTas: new THREE.MeshStandardMaterial({ map: dokular.haliTas, roughness: 0.94 }),
    haliLacivert: new THREE.MeshStandardMaterial({ map: dokular.haliLacivert, roughness: 0.94 }),
    haliAda: new THREE.MeshStandardMaterial({ map: dokular.haliAda, roughness: 0.94 }),
    haliBordo: new THREE.MeshStandardMaterial({ map: dokular.haliBordo, roughness: 0.94 }),
    haliZeytin: new THREE.MeshStandardMaterial({ map: dokular.haliZeytin, roughness: 0.94 }),
    lambri: new THREE.MeshStandardMaterial({ map: dokular.lambri, roughness: 0.68 }),
    sivaAcik: new THREE.MeshStandardMaterial({ color: '#dcd7ce', roughness: 0.88 }),
    sivaTas: new THREE.MeshStandardMaterial({ color: '#c8c3b8', roughness: 0.86 }),
    aluminyum: new THREE.MeshStandardMaterial({ color: '#373e47', metalness: 0.72, roughness: 0.34 }),
    spandrel: new THREE.MeshStandardMaterial({ color: '#3e4652', metalness: 0.45, roughness: 0.48 }),
    camDis: new THREE.MeshPhysicalMaterial({
      color: '#cfe2f5',
      metalness: 0.08,
      roughness: 0.05,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
      envMapIntensity: 1.15,
    }),
    camIc: new THREE.MeshPhysicalMaterial({
      color: '#dce8f5',
      metalness: 0.05,
      roughness: 0.06,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    }),
  };

  // Fotoğraf tabanlı PBR dokuları (yüklendiyse). Tekrar sayısı 9.75 m'lik oda zeminine göre.
  const pbrKopyalar = [];
  pbrUygula(malzemeler.mese, 'parke', 3, 3, pbrKopyalar, { renk: '#f2e6d8' });
  pbrUygula(malzemeler.ceviz, 'ceviz', 2, 2, pbrKopyalar, { renk: '#b08a6c' });
  pbrUygula(malzemeler.traverten, 'mermer', 3, 3, pbrKopyalar, { renk: '#f4efe6', normalGuc: 0.4 });
  pbrUygula(malzemeler.beton, 'beton', 3, 3, pbrKopyalar, { renk: '#b9b9b6' });
  pbrUygula(malzemeler.karbonZemin, 'beton', 3, 3, pbrKopyalar, { renk: '#5a5d61' });
  for (const ad of ['haliKoyu', 'haliTas', 'haliLacivert', 'haliAda', 'haliBordo', 'haliZeytin']) {
    pbrUygula(malzemeler[ad], 'hali', 4, 4, pbrKopyalar, { renkKoru: true, normalGuc: 0.55 });
  }
  for (const ad of ['sivaAcik', 'sivaTas', 'lambri']) {
    pbrUygula(malzemeler[ad], 'siva', 2, 1, pbrKopyalar, { renkKoru: true, normalGuc: 0.35 });
  }

  function temizle() {
    for (const d of Object.values(dokular)) d.dispose();
    for (const d of pbrKopyalar) d.dispose();
    for (const m of Object.values(malzemeler)) m.dispose();
  }

  return { malzemeler, temizle };
}
