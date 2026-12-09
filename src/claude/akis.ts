import type { AkisOlayi, Kullanim } from '../tipler.ts';

// Süreçten gelen metin parçalarını satırlara böler. Satır sonu gelmemiş son parça
// bir sonraki ekle() çağrısına kadar bekler.
export class SatirAyirici {
  private kalan = '';

  ekle(parca: string): string[] {
    this.kalan += parca;
    const parcalar = this.kalan.split('\n');
    this.kalan = parcalar.pop() ?? '';
    return parcalar.map((s) => (s.endsWith('\r') ? s.slice(0, -1) : s)).filter((s) => s !== '');
  }

  // Akış bittiğinde satır sonu olmadan kalan parçayı verir.
  bitir(): string[] {
    const son = this.kalan.replace(/\r$/, '');
    this.kalan = '';
    return son === '' ? [] : [son];
  }
}

export interface SonucBilgisi {
  subtype: string | null;
  hata: boolean;
  metin: string;
  kullanim: Kullanim;
  maliyetUsd: number | null;
}

// system/init satırından güvenlik kontrolü için gerekenler.
export interface InitBilgisi {
  surum: string | null;
  araclar: string[];
  mcpSunuculari: number;
}

// rate_limit_event. sifirlanma milisaniyedir (akışta Unix saniyesi gelir), bilinmiyorsa null.
export interface KotaBilgisi {
  durum: string;
  sifirlanma: number | null;
}

export interface SatirBilgisi {
  olaylar: AkisOlayi[];
  assistant: { id: string; kullanim: Kullanim } | null;
  sonuc: SonucBilgisi | null;
  init?: InitBilgisi;
  kota?: KotaBilgisi;
}

type Nesne = Record<string, unknown>;

function nesneMi(d: unknown): d is Nesne {
  return typeof d === 'object' && d !== null && !Array.isArray(d);
}

function sayi(d: unknown): number {
  return typeof d === 'number' && Number.isFinite(d) ? d : 0;
}

function kullanimCevir(d: unknown): Kullanim {
  const u = nesneMi(d) ? d : {};
  return {
    girdi: sayi(u.input_tokens),
    cikti: sayi(u.output_tokens),
    onbellekYazma: sayi(u.cache_creation_input_tokens),
    onbellekOkuma: sayi(u.cache_read_input_tokens),
  };
}

// Kartta görünecek kısa özet: Read için dosya adı, Glob ve Grep için desen.
function aracOzeti(ad: string, girdi: unknown): string {
  if (!nesneMi(girdi)) return '';
  if (ad === 'Read' && typeof girdi.file_path === 'string') {
    const parcalar = girdi.file_path.split(/[\\/]/).filter((p) => p !== '');
    return parcalar[parcalar.length - 1] ?? '';
  }
  if ((ad === 'Glob' || ad === 'Grep') && typeof girdi.pattern === 'string') return girdi.pattern;
  return '';
}

function assistantOlaylari(mesaj: Nesne): AkisOlayi[] {
  const olaylar: AkisOlayi[] = [];
  if (!Array.isArray(mesaj.content)) return olaylar;
  for (const blok of mesaj.content) {
    if (!nesneMi(blok)) continue;
    if (blok.type === 'text' && typeof blok.text === 'string') {
      olaylar.push({ tur: 'metin', metin: gorunmezTemizle(blok.text) });
    } else if (blok.type === 'tool_use' && typeof blok.name === 'string') {
      olaylar.push({ tur: 'arac', ad: blok.name, ozet: aracOzeti(blok.name, blok.input) });
    }
    // thinking ve bilinmeyen bloklar olay üretmez.
  }
  return olaylar;
}

