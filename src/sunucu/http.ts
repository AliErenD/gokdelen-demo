import { appendFileSync, mkdirSync } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, extname, resolve, sep } from 'node:path';
import { yol } from '../yollar.ts';
import { DogrulamaHatasi } from './dogrula.ts';
import { istekKontrol } from './guvenlik.ts';

export interface IstekBaglami {
  req: IncomingMessage;
  res: ServerResponse;
  eslesme: RegExpExecArray;
  url: URL;
  govde: () => Promise<unknown>;
  json: (kod: number, veri: unknown) => void;
}

export type Rota = {
  yontem: 'GET' | 'POST' | 'PUT' | 'DELETE';
  desen: RegExp;
  isle: (ctx: IstekBaglami) => Promise<void>;
};

export interface SunucuSecenek {
  rotalar: Rota[];
  anahtar: string;
  publicKlasoru: string;
  // Verilirse /varliklar/* yolları buradan salt okur servis edilir (3D modeller ve yerel kütüphaneler).
  varliklarKlasoru?: string;
  // Verilmezse 4630. 0 verilirse işletim sistemi boş bir port seçer (testler için).
  baslangicPort?: number;
}

export interface SunucuSonuc {
  port: number;
  server: Server;
  kapat(): Promise<void>;
}

const VARSAYILAN_PORT = 4630;
const PORT_DENEME_SAYISI = 50;
const GOVDE_SINIRI = 1024 * 1024;

const TURLER: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.bin': 'application/octet-stream',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
};

// Ayrıntı yalnız sunucu loguna gider. Gövde, anahtar, adres ve sorgu parametresi yazılmaz.
export function sunucuLogu(olay: string, ayrinti?: string): void {
  try {
    const dosya = yol('log', 'sunucu.log');
    mkdirSync(dirname(dosya), { recursive: true });
    const satir = `${new Date().toISOString()} ${olay}${ayrinti === undefined ? '' : ' ' + ayrinti}\n`;
    appendFileSync(dosya, satir, 'utf8');
  } catch {
    // Log yazılamıyorsa istek yine de cevaplanır.
  }
}

function jsonYaz(res: ServerResponse, kod: number, veri: unknown): void {
  if (res.headersSent) return;
  const metin = JSON.stringify(veri);
  res.writeHead(kod, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(metin),
  });
  res.end(metin);
}

function hataYaz(res: ServerResponse, kod: number, mesaj: string): void {
  jsonYaz(res, kod, { hata: mesaj });
}

function govdeOku(req: IncomingMessage): Promise<unknown> {
  return new Promise((coz, red) => {
    const parcalar: Buffer[] = [];
    let toplam = 0;
    req.on('data', (p: Buffer) => {
      toplam += p.length;
      if (toplam > GOVDE_SINIRI) {
        red(new DogrulamaHatasi('İstek gövdesi çok büyük.', 413));
        req.destroy();
        return;
      }
      parcalar.push(p);
    });
    req.on('error', () => red(new DogrulamaHatasi('İstek okunamadı.')));
    req.on('end', () => {
      try {
        coz(JSON.parse(Buffer.concat(parcalar).toString('utf8')));
      } catch {
        // JSON.parse hatası gövdeden parça taşır, bu yüzden mesajı hiçbir yere yazmıyoruz.
        red(new DogrulamaHatasi('İstek gövdesi geçerli JSON değil.'));
      }
    });
  });
}

async function dosyaServis(
  res: ServerResponse,
  kokKlasor: string,
  yolAdi: string,
  onbellek?: string,
): Promise<void> {
  let cozulmus: string;
  try {
    cozulmus = decodeURIComponent(yolAdi);
  } catch {
    hataYaz(res, 400, 'Adres geçersiz.');
    return;
  }
  if (cozulmus === '/') cozulmus = '/index.html';
  // ':' NTFS akış adlarını (dosya::$DATA) engeller, '\0' ve '\\' yol hilelerini.
  if (cozulmus.includes('\0') || cozulmus.includes('\\') || cozulmus.includes(':')) {
    hataYaz(res, 404, 'Sayfa bulunamadı.');
    return;
  }
  const kok = resolve(kokKlasor);
  const hedef = resolve(kok, '.' + cozulmus);
  if (!hedef.startsWith(kok + sep)) {
    hataYaz(res, 404, 'Sayfa bulunamadı.');
    return;
  }
  const tur = TURLER[extname(hedef).toLowerCase()];
  try {
    const bilgi = await stat(hedef);
    if (!bilgi.isFile() || tur === undefined) throw new Error('dosya değil');
    const icerik = await readFile(hedef);
    const basliklar: Record<string, string | number> = { 'Content-Type': tur, 'Content-Length': icerik.length };
    if (onbellek !== undefined) basliklar['Cache-Control'] = onbellek;
    res.writeHead(200, basliklar);
    res.end(icerik);
  } catch {
    hataYaz(res, 404, 'Sayfa bulunamadı.');
  }
}

