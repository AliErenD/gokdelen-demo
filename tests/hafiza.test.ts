import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla } from '../src/yollar.ts';
import { binaYaz } from '../src/bina/depo.ts';
import { anahtarUret } from '../src/sunucu/guvenlik.ts';
import { sunucuKur } from '../src/sunucu/http.ts';
import { hafizaRotalari, HAFIZA_SINIRI } from '../src/sunucu/rotalar/hafiza.ts';

function istek(port: number, yontem: string, yol: string, basliklar: Record<string, string>, govde?: string) {
  return new Promise<{ kod: number; veri: Record<string, unknown> }>((coz, red) => {
    const r = request({ host: '127.0.0.1', port, method: yontem, path: yol, headers: basliklar }, (res) => {
      const p: Buffer[] = [];
      res.on('data', (d: Buffer) => p.push(d));
      res.on('end', () => coz({ kod: res.statusCode ?? 0, veri: JSON.parse(Buffer.concat(p).toString('utf8')) as Record<string, unknown> }));
    });
    r.on('error', red);
    if (govde !== undefined) r.write(govde);
    r.end();
  });
}

const ev = geciciEv();
const anahtar = anahtarUret();
let sunucu: Awaited<ReturnType<typeof sunucuKur>>;
let port = 0;
let h: Record<string, string> = {};

before(async () => {
  klasorleriHazirla();
  const oda = join(ev.kok, 'oda');
  mkdirSync(oda, { recursive: true });
  binaYaz({
    surum: 1,
    katlar: [{ id: 'okul', ad: 'Okul', renk: '#4C7A57', odalar: [{ id: 'ders', ad: 'Ders', klasorler: [oda], calisanlar: ['a'] }] }],
    ayarlar: { esZamanliGorev: 2, gorevButcesiUsd: 1, zamanAsimiDakika: 15, varsayilanModel: 'sonnet' },
  });
  sunucu = await sunucuKur({ rotalar: hafizaRotalari, anahtar, publicKlasoru: ev.kok, baslangicPort: 0 });
  port = sunucu.port;
  h = { 'Content-Type': 'application/json', Origin: `http://127.0.0.1:${port}`, 'X-Gokdelen-Anahtar': anahtar };
});

after(async () => {
  await sunucu.kapat();
  ev.temizle();
});

test('kat hafızası yoksa boş döner, yazılınca aynen okunur', async () => {
  const bos = await istek(port, 'GET', '/api/katlar/okul/hafiza', { 'X-Gokdelen-Anahtar': anahtar });
  assert.equal(bos.kod, 200);
  assert.equal(bos.veri.metin, '');

  const yaz = await istek(port, 'PUT', '/api/katlar/okul/hafiza', h, JSON.stringify({ metin: 'MAT 104E vize Cuma.' }));
  assert.equal(yaz.kod, 200);
  assert.equal(yaz.veri.tamam, true);

  const oku = await istek(port, 'GET', '/api/katlar/okul/hafiza', { 'X-Gokdelen-Anahtar': anahtar });
  assert.equal(oku.kod, 200);
  assert.equal(oku.veri.metin, 'MAT 104E vize Cuma.');
});

test('bilinmeyen kat 404, geçersiz kimlik ve sınır aşımı 400 döner', async () => {
  assert.equal((await istek(port, 'GET', '/api/katlar/yok/hafiza', { 'X-Gokdelen-Anahtar': anahtar })).kod, 404);
  assert.equal((await istek(port, 'GET', '/api/katlar/..%2Fokul/hafiza', { 'X-Gokdelen-Anahtar': anahtar })).kod, 400);
  const uzun = await istek(port, 'PUT', '/api/katlar/okul/hafiza', h, JSON.stringify({ metin: 'a'.repeat(HAFIZA_SINIRI + 1) }));
  assert.equal(uzun.kod, 400);
});
