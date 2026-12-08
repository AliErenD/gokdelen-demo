// Sol şerit: katlar, kat başına çalışan görev sayısı, bugünkü özet.
import { bosalt, el, maliyetMetni, renkGecerli, sayiMetni } from './yardimci.js';

export function binaSeritKur(durum, eylem) {
  const katlar = document.getElementById('katlar');
  const bugunGorev = document.getElementById('bugun-gorev');
  const bugunMaliyet = document.getElementById('bugun-maliyet');
  const baglanti = document.getElementById('baglanti');

  function calisanSayisi(katId) {
    let n = 0;
    for (const g of durum.gorevler.values()) {
      if (g.katId === katId && g.durum === 'calisiyor') n += 1;
    }
    return n;
  }

  function katDugmesi(kat) {
    const aktif = kat.id === durum.katId;
    const n = calisanSayisi(kat.id);
    const renk = el('span', { sinif: 'kat-renk', 'aria-hidden': 'true' });
    if (renkGecerli(kat.renk)) renk.style.setProperty('--renk', kat.renk);
    return el(
      'button',
      {
        type: 'button',
        sinif: aktif ? 'kat aktif' : 'kat',
        'aria-current': aktif ? 'true' : false,
        tikla: () => eylem.katSec(kat.id),
      },
      renk,
      el('span', { sinif: 'kat-ad', metin: kat.ad }),
      n > 0 && el('span', { sinif: 'rozet', metin: sayiMetni(n), title: `${n} görev çalışıyor` }),
    );
  }

  function ciz() {
    bosalt(katlar);
    if (durum.bina !== null) {
      for (const kat of durum.bina.katlar) katlar.append(katDugmesi(kat));
    }
    bugunGorev.textContent = `${sayiMetni(durum.ozet.adet)} görev`;
    bugunMaliyet.textContent = maliyetMetni(durum.ozet.maliyetUsd);
    baglanti.hidden = durum.bagli;
  }

  return { ciz };
}
