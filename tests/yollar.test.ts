import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { geciciEv } from './yardimci/gecici.ts';
import { evKlasoru, klasorleriHazirla, yol } from '../src/yollar.ts';

test('GOKDELEN_EV varsa veri kökü odur, yol() onun altına birleştirir', () => {
  const ev = geciciEv();
  try {
    assert.equal(evKlasoru(), ev.kok);
    assert.equal(yol('veri', 'oturum.json'), join(ev.kok, 'veri', 'oturum.json'));
  } finally {
    ev.temizle();
  }
});

test('GOKDELEN_EV yoksa %LOCALAPPDATA%\\gokdelen kullanılır', () => {
  const onceki = process.env.GOKDELEN_EV;
  delete process.env.GOKDELEN_EV;
  try {
    assert.equal(evKlasoru(), join(process.env.LOCALAPPDATA ?? '', 'gokdelen'));
  } finally {
    if (onceki !== undefined) process.env.GOKDELEN_EV = onceki;
  }
});

test('klasorleriHazirla beklenen alt klasörleri açar ve tekrar çalışınca hata vermez', () => {
  const ev = geciciEv();
  try {
    klasorleriHazirla();
    klasorleriHazirla();
    for (const alt of ['bina', 'bina/katlar', 'bina/kurallar', 'veri', 'ciktilar', 'log']) {
      assert.ok(existsSync(join(ev.kok, alt)), alt);
    }
  } finally {
    ev.temizle();
  }
});
