// Sahte claude.exe. Gerçek Claude'u çağırmadan stream-json satırlarını üretir.
// Davranış SAHTE_SENARYO ortam değişkeniyle seçilir: basarili, yavas, hata, parcali, butce, sonra-asili.
// sonra-asili: başarılı akışı ve result satırını yazar, sonra kapanmadan bekler (asılı kalan bir hook gibi).
// result.result alanına { args, cwd, stdin, claudecode } JSON'u yazılır, testler neyin geçtiğini görür.
// SAHTE_METIN verilirse result.result olarak o döner.
// SAHTE_HATA_AJAN bir ajan adıysa, --agent o ad olan çalıştırma 'hata' senaryosu gibi çöker (panel testleri).
// Satır yapıları gerçek akıştan alındı, içerik uydurmadır.

const senaryo = process.env.SAHTE_SENARYO ?? 'basarili';
const oturum = '11111111-2222-3333-4444-555555555555';

function bekle(ms) {
  return new Promise((coz) => setTimeout(coz, ms));
}

async function stdinOku() {
  const parcalar = [];
  for await (const parca of process.stdin) parcalar.push(parca);
  return Buffer.concat(parcalar).toString('utf8');
}

function kullanim(girdi, yazma, okuma, cikti) {
  return {
    input_tokens: girdi,
    cache_creation_input_tokens: yazma,
    cache_read_input_tokens: okuma,
    output_tokens: cikti,
    service_tier: 'standard',
  };
}

function asistan(id, blok, usage) {
  return {
    type: 'assistant',
    message: { model: 'sahte-model', id, type: 'message', role: 'assistant', content: [blok], usage },
    parent_tool_use_id: null,
    session_id: oturum,
  };
}

function baslangicSatirlari() {
  return [
    { type: 'system', subtype: 'hook_started', hook_id: 'h1', hook_name: 'SessionStart:startup', session_id: oturum },
    { type: 'system', subtype: 'hook_response', hook_id: 'h1', hook_name: 'SessionStart:startup', outcome: 'success', session_id: oturum },
    { type: 'system', subtype: 'init', cwd: process.cwd(), session_id: oturum, tools: ['Read', 'Grep', 'Glob'], mcp_servers: [] },
    { type: 'system', subtype: 'thinking_tokens', estimated_tokens: 50, session_id: oturum },
  ];
}

const U1 = kullanim(2, 100, 10, 7);
const U2 = kullanim(3, 20, 200, 11);

function govdeSatirlari() {
  return [
    asistan('msg_a', { type: 'thinking', thinking: '', signature: 'x' }, U1),
    asistan('msg_a', { type: 'tool_use', id: 'toolu_1', name: 'Read', input: { file_path: 'C:\\Klasor\\notlar.md' } }, U1),
    { type: 'rate_limit_event', rate_limit_info: { status: 'allowed' }, session_id: oturum },
    { type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'icerik' }] }, session_id: oturum },
    asistan('msg_a', { type: 'text', text: 'Sahte cevap' }, U1),
  ];
}

function sonucSatiri(stdin) {
  return {
    type: 'result',
    subtype: 'success',
    is_error: false,
    result: process.env.SAHTE_METIN ?? JSON.stringify({ args: process.argv.slice(2), cwd: process.cwd(), stdin, claudecode: process.env.CLAUDECODE ?? null }),
    session_id: oturum,
    total_cost_usd: 0.0123,
    usage: kullanim(5, 120, 210, 18),
  };
}

function yaz(nesne) {
  process.stdout.write(JSON.stringify(nesne) + '\n');
}

const stdin = await stdinOku();
const ajanIndeksi = process.argv.indexOf('--agent');
const ajanAdi = ajanIndeksi >= 0 ? process.argv[ajanIndeksi + 1] : '';
const ajanCokertir = process.env.SAHTE_HATA_AJAN !== undefined && process.env.SAHTE_HATA_AJAN === ajanAdi;

if (senaryo === 'yavas') {
  yaz(baslangicSatirlari()[2]);
  await bekle(60000);
} else if (senaryo === 'hata' || ajanCokertir) {
  process.stderr.write('sahte hata: bir sey ters gitti\n');
  process.exitCode = 1;
} else if (senaryo === 'butce') {
  for (const s of baslangicSatirlari()) yaz(s);
  yaz(asistan('msg_a', { type: 'thinking', thinking: '', signature: 'x' }, U1));
  yaz(asistan('msg_a', { type: 'tool_use', id: 'toolu_1', name: 'Glob', input: { pattern: '**/*.md' } }, U1));
  yaz(asistan('msg_b', { type: 'text', text: 'Yarim kalan cevap' }, U2));
  yaz({
    type: 'result',
    subtype: 'error_max_budget_usd',
    is_error: true,
    errors: ['Reached maximum budget ($0.01)'],
    terminal_reason: 'budget_exhausted',
    session_id: oturum,
    total_cost_usd: 0.1854885,
    usage: kullanim(0, 0, 0, 0),
  });
  process.exitCode = 1;
} else if (senaryo === 'sonra-asili') {
  for (const s of baslangicSatirlari()) yaz(s);
  for (const s of govdeSatirlari()) yaz(s);
  yaz(sonucSatiri(stdin));
  await bekle(60000);
} else if (senaryo === 'parcali') {
  const satirlar = [...baslangicSatirlari(), ...govdeSatirlari(), sonucSatiri(stdin)];
  for (const s of satirlar) {
    const metin = JSON.stringify(s);
    const yarim = Math.floor(metin.length / 2);
    process.stdout.write(metin.slice(0, yarim));
    await bekle(15);
    process.stdout.write(metin.slice(yarim) + '\n');
    await bekle(5);
    process.stdout.write('JSON olmayan bir satir\n');
  }
} else {
  for (const s of baslangicSatirlari()) yaz(s);
  for (const s of govdeSatirlari()) yaz(s);
  yaz(sonucSatiri(stdin));
}
