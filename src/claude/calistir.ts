import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { ajanOrtami } from './ajanOrtami.ts';
import { SatirAyirici, satiriCoz } from './akis.ts';
import type { InitBilgisi, KotaBilgisi, SonucBilgisi } from './akis.ts';
import type { AkisOlayi, CalistirSonuc, Kullanim } from '../tipler.ts';

export interface CalistirGirdisi {
  komut: { dosya: string; onArgs: string[] };
  args: string[];
  cwd: string;
  stdin: string;
  zamanAsimiMs: number;
  olay: (e: AkisOlayi) => void;
  // init satırındaki araçlar bu listenin dışına çıkarsa süreç durdurulur.
  izinliAraclar: string[];
  kota?: (k: KotaBilgisi) => void;
}

// Bayraklar (--permission-prompts, --disable-slash-commands, permissions.blockReadsOutsideWorkingDirectories)
// bu sürümle denendi. Daha eski bir claude.exe açılışta durdurulur.
export const EN_AZ_SURUM = '2.1.339';

export function surumEski(surum: string, enAz: string = EN_AZ_SURUM): boolean {
  const a = surum.split(/[.-]/).slice(0, 3).map((p) => Number.parseInt(p, 10));
  const b = enAz.split('.').map((p) => Number.parseInt(p, 10));
  for (let i = 0; i < 3; i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (!Number.isFinite(x)) return true;
    if (x !== y) return x < y;
  }
  return false;
}

// Açılış kontrolü. Sorun yoksa null, varsa kullanıcıya gösterilecek kısa cümle döner.
export function initKontrol(i: InitBilgisi, izinli: string[]): string | null {
  if (i.surum !== null && surumEski(i.surum)) return `Claude Code sürümü eski (${i.surum}). En az ${EN_AZ_SURUM} gerekir, güncelleyip yeniden dene.`;
  if (i.mcpSunuculari > 0 || i.araclar.some((a) => a.startsWith('mcp__'))) return 'Ajan bir MCP aracıyla açıldı, güvenlik için görev durduruldu.';
  const fazla = i.araclar.filter((a) => !izinli.includes(a));
  if (fazla.length > 0) return `Ajan izin verilmeyen araçla açıldı (${fazla.slice(0, 3).join(', ')}), güvenlik için görev durduruldu.`;
  return null;
}

const STDERR_SINIRI = 4096;
const HATA_MESAJI_SINIRI = 300;
// Windows'ta Git'in GNU araçları PATH'te Windows araçlarının önüne geçebilir, bu yüzden tam yol.
const TASKKILL = 'C:\\Windows\\System32\\taskkill.exe';

function sifirKullanim(): Kullanim {
  return { girdi: 0, cikti: 0, onbellekYazma: 0, onbellekOkuma: 0 };
}

function hepsiSifir(k: Kullanim): boolean {
  return k.girdi === 0 && k.cikti === 0 && k.onbellekYazma === 0 && k.onbellekOkuma === 0;
}

function topla(liste: Iterable<Kullanim>): Kullanim {
  const t = sifirKullanim();
  for (const k of liste) {
    t.girdi += k.girdi;
    t.cikti += k.cikti;
    t.onbellekYazma += k.onbellekYazma;
    t.onbellekOkuma += k.onbellekOkuma;
  }
  return t;
}

// Süreci ve alt süreçlerini kapatır. Hata olursa sessizce geçer: süreç zaten kapanmış olabilir.
function surecAgaciniKapat(pid: number): void {
  if (!(pid > 0)) return;
  if (process.platform === 'win32') {
    try {
      const k = spawn(TASKKILL, ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true, shell: false });
      k.on('error', () => {});
    } catch {
      // yok say
    }
  } else {
    try {
      process.kill(pid, 'SIGKILL');
    } catch {
      // yok say
    }
  }
}

