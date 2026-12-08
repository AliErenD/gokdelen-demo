import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { networkInterfaces } from 'node:os';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Server as NetServer, createServer } from 'node:net';
import type { AddressInfo } from 'node:net';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla } from '../src/yollar.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import type { Rota } from '../src/sunucu/http.ts';

type Cevap = { kod: number; govde: string; basliklar: Record<string, string | string[] | undefined> };

function istek(
  port: number,
  yontem: string,
  yol: string,
  basliklar: Record<string, string>,
  govde?: string,
): Promise<Cevap> {
  return new Promise((coz, red) => {
    const r = request({ host: '127.0.0.1', port, method: yontem, path: yol, headers: basliklar }, (res) => {
      const parcalar: Buffer[] = [];
      res.on('data', (p: Buffer) => parcalar.push(p));
      res.on('end', () => coz({ kod: res.statusCode ?? 0, govde: Buffer.concat(parcalar).toString('utf8'), basliklar: res.headers }));
    });
    r.on('error', red);
    if (govde !== undefined) r.write(govde);
    r.end();
  });
}

const ev = geciciEv();
const anahtar = anahtarUret();
const publicKlasoru = join(ev.kok, 'public-deneme');
const varliklarKlasoru = join(ev.kok, 'varliklar-deneme');
let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;
let beklenenOrigin = '';

const rotalar: Rota[] = [
  {
    yontem: 'POST',
    desen: /^\/api\/deneme$/,
    isle: async (ctx) => {
      const govde = await ctx.govde();
      ctx.json(200, { tamam: true, govde });
    },
  },
  {
    yontem: 'GET',
    desen: /^\/api\/selam$/,
    isle: async (ctx) => ctx.json(200, { selam: 'merhaba' }),
  },
];

before(async () => {
  klasorleriHazirla();
  mkdirSync(publicKlasoru, { recursive: true });
  mkdirSync(varliklarKlasoru, { recursive: true });
  writeFileSync(join(publicKlasoru, 'index.html'), '<!doctype html><title>deneme</title>');
  writeFileSync(join(varliklarKlasoru, 'ornek.glb'), 'glTF');
  writeFileSync(join(ev.kok, 'gizli.txt'), 'gizli');
  sunucu = await sunucuKur({ rotalar, anahtar, publicKlasoru, varliklarKlasoru, baslangicPort: 0 });
  port = sunucu.port;
  beklenenOrigin = `http://127.0.0.1:${port}`;
});

after(async () => {
  await sunucu.kapat();
  ev.temizle();
});

const json = { 'Content-Type': 'application/json' };

test('anahtarsız istek 401', async () => {
  const c = await istek(port, 'POST', '/api/deneme', { ...json, Origin: beklenenOrigin }, '{}');
  assert.equal(c.kod, 401);
});

test('yanlış anahtar 401', async () => {
  const c = await istek(port, 'POST', '/api/deneme', { ...json, Origin: beklenenOrigin, 'X-Gokdelen-Anahtar': 'yanlis' }, '{}');
  assert.equal(c.kod, 401);
});

test('aynı uzunlukta yanlış anahtar 401', async () => {
  const yanlis = anahtarUret();
  const c = await istek(port, 'POST', '/api/deneme', { ...json, Origin: beklenenOrigin, 'X-Gokdelen-Anahtar': yanlis }, '{}');
  assert.equal(c.kod, 401);
});

test('doğru anahtar, Origin http://evil.example ise 403', async () => {
  const c = await istek(port, 'POST', '/api/deneme', { ...json, Origin: 'http://evil.example', 'X-Gokdelen-Anahtar': anahtar }, '{}');
  assert.equal(c.kod, 403);
});

test('Origin yalnız başı tutuyorsa (startsWith tuzağı) 403', async () => {
  const c = await istek(port, 'POST', '/api/deneme', { ...json, Origin: `${beklenenOrigin}.evil.example`, 'X-Gokdelen-Anahtar': anahtar }, '{}');
  assert.equal(c.kod, 403);
});

test('doğru anahtar, Origin yok ise 403', async () => {
  const c = await istek(port, 'POST', '/api/deneme', { ...json, 'X-Gokdelen-Anahtar': anahtar }, '{}');
  assert.equal(c.kod, 403);
});

test('doğru anahtar ve Origin, Content-Type text/plain ise 403', async () => {
  const c = await istek(port, 'POST', '/api/deneme', { 'Content-Type': 'text/plain', Origin: beklenenOrigin, 'X-Gokdelen-Anahtar': anahtar }, '{}');
  assert.equal(c.kod, 403);
});

test('doğru anahtar, Origin ve JSON ise 200', async () => {
  const c = await istek(port, 'POST', '/api/deneme', { ...json, Origin: beklenenOrigin, 'X-Gokdelen-Anahtar': anahtar }, '{"a":1}');
  assert.equal(c.kod, 200);
  assert.deepEqual(JSON.parse(c.govde), { tamam: true, govde: { a: 1 } });
});

test('Content-Type charset eki taşısa da JSON sayılır', async () => {
  const h = { 'Content-Type': 'application/json; charset=utf-8', Origin: beklenenOrigin, 'X-Gokdelen-Anahtar': anahtar };
  const c = await istek(port, 'POST', '/api/deneme', h, '{}');
  assert.equal(c.kod, 200);
});

