// Aynı anda en fazla `sinir()` iş çalıştırır, gerisi sırada bekler. Sınır her seferinde
// yeniden okunur, çünkü ayarlar çalışırken değişebilir.
export class Kuyruk {
  #sinir: () => number;
  #bekleyenler: Array<() => Promise<void>> = [];
  #calisan = 0;

  constructor(sinir: () => number) {
    this.#sinir = sinir;
  }

  ekle(is: () => Promise<void>): void {
    this.#bekleyenler.push(is);
    this.#ilerlet();
  }

  get calisan(): number {
    return this.#calisan;
  }

  get bekleyen(): number {
    return this.#bekleyenler.length;
  }

  #ilerlet(): void {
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
