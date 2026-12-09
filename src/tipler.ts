export type GorevDurumu = 'sirada' | 'calisiyor' | 'bitti' | 'hata' | 'kesildi';
export interface Ayarlar { esZamanliGorev: number; gorevButcesiUsd: number; zamanAsimiDakika: number; varsayilanModel: string; claudeYolu?: string; }
export interface Oda { id: string; ad: string; klasorler: string[]; calisanlar: string[]; }   // "*proje" özel değer
export interface Kat { id: string; ad: string; renk: string; odalar: Oda[]; }
export interface Bina { surum: 1; katlar: Kat[]; ayarlar: Ayarlar; }
export interface Calisan { ad: string; aciklama: string; kaynak: string; dosya: string; model?: string; }  // kaynak: "genel" ya da klasör adı
export interface Kullanim { girdi: number; cikti: number; onbellekYazma: number; onbellekOkuma: number; }
export type AkisOlayi =
  | { tur: 'baslangic'; sessionId: string }
  | { tur: 'arac'; ad: string; ozet: string }
  | { tur: 'metin'; metin: string }
  | { tur: 'sonuc'; metin: string; hata: boolean; kullanim: Kullanim; maliyetUsd: number | null };
// kota: akıştaki son rate_limit_event. guvenlik: init kontrolü süreci durdurduysa true.
export interface CalistirSonuc { durum: 'bitti' | 'hata' | 'zamanAsimi'; sessionId: string | null; metin: string; kullanim: Kullanim; maliyetUsd: number | null; araclar: string[]; hataMesaji?: string; kota?: { durum: string; sifirlanma: number | null }; guvenlik?: boolean; }
export interface Gorev { id: string; katId: string; odaId: string; calisan: string; baslik: string; metin: string; durum: GorevDurumu; sessionId: string | null; cwd: string; model: string; kullanim: Kullanim; maliyetUsd: number | null; araclar: string[]; sonuc: string; ciktiDosyasi: string | null; olusturma: number; baslama: number | null; bitis: number | null; ustGorevId: string | null; panelId: string | null; }
// uyeler: üyeler çalışıyor. ozet: özet görevi çalışıyor. bitti: dosya yazıldı.
export type PanelDurumu = 'uyeler' | 'ozet' | 'bitti';
// ozetGorevId özet görevini işaretler. Üyeler, panelId taşıyan ve ustGorevId'si boş olan diğer görevlerdir.
export interface Panel { id: string; katId: string; odaId: string; baslik: string; ozetleyici: string; ciktiDosyasi: string; olusturma: number; durum: PanelDurumu; ozetGorevId: string | null; }
