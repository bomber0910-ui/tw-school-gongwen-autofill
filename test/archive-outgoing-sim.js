/*
 * 單件發文歸檔與防呆行為模擬測試（test/archive-outgoing-sim.js）
 * 目的：不依賴 Playwright，以 JSDOM 直接執行真實函式驗證 v0.5.18 整合之歸檔核心邏輯。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const edmsMainSrc = fs.readFileSync(path.join(ROOT, 'extension/edms-main.js'), 'utf8');
const odisSrc = fs.readFileSync(path.join(ROOT, 'extension/odis.js'), 'utf8');

function createEdmsWindow(bodyHtml) {
  const dom = new JSDOM(`<!doctype html><html><body>${bodyHtml}</body></html>`, {
    url: 'https://edms.hl.gov.tw/DocEditorHome',
    runScripts: 'dangerously',
  });
  const win = dom.window;
  win.confirm = () => false;
  win.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  win.eval(edmsMainSrc);
  return dom;
}

function testVerifyArchiveDocument() {
  const dom = createEdmsWindow('');
  const fn = dom.window.__gwVerifyArchiveDocument;
  assert.strictEqual(typeof fn, 'function', 'must expose __gwVerifyArchiveDocument');
  const setBody = (html) => { dom.window.document.body.innerHTML = html; };

  // 1. 合法單件發文歸檔：放行並回傳 true
  setBody('<span>文號1150000101函</span><span>文件資訊：發文， 測試</span>');
  assert.strictEqual(fn({ docNo: '1150000101', expected: '發文歸檔', batch: false }), true);

  // 2. 異號攔截
  setBody('<span>文號1150000202函</span><span>文件資訊：發文， 測試</span>');
  assert.throws(() => fn({ docNo: '1150000101', expected: '發文歸檔', batch: false }), /文號已更換/);

  // 3. 存查工作誤用於發文：攔截
  setBody('<span>文號1150000101函</span><span>文件資訊：發文， 測試</span>');
  assert.throws(() => fn({ docNo: '1150000101', expected: '存查歸檔', batch: false }), /存查工作不可用於發文/);

  // 4. 批次發文：攔截
  assert.throws(() => fn({ docNo: '1150000101', expected: '發文歸檔', batch: true }), /發文歸檔限單件辦理/);

  // 5. 排除「來文號」：只有來文號時不可誤認成發文文號，必須攔截
  setBody('<span>來文號：1150000101</span><span>文件資訊：發文， 測試</span>');
  assert.throws(() => fn({ docNo: '1150000101', expected: '發文歸檔', batch: false }), /需核對同一文號/);

  // 6. 存查文件合法通過並回傳 false
  setBody('<span>文號1150000101函</span><span>文件資訊：存查， 測試</span>');
  assert.strictEqual(fn({ docNo: '1150000101', expected: '存查歸檔', batch: true }), false);

  dom.window.close();
}

function testArchiveKindWhitespace() {
  const m = odisSrc.match(/function archiveKind\(tr\)[\s\S]*?\n  \}/);
  assert.ok(m, 'must find archiveKind in odis.js');
  const colIndex = () => 0;
  const cleanCellText = (td) => String((td && td.textContent) || '').trim();
  const archiveKind = new Function('colIndex', 'cleanCellText', `${m[0]}; return archiveKind;`)(colIndex, cleanCellText);
  assert.strictEqual(archiveKind({ cells: [{ textContent: ' 存\n查 ' }] }), '存查歸檔');
  assert.strictEqual(archiveKind({ cells: [{ textContent: '發\u3000文' }] }), '發文歸檔');
  assert.strictEqual(archiveKind({ cells: [{ textContent: '發文歸檔' }] }), '發文歸檔');
  assert.strictEqual(archiveKind({ cells: [{ textContent: '其他' }] }), '');
}

function testOdisArchiveConfirm() {
  const cases = [
    { name: '同文號同類型放行', kind: '發文歸檔', text: '請設定公文（1150000101）複/傳閱後，將公文送下一關(發文歸檔)並清稿處理!!', extra: '', expectClick: 1 },
    { name: '異號攔截', kind: '發文歸檔', text: '請設定公文（1150000202）複/傳閱後，將公文送下一關(發文歸檔)並清稿處理!!', extra: '', expectClick: 0 },
    { name: '額外發送警告攔截', kind: '發文歸檔', text: '請設定公文（1150000101）複/傳閱後，將公文送下一關(發文歸檔)並清稿處理!!確定立即發送', extra: '', expectClick: 0 },
    { name: '存查誤遇發文提示攔截', kind: '存查歸檔', text: '請設定公文（1150000101）複/傳閱後，將公文送下一關(發文歸檔)並清稿處理!!', extra: '', expectClick: 0 },
    { name: '存在 PIN 欄位時絕不代按', kind: '發文歸檔', text: '請設定公文（1150000101）複/傳閱後，將公文送下一關(發文歸檔)並清稿處理!!', extra: '<input id="rtbcPIN_CODE" type="password">', expectClick: 0 },
  ];

  // 直接抽出 handleArchiveConfirm 實作並於 JSDOM 執行
  const m = odisSrc.match(/async function handleArchiveConfirm\(\)[\s\S]*?\n  \}/);
  assert.ok(m, 'must find handleArchiveConfirm in odis.js');

  for (const c of cases) {
    let clicked = 0;
    const dom = new JSDOM(`<!doctype html><html><body>${c.text}${c.extra}<button id="btnOK">確定</button></body></html>`, {
      url: 'https://odis.hl.gov.tw/USER/GDMS_Message.aspx',
    });
    const { document, location } = dom.window;
    document.getElementById('btnOK').addEventListener('click', () => { clicked += 1; });
    const chrome = {
      storage: {
        local: {
          get: async () => ({
            pendingArchive: { docNo: '1150000101', kind: c.kind, ts: Date.now() },
            archiveBatch: { active: false },
          }),
        },
      },
    };
    const ARCHIVE_MAX_AGE = 3 * 60 * 1000;
    const BATCH_KEY = 'archiveBatch';
    const runner = new Function('document', 'location', 'chrome', 'ARCHIVE_MAX_AGE', 'BATCH_KEY', `${m[0]}; return handleArchiveConfirm();`);
    // 同步等待非同步函式在下面統一 await
    cases[cases.indexOf(c)]._p = runner(document, location, chrome, ARCHIVE_MAX_AGE, BATCH_KEY).then(() => {
      assert.strictEqual(clicked, c.expectClick, `handleArchiveConfirm failed case: ${c.name}`);
      dom.window.close();
    });
  }
  return Promise.all(cases.map((c) => c._p));
}

function testNoPinReadStatic() {
  assert.ok(!/pinEl\.value/.test(edmsMainSrc), 'edms-main.js must never read rtbcPIN_CODE.value');
  assert.ok(!/getElementById\(['"]rtbcPIN_CODE['"]\)\.value/.test(edmsMainSrc), 'edms-main.js must never read rtbcPIN_CODE.value directly');
}

(async () => {
  testVerifyArchiveDocument();
  testArchiveKindWhitespace();
  await testOdisArchiveConfirm();
  testNoPinReadStatic();
  console.log('ARCHIVE_OUTGOING_SIM_PASSED (16 behavioral checks + zero PIN reads)');
  process.exit(0);
})().catch((err) => {
  console.error('ARCHIVE_OUTGOING_SIM_FAILED:', err);
  process.exit(1);
});
