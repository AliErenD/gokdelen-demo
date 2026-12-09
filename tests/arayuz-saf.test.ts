// Arayüz modüllerindeki saf işlevler. Modüller içe aktarılırken DOM'a dokunmaz.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { devirBelgesi } from '../public/ucboyut/devir-diyalog.js';
import { panelCagriMetni } from '../public/gorev-kutusu.js';
import { kotaMetni } from '../public/kontrol-merkezi.js';
import { isEtiketi } from '../public/ucboyut/is-etiketi.js';

test('devirBelgesi sabit başlıkları sırayla yazar, Okunan satırını dosya listesine taşır, cevabı sınırda keser', () => {
  const cevap = `Bulgu bir.\nOkunan: C:\oda\a.md, C:\oda\b.md\n${'x'.repeat(50)}`;
  const b = devirBelgesi({ katAd: 'Kariyer', calisan: 'cv-ats-uzmani', soru: 'CV yi incele.', cevap }, 40);
  const basliklar = b.split('\n').filter((l) => l.startsWith('## '));
  assert.deepEqual(basliklar, ['## Soru', '## Cevap', '## Kararlar ve varsayımlar', '## Okunan dosyalar', '## Açık sorular', '## İstek']);
  assert.ok(b.startsWith('Devir belgesi (Kariyer / cv-ats-uzmani)'));
  assert.ok(b.includes('## Okunan dosyalar\nC:\oda\a.md, C:\oda\b.md\n'));
  assert.ok(b.includes('...(kısaltıldı)'));
  assert.ok(devirBelgesi({ katAd: 'K', calisan: 'c', soru: '', cevap: 'kısa' }, 4000).includes('## Okunan dosyalar\nbelirtilmedi'));
});

test('panelCagriMetni üye sayısına özet çağrısını ekler', () => {
  assert.equal(panelCagriMetni(0), '0 seçili');
  assert.equal(panelCagriMetni(3), '3 seçili, 4 Claude çağrısı (3 üye ve 1 özet)');
});

test('kotaMetni duraklamada saati, uyarıda sınır cümlesini verir, normalde boştur', () => {
  assert.match(kotaMetni({ durum: 'rejected', sifirlanma: null, duraklamaBitis: Date.now() + 60000 }), /^Kuyruk \d{2}:\d{2}'a kadar durdu/);
  assert.equal(kotaMetni({ durum: 'allowed_warning', sifirlanma: null, duraklamaBitis: null }), 'Claude kullanım sınırına yaklaşıldı');
  assert.equal(kotaMetni({ durum: 'allowed', sifirlanma: null, duraklamaBitis: null }), '');
  assert.equal(kotaMetni({ durum: 'rejected', sifirlanma: null, duraklamaBitis: Date.now() - 1000 }), '');
  assert.equal(kotaMetni(null), '');
});

test('isEtiketi yol yerine dosya adını yazar, uzun adı keser, boş satırda Düşünüyor der', () => {
  assert.equal(isEtiketi('Okuyor: C:\\oda\\firmware\\cell_frame.c'), 'Okuyor cell_frame.c');
  assert.equal(isEtiketi('Arıyor: src/**/*.ts'), 'Arıyor *.ts');
  assert.equal(isEtiketi('Çalışıyor: Read'), 'Çalışıyor Read');
  assert.equal(isEtiketi(null), 'Düşünüyor');
  assert.equal(isEtiketi(''), 'Düşünüyor');
  const uzun = isEtiketi('Okuyor: C:/a/' + 'x'.repeat(40) + '.md');
  assert.equal(uzun, 'Okuyor ' + 'x'.repeat(21) + '…');
});
