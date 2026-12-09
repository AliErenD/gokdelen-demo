import type { ServerResponse } from 'node:http';
import type { Gorev } from '../tipler.ts';

export type SseOlayi =
  | { tur: 'gorev'; gorev: Gorev }
  | { tur: 'arac'; gorevId: string; ad: string; ozet: string }
  | { tur: 'metin'; gorevId: string; parca: string }
  | { tur: 'kota'; durum: string; sifirlanma: number | null; duraklamaBitis: number | null };

const KEEP_ALIVE_MS = 25000;
// Okumayan bir istemcinin tamponu sınırsız büyümesin.
const TAMPON_SINIRI = 1024 * 1024;

const istemciler = new Set<ServerResponse>();

// Canlı akış yalnız yayındır, hiçbir şey saklanmaz. Kalıcı kayıt veritabanındadır.
export function yayinla(olay: SseOlayi): void {
  if (istemciler.size === 0) return;
  const veri = `data: ${JSON.stringify(olay)}\n\n`;
  for (const res of istemciler) {
    if (res.writableLength > TAMPON_SINIRI) {
      res.destroy();
      continue;
    }
    try {
      res.write(veri);
    } catch {
      istemciler.delete(res);
    }
  }
}

// Bağlantıyı akışa çevirir. Kapanınca kendini listeden çıkarır.
export function istemciEkle(res: ServerResponse): void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });
  res.socket?.setNoDelay(true);
  res.write(': bagli\n\n');
  istemciler.add(res);
  const zamanlayici = setInterval(() => {
    try {
      res.write(': canli\n\n');
    } catch {
      // kapanış olayı temizler
    }
  }, KEEP_ALIVE_MS);
  zamanlayici.unref();
  res.on('close', () => {
    clearInterval(zamanlayici);
    istemciler.delete(res);
  });
}

export function istemciSayisi(): number {
  return istemciler.size;
}
