import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DogrulamaHatasi, dizi, metin, secim } from '../src/sunucu/dogrula.ts';

test('metin: geçerli değeri döner, tür, boşluk ve uzunluk hatasında DogrulamaHatasi atar', () => {
  assert.equal(metin('merhaba', 'baslik', 10), 'merhaba');
  assert.throws(() => metin(5, 'baslik', 10), DogrulamaHatasi);
  assert.throws(() => metin('   ', 'baslik', 10), DogrulamaHatasi);
  assert.throws(() => metin('a'.repeat(11), 'baslik', 10), DogrulamaHatasi);
  assert.throws(() => metin('a\0b', 'baslik', 10), DogrulamaHatasi);
});

test('secim: yalnız izinli değeri kabul eder', () => {
  assert.equal(secim('bitti', 'durum', ['sirada', 'bitti'] as const), 'bitti');
  assert.throws(() => secim('x', 'durum', ['sirada', 'bitti'] as const), DogrulamaHatasi);
  assert.throws(() => secim(undefined, 'durum', ['sirada'] as const), DogrulamaHatasi);
});

test('dizi: tür, uzunluk ve öğe doğrulaması', () => {
  assert.deepEqual(dizi(['a', 'b'], 'liste', 3, (v, alan) => metin(v, alan, 5)), ['a', 'b']);
  assert.throws(() => dizi('a', 'liste', 3, (v, alan) => metin(v, alan, 5)), DogrulamaHatasi);
  assert.throws(() => dizi(['a', 'b', 'c', 'd'], 'liste', 3, (v, alan) => metin(v, alan, 5)), DogrulamaHatasi);
  assert.throws(() => dizi(['a', 7], 'liste', 3, (v, alan) => metin(v, alan, 5)), /liste\[1\]/);
});

test('hata mesajı Türkçe tek cümledir ve kod 400 olur', () => {
  try {
    metin(1, 'baslik', 5);
    assert.fail('hata bekleniyordu');
  } catch (e) {
    assert.ok(e instanceof DogrulamaHatasi);
    assert.equal(e.kod, 400);
    assert.match(e.message, /baslik/);
  }
});