test('GET /api anahtarla 200, anahtarsız 401, sorgu parametresiyle anahtar 200', async () => {
  assert.equal((await istek(port, 'GET', '/api/selam', {})).kod, 401);
  assert.equal((await istek(port, 'GET', '/api/selam', { 'X-Gokdelen-Anahtar': anahtar })).kod, 200);
  assert.equal((await istek(port, 'GET', `/api/selam?anahtar=${anahtar}`, {})).kod, 200);
});

test('sorgu parametresi POST için anahtar yerine geçmez', async () => {
  const c = await istek(port, 'POST', `/api/deneme?anahtar=${anahtar}`, { ...json, Origin: beklenenOrigin }, '{}');
  assert.equal(c.kod, 401);
});

test('olmayan API rotası anahtarla 404, anahtarsız 401', async () => {
  assert.equal((await istek(port, 'GET', '/api/yok', { 'X-Gokdelen-Anahtar': anahtar })).kod, 404);
  assert.equal((await istek(port, 'GET', '/api/yok', {})).kod, 401);
});

test('GET / anahtarsız 200 döner', async () => {
  const c = await istek(port, 'GET', '/', {});
  assert.equal(c.kod, 200);
  assert.match(c.govde, /deneme/);
  assert.match(String(c.basliklar['content-security-policy']), /default-src 'self'/);
  assert.equal(c.basliklar['permissions-policy'], 'camera=(), microphone=(), geolocation=()');
});

test('public dışına çıkan yol servis edilmez', async () => {
  for (const yol of ['/../gizli.txt', '/..%2Fgizli.txt', '/%2e%2e/gizli.txt', '/..\\gizli.txt', '/%5c..%5cgizli.txt']) {
    const c = await istek(port, 'GET', yol, {});
    assert.notEqual(c.kod, 200, yol);
    assert.doesNotMatch(c.govde, /^gizli$/, yol);
  }
});

test('varliklar klasörü .glb MIME türüyle servis edilir, dışarı çıkan yol reddedilir', async () => {
  const ok = await istek(port, 'GET', '/varliklar/ornek.glb', {});
  assert.equal(ok.kod, 200);
  assert.equal(ok.basliklar['content-type'], 'model/gltf-binary');
  assert.match(String(ok.basliklar['cache-control']), /max-age=/);
  for (const yol of ['/varliklar/../gizli.txt', '/varliklar/%2e%2e/gizli.txt', '/varliklar/..\\gizli.txt']) {
    const c = await istek(port, 'GET', yol, {});
    assert.notEqual(c.kod, 200, yol);
    assert.doesNotMatch(c.govde, /^gizli$/, yol);
  }
});

test('beklenmeyen Host başlığı 403 alır (DNS rebinding)', async () => {
  const c = await istek(port, 'GET', '/', { Host: 'evil.example' });
  assert.equal(c.kod, 403);
});

test('sunucu 127.0.0.1 dışındaki adreste dinlemez', async () => {
  const adres = sunucu.server.address() as AddressInfo;
  assert.equal(adres.address, '127.0.0.1');
  // Bu makinenin dış IPv4 adresi varsa oradan bağlanmak reddedilmeli.
  const dis = Object.values(networkInterfaces())
    .flat()
    .find((a) => a !== undefined && a.family === 'IPv4' && !a.internal);
  if (dis === undefined) return;
  await assert.rejects(
    new Promise((coz, red) => {
      const r = request({ host: dis.address, port, path: '/', timeout: 1000 }, coz);
      r.on('error', red);
      r.on('timeout', () => r.destroy(new Error('zaman aşımı')));
      r.end();
    }),
  );
});

test('geçersiz JSON gövdesi 400 ve {hata} döner, yığın izi dönmez', async () => {
  const h = { ...json, Origin: beklenenOrigin, 'X-Gokdelen-Anahtar': anahtar };
  const c = await istek(port, 'POST', '/api/deneme', h, '{bozuk json');
  assert.equal(c.kod, 400);
  const veri = JSON.parse(c.govde);
  assert.deepEqual(Object.keys(veri), ['hata']);
  assert.equal(typeof veri.hata, 'string');
  assert.doesNotMatch(c.govde, /\bat\s.+\(|node:|\.ts:\d+|bozuk json/);
});

test('port izin hatası (EACCES) verirse sunucu sonraki portu dener', async () => {
  // Boş bir port bulunur, ondan bir önceki port Windows'un ayırdığı aralıktaymış gibi EACCES verir.
  const bos = createServer();
  await new Promise<void>((coz) => bos.listen(0, '127.0.0.1', () => coz()));
  const serbest = (bos.address() as AddressInfo).port;
  await new Promise<void>((coz) => bos.close(() => coz()));
  const yasakli = serbest - 1;
  const asil = NetServer.prototype.listen;
  NetServer.prototype.listen = function (this: NetServer, ...args: unknown[]) {
    if (args[0] === yasakli) {
      process.nextTick(() => this.emit('error', Object.assign(new Error('izin yok'), { code: 'EACCES' })));
      return this;
    }
    return (asil as (...a: unknown[]) => NetServer).apply(this, args);
  } as typeof asil;
  let s: Awaited<ReturnType<typeof sunucuKur>> | undefined;
  try {
    s = await sunucuKur({ rotalar, anahtar, publicKlasoru, baslangicPort: yasakli });
  } finally {
    NetServer.prototype.listen = asil;
  }
  assert.equal(s.port, serbest);
  await s.kapat();
});
