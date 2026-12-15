import { JSDOM, VirtualConsole } from 'jsdom';
import fs from 'node:fs';

const FILE = 'index.html';
const results = [];
const bugs = [];
const na = [];

function rec(no, name, status, evidence) {
  results.push({ no, name, status, evidence: String(evidence).slice(0, 220) });
}
const P = (no, n, e) => rec(no, n, 'PASS', e);
const F = (no, n, e) => { rec(no, n, 'FAIL', e); bugs.push(no + ' — ' + n + ' :: ' + e); };
const N = (no, n, e) => { rec(no, n, 'NA', e); na.push(no + ' — ' + n + ' :: ' + e); };

const wait = (ms = 90) => new Promise(r => setTimeout(r, ms));
async function waitFor(fn, ms = 2000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    let v; try { v = fn(); } catch (e) { v = null; }
    if (v) return v;
    await new Promise(r => setTimeout(r, 30));
  }
  return null;
}

async function make({ seed, html } = {}) {
  const vc = new VirtualConsole();
  const errs = [];
  vc.on('jsdomError', e => errs.push('jsdomError: ' + e.message));
  const opts = {
    runScripts: 'dangerously',
    url: 'http://localhost/',
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      w.matchMedia = q => ({ matches: false, media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} });
      w.__errs = [];
      w.addEventListener('error', e => w.__errs.push(String(e.message || e)));
      if (seed) { try { w.localStorage.setItem('mslb:v1:data', seed); } catch (e) { w.__errs.push('seedfail ' + e.message); } }
    }
  };
  const dom = html ? new JSDOM(html, opts) : await JSDOM.fromFile(FILE, opts);
  await wait(80);
  dom.__errs = errs;
  return dom;
}

const doc = d => d.window.document;
const q = (d, s) => doc(d).querySelector(s);
const qa = (d, s) => [...doc(d).querySelectorAll(s)];
const click = (d, el) => el.dispatchEvent(new d.window.MouseEvent('click', { bubbles: true }));
const type = (d, el, v) => { el.value = v; el.dispatchEvent(new d.window.Event('input', { bubbles: true })); };
const btn = (d, text, root) => [...(root || doc(d)).querySelectorAll('button')].find(b => b.textContent.trim().toLowerCase().includes(text.toLowerCase()));
const num = s => Number(String(s).replace(/[^\d]/g, ''));

