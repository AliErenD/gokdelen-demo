import { mkdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { dirname } from 'node:path';
import type { Gorev, GorevDurumu, Kullanim, Panel, PanelDurumu } from '../tipler.ts';

export interface GorevDeposu {
  ekle(g: Gorev): void;
  guncelle(id: string, alanlar: Partial<Gorev>): void;
  al(id: string): Gorev | null;
  listele(f: { odaId?: string; panelId?: string; limit: number }): Gorev[];
  durumdakiler(d: GorevDurumu): Gorev[];
  panelEkle(p: Panel): void;
  panelGuncelle(id: string, alanlar: Partial<Panel>): void;
  panelAl(id: string): Panel | null;
  oturumMaliyeti(sessionId: string, haricId: string): number;
  bugunOzet(): { adet: number; maliyetUsd: number; token: number };
  kapat(): void;
}

type Satir = Record<string, unknown>;

const TABLO = `CREATE TABLE IF NOT EXISTS gorevler (
  id TEXT PRIMARY KEY,
  katId TEXT NOT NULL,
  odaId TEXT NOT NULL,
  calisan TEXT NOT NULL,
  baslik TEXT NOT NULL,
  metin TEXT NOT NULL,
  durum TEXT NOT NULL,
  sessionId TEXT,
  cwd TEXT NOT NULL,
  model TEXT NOT NULL,
  kullanim TEXT NOT NULL,
  maliyetUsd REAL,
  araclar TEXT NOT NULL,
  sonuc TEXT NOT NULL,
  ciktiDosyasi TEXT,
  olusturma INTEGER NOT NULL,
  baslama INTEGER,
  bitis INTEGER,
  ustGorevId TEXT,
  panelId TEXT
)`;

// Panel satırı: ozetGorevId özet görevini işaretler (boşsa özet henüz açılmamıştır). Üyeler,
// panelId taşıyan ve ustGorevId'si boş olan öbür görevlerdir. Sürdürülen görevler zincire girer.
const PANEL_TABLOSU = `CREATE TABLE IF NOT EXISTS paneller (
  id TEXT PRIMARY KEY,
  katId TEXT NOT NULL,
  odaId TEXT NOT NULL,
  baslik TEXT NOT NULL,
  ozetleyici TEXT NOT NULL,
  ciktiDosyasi TEXT NOT NULL,
  olusturma INTEGER NOT NULL,
  durum TEXT NOT NULL,
  ozetGorevId TEXT
)`;

const INDEKSLER = [
  'CREATE INDEX IF NOT EXISTS gorev_panel ON gorevler (panelId)',
  'CREATE INDEX IF NOT EXISTS gorev_oda ON gorevler (odaId, olusturma)',
  'CREATE INDEX IF NOT EXISTS gorev_durum ON gorevler (durum)',
];

const EKLE = `INSERT INTO gorevler (id, katId, odaId, calisan, baslik, metin, durum, sessionId, cwd, model, kullanim, maliyetUsd, araclar, sonuc, ciktiDosyasi, olusturma, baslama, bitis, ustGorevId, panelId)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;

// Her alan sabit sırayla yazılır: güncelleme, kayıt okunup birleştirildikten sonra tek bir sabit sorguyla olur.
const GUNCELLE = `UPDATE gorevler SET katId = ?, odaId = ?, calisan = ?, baslik = ?, metin = ?, durum = ?, sessionId = ?, cwd = ?, model = ?, kullanim = ?, maliyetUsd = ?, araclar = ?, sonuc = ?, ciktiDosyasi = ?, olusturma = ?, baslama = ?, bitis = ?, ustGorevId = ?, panelId = ? WHERE id = ?`;

function degerler(g: Gorev): Array<string | number | null> {
  return [
    g.katId, g.odaId, g.calisan, g.baslik, g.metin, g.durum, g.sessionId, g.cwd, g.model,
    JSON.stringify(g.kullanim), g.maliyetUsd, JSON.stringify(g.araclar), g.sonuc, g.ciktiDosyasi,
    g.olusturma, g.baslama, g.bitis, g.ustGorevId, g.panelId,
  ];
}

function metinMi(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function metinVeyaNull(v: unknown): string | null {
  return typeof v === 'string' ? v : null;
}

function sayiVeyaNull(v: unknown): number | null {
  return typeof v === 'number' ? v : null;
}

function kullanimOku(v: unknown): Kullanim {
  const bos: Kullanim = { girdi: 0, cikti: 0, onbellekYazma: 0, onbellekOkuma: 0 };
  try {
    const k = JSON.parse(metinMi(v)) as Partial<Kullanim>;
    return {
      girdi: Number(k.girdi ?? 0),
      cikti: Number(k.cikti ?? 0),
      onbellekYazma: Number(k.onbellekYazma ?? 0),
      onbellekOkuma: Number(k.onbellekOkuma ?? 0),
    };
  } catch {
    return bos;
  }
}

function araclarOku(v: unknown): string[] {
  try {
    const a: unknown = JSON.parse(metinMi(v));
    return Array.isArray(a) ? a.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function gorevOlustur(s: Satir): Gorev {
  return {
    id: metinMi(s.id),
    katId: metinMi(s.katId),
    odaId: metinMi(s.odaId),
    calisan: metinMi(s.calisan),
    baslik: metinMi(s.baslik),
    metin: metinMi(s.metin),
    durum: metinMi(s.durum) as GorevDurumu,
    sessionId: metinVeyaNull(s.sessionId),
    cwd: metinMi(s.cwd),
    model: metinMi(s.model),
    kullanim: kullanimOku(s.kullanim),
    maliyetUsd: sayiVeyaNull(s.maliyetUsd),
    araclar: araclarOku(s.araclar),
    sonuc: metinMi(s.sonuc),
    ciktiDosyasi: metinVeyaNull(s.ciktiDosyasi),
    olusturma: Number(s.olusturma),
    baslama: sayiVeyaNull(s.baslama),
    bitis: sayiVeyaNull(s.bitis),
    ustGorevId: metinVeyaNull(s.ustGorevId),
    panelId: metinVeyaNull(s.panelId),
  };
}

function panelOlustur(s: Satir): Panel {
  return {
    id: metinMi(s.id),
    katId: metinMi(s.katId),
    odaId: metinMi(s.odaId),
    baslik: metinMi(s.baslik),
    ozetleyici: metinMi(s.ozetleyici),
    ciktiDosyasi: metinMi(s.ciktiDosyasi),
    olusturma: Number(s.olusturma),
    durum: metinMi(s.durum) as PanelDurumu,
    ozetGorevId: metinVeyaNull(s.ozetGorevId),
  };
}

function yerelGeceYarisi(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// Görevler SQLite'ta durur. Her sorgu `?` ile parametrelidir, sorgu metnine veri katılmaz.
export function dbAc(dosya: string): GorevDeposu {
  if (dosya !== ':memory:') mkdirSync(dirname(dosya), { recursive: true });
  const db = new DatabaseSync(dosya);
  db.exec(TABLO);
  db.exec(PANEL_TABLOSU);
  for (const i of INDEKSLER) db.exec(i);

  const ekleSorgusu = db.prepare(EKLE);
  const guncelleSorgusu = db.prepare(GUNCELLE);
  const alSorgusu = db.prepare('SELECT * FROM gorevler WHERE id = ?');
  const listeSorgusu = db.prepare(
    'SELECT * FROM gorevler WHERE (? IS NULL OR odaId = ?) AND (? IS NULL OR panelId = ?) ORDER BY olusturma DESC, rowid DESC LIMIT ?',
  );
  const durumSorgusu = db.prepare('SELECT * FROM gorevler WHERE durum = ? ORDER BY olusturma ASC, rowid ASC');
  const panelEkleSorgusu = db.prepare(
    'INSERT INTO paneller (id, katId, odaId, baslik, ozetleyici, ciktiDosyasi, olusturma, durum, ozetGorevId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const panelGuncelleSorgusu = db.prepare(
    'UPDATE paneller SET katId = ?, odaId = ?, baslik = ?, ozetleyici = ?, ciktiDosyasi = ?, olusturma = ?, durum = ?, ozetGorevId = ? WHERE id = ?',
  );
  const panelAlSorgusu = db.prepare('SELECT * FROM paneller WHERE id = ?');
  const ozetSorgusu = db.prepare('SELECT kullanim, maliyetUsd FROM gorevler WHERE olusturma >= ?');
  const oturumMaliyetSorgusu = db.prepare('SELECT COALESCE(SUM(maliyetUsd), 0) AS toplam FROM gorevler WHERE sessionId = ? AND id != ?');

  function al(id: string): Gorev | null {
    const s = alSorgusu.get(id) as Satir | undefined;
    return s === undefined ? null : gorevOlustur(s);
  }

  function panelAl(id: string): Panel | null {
    const s = panelAlSorgusu.get(id) as Satir | undefined;
    return s === undefined ? null : panelOlustur(s);
  }

  function panelDegerleri(p: Panel): Array<string | number | null> {
    return [p.katId, p.odaId, p.baslik, p.ozetleyici, p.ciktiDosyasi, p.olusturma, p.durum, p.ozetGorevId];
  }

  return {
    ekle(g) {
      ekleSorgusu.run(g.id, ...degerler(g));
    },
    guncelle(id, alanlar) {
      const mevcut = al(id);
      if (mevcut === null) return;
      const yeni: Gorev = { ...mevcut, ...alanlar, id };
      guncelleSorgusu.run(...degerler(yeni), id);
    },
    al,
    listele(f) {
      const odaId = f.odaId ?? null;
      const panelId = f.panelId ?? null;
      const limit = Math.max(1, Math.floor(f.limit));
      return (listeSorgusu.all(odaId, odaId, panelId, panelId, limit) as Satir[]).map(gorevOlustur);
    },
    durumdakiler(d) {
      return (durumSorgusu.all(d) as Satir[]).map(gorevOlustur);
    },
    panelEkle(p) {
      panelEkleSorgusu.run(p.id, ...panelDegerleri(p));
    },
    panelGuncelle(id, alanlar) {
      const mevcut = panelAl(id);
      if (mevcut === null) return;
      panelGuncelleSorgusu.run(...panelDegerleri({ ...mevcut, ...alanlar, id }), id);
    },
    panelAl,
    oturumMaliyeti(sessionId, haricId) {
      const s = oturumMaliyetSorgusu.get(sessionId, haricId) as Satir | undefined;
      return sayiVeyaNull(s?.toplam) ?? 0;
    },
    bugunOzet() {
      const satirlar = ozetSorgusu.all(yerelGeceYarisi()) as Satir[];
      let maliyetUsd = 0;
      let token = 0;
      for (const s of satirlar) {
        maliyetUsd += sayiVeyaNull(s.maliyetUsd) ?? 0;
        const k = kullanimOku(s.kullanim);
        token += k.girdi + k.cikti + k.onbellekYazma + k.onbellekOkuma;
      }
      return { adet: satirlar.length, maliyetUsd, token };
    },
    kapat() {
      db.close();
    },
  };
}
