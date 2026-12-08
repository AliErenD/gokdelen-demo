import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';

export function anahtarUret(): string {
  return randomBytes(32).toString('hex');
}

function sabitSureliEsit(a: string, b: string): boolean {
  const x = Buffer.from(a, 'utf8');
  const y = Buffer.from(b, 'utf8');
  return x.length === y.length && timingSafeEqual(x, y);
}

function basliktanAl(req: IncomingMessage, ad: string): string | undefined {
  const d = req.headers[ad];
  return typeof d === 'string' ? d : undefined;
}

// 200: geçti, 401: anahtar yok ya da yanlış, 403: Origin ya da Content-Type yanlış.
export function istekKontrol(req: IncomingMessage, anahtar: string, port: number): 200 | 401 | 403 {
  const yontem = req.method ?? 'GET';
  let verilen = basliktanAl(req, 'x-gokdelen-anahtar');
  // EventSource başlık gönderemez, bu yüzden yalnız GET için sorgu parametresi kabul edilir.
  if (verilen === undefined && yontem === 'GET') {
    try {
      verilen = new URL(req.url ?? '/', 'http://127.0.0.1').searchParams.get('anahtar') ?? undefined;
    } catch {
      verilen = undefined;
    }
  }
  if (verilen === undefined || !sabitSureliEsit(verilen, anahtar)) return 401;

  if (yontem === 'POST' || yontem === 'PUT' || yontem === 'DELETE') {
    // Tam eşitlik: startsWith, "http://127.0.0.1:4630.evil.example" gibi adresleri geçirirdi.
    if (basliktanAl(req, 'origin') !== `http://127.0.0.1:${port}`) return 403;
    const tur = (basliktanAl(req, 'content-type') ?? '').split(';')[0]?.trim().toLowerCase();
    if (tur !== 'application/json') return 403;
  }
  return 200;
}
