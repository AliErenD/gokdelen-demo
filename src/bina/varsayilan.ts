import { win32 } from 'node:path';
import type { Bina } from '../tipler.ts';

// Demo başlangıç binası. `kok` örnek çalışma klasörlerinin köküdür (repo içindeki demo-workspaces).
// Testlerde geçici bir klasör verilir.
export function varsayilanBina(kok: string): Bina {
  const k = (...parca: string[]): string => win32.join(kok, ...parca);
  return {
    surum: 1,
    katlar: [
      {
        id: 'dokuman',
        ad: 'Dokümanlar',
        renk: '#4C7A57',
        odalar: [
          {
            id: 'dokuman-ozet',
            ad: 'Doküman özeti',
            klasorler: [k('docs')],
            calisanlar: ['demo-doc-summarizer'],
          },
        ],
      },
      {
        id: 'operasyon',
        ad: 'Operasyon',
        renk: '#2E86AB',
        odalar: [
          {
            id: 'ops',
            ad: 'SOP ve olaylar',
            klasorler: [
              k('operations', 'sop'),
              k('operations', 'incidents'),
              k('operations', 'checklists'),
              k('operations', 'reports'),
              k('operations', 'vendors'),
            ],
            calisanlar: ['demo-sop-reviewer', 'demo-risk-checker'],
          },
        ],
      },
      {
        id: 'muhendislik',
        ad: 'Mühendislik',
        renk: '#A08A1E',
        odalar: [
          {
            id: 'firmware',
            ad: 'Firmware',
            klasorler: [k('engineering', 'firmware')],
            calisanlar: ['demo-code-reviewer', 'demo-risk-checker'],
          },
          {
            id: 'test-lab',
            ad: 'Test laboratuvarı',
            klasorler: [k('engineering', 'test-reports'), k('engineering', 'test-data')],
            calisanlar: ['demo-risk-checker'],
          },
          {
            id: 'ekip-projesi',
            ad: 'Ekip projesi',
            klasorler: [k('engineering', 'team-project')],
            calisanlar: ['*proje'],
          },
        ],
      },
    ],
    ayarlar: { esZamanliGorev: 2, gorevButcesiUsd: 1.0, zamanAsimiDakika: 15, varsayilanModel: 'sonnet' },
  };
}
