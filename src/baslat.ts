import { spawn } from 'node:child_process';
import { existsSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { klasorleriHazirla, yol } from './yollar.ts';
import { anahtarUret } from './sunucu/guvenlik.ts';
import { sunucuKur, sunucuLogu } from './sunucu/http.ts';
import type { Rota } from './sunucu/http.ts';
import { BinaHatasi, binaOku } from './bina/depo.ts';
import { binaRotalari } from './sunucu/rotalar/bina.ts';
import { calisanRotalari } from './sunucu/rotalar/calisanlar.ts';
import { dosyaRotalari } from './sunucu/rotalar/dosyalar.ts';
import { evrenRotalari } from './sunucu/rotalar/evren.ts';
import { gorevRotalari } from './sunucu/rotalar/gorevler.ts';
import { hafizaRotalari } from './sunucu/rotalar/hafiza.ts';
import { izlemeRotalari } from './sunucu/rotalar/izleme.ts';
import { kuralRotalari } from './sunucu/rotalar/kurallar.ts';
import { olayRotalari } from './sunucu/rotalar/olaylar.ts';
import { panelRotalari } from './sunucu/rotalar/paneller.ts';
import { yedekRotalari } from './sunucu/rotalar/yedek.ts';
import { claudeBul } from './claude/bul.ts';
import { dbAc } from './gorevler/db.ts';
import { servisKur } from './gorevler/servis.ts';
import { panelKur } from './toplanti/panel.ts';

function oturumSil(): void {
  const dosya = yol('veri', 'oturum.json');
  try {
    // Başka bir sunucu dosyayı yenilemişse onun kaydını silmeyiz.
    const kayit = JSON.parse(readFileSync(dosya, 'utf8')) as { pid?: number };
    if (kayit.pid === process.pid) unlinkSync(dosya);
  } catch {
    // Dosya zaten yok ya da okunamıyor.
  }
}

function edgeYoluBul(): string | null {
  const adaylar = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const yolAday of adaylar) {
    if (existsSync(yolAday)) return yolAday;
  }
  return null;
}

function tarayiciAc(adres: string): void {
  if (process.env.GOKDELEN_TARAYICI === '0') return;
  const edge = process.env.GOKDELEN_TARAYICI_MOD === 'sekme' ? null : edgeYoluBul();
  if (edge !== null) {
    // Windows 11 Edge uygulama modu: adres çubuksuz temiz masaüstü penceresi. Uygulamaya ait ayrı
    // profil: kullanıcının Edge eklentileri bu pencereyi ve adresteki oturum anahtarını görmez.
    const profil = yol('tarayici-profili');
    const app = spawn(edge, [`--app=${adres}`, '--window-size=1440,920', `--user-data-dir=${profil}`, '--no-first-run', '--no-default-browser-check'], { detached: true, stdio: 'ignore' });
    app.on('error', () => {
      const yedek = spawn('cmd', ['/c', 'start', '', adres], { detached: true, stdio: 'ignore', windowsHide: true });
      yedek.on('error', () => sunucuLogu('tarayici-acilamadi'));
      yedek.unref();
    });
    app.unref();
    return;
  }
  // Boş "" başlık içindir: start, tırnaklı ilk argümanı pencere başlığı sanır.
  const cocuk = spawn('cmd', ['/c', 'start', '', adres], { detached: true, stdio: 'ignore', windowsHide: true });
  cocuk.on('error', () => sunucuLogu('tarayici-acilamadi'));
  cocuk.unref();
}

async function main(): Promise<void> {
  klasorleriHazirla();
  // Bina dosyası bozuksa sunucu açılmaz. Bu noktada oturum.json henüz yazılmadı.
  binaOku();
  const depo = dbAc(yol('veri', 'gokdelen.db'));
  const servis = servisKur({
    depo,
    // Claude her görevde yeniden aranır: yol ya da eklenti sürümü çalışırken değişebilir.
    komutBul: () => {
      try {
        const dosya = claudeBul(binaOku().ayarlar);
        return dosya === null ? null : { dosya, onArgs: [] };
      } catch {
        return null;
      }
    },
  });
  const panel = panelKur({ depo, servis });
  // Önceki oturumdan calisiyor ya da sirada kalan görevler, sunucu açılmadan önce kesildi olur.
  servis.acilistaKesilenleriIsaretle();
  const rotalar: Rota[] = [...binaRotalari, ...calisanRotalari, ...dosyaRotalari, ...gorevRotalari({ servis, depo }), ...hafizaRotalari, ...kuralRotalari, ...olayRotalari, ...panelRotalari({ panel }), ...yedekRotalari, ...evrenRotalari({ servis, depo }), ...izlemeRotalari({ depo, esZamanliSinir: () => binaOku().ayarlar.esZamanliGorev, kota: servis.kotaDurumu })];
  const anahtar = anahtarUret();
  const publicKlasoru = fileURLToPath(new URL('../public', import.meta.url));
  const varliklarKlasoru = fileURLToPath(new URL('../varliklar', import.meta.url));
  const sunucu = await sunucuKur({ rotalar, anahtar, publicKlasoru, varliklarKlasoru });

  // Anahtar yalnız bu dosyada ve tarayıcı adresinde durur. Konsola ya da loga yazılmaz.
  writeFileSync(
    yol('veri', 'oturum.json'),
    JSON.stringify({ port: sunucu.port, anahtar, pid: process.pid }, null, 2) + '\n',
    'utf8',
  );

  const kapan = (): void => {
    servis.hepsiniDurdur();
    oturumSil();
    process.exit(0);
  };
  process.on('SIGINT', kapan);
  process.on('SIGTERM', kapan);
  process.on('SIGHUP', kapan); // Windows'ta konsol penceresi kapanınca gelir
  process.on('SIGBREAK', kapan); // Ctrl+Break
  process.on('exit', oturumSil);

  sunucuLogu('basladi', `port=${sunucu.port}`);
  console.log(`Gökdelen çalışıyor: http://127.0.0.1:${sunucu.port}/ (kapatmak için bu pencereyi kapatın)`);
  tarayiciAc(`http://127.0.0.1:${sunucu.port}/#anahtar=${anahtar}`);
}

main().catch((e: unknown) => {
  if (e instanceof BinaHatasi) {
    sunucuLogu('bina-hatasi', e.message);
    console.error(`Gökdelen açılamadı: ${e.message}`);
    console.error(`Bina dosyası: ${e.dosya}`);
    for (const h of e.hatalar.slice(0, 10)) console.error(`  - ${h}`);
    console.error('Dosyayı düzeltip yeniden başlatın. Dosyanın içeriği değiştirilmedi.');
    process.exit(1);
  }
  sunucuLogu('baslatma-hatasi', e instanceof Error ? e.name : 'bilinmeyen');
  console.error('Gökdelen açılamadı. Ayrıntı log\\sunucu.log dosyasında.');
  process.exit(1);
});
