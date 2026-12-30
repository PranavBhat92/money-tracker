// Offline test of index.html: a fake Google sign-in and a fake Money Tracker sheet in memory.
// Run: node tests/page.test.js   (needs Playwright: npm i -D playwright)
// All names and numbers are made up.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const PAGE = 'https://pranavbhat92.github.io/money-tracker/';
const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const S = (y, m, d) => Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5);
let TODAY = S(2026, 12, 19);

function freshSheet() {
  return {
    People: [['Name', 'Aliases', 'Notes'], ['Lokesh Nair', 'lok'], ['Druvesh', 'dru']],
    Recurring: [['Person', 'Category', 'Amount (₹)', 'First due date', 'End date (blank = ongoing)', 'Notes'],
      ['Lokesh Nair', 'Rent', 4500, S(2026, 11, 13)],
      ['Druvesh', 'Rent', 4000, S(2027, 1, 1)]],
    Entries: [['Logged at', 'Date', 'Person', 'Type', 'Category', 'Amount (₹)', 'Note', 'Source', 'Telegram id'],
      [S(2026, 11, 14), S(2026, 11, 14), 'Lokesh Nair', 'They owe me', 'Electricity', 973, 'till Nov'],
      [S(2026, 12, 16), S(2026, 12, 16), 'Lokesh Nair', 'They paid me', 'Payment', 5473, 'Nov', 'Telegram', 101],
      [S(2026, 12, 17), S(2026, 12, 17), 'Lokesh Nair', 'They owe me', 'Electricity', 200, '', 'Telegram', 102],
      [S(2026, 12, 18), S(2026, 12, 18), 'Lokesh Nair', 'They owe me', 'Electricity', 150, '', 'Telegram', 103]],
  };
}
// Same rules as the sheet's Ledger formula.
function edate(s, k) {
  const d = new Date(Date.UTC(1899, 11, 30) + s * 864e5), m = d.getUTCMonth() + k, y = d.getUTCFullYear() + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
  const dim = new Date(Date.UTC(y, mm + 1, 0)).getUTCDate();
  return S(y, mm + 1, Math.min(d.getUTCDate(), dim));
}
function ledger(sh) {
  const sign = { 'They owe me': 1, 'I paid them': 1, 'They paid me': -1, 'I owe them': -1 };
  const rows = [];
  sh.Entries.slice(1).filter(e => e[2]).forEach(e => rows.push([e[1] || Math.floor(e[0]), e[2], e[4], e[6] || '', e[5] * (sign[e[3]] || 0), e[3]]));
  sh.Recurring.slice(1).filter(r => r[0]).forEach(r => {
    const last = typeof r[4] === 'number' ? Math.min(r[4], TODAY) : TODAY;
    for (let k = 0; ; k++) { const d = edate(r[3], k); if (d > last) break; rows.push([d, r[0], r[1], 'month ' + k, r[2], 'Recurring']); }
  });
  return [['Date', 'Person', 'Category', 'Detail', 'Amount (₹)', 'Source'], ...rows.filter(r => r[0] <= TODAY).sort((a, b) => a[0] - b[0])];
}

