// "Terminalde aç" ve "Çıktı dosyasını göster". İkisi de kabuksuz, argüman dizisiyle süreç
// başlatır; komut satırı metni hiçbir yerde birleştirilmez. Başlatılan pencere Gökdelen'den
// bağımsız yaşar (detached + unref), Gökdelen onu izlemez. Log yazılmaz: yol bu dosyadan dışarı çıkmaz.
// Terminal ajanın oturumunu sürdürmez (--resume yok). Ajanın okuduğu dosyalardaki gizli talimatlar
// konuşma geçmişinde kalabilir; o geçmiş, dosya yazabilen etkileşimli bir oturuma taşınmaz.
import { spawn } from 'node:child_process';
import type { SpawnOptions } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ortamHazirla } from '../claude/calistir.ts';
import { DogrulamaHatasi } from '../sunucu/dogrula.ts';
import { yolOdadaMi } from '../sunucu/yolKontrol.ts';
import { yol } from '../yollar.ts';

export interface CocukSurec {
  unref(): void;
  on(olay: 'error', dinleyici: () => void): unknown;
}

// Testler gerçek pencere açmasın diye süreç başlatıcı dışarıdan verilebilir.
export type Baslatici = (dosya: string, args: string[], secenek: SpawnOptions) => CocukSurec;

export interface Bagimliliklar {
  baslat?: Baslatici;
  wtBul?: () => string | null;
}

function varsayilanBaslatici(dosya: string, args: string[], secenek: SpawnOptions): CocukSurec {
  return spawn(dosya, args, secenek);
}

// wt.exe, WindowsApps altında bir "uygulama yürütme takma adıdır". Node 24'te statSync, existsSync
// ve accessSync bu dosya için hata verir (ölçüldü), bu yüzden klasör listesine bakılır.
function wtKlasordeVar(klasor: string): boolean {
  try {
    return readdirSync(klasor).some((ad) => ad.toLowerCase() === 'wt.exe');
  } catch {
    return false;
  }
}

// Önce PATH, sonra %LOCALAPPDATA%\Microsoft\WindowsApps. Önbellek yoktur.
export function wtBul(): string | null {
  const klasorler = (process.env.PATH ?? '').split(';').filter((k) => k !== '');
  const yerel = process.env.LOCALAPPDATA;
  if (yerel !== undefined && yerel !== '') klasorler.push(join(yerel, 'Microsoft', 'WindowsApps'));
  for (const klasor of klasorler) {
    if (wtKlasordeVar(klasor)) return join(klasor, 'wt.exe');
  }
  return null;
}

// Yeni oturum: her işlem için izin sorulur (manual), internet araçları kapalı.
export function terminalKomutu(g: { cwd: string; claude: string }): { dosya: 'wt.exe'; args: string[] } {
  return { dosya: 'wt.exe', args: ['-d', g.cwd, g.claude, '--permission-mode', 'manual', '--disallowedTools', 'WebFetch,WebSearch'] };
}

// Başlatma hatası (dosya yok vb.) asenkron gelir. Dinleyici yoksa sunucu çökerdi.
function ayirVeBirak(c: CocukSurec): void {
  c.on('error', () => {});
  c.unref();
}

export function terminalAc(g: { cwd: string; claude: string }, b: Bagimliliklar = {}): void {
  // wt.exe ";" karakterini kendi komut ayırıcısı sayar, bu yüzden yolda kabul edilmez.
  if (g.cwd.includes(';') || g.claude.includes(';')) {
    throw new DogrulamaHatasi('Klasör ya da Claude yolunda ";" var, terminal açılamaz.');
  }
  const wt = (b.wtBul ?? wtBul)();
  if (wt === null) throw new DogrulamaHatasi('Windows Terminal (wt.exe) bulunamadı.');
  const komut = terminalKomutu(g);
  const baslat = b.baslat ?? varsayilanBaslatici;
  let cocuk: CocukSurec;
  try {
    cocuk = baslat(wt, komut.args, { shell: false, detached: true, stdio: 'ignore', env: ortamHazirla() });
  } catch {
    throw new DogrulamaHatasi('Windows Terminal başlatılamadı.', 500);
  }
  ayirVeBirak(cocuk);
}

// Yalnız ciktilar klasörünün içindeki var olan dosyalar gösterilir.
export function gezgindeGoster(dosya: string, b: Bagimliliklar = {}): void {
  const ciktilar = { id: 'ciktilar', ad: 'Çıktılar', klasorler: [yol('ciktilar')], calisanlar: [] };
  const cozulmus = yolOdadaMi(dosya, ciktilar);
  if (cozulmus === null) throw new DogrulamaHatasi('Çıktı dosyası bulunamadı.');
  const explorer = join(process.env.SystemRoot ?? 'C:\\Windows', 'explorer.exe');
  const baslat = b.baslat ?? varsayilanBaslatici;
  let cocuk: CocukSurec;
  try {
    // Ölçüldü: Node'un kendi tırnaklaması ("/select,yol") virgül ya da boşluk içeren yolda Gezgin'i
    // Belgeler klasörüne açar. /select,"yol" biçimi doğru dosyayı seçer; bunun için argümanlar
    // olduğu gibi geçer. Windows yolunda " karakteri olamaz, tırnak içine almak güvenlidir.
    cocuk = baslat(explorer, [`/select,"${cozulmus}"`], { shell: false, detached: true, stdio: 'ignore', windowsVerbatimArguments: true });
  } catch {
    throw new DogrulamaHatasi('Gezgin başlatılamadı.', 500);
  }
  ayirVeBirak(cocuk);
}
