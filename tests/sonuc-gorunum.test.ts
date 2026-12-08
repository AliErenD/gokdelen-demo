// Spec §13.4: sonuç metninde <script> olan bir görev ekranda düz metin görünür.
// Zincir: sahte claude bu metni result olarak döner, servis olduğu gibi kaydeder, sağ panelin
// gerçek kodu (public/sonuc-panel.js) görevi çizer. Tarayıcı yerine en küçük bir sahte DOM kullanılır:
// HTML ayrıştıran her API (innerHTML, outerHTML, insertAdjacentHTML) çağrılırsa test düşer.
// Gerçek tarayıcıda boyama bu testin kapsamında değildir.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { geciciEv } from './yardimci/gecici.ts';
import { klasorleriHazirla } from '../src/yollar.ts';
import { binaYaz } from '../src/bina/depo.ts';
import { dbAc } from '../src/gorevler/db.ts';
import { servisKur } from '../src/gorevler/servis.ts';
import type { Gorev } from '../src/tipler.ts';

const SALDIRI = '<script>alert(1)</script><img src=x onerror="alert(2)">Merhaba';
const sahte = fileURLToPath(new URL('./yardimci/sahte-claude.mjs', import.meta.url));
const ev = geciciEv();
const kok = mkdtempSync(join(tmpdir(), 'gokdelen-xss-'));
const oda = join(kok, 'oda');
const ajanlar = join(kok, 'ajanlar');
const onceki = { ajan: process.env.GOKDELEN_AJAN_KLASORU, metin: process.env.SAHTE_METIN, senaryo: process.env.SAHTE_SENARYO };

class SahteEleman {
  etiket: string;
  cocuklar: Array<SahteEleman | string> = [];
  metin = '';
  hidden = false;
  value = '';
  disabled = false;
  title = '';
  className = '';
  constructor(etiket: string) {
    this.etiket = etiket.toLowerCase();
  }
  get textContent(): string {
    return this.metin + this.cocuklar.map((c) => (typeof c === 'string' ? c : c.textContent)).join('');
  }
  set textContent(v: string) {
    this.metin = String(v);
    this.cocuklar = [];
  }
  set innerHTML(_v: string) {
    throw new Error('innerHTML kullanıldı');
  }
  set outerHTML(_v: string) {
    throw new Error('outerHTML kullanıldı');
  }
  insertAdjacentHTML(): void {
    throw new Error('insertAdjacentHTML kullanıldı');
  }
  append(...c: Array<SahteEleman | string>): void {
    this.cocuklar.push(...c);
  }
  replaceChildren(...c: Array<SahteEleman | string>): void {
    this.metin = '';
    this.cocuklar = [...c];
  }
  addEventListener(): void {}
  setAttribute(): void {}
}

const olusturulan: SahteEleman[] = [];
const kimlikler = new Map<string, SahteEleman>();
const eskiDocument = (globalThis as { document?: unknown }).document;

before(() => {
  klasorleriHazirla();
  mkdirSync(oda, { recursive: true });
  mkdirSync(ajanlar, { recursive: true });
  writeFileSync(join(ajanlar, 'cv-ats-uzmani.md'), '---\nname: cv-ats-uzmani\ndescription: Deneme ajanı.\ntools: Read\n---\n\nGövde.\n', 'utf8');
  process.env.GOKDELEN_AJAN_KLASORU = ajanlar;
  binaYaz({
    surum: 1,
    katlar: [{ id: 'kariyer', ad: 'Kariyer', renk: '#2E86AB', odalar: [{ id: 'cv', ad: 'CV', klasorler: [oda], calisanlar: ['cv-ats-uzmani'] }] }],
    ayarlar: { esZamanliGorev: 1, gorevButcesiUsd: 0.5, zamanAsimiDakika: 5, varsayilanModel: 'sonnet' },
  });
  (globalThis as { document?: unknown }).document = {
    createElement: (etiket: string) => {
      const e = new SahteEleman(etiket);
      olusturulan.push(e);
      return e;
    },
    getElementById: (id: string) => {
      let e = kimlikler.get(id);
      if (e === undefined) {
        e = new SahteEleman('div');
        kimlikler.set(id, e);
      }
      return e;
    },
  };
});

after(() => {
  (globalThis as { document?: unknown }).document = eskiDocument;
  for (const [ad, deger] of [['GOKDELEN_AJAN_KLASORU', onceki.ajan], ['SAHTE_METIN', onceki.metin], ['SAHTE_SENARYO', onceki.senaryo]] as const) {
    if (deger === undefined) delete process.env[ad];
    else process.env[ad] = deger;
  }
  rmSync(kok, { recursive: true, force: true });
  ev.temizle();
});

test('sonuç metnindeki <script> sağ panelde düz metin olarak görünür, hiçbir eleman oluşmaz', async () => {
  process.env.SAHTE_SENARYO = 'basarili';
  process.env.SAHTE_METIN = SALDIRI;
  const depo = dbAc(join(ev.kok, 'veri', 'xss.db'));
  const servis = servisKur({ depo, komutBul: () => ({ dosya: process.execPath, onArgs: [sahte] }), yayin: () => {} });
  try {
    const ilk = servis.gorevVer({ odaId: 'cv', calisan: 'cv-ats-uzmani', metin: 'Sonucu yaz.', dosyalar: [] });
    const son = Date.now() + 15000;
    let g: Gorev | null = depo.al(ilk.id);
    while ((g === null || g.durum !== 'bitti') && Date.now() < son) {
      await new Promise((c) => setTimeout(c, 20));
      g = depo.al(ilk.id);
    }
    assert.ok(g !== null && g.durum === 'bitti');
    // Servis metni değiştirmeden saklar.
    assert.equal(g.sonuc, SALDIRI);

    const { sonucPanelKur } = await import('../public/sonuc-panel.js');
    const durum = {
      acikPanelId: null, acikGorevId: g.id, gorevler: new Map([[g.id, g]]),
      canliMetin: new Map(), canliArac: new Map(), bina: null, klasorDurumu: {},
    };
    const panel = sonucPanelKur(durum, { gorevVerildi() {}, gorevAc() {}, panelAc() {} });
    olusturulan.length = 0;
    panel.ciz();
    const metin = kimlikler.get('sonuc-metin');
    assert.ok(metin !== undefined);
    assert.equal(metin.textContent, SALDIRI);
    assert.deepEqual(metin.cocuklar, []);
    // Çizim sırasında script ya da img elemanı oluşmadı.
    assert.deepEqual(olusturulan.filter((e) => e.etiket === 'script' || e.etiket === 'img'), []);
  } finally {
    servis.hepsiniDurdur();
    depo.kapat();
  }
});