function dinle(server: Server, port: number): Promise<void> {
  return new Promise((coz, red) => {
    const hata = (e: Error) => red(e);
    server.once('error', hata);
    server.listen(port, '127.0.0.1', () => {
      server.removeListener('error', hata);
      coz();
    });
  });
}

export async function sunucuKur(secenek: SunucuSecenek): Promise<SunucuSonuc> {
  const { rotalar, anahtar, publicKlasoru, varliklarKlasoru } = secenek;
  let port = 0;

  const isleyici = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    // img-src blob: yerel GLB modellerinin gömülü dokularını çözmek için gerekir.
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' data: blob:; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
    );

    // DNS rebinding: tarayıcı kötü bir alan adını 127.0.0.1'e çevirse bile Host uymaz.
    const host = req.headers.host;
    if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) {
      hataYaz(res, 403, 'Bu adresle erişim kabul edilmiyor.');
      return;
    }

    let url: URL;
    try {
      url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
    } catch {
      hataYaz(res, 400, 'Adres geçersiz.');
      return;
    }

    const yontem = req.method ?? 'GET';
    if (yontem !== 'GET' && yontem !== 'POST' && yontem !== 'PUT' && yontem !== 'DELETE') {
      hataYaz(res, 405, 'Bu istek yöntemi desteklenmiyor.');
      return;
    }

    const apiMi = url.pathname === '/api' || url.pathname.startsWith('/api/');
    if (!apiMi) {
      if (yontem !== 'GET') {
        hataYaz(res, 405, 'Bu istek yöntemi desteklenmiyor.');
        return;
      }
      if (varliklarKlasoru !== undefined && url.pathname.startsWith('/varliklar/')) {
        await dosyaServis(res, varliklarKlasoru, url.pathname.slice('/varliklar'.length), 'public, max-age=86400');
        return;
      }
      await dosyaServis(res, publicKlasoru, url.pathname);
      return;
    }

    // /api/* her zaman anahtar, Origin ve Content-Type kontrolünden geçer.
    const sonuc = istekKontrol(req, anahtar, port);
    if (sonuc === 401) return hataYaz(res, 401, 'Oturum anahtarı eksik ya da yanlış.');
    if (sonuc === 403) return hataYaz(res, 403, 'İstek kaynağı ya da türü kabul edilmiyor.');

    for (const rota of rotalar) {
      if (rota.yontem !== yontem) continue;
      const eslesme = rota.desen.exec(url.pathname);
      if (eslesme === null) continue;
      await rota.isle({
        req,
        res,
        eslesme,
        url,
        govde: () => govdeOku(req),
        json: (kod, veri) => jsonYaz(res, kod, veri),
      });
      return;
    }
    hataYaz(res, 404, 'Bu adres bulunamadı.');
  };

  const server = createServer((req, res) => {
    isleyici(req, res).catch((e: unknown) => {
      if (e instanceof DogrulamaHatasi) {
        hataYaz(res, e.kod, e.message);
        return;
      }
      sunucuLogu('sunucu-hatasi', e instanceof Error ? e.name : 'bilinmeyen');
      hataYaz(res, 500, 'Sunucuda bir hata oluştu.');
    });
  });

  const ilk = secenek.baslangicPort ?? VARSAYILAN_PORT;
  const deneme = ilk === 0 ? 1 : PORT_DENEME_SAYISI;
  let dinlendi = false;
  for (let i = 0; i < deneme && !dinlendi; i++) {
    try {
      await dinle(server, ilk === 0 ? 0 : ilk + i);
      dinlendi = true;
    } catch (e) {
      // EACCES: port, Windows'un ayırdığı bir aralıkta (Hyper-V, WSL, Docker). Sonraki port denenir.
      const kod = e instanceof Error ? (e as NodeJS.ErrnoException).code : undefined;
      if (kod !== 'EADDRINUSE' && kod !== 'EACCES') throw e;
    }
  }
  if (!dinlendi) throw new Error('Boş port bulunamadı.');
  port = (server.address() as AddressInfo).port;

  return {
    port,
    server,
    kapat: () =>
      new Promise<void>((coz) => {
        server.close(() => coz());
        server.closeAllConnections();
      }),
  };
}