async function run() {
  const sh = freshSheet();
  const ids = { People: 1, Recurring: 2, Entries: 3, Ledger: 4 };
  const names = Object.fromEntries(Object.entries(ids).map(([k, v]) => [v, k]));
  const writes = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  await page.clock.setFixedTime(new Date('2026-12-19T15:00:00+05:30'));
  page.on('pageerror', e => { throw e; });
  page.on('dialog', d => d.accept());
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://pranavbhat92.github.io' });

  await page.context().route('**/*', async route => {
    const u = new URL(route.request().url());
    const json = b => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(b) });
    if (u.href.startsWith(PAGE)) {
      const f = path.join(ROOT, u.pathname.slice('/money-tracker/'.length) || 'index.html');
      if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: 'missing' });
      return route.fulfill({ status: 200, contentType: TYPES[path.extname(f)], body: fs.readFileSync(f) });
    }
    if (u.host === 'accounts.google.com') return route.fulfill({ status: 200, contentType: 'text/javascript', body: `window.google={accounts:{oauth2:{
      initTokenClient:o=>({requestAccessToken(){setTimeout(()=>this.callback({access_token:'t',expires_in:3600}),0)}}),
      hasGrantedAllScopes:()=>true,revoke:()=>{}}}};` });
    if (u.pathname === '/drive/v3/files') {
      const q = u.searchParams.get('q');
      if (/folder/.test(q)) return json({ files: [{ id: 'fold1', name: 'M Block House' }] });
      return json({ files: /'fold1' in parents/.test(q) ? [{ id: 'sheet1', name: 'Money Tracker' }] : [] });
    }
    if (u.pathname === '/v4/spreadsheets/sheet1') return json({ sheets: Object.entries(ids).map(([t, id]) => ({ properties: { sheetId: id, title: t, gridProperties: { rowCount: t === 'Entries' ? 6 : 50 } } })) });
    if (u.pathname.endsWith('/values:batchGet')) {
      const ranges = u.searchParams.getAll('ranges').map(r => r.match(/'(.+)'/)[1]);
      return json({ valueRanges: ranges.map(t => ({ values: t === 'Ledger' ? ledger(sh) : sh[t] })) });
    }
    if (u.pathname.endsWith(':batchUpdate')) {
      const { requests } = JSON.parse(route.request().postData());
      requests.forEach(r => {
        writes.push(r);
        if (r.updateCells) {
          const t = sh[names[r.updateCells.start.sheetId]], ri = r.updateCells.start.rowIndex, c0 = r.updateCells.start.columnIndex;
          while (t.length <= ri) t.push([]);
          r.updateCells.rows[0].values.forEach((v, j) => { const uv = v.userEnteredValue; t[ri][c0 + j] = uv ? (uv.numberValue ?? uv.stringValue) : ''; });
        } else if (r.deleteDimension) {
          sh[names[r.deleteDimension.range.sheetId]].splice(r.deleteDimension.range.startIndex, 1);
        }
      });
      return json({});
    }
    return route.fulfill({ status: 404, body: 'unexpected ' + u.href });
  });

  await page.goto(PAGE);
  await page.click('#signBtn');
  await page.waitForSelector('#owed:not([hidden])');
  const text = id => page.locator(id).innerText();

  // Overview: Lokesh: 973 + 4500 (13 Nov) + 4500 (13 Dec) - 5473 + 200 + 150 = 4850
  let owed = await text('#people');
  assert.match(owed, /Lokesh Nair\s+owes ₹4,850/);
  assert.match(owed, /Left after last payment \(₹5,473 on 16 Dec\)\s+₹4,500/);
  assert.match(owed, /Electricity, 2 entries, 17 Dec to 18 Dec\s+₹350/);
  assert.match(owed, /Next fixed amount: ₹4,500 on 13 Jan/);
  assert.match(owed, /Druvesh\s+all settled/);
  assert.match(owed, /Next fixed amount: ₹4,000 on 1 Jan/);
  assert.match(await text('#total'), /₹4,850/);

  // Copy message
  await page.click('[data-copy="0"]');
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  // The ₹4,500 left after the payment matches two rent rows, so it is just "Rent". The next rent is 25 days away, so it isn't included.
  assert.strictEqual(clip, 'Hi Lokesh, please send:\n\n*₹4,850 to me*\n• Rent: ₹4,500\n• Electricity, 2 entries, 17 Dec to 18 Dec: ₹350\n\nThanks!');

  // Add electricity for Lokesh, then a payment
  await page.fill('#aAmt', '1.2k');
  await page.fill('#aNote', 'meter');
  await page.click('#addBtn');
  await page.waitForFunction(() => /owes ₹6,050/.test(document.getElementById('people').innerText));
  const row = sh.Entries[5];
  assert.deepStrictEqual(row.slice(1, 8), [TODAY, 'Lokesh Nair', 'They owe me', 'Electricity', 1200, 'meter', 'Web']);
  assert.match(row[8], /^web-\d+-\w+$/);
  assert.ok(row[0] > TODAY && row[0] < TODAY + 1, 'logged-at has the time');

  await page.click('#aType [data-type="recv"]');
  await page.fill('#aAmt', '6,050');
  await page.click('#addBtn');
  await page.waitForFunction(() => /Lokesh Nair\s+all settled/.test(document.getElementById('people').innerText));
  assert.strictEqual(sh.Entries[6][3], 'They paid me');
  assert.strictEqual(sh.Entries[6][4], 'Payment');
  assert.ok(writes.some(w => w.appendDimension), 'grew the grid when Entries was full');

  // Undo removes the payment only
  await page.click('#undo');
  await page.waitForFunction(() => /owes ₹6,050/.test(document.getElementById('people').innerText));
  assert.strictEqual(sh.Entries.length, 6);

  // Month view for December
  const month = await text('#mBody');
  assert.match(month, /Carried in from before\s+₹5,473/);
  assert.match(month, /Fixed amount\s+₹4,500/);
  assert.match(month, /Electricity\s+₹1,550/);
  assert.match(month, /Received\s+−₹5,473/);
  assert.match(month, /Owes now\s+₹6,050/);
  await page.click('#mPrev');
  assert.match(await text('#mBody'), /Carried in from before\s+₹0[\s\S]*Owed at month end\s+₹5,473/);

  // Change Lokesh's fixed amount from 13 Jan 2027 (the form pre-fills the next due date)
  await page.locator('#fWrap summary').click();
  assert.strictEqual(await page.inputValue('#fFrom'), '2027-01-13');
  await page.fill('#fAmt', '5000');
  await page.click('#fBtn');
  await page.waitForFunction(() => /Next fixed amount: ₹5,000 on 13 Jan/.test(document.getElementById('people').innerText));
  assert.strictEqual(sh.Recurring[1][4], S(2027, 1, 12));
  assert.deepStrictEqual(sh.Recurring[3].slice(0, 4), ['Lokesh Nair', 'Rent', 5000, S(2027, 1, 13)]);
  await page.click('#undo');
  await page.waitForFunction(() => /Next fixed amount: ₹4,500 on 13 Jan/.test(document.getElementById('people').innerText));
  assert.strictEqual(sh.Recurring.length, 3);
  assert.strictEqual(sh.Recurring[1][4], '');

  // Bad amount: nothing saved
  const before = sh.Entries.length;
  await page.fill('#aAmt', 'abc');
  await page.click('#addBtn');
  assert.match(await text('#status'), /Type an amount/);
  assert.strictEqual(sh.Entries.length, before);

  // ---------- WhatsApp messages, on 30 Dec with rent due soon ----------
  TODAY = S(2026, 12, 30);
  sh.Recurring.splice(1, 9, ['Lokesh Nair', 'Rent', 4500, S(2026, 12, 10)], ['Druvesh', 'Rent', 4500, S(2027, 1, 1)]);
  sh.Entries.splice(1, 99,
    [S(2026, 12, 12), S(2026, 12, 12), 'Lokesh Nair', 'They owe me', 'Electricity', 692],
    [S(2026, 12, 12), S(2026, 12, 12), 'Druvesh', 'They owe me', 'Electricity', 480],
    [S(2026, 12, 16), S(2026, 12, 16), 'Lokesh Nair', 'They paid me', 'Payment', 4500]);
  await page.clock.setFixedTime(new Date('2026-12-30T07:35:00+05:30'));
  await page.reload();
  await page.click('#signBtn');
  await page.waitForFunction(() => /owes ₹692/.test(document.getElementById('people').innerText));
  const entriesBefore = JSON.stringify(sh.Entries), recBefore = JSON.stringify(sh.Recurring);
  const msg = () => page.inputValue('#msgText');
  const link = async () => new URL(await page.getAttribute('#waOpen', 'href'));

  // Everything to the owner: rent due on 1 Jan is included although it isn't owed yet
  await page.click('[data-wa="1"]');
  const allToMe = 'Hi Druvesh, please send:\n\n*₹4,980 to me*\n• Electricity, 12 Dec: ₹480\n• Rent, due 1 Jan: ₹4,500\n\nThanks!';
  assert.strictEqual(await msg(), allToMe);
  let l = await link();
  assert.strictEqual(l.origin + l.pathname, 'https://wa.me/', 'no number yet: WhatsApp asks for the chat');
  assert.strictEqual(l.searchParams.get('text'), allToMe);

  // Numbers: junk is refused, a good one adds the Phone column once
  await page.fill('#msgPhone', '12345');
  await page.click('#phoneSave');
  assert.match(await text('#status'), /doesn't look like a phone number/);
  assert.strictEqual(sh.People[0].length, 3);
  await page.fill('#msgPhone', '00000 00000');
  await page.click('#phoneSave');
  assert.match(await text('#status'), /doesn't look like a phone number/);
  await page.fill('#msgPhone', '099999 00001');
  await page.click('#phoneSave');
  await page.waitForSelector('#phoneEdit');
  assert.deepStrictEqual(sh.People[0], ['Name', 'Aliases', 'Notes', 'Phone']);
  assert.strictEqual(sh.People[2][3], '+919999900001');
  assert.strictEqual((await link()).pathname, '/919999900001');
  const nums = await page.evaluate(() => ['9999900001', '+91 99999-00001', '919999900001', '0091 9999900001', 9999900001, '+44 7700 900123', '+91 12345', 'call me'].map(waNumber));
  assert.deepStrictEqual(nums, ['919999900001', '919999900001', '919999900001', '919999900001', '919999900001', '447700900123', '', '']);

  // Rent to someone else, electricity to the owner. The leftover is named after the one charge it matches.
  await page.click('[data-wa="0"]');
  assert.match(await msg(), /\*₹5,192 to me\*\n• Electricity, 12 Dec: ₹692\n• Rent, due 10 Jan: ₹4,500/);
  await page.selectOption('[data-to="1"]', 'new');
  assert.strictEqual(await page.getAttribute('#waOpen', 'href'), null, 'no link until the name is typed');
  await page.locator('[data-name="1"]').pressSequentially('Suresh sir');
  const split = 'Hi Lokesh, please send:\n\n*₹4,500 to Suresh sir*\n• Rent, due 10 Jan\n\n*₹692 to me*\n• Electricity, 12 Dec\n\nThanks!';
  assert.strictEqual(await msg(), split);
  assert.match(await text('#msgHint'), /When Lokesh Nair has paid Suresh sir, add it here as "They paid me"/);
  if (process.env.SHOT_MSG) { await page.setViewportSize({ width: 390, height: 844 }); await page.evaluate(() => say('')); await page.locator('#owed').screenshot({ path: process.env.SHOT_MSG }); }
  await page.fill('#msgPhone', '9999900002');
  await page.click('#phoneSave');
  await page.waitForSelector('#phoneEdit');
  assert.deepStrictEqual(sh.People.map(r => r[3]), ['Phone', '+919999900002', '+919999900001']);
  assert.strictEqual(await msg(), split, 'choices survive saving a number');
  await page.click('[data-copy="0"]');
  assert.strictEqual(await page.evaluate(() => navigator.clipboard.readText()), split, 'Copy message gives the same text');

  // Your own wording is used, until a choice changes. The typed name is offered next time.
  await page.fill('#msgText', 'My own words & more');
  assert.strictEqual((await link()).searchParams.get('text'), 'My own words & more');
  await page.uncheck('[data-on="0"]');
  assert.strictEqual(await msg(), 'Hi Lokesh, please send:\n\n*₹4,500 to Suresh sir*\n• Rent, due 10 Jan\n\nThanks!');
  await page.uncheck('[data-on="1"]');
  assert.match(await text('#msgHint'), /Tick at least one amount/);
  assert.strictEqual(await page.getAttribute('#waOpen', 'href'), null);
  await page.click('[data-wa="1"]');
  assert.match(await page.locator('[data-to="0"]').innerText(), /Suresh sir/);

  // Messages never change the money tabs, and undo takes back a number
  assert.strictEqual(JSON.stringify(sh.Entries), entriesBefore);
  assert.strictEqual(JSON.stringify(sh.Recurring), recBefore);
  await page.click('#undo');
  await page.waitForFunction(() => /Undone: Lokesh Nair's phone number/.test(document.getElementById('status').innerText));
  assert.strictEqual(sh.People[1][3], '');
  assert.strictEqual(sh.People[2][3], '+919999900001');

  // Never writes anything but values and number formats
  writes.filter(w => w.updateCells).forEach(w => assert.strictEqual(w.updateCells.fields, 'userEnteredValue,userEnteredFormat.numberFormat'));
  assert.ok(writes.every(w => w.updateCells || w.deleteDimension || w.appendDimension));

  // Installable app: manifest, icons and an active service worker
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  assert.strictEqual(man.start_url, '/money-tracker/');
  man.icons.forEach(i => assert.ok(fs.existsSync(path.join(ROOT, i.src.replace('/money-tracker/', ''))), i.src));
  const sw = await page.evaluate(() => navigator.serviceWorker.ready.then(r => r.active && r.active.scriptURL));
  assert.strictEqual(sw, PAGE + 'sw.js');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: process.env.SHOT || '/tmp/money-tracker.png', fullPage: true });
  await browser.close();
  console.log('All page tests passed.');
}
run().catch(e => { console.error(e); process.exit(1); });