// Görünmez karakterler: sıfır genişlikli boşluk ve birleştiriciler (U+200B-U+200F), yön denetimi
// (U+202A-U+202E, U+2066-U+2069), görünmez işleçler (U+2060-U+2064), BOM (U+FEFF) ve etiket bloğu
// (U+E0000-U+E007F). Bir dosyaya gizlenmiş talimat cevaba bu karakterlerle sızabilir; ekranda görünmez
// ama özet ya da devir belgesiyle başka bir ajana geçer. Cevaptan atılır.
const GORUNMEZ = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/gu;

export function gorunmezTemizle(metin: string): string {
  return metin.replace(GORUNMEZ, '');
}

function sonucCoz(j: Nesne): SonucBilgisi {
  const hata = j.is_error === true;
  let metin = '';
  if (typeof j.result === 'string') metin = gorunmezTemizle(j.result);
  else if (Array.isArray(j.errors)) metin = j.errors.filter((e) => typeof e === 'string').join('\n');
  return {
    subtype: typeof j.subtype === 'string' ? j.subtype : null,
    hata,
    metin,
    kullanim: kullanimCevir(j.usage),
    maliyetUsd: typeof j.total_cost_usd === 'number' ? j.total_cost_usd : null,
  };
}

// Bir satırı bir kez ayrıştırır. JSON olmayan satır için null döner.
export function satiriCoz(satir: string): SatirBilgisi | null {
  let j: unknown;
  try {
    j = JSON.parse(satir);
  } catch {
    return null;
  }
  if (!nesneMi(j)) return null;
  const bilgi: SatirBilgisi = { olaylar: [], assistant: null, sonuc: null };
  if (j.type === 'system') {
    // Yalnız init önemlidir. hook_started, hook_response, thinking_tokens gibi alt türler atlanır.
    if (j.subtype === 'init' && typeof j.session_id === 'string') {
      bilgi.olaylar.push({ tur: 'baslangic', sessionId: j.session_id });
    }
    if (j.subtype === 'init') {
      bilgi.init = {
        surum: typeof j.claude_code_version === 'string' ? j.claude_code_version : null,
        araclar: Array.isArray(j.tools) ? j.tools.filter((t): t is string => typeof t === 'string') : [],
        mcpSunuculari: Array.isArray(j.mcp_servers) ? j.mcp_servers.length : 0,
      };
    }
  } else if (j.type === 'assistant' && nesneMi(j.message)) {
    bilgi.olaylar = assistantOlaylari(j.message);
    if (typeof j.message.id === 'string' && nesneMi(j.message.usage)) {
      bilgi.assistant = { id: j.message.id, kullanim: kullanimCevir(j.message.usage) };
    }
  } else if (j.type === 'rate_limit_event' && nesneMi(j.rate_limit_info)) {
    const r = j.rate_limit_info;
    const saniye = typeof r.resetsAt === 'number' && Number.isFinite(r.resetsAt) && r.resetsAt > 0 ? r.resetsAt : null;
    bilgi.kota = { durum: typeof r.status === 'string' ? r.status : '', sifirlanma: saniye === null ? null : saniye * 1000 };
  } else if (j.type === 'result') {
    bilgi.sonuc = sonucCoz(j);
    bilgi.olaylar.push({ tur: 'sonuc', metin: bilgi.sonuc.metin, hata: bilgi.sonuc.hata, kullanim: bilgi.sonuc.kullanim, maliyetUsd: bilgi.sonuc.maliyetUsd });
  }
  return bilgi;
}

// Bir satırdaki tüm içerik bloklarının olaylarını verir.
export function olaylaraCevir(satir: string): AkisOlayi[] {
  return satiriCoz(satir)?.olaylar ?? [];
}

// Tek bloklu satırlar için: ilk olayı verir, olay yoksa null.
export function olayaCevir(satir: string): AkisOlayi | null {
  return olaylaraCevir(satir)[0] ?? null;
}

// assistant satırındaki message.id ve usage. Aynı id birden çok satırda aynı usage ile tekrar eder.
export function assistantKullanim(satir: string): { id: string; kullanim: Kullanim } | null {
  return satiriCoz(satir)?.assistant ?? null;
}
