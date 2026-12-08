import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

// Uygulama verisinin kökü. Testlerde GOKDELEN_EV ile geçici klasöre çevrilir.
export function evKlasoru(): string {
  const ev = process.env.GOKDELEN_EV;
  if (ev !== undefined && ev !== '') return ev;
  const yerel = process.env.LOCALAPPDATA;
  if (yerel === undefined || yerel === '') {
    throw new Error('LOCALAPPDATA tanımlı değil ve GOKDELEN_EV verilmemiş.');
  }
  return join(yerel, 'gokdelen');
}

export function yol(...parcalar: string[]): string {
  return join(evKlasoru(), ...parcalar);
}

export function klasorleriHazirla(): void {
  for (const alt of [['bina', 'katlar'], ['bina', 'kurallar'], ['veri'], ['ciktilar'], ['log']]) {
    mkdirSync(yol(...alt), { recursive: true });
  }
}
