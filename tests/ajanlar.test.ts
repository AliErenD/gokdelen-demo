import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { onbilgiAyir } from '../src/calisanlar/onbilgi.ts';

const kok = fileURLToPath(new URL('..', import.meta.url));
const ajanKlasoru = join(kok, 'ajanlar');
const BEKLENEN = ['demo-code-reviewer', 'demo-doc-summarizer', 'demo-risk-checker', 'demo-sop-reviewer'];

function ajanDosyalari(): string[] {
  return existsSync(ajanKlasoru) ? readdirSync(ajanKlasoru).filter((d) => d.endsWith('.md')).sort() : [];
}

function oku(dosya: string): { alanlar: Record<string, string>; govde: string } {
  const sonuc = onbilgiAyir(readFileSync(join(ajanKlasoru, dosya), 'utf8'));
  assert.notEqual(sonuc, null, `${dosya} dosyasında ön bilgi bloğu yok`);
  return sonuc!;
}

test('ajanlar klasöründeki her dosyanın ön bilgisinde name, description ve tools var', () => {
  const dosyalar = ajanDosyalari();
  assert.deepEqual(dosyalar.map((d) => d.replace(/\.md$/, '')), BEKLENEN);
  for (const dosya of dosyalar) {
    const { alanlar, govde } = oku(dosya);
    for (const alan of ['name', 'description', 'tools']) {
      assert.ok((alanlar[alan] ?? '') !== '', `${dosya}: ${alan} alanı boş ya da yok`);
    }
    assert.equal(alanlar.model, undefined, `${dosya}: model satırı olmamalı`);
    assert.ok(govde.trim().length > 200, `${dosya}: talimat metni çok kısa`);
    // Açıklama tek satır ve katı bir YAML okuyucunun yanlış anlayabileceği ": " ile " #" içermez.
    const ham = readFileSync(join(ajanKlasoru, dosya), 'utf8').split(/\r?\n/).find((s) => s.startsWith('description:')) ?? '';
    const deger = ham.slice('description:'.length).trim();
    assert.ok(!deger.includes(': ') && !deger.includes(' #'), `${dosya}: description ": " ya da " #" içeriyor`);
    assert.ok(!/[—“”’]/.test(readFileSync(join(ajanKlasoru, dosya), 'utf8')), `${dosya}: em dash ya da kıvrık tırnak var`);
  }
});

test('ajan adları demo- ile başlar, ad kuralına uyar ve dosya adıyla aynıdır', () => {
  for (const dosya of ajanDosyalari()) {
    const ad = oku(dosya).alanlar.name ?? '';
    assert.ok(ad.startsWith('demo-'), `${dosya}: ad demo- ile başlamıyor`);
    assert.match(ad, /^[a-z0-9-]{3,48}$/);
    assert.equal(`${ad}.md`, dosya);
  }
  assert.ok(ajanDosyalari().length > 0);
});

test('tools yalnız Read, Glob, Grep içerir', () => {
  const dosyalar = ajanDosyalari();
  assert.ok(dosyalar.length > 0);
  for (const dosya of dosyalar) {
    const araclar = (oku(dosya).alanlar.tools ?? '').split(',').map((a) => a.trim()).sort();
    assert.deepEqual(araclar, ['Glob', 'Grep', 'Read'], `${dosya}: araçlar yanlış`);
  }
});

test('ajanlari-kur var olan dosyanın üstüne yazmaz', () => {
  const hedef = mkdtempSync(join(tmpdir(), 'gokdelen-kur-'));
  try {
    const var_ = join(hedef, 'demo-code-reviewer.md');
    writeFileSync(var_, 'benim elle yazdığım dosya\n', 'utf8');
    const calistir = () =>
      spawnSync(process.execPath, [join(kok, 'scripts', 'ajanlari-kur.ts')], {
        env: { ...process.env, GOKDELEN_AJAN_KLASORU: hedef },
        encoding: 'utf8',
      });

    const ilk = calistir();
    assert.equal(ilk.status, 0, ilk.stderr);
    assert.equal(readFileSync(var_, 'utf8'), 'benim elle yazdığım dosya\n');
    assert.match(ilk.stdout, /demo-code-reviewer\.md.*zaten var, atlandı/);
    assert.match(ilk.stdout, /demo-doc-summarizer\.md.*kuruldu/);
    assert.deepEqual(readdirSync(hedef).sort(), BEKLENEN.map((a) => `${a}.md`));
    const yeni = readFileSync(join(hedef, 'demo-doc-summarizer.md'), 'utf8');
    assert.equal(yeni, readFileSync(join(ajanKlasoru, 'demo-doc-summarizer.md'), 'utf8'));

    // İkinci çalıştırma hiçbir şeyi değiştirmez, dört dosya da atlanır.
    const ikinci = calistir();
    assert.equal(ikinci.status, 0, ikinci.stderr);
    assert.equal((ikinci.stdout.match(/zaten var, atlandı/g) ?? []).length, 4);
    assert.equal(readFileSync(var_, 'utf8'), 'benim elle yazdığım dosya\n');
    assert.equal(readFileSync(join(hedef, 'demo-doc-summarizer.md'), 'utf8'), yeni);
  } finally {
    rmSync(hedef, { recursive: true, force: true });
  }
});

test('her örnek ajan dosya düzenleyemeyeceğini ve komut çalıştıramayacağını açıkça söyler', () => {
  for (const dosya of ajanDosyalari()) {
    const govde = oku(dosya).govde;
    assert.match(govde, /cannot edit/, `${dosya}: düzenleme yasağı yazılmamış`);
    assert.match(govde, /run commands/, `${dosya}: komut yasağı yazılmamış`);
  }
});