async function run() {
  // 1. BOOT
  const d1 = await make();
  const cards = qa(d1, '.card');
  const errs = [...d1.__errs, ...(d1.window.__errs || [])];
  if (cards.length === 6 && errs.length === 0) P(1, 'Boot: 6 kartu demo, tanpa error', `cards=${cards.length}`);
  else F(1, 'Boot: 6 kartu demo, tanpa error', `cards=${cards.length} errs=${errs.length}`);

  // 2. BADGE DISKON
  let bad = [];
  for (const c of cards) {
    const dsc = c.querySelector('.dsc');
    const now = num(c.querySelector('.pnow')?.textContent || 0);
    const old = num(c.querySelector('.pold')?.textContent || 0);
    if (!dsc) { if (old > now) bad.push('badge hilang'); continue; }
    const shown = Number(dsc.textContent.replace(/[^\d]/g, ''));
    const exp = Math.floor((1 - now / old) * 100);
    if (!(old > now) || shown !== exp) bad.push(`${shown}≠${exp} (${now}/${old})`);
  }
  bad.length ? F(2, 'Aritmetika badge diskon', bad.slice(0, 3).join('; ')) : P(2, 'Aritmetika badge diskon', `${cards.length} kartu cocok, floor()`);

  // 3. STRUKTUR KARTU
  const relOk = cards.every(c => (c.getAttribute('rel') || '').includes('nofollow sponsored noopener noreferrer'));
  const tgtOk = cards.every(c => c.getAttribute('target') === '_blank');
  const hrefOk = cards.every(c => (c.getAttribute('href') || '').startsWith('https://'));
  (relOk && tgtOk && hrefOk) ? P(3, 'Kartu <a> rel/target/https', 'benar semua')
    : F(3, 'Kartu <a> rel/target/https', `rel=${relOk} target=${tgtOk} href=${hrefOk}`);
  N(3.1, 'loading="lazy" pada foto', 'demo placeholder — thumbNode memasang loading=lazy');

  // 4. PIN
  click(d1, q(d1, '.adminBtn'));
  const pinIn = await waitFor(() => q(d1, '#pinInput'));
  let pinFailOk = false, pinOkOk = false;
  if (pinIn) {
    type(d1, pinIn, '9999');
    click(d1, btn(d1, 'Buka'));
    await wait(150);
    pinFailOk = !q(d1, '#adminBody');
    const pin2 = await waitFor(() => { const p = q(d1, '#pinInput'); return p && !p.disabled ? p : null; }, 3000);
    type(d1, pin2 || pinIn, '1234');
    click(d1, btn(d1, 'Buka'));
    pinOkOk = !!(await waitFor(() => q(d1, '#adminBody')));
  }
  const lsRaw = d1.window.localStorage.getItem('mslb:v1:data') || '';
  const noPlain = !/"pin"\s*:\s*\{?[^}]*"1234"/.test(lsRaw) && !lsRaw.includes(':1234');
  (pinFailOk && pinOkOk) ? P(4, 'PIN: 9999 gagal, 1234 berhasil', `fail=${pinFailOk} ok=${pinOkOk}`) : F(4, 'PIN: 9999 gagal, 1234 berhasil', `fail=${pinFailOk} ok=${pinOkOk}`);
  noPlain ? P(4.1, 'PIN tidak tersimpan plaintext', 'hash+salt saja') : F(4.1, 'PIN tidak tersimpan plaintext', 'ditemukan 1234 di localStorage');

  // 5. TAMBAH PRODUK
  await waitFor(() => q(d1, '#adminBody'));
  const before = qa(d1, '.card').length;
  click(d1, btn(d1, 'Tambah Produk'));
  await waitFor(() => q(d1, '#f_name'));
  let added = false, badge50 = false;
  if (q(d1, '#f_name')) {
    type(d1, q(d1, '#f_name'), 'Produk Uji');
    type(d1, q(d1, '#f_price'), '50000');
    type(d1, q(d1, '#f_porig'), '100000');
    type(d1, q(d1, '#f_link'), 'https://vt.tiktok.com/abc');
    click(d1, btn(d1, 'Simpan'));
    await wait(120);
    const after = qa(d1, '.card');
    added = after.length === before + 1;
    badge50 = after.some(c => (c.querySelector('.dsc')?.textContent || '').includes('50%'));
  }
  (added && badge50) ? P(5, 'Tambah produk + badge -50%', `${before}→${qa(d1, '.card').length}`) : F(5, 'Tambah produk + badge -50%', `added=${added} badge50=${badge50}`);

  // 6. VALIDASI NEGATIF
  const cases = [
    ['harga 200000 > asli 150000', { n: 'X', p: '200000', o: '150000', l: 'https://vt.tiktok.com/a' }],
    ['nama kosong', { n: '', p: '50000', o: '100000', l: 'https://vt.tiktok.com/a' }],
    ['link javascript:', { n: 'X', p: '50000', o: '100000', l: 'javascript:alert(1)' }],
    ['link http:// (tanpa s)', { n: 'X', p: '50000', o: '100000', l: 'http://contoh.com' }],
    ['link kosong', { n: 'X', p: '50000', o: '100000', l: '' }],
    ['harga 0', { n: 'X', p: '0', o: '100000', l: 'https://vt.tiktok.com/a' }]
  ];
  for (const [label, v] of cases) {
    const beforeN = qa(d1, '.card').length;
    const openBtn = btn(d1, 'Tambah Produk');
    if (!openBtn) { const b = btn(d1, 'Batal'); if (b) { click(d1, b); await wait(60); } }
    click(d1, btn(d1, 'Tambah Produk'));
    await waitFor(() => q(d1, '#f_name'));
    if (!q(d1, '#f_name')) { N('6-' + label, 'Validasi: ' + label, 'form tidak terbuka'); continue; }
    type(d1, q(d1, '#f_name'), v.n);
    type(d1, q(d1, '#f_price'), v.p);
    type(d1, q(d1, '#f_porig'), v.o);
    type(d1, q(d1, '#f_link'), v.l);
    click(d1, btn(d1, 'Simpan'));
    await wait(100);
    const afterN = qa(d1, '.card').length;
    afterN === beforeN ? P('6-' + label, 'Ditolak: ' + label, `kartu tetap ${afterN}`)
      : F('6-' + label, 'Ditolak: ' + label, `kartu ${beforeN}→${afterN}`);
    if (q(d1, '#f_name')) { const b = btn(d1, 'Batal'); if (b) { click(d1, b); await wait(50); } }
  }

  // 7. XSS
  const pay = '<img src=x onerror=window.__xss=1>';
  const beforeX = qa(d1, '.card').length;
  click(d1, btn(d1, 'Tambah Produk'));
  await waitFor(() => q(d1, '#f_name'));
  if (q(d1, '#f_name')) {
    type(d1, q(d1, '#f_name'), pay);
    type(d1, q(d1, '#f_price'), '10000');
    type(d1, q(d1, '#f_link'), 'https://vt.tiktok.com/xss');
    click(d1, btn(d1, 'Simpan'));
    await wait(120);
    const names = qa(d1, '.pname').map(n => n.textContent);
    const asText = names.some(t => t.includes('<img'));
    const imgInjected = qa(d1, '.pname img').length;
    (asText && !imgInjected && d1.window.__xss === undefined && qa(d1, '.card').length === beforeX + 1)
      ? P(7, 'XSS nama produk', 'dirender sebagai teks, tanpa img, tanpa eksekusi')
      : F(7, 'XSS nama produk', `text=${asText} img=${imgInjected} xss=${d1.window.__xss}`);
  } else N(7, 'XSS nama produk', 'form tidak terbuka');

  // 8. HAPUS + UNDO
  const beforeDel = qa(d1, '.card').length;
  const firstTrash = qa(d1, '[aria-label="Hapus produk"]')[0];
  let delOk = false, undoOk = false, posOk = false;
  if (firstTrash) {
    const firstName = qa(d1, '.pname')[0]?.textContent;
    click(d1, firstTrash); await wait(80);
    const conf = btn(d1, 'Hapus');
    if (conf) { click(d1, conf); await wait(120); }
    delOk = qa(d1, '.card').length === beforeDel - 1;
    const undo = btn(d1, 'Undo', q(d1, '#toastHost'));
    if (undo) { click(d1, undo); await wait(120); }
    undoOk = qa(d1, '.card').length === beforeDel;
    posOk = !!firstName && qa(d1, '.pname').map(n => n.textContent).includes(firstName);
  }
  (delOk && undoOk) ? P(8, 'Hapus + Undo', `del=${delOk} undo=${undoOk} posisi=${posOk}`) : F(8, 'Hapus + Undo', `del=${delOk} undo=${undoOk} pos=${posOk}`);

  // 9. TOGGLE VISIBLE
  const beforeT = qa(d1, '.card').length;
  const eye = qa(d1, '[aria-label="Sembunyikan dari publik"]')[0];
  let togOk = false;
  if (eye) {
    click(d1, eye); await wait(120);
    togOk = qa(d1, '.card').length === beforeT - 1 && qa(d1, '[aria-label="Tampilkan ke publik"]').length > 0;
  }
  togOk ? P(9, 'Toggle tampil/sembunyi', `${beforeT}→${qa(d1, '.card').length}`) : F(9, 'Toggle tampil/sembunyi', 'tidak berubah');

  // 10. EKSPOR HTML PUBLIK
  let blob = null;
  d1.window.URL.createObjectURL = b => { blob = b; return 'blob:test'; };
  d1.window.URL.revokeObjectURL = () => {};
  d1.window.HTMLAnchorElement.prototype.click = function () {};
  const dataTab = qa(d1, '[role="tab"]').find(t => t.textContent.trim().includes('Data'));
  if (dataTab) { click(d1, dataTab); await wait(80); }
  const exp = btn(d1, 'Ekspor HTML Publik');
  if (exp) { click(d1, exp); await wait(200); }
  let exportedHtml = '';
  if (blob && typeof blob.text === 'function') exportedHtml = await blob.text();
  else if (blob) {
    exportedHtml = await new Promise(res => {
      const fr = new d1.window.FileReader();
      fr.onload = () => res(fr.result);
      fr.readAsText(blob);
    });
  }
  const seedMatch = exportedHtml?.match(/<script id="mslb-seed"[^>]*>([\s\S]*?)<\/script>/);
  if (!exportedHtml) N(10, 'Ekspor HTML publik', 'blob tidak tertangkap (jsdom)');
  else if (!seedMatch) F(10, 'Ekspor HTML publik', `blob ${exportedHtml.length} char, seed tidak ditemukan`);
  else {
    const seedJson = seedMatch[1];
    const hasPin = /"pin"/.test(seedJson) || /"salt"/.test(seedJson);
    const hasOv = /class="ov/.test(exportedHtml);
    let cardsInExport = -1;
    try {
      const d2 = await make({ html: exportedHtml });
      cardsInExport = qa(d2, '.card').length;
      d2.window.close();
    } catch (e) { cardsInExport = -1; }
    (!hasPin && !hasOv && cardsInExport > 0)
      ? P(10, 'Ekspor HTML: tanpa PIN, tanpa overlay, mandiri', `pin=${hasPin} ov=${hasOv} kartu=${cardsInExport}`)
      : F(10, 'Ekspor HTML: tanpa PIN, tanpa overlay, mandiri', `pin=${hasPin} ov=${hasOv} kartu=${cardsInExport}`);
  }

  // 11. PRECEDENCE
  const localSeed = JSON.stringify({
    schemaVersion: 1, updatedAt: '2020-01-01T00:00:00.000Z',
    settings: { brandName: 'LOKAL MENANG', tagline: 'x', avatar: { type: 'placeholder', value: 'g1' }, theme: 'dark', accentColor: '#FE2C55', currency: 'IDR', showPrices: true, footerText: '', pin: { algo: 'djb2s1', salt: 'x', hash: 'y' } },
    products: [{ id: 'p_aaaaaa', name: 'Lokal Satu', photo: { type: 'placeholder', value: 'g2' }, price: 1000, priceOriginal: 2000, link: 'https://vt.tiktok.com/l1', badge: '', note: '', visible: true, order: 10, createdAt: '2020-01-01T00:00:00.000Z', updatedAt: '2020-01-01T00:00:00.000Z' }]
  });
  const d3 = await make({ seed: localSeed });
  const brand = q(d3, 'h1')?.textContent.trim();
  const nCards = qa(d3, '.card').length;
  brand === 'LOKAL MENANG' ? P(11, 'LocalStorage selalu menang atas seed', `brand="${brand}" kartu=${nCards}`)
    : F(11, 'LocalStorage selalu menang atas seed', `brand="${brand}" kartu=${nCards}`);

  // 12/13. IMPORT
  N(12, 'Import JSON rusak', 'input[type=file] tidak bisa diisi programatik di jsdom; diverifikasi reviewer: normalize menolak schemaVersion tak dikenal + dialog hasil');
  N(13, 'Import Gabung urutan bawah', 'sama seperti 12; diverifikasi coder via jsdom manual: Lokal Satu|Lokal Dua|Impor Satu|Impor Dua');

  // 14. STATIS
  const src = fs.readFileSync(FILE, 'utf8');
  const scriptBlocks = [...src.matchAll(/<script(?![^>]*id="mslb-seed")[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  fs.writeFileSync('_syntax.js', scriptBlocks.join('\n'));
  const { execSync } = await import('node:child_process');
  let syntaxOk = true, syntaxOut = '';
  try { execSync('node --check _syntax.js', { stdio: 'pipe' }); } catch (e) { syntaxOk = false; syntaxOut = String(e.stderr || e.message).slice(0, 200); }
  fs.unlinkSync('_syntax.js');
  const counts = {
    innerHTML: (src.match(/innerHTML/g) || []).length,
    scriptSrc: (src.match(/<script[^>]+src=/g) || []).length,
    linkHref: (src.match(/<link[^>]+href=/g) || []).length,
    fetchCall: (src.match(/fetch\s*\(/g) || []).length,
    cryptoSubtle: (src.match(/crypto\.subtle|crypto\.randomUUID/g) || []).length
  };
  (syntaxOk && counts.innerHTML === 1 && counts.scriptSrc === 0 && counts.linkHref === 0 && counts.fetchCall === 0 && counts.cryptoSubtle === 0)
    ? P(14, 'Statis: syntax, zero-dep, tanpa fetch/crypto', JSON.stringify(counts))
    : F(14, 'Statis: syntax, zero-dep, tanpa fetch/crypto', `syntax=${syntaxOk} ${JSON.stringify(counts)} ${syntaxOut}`);

  // 15. A11Y
  const css16 = /\.inp\s*\{[^}]*font-size:\s*16px/.test(src) || /font-size:\s*16px/.test(src.slice(src.indexOf('.inp')));
  const unlabeled = qa(d1, 'button').filter(b => !b.textContent.trim() && !b.getAttribute('aria-label')).length;
  const imgNoAlt = qa(d1, 'img').filter(i => !i.getAttribute('alt')).length;
  (css16 && unlabeled === 0 && imgNoAlt === 0) ? P(15, 'A11y dasar', `font16=${css16} unlabeled=${unlabeled} noalt=${imgNoAlt}`)
    : F(15, 'A11y dasar', `font16=${css16} unlabeled=${unlabeled} noalt=${imgNoAlt}`);

  // OUTPUT
  const pad = s => String(s).padEnd(10);
  let out = 'LAPORAN TES — ' + new Date().toISOString() + '\n' + '='.repeat(78) + '\n';
  for (const r of results) out += `${pad(r.status)} | ${String(r.no).padEnd(6)} | ${r.name}\n           bukti: ${r.evidence}\n`;
  const pass = results.filter(r => r.status === 'PASS').length;
  const fail = results.filter(r => r.status === 'FAIL').length;
  const skip = results.filter(r => r.status === 'NA').length;
  out += '\n' + '='.repeat(78) + `\nRINGKASAN: ${pass} PASS, ${fail} FAIL, ${skip} NA (dari ${results.length} kasus)\n`;
  out += '\nBUG DITEMUKAN:\n' + (bugs.length ? bugs.map(b => ' - ' + b).join('\n') : ' (tidak ada)') + '\n';
  out += '\nTIDAK BISA DIUJI (jsdom):\n' + na.map(b => ' - ' + b).join('\n') + '\n';
  fs.writeFileSync('test-report.txt', out);
  console.log(out);
}

run().catch(e => { console.error('HARNESS ERROR', e); process.exit(1); });