// İç içe çalışmayı engelleyen CLAUDECODE değişkeni çıkarılmış tam ortam. Yalnız kullanıcının kendi
// açtığı terminal içindir; ajan süreçleri ajanOrtami() ile başlar. Büyük küçük harf ayrımı yoktur.
export function ortamHazirla(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [ad, deger] of Object.entries(process.env)) {
    if (ad.toUpperCase() !== 'CLAUDECODE') env[ad] = deger;
  }
  return env;
}

// stdin'e prompt'u yazar. İç içe bir claude'un kapanması gibi durumlarda EPIPE gelebilir, çökmemeli.
function stdinYaz(cocuk: ChildProcess, metin: string): void {
  const stdin = cocuk.stdin;
  if (stdin === null) return;
  stdin.on('error', () => {});
  try {
    stdin.end(Buffer.from(metin, 'utf8'));
  } catch {
    // yok say
  }
}

export function calistir(s: CalistirGirdisi): { pid: number; bitti: Promise<CalistirSonuc>; iptal(): void } {
  let cocuk: ChildProcess;
  try {
    cocuk = spawn(s.komut.dosya, [...s.komut.onArgs, ...s.args], {
      cwd: s.cwd,
      env: ajanOrtami(),
      windowsHide: true,
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
  } catch {
    return { pid: 0, bitti: Promise.resolve(baslatilamadi()), iptal() {} };
  }

  const pid = cocuk.pid ?? 0;
  const ayirici = new SatirAyirici();
  const mesajKullanimi = new Map<string, Kullanim>();
  const araclar: string[] = [];
  let sessionId: string | null = null;
  let sonuc: SonucBilgisi | null = null;
  let stderr = '';
  let neden: 'zamanAsimi' | 'iptal' | 'guvenlik' | null = null;
  let guvenlikMesaji = '';
  let kota: KotaBilgisi | null = null;
  let bitisZamanlayici: NodeJS.Timeout | undefined;
  let bitti = false;

  function satirIsle(satir: string): void {
    const bilgi = satiriCoz(satir);
    if (bilgi === null) return;
    if (bilgi.assistant !== null) mesajKullanimi.set(bilgi.assistant.id, bilgi.assistant.kullanim);
    if (bilgi.sonuc !== null) sonuc = bilgi.sonuc;
    if (bilgi.init !== undefined && neden === null) {
      const sorun = initKontrol(bilgi.init, s.izinliAraclar);
      if (sorun !== null) {
        neden = 'guvenlik';
        guvenlikMesaji = sorun;
        surecAgaciniKapat(pid);
        return;
      }
    }
    if (bilgi.kota !== undefined) {
      kota = bilgi.kota;
      try {
        s.kota?.(bilgi.kota);
      } catch {
        // dinleyicinin hatası süreç yönetimini bozmasın
      }
    }
    // Güvenlik durdurmasından sonra gelen satırlar işlenmez.
    if (neden === 'guvenlik') return;
    for (const e of bilgi.olaylar) {
      if (e.tur === 'baslangic') sessionId = e.sessionId;
      else if (e.tur === 'arac') araclar.push(e.ad);
      let giden = e;
      if (e.tur === 'sonuc' && bilgi.sonuc !== null) giden = { ...e, kullanim: sonKullanim(bilgi.sonuc) };
      try {
        s.olay(giden);
      } catch {
        // dinleyicinin hatası süreç yönetimini bozmasın
      }
    }
  }

  // Bütçe aşımında result.usage hep 0 gelir, o zaman akıştaki mesajların toplamı kullanılır.
  function sonKullanim(r: SonucBilgisi): Kullanim {
    if (r.subtype === 'error_max_budget_usd' && hepsiSifir(r.kullanim)) return topla(mesajKullanimi.values());
    return r.kullanim;
  }

  let coz: (r: CalistirSonuc) => void = () => {};
  const bittiSozu = new Promise<CalistirSonuc>((c) => {
    coz = c;
  });

  function bitir(kod: number | null): void {
    if (bitti) return;
    bitti = true;
    clearTimeout(zamanlayici);
    clearTimeout(bitisZamanlayici);
    for (const satir of ayirici.bitir()) satirIsle(satir);
    coz(sonucuKur(kod));
  }

  function sonucuKur(kod: number | null): CalistirSonuc {
    const taban: Omit<CalistirSonuc, 'durum' | 'metin'> = { sessionId, araclar, kullanim: sonuc === null ? topla(mesajKullanimi.values()) : sonKullanim(sonuc), maliyetUsd: sonuc === null ? null : sonuc.maliyetUsd };
    if (kota !== null) taban.kota = { durum: kota.durum, sifirlanma: kota.sifirlanma };
    if (neden === 'guvenlik') return { ...taban, durum: 'hata', metin: '', hataMesaji: guvenlikMesaji, guvenlik: true };
    const metin = sonuc === null ? '' : sonuc.metin;
    // Hatasız result satırı geldiyse cevap hazırdır. Süreç sonra asılı kalıp zaman aşımına uğrasa
    // ya da iptal edilse de (örneğin bitmeyen bir hook) cevap ve çıktı dosyası kaybolmaz.
    if (sonuc !== null && !sonuc.hata) return { ...taban, durum: 'bitti', metin };
    if (neden === 'zamanAsimi') {
      return { ...taban, durum: 'zamanAsimi', metin, hataMesaji: 'Görev zaman aşımına uğradı.' };
    }
    if (neden === 'iptal') {
      return { ...taban, durum: 'hata', metin, hataMesaji: 'Görev iptal edildi.' };
    }
    if (sonuc === null) {
      const son = stderr.trim().slice(-HATA_MESAJI_SINIRI);
      return { ...taban, durum: 'hata', metin, hataMesaji: son !== '' ? son : `Claude sonuç vermeden kapandı (çıkış kodu ${kod ?? 'yok'}).` };
    }
    if (sonuc.hata) {
      const hataMesaji = sonuc.subtype === 'error_max_budget_usd' ? 'Görev bütçesi aşıldı.' : 'Claude görevi hata ile bitirdi.';
      return { ...taban, durum: 'hata', metin, hataMesaji };
    }
    return { ...taban, durum: 'bitti', metin };
  }

  const zamanlayici = setTimeout(() => {
    if (bitti) return;
    neden ??= 'zamanAsimi';
    surecAgaciniKapat(pid);
  }, s.zamanAsimiMs);

  cocuk.stdout?.setEncoding('utf8');
  cocuk.stdout?.on('data', (parca: string) => {
    for (const satir of ayirici.ekle(parca)) satirIsle(satir);
  });
  cocuk.stderr?.setEncoding('utf8');
  cocuk.stderr?.on('data', (parca: string) => {
    stderr = (stderr + parca).slice(-STDERR_SINIRI);
  });
  cocuk.on('error', () => {
    // Başlatılamadı (dosya yok vb.). close gelmeyebilir, burada bitir.
    stderr = 'Claude başlatılamadı.';
    bitir(null);
  });
  cocuk.on('exit', (kod) => {
    // Alt süreç boruyu açık tutarsa close gelmeyebilir, kısa bir süre sonra zorla bitir.
    bitisZamanlayici = setTimeout(() => {
      cocuk.stdout?.destroy();
      cocuk.stderr?.destroy();
      bitir(kod);
    }, 2000);
  });
  cocuk.on('close', (kod) => bitir(kod));

  stdinYaz(cocuk, s.stdin);

  return {
    pid,
    bitti: bittiSozu,
    iptal() {
      if (bitti) return;
      neden ??= 'iptal';
      surecAgaciniKapat(pid);
    },
  };
}

function baslatilamadi(): CalistirSonuc {
  return { durum: 'hata', sessionId: null, metin: '', kullanim: sifirKullanim(), maliyetUsd: null, araclar: [], hataMesaji: 'Claude başlatılamadı.' };
}
