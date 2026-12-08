import { istemciEkle } from '../sse.ts';
import type { Rota } from '../http.ts';

// Anahtar kontrolü http.ts'te /api/* için zaten yapılır. GET olduğu için sorgu parametresi kabul edilir.
export const olayRotalari: Rota[] = [
  {
    yontem: 'GET',
    desen: /^\/api\/olaylar$/,
    isle: async (ctx) => {
      istemciEkle(ctx.res);
    },
  },
];
