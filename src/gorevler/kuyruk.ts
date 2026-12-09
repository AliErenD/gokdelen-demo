// Aynı anda en fazla `sinir()` iş çalıştırır, gerisi sırada bekler. Sınır her seferinde
// yeniden okunur, çünkü ayarlar çalışırken değişebilir.
export class Kuyruk {
  #sinir: () => number;
  #bekleyenler: Array<() => Promise<void>> = [];
  #calisan = 0;
  #duraklamaBitis = 0;
  #zamanlayici: NodeJS.Timeout | null = null;
  #saat: () => number;

  constructor(sinir: () => number, saat: () => number = Date.now) {
    this.#sinir = sinir;
    this.#saat = saat;
  }

  ekle(is: () => Promise<void>): void {
    this.#bekleyenler.push(is);
    this.#ilerlet();
  }

  // Kota yüzünden geri dönen iş sıranın başına girer.
  basaEkle(is: () => Promise<void>): void {
    this.#bekleyenler.unshift(is);
    this.#ilerlet();
  }

  // Verilen zamana kadar yeni iş başlatılmaz. Çalışan işler sürer.
  duraklat(bitis: number): void {
    this.#duraklamaBitis = Math.max(this.#duraklamaBitis, bitis);
    if (this.#zamanlayici !== null) clearTimeout(this.#zamanlayici);
    const kalan = Math.max(0, this.#duraklamaBitis - this.#saat());
    this.#zamanlayici = setTimeout(() => {
      this.#zamanlayici = null;
      this.#ilerlet();
    }, kalan + 50);
    this.#zamanlayici.unref();
  }

  devamEt(): void {
    this.#duraklamaBitis = 0;
    if (this.#zamanlayici !== null) clearTimeout(this.#zamanlayici);
    this.#zamanlayici = null;
    this.#ilerlet();
  }

  get duraklamaBitis(): number | null {
    return this.#duraklamaBitis > this.#saat() ? this.#duraklamaBitis : null;
  }

  get calisan(): number {
    return this.#calisan;
  }

  get bekleyen(): number {
    return this.#bekleyenler.length;
  }

  #ilerlet(): void {
    if (this.#duraklamaBitis > this.#saat()) return;
    while (this.#bekleyenler.length > 0 && this.#calisan < this.#sinirOku()) {
      const is = this.#bekleyenler.shift();
      if (is === undefined) break;
      this.#calisan += 1;
      this.#baslat(is);
    }
  }

  #sinirOku(): number {
    let s = 1;
    try {
      s = this.#sinir();
    } catch {
      // Sınır okunamazsa tek tek çalıştırırız.
    }
    return Number.isFinite(s) && s >= 1 ? Math.floor(s) : 1;
  }

  #baslat(is: () => Promise<void>): void {
    // Hata bir işi bitirir, kuyruğu durdurmaz.
    let sonuc: Promise<void>;
    try {
      sonuc = is();
    } catch {
      sonuc = Promise.resolve();
    }
    sonuc
      .catch(() => {})
      .then(() => {
        this.#calisan -= 1;
        this.#ilerlet();
      });
  }
}
