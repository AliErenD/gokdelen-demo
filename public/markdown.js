// Güvenli Markdown okuyucu: yalnız createElement ve textContent kullanır,
// düz metni başlık, kalın vurgu, satır içi kod, liste ve kod bloğuna dönüştürür.

function satirIciEkle(hedef, metin) {
  const desen = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let imlec = 0;
  for (const es of metin.matchAll(desen)) {
    const bas = es.index ?? 0;
    if (bas > imlec) hedef.append(metin.slice(imlec, bas));
    const parca = es[0];
    if (parca.startsWith('**') && parca.endsWith('**')) {
      const s = document.createElement('strong');
      s.textContent = parca.slice(2, -2);
      hedef.append(s);
    } else if (parca.startsWith('`') && parca.endsWith('`')) {
      const c = document.createElement('code');
      c.className = 'md-satir-kod';
      c.textContent = parca.slice(1, -1);
      hedef.append(c);
    }
    imlec = bas + parca.length;
  }
  if (imlec < metin.length) hedef.append(metin.slice(imlec));
}

export function markdownCiz(kap, hamMetin) {
  kap.replaceChildren();
  const satirlar = String(hamMetin || '').replaceAll('\r\n', '\n').split('\n');
  let kodAcik = false;
  let kodSatirlari = [];
  let liste = null;
  let listeTuru = null;

  function listeyiKapat() {
    if (liste !== null) {
      kap.append(liste);
      liste = null;
      listeTuru = null;
    }
  }

  for (const satir of satirlar) {
    if (satir.trim().startsWith('```')) {
      listeyiKapat();
      if (kodAcik) {
        const pre = document.createElement('pre');
        pre.className = 'md-kod';
        const code = document.createElement('code');
        code.textContent = kodSatirlari.join('\n');
        pre.append(code);
        kap.append(pre);
        kodAcik = false;
        kodSatirlari = [];
      } else {
        kodAcik = true;
        kodSatirlari = [];
      }
      continue;
    }
    if (kodAcik) {
      kodSatirlari.push(satir);
      continue;
    }
    const kirp = satir.trim();
    if (kirp === '') {
      listeyiKapat();
      continue;
    }
    if (/^-{3,}$/.test(kirp)) {
      listeyiKapat();
      kap.append(document.createElement('hr'));
      continue;
    }
    const baslikEs = /^(#{1,4})\s+(.*)$/.exec(kirp);
    if (baslikEs !== null) {
      listeyiKapat();
      const seviye = Math.min(4, Math.max(2, baslikEs[1].length + 1));
      const h = document.createElement(`h${seviye}`);
      h.className = 'md-baslik';
      satirIciEkle(h, baslikEs[2]);
      kap.append(h);
      continue;
    }
    const maddeEs = /^[-*]\s+(.*)$/.exec(kirp);
    const siraEs = /^\d+\.\s+(.*)$/.exec(kirp);
    if (maddeEs !== null || siraEs !== null) {
      const yeniTur = maddeEs !== null ? 'ul' : 'ol';
      if (liste === null || listeTuru !== yeniTur) {
        listeyiKapat();
        liste = document.createElement(yeniTur);
        liste.className = 'md-liste';
        listeTuru = yeniTur;
      }
      const li = document.createElement('li');
      satirIciEkle(li, (maddeEs ?? siraEs)[1]);
      liste.append(li);
      continue;
    }
    listeyiKapat();
    const p = document.createElement('p');
    p.className = 'md-paragraf';
    satirIciEkle(p, kirp);
    kap.append(p);
  }
  listeyiKapat();
  if (kodAcik && kodSatirlari.length > 0) {
    const pre = document.createElement('pre');
    pre.className = 'md-kod';
    const code = document.createElement('code');
    code.textContent = kodSatirlari.join('\n');
    pre.append(code);
    kap.append(pre);
  }
}
