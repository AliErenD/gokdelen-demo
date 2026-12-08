import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Geçici bir veri kökü açar ve GOKDELEN_EV'i ona çevirir. temizle() hem klasörü siler
// hem ortam değişkenini eski haline getirir.
export function geciciEv(): { kok: string; temizle(): void } {
  const onceki = process.env.GOKDELEN_EV;
  const kok = mkdtempSync(join(tmpdir(), 'gokdelen-test-'));
  process.env.GOKDELEN_EV = kok;
  return {
    kok,
    temizle() {
      if (onceki === undefined) delete process.env.GOKDELEN_EV;
      else process.env.GOKDELEN_EV = onceki;
      rmSync(kok, { recursive: true, force: true });
    },
  };
}
