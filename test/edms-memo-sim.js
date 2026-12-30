/*
 * 花蓮三段式便簽與桃園單一便簽 — 真實行為模擬測試（JSDOM）
 * 目的：取代純文字 regex 斷言，真正載入 extension/edms-main.js 執行函式，
 *       攔截阿凱老師歷次抓到之真實盲點（M1 上下游漏改、M2 未跑真實行為、M3 危險 fallback）。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const EDMS_MAIN_CODE = fs.readFileSync(path.join(__dirname, '..', 'extension', 'edms-main.js'), 'utf8');

function createEditorEnv(innerHtml) {
  const dom = new JSDOM(`<!doctype html><html><body><div id="ck-root">${innerHtml}</div></body></html>`, {
    url: 'https://edms.hl.gov.tw/DocEditorHome',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
  });
  const win = dom.window;
  const doc = win.document;
  const root = doc.getElementById('ck-root');

  const wrapEl = (node) => {
    if (!node) return null;
    return {
      $: node,
      getText: () => node.textContent || '',
      setText: (v) => { node.textContent = v; },
      setHtml: (h) => { node.innerHTML = h; },
    };
  };

  win.CKEDITOR = {
    dom: { element: function (n) { return wrapEl(n); } },
    instances: {
      editor1: {
        focus: () => {},
        fire: () => {},
        createRange: () => ({ moveToElementEditEnd: () => {}, select: () => {} }),
        focusManager: { blur: () => {} },
        editable: () => ({
          $: root,
          findOne: (sel) => wrapEl(root.querySelector(sel)),
        }),
      },
    },
  };
  let confirmCalls = 0;
  let confirmAnswer = false;
  win.confirm = () => { confirmCalls += 1; return confirmAnswer; };
  win.eval(EDMS_MAIN_CODE);
  return {
    win,
    doc,
    root,
    wrapEl,
    getConfirmCalls: () => confirmCalls,
    setConfirmAnswer: (v) => { confirmAnswer = v; },
    resetConfirms: () => { confirmCalls = 0; },
  };
}

// 情境 1：花蓮三段式空白便簽（主旨既有、說明空白、擬辦僅有標籤）
{
  const env = createEditorEnv(`
    <p id="主旨">主旨：既有來文主旨</p>
    <p id="說明">說明：</p>
    <p id="擬辦">擬辦：</p>
  `);
  assert.strictEqual(env.win.__gwHasSignEditable(), true, '情境1：hasSignEditable 必須認得花蓮三段式便簽');
  assert.strictEqual(env.win.__gwSignText(), '', '情境1：空白「擬辦：」必須判定為空字串');
  const approved = env.win.__gwConfirmOverwrite({ label: '擬存參', text: '擬存參' }, '', ['便簽']);
  assert.strictEqual(approved, '', '情境1：空白擬辦不應跳覆蓋確認');
  assert.strictEqual(env.getConfirmCalls(), 0, '情境1：空白擬辦 confirm 呼叫次數應為 0');
}

// 情境 2：花蓮三段式已寫「擬辦：陳閱後，文存查。」→ 必須跳 confirm，按取消則保護原稿
{
  const env = createEditorEnv(`
    <p id="主旨">主旨：既有主旨</p>
    <p id="說明">說明：依據測試函辦理。</p>
    <p id="擬辦">擬辦：陳閱後，文存查。</p>
  `);
  assert.strictEqual(env.win.__gwSignText(), '陳閱後，文存查。', '情境2：signText 必須讀出已寫擬辦並去除標籤');
  env.setConfirmAnswer(false);
  let threw = null;
  try {
    env.win.__gwConfirmOverwrite({ label: '擬存參', text: '擬存參' }, '', ['便簽']);
  } catch (e) { threw = e; }
  assert.strictEqual(env.getConfirmCalls(), 1, '情境2：已有擬辦時必須先跳 window.confirm 詢問');
  assert.ok(threw && threw.gwCancelled === true, '情境2：按取消時必須拋出 gwCancelled 保護原稿');

  // 若使用者明確按「確定」同意取代，應回傳原內容供後續比對
  env.resetConfirms();
  env.setConfirmAnswer(true);
  const approved = env.win.__gwConfirmOverwrite({ label: '擬存參', text: '擬存參' }, '', ['便簽']);
  assert.strictEqual(approved, '陳閱後，文存查。', '情境2：按確定後應回傳 approved 原稿文字');
}

// 情境 3：aiDraft 遇已寫「擬辦」→ 直接拒絕覆蓋
{
  const env = createEditorEnv(`
    <p id="主旨">主旨：既有主旨</p>
    <p id="擬辦">擬辦：處室已擬好之內容。</p>
  `);
  let err = null;
  try {
    env.win.__gwConfirmOverwrite({ aiDraft: true, label: '本地AI草稿', text: 'AI建議' }, '', ['便簽']);
  } catch (e) { err = e; }
  assert.ok(err && /已有便簽，保留原稿/.test(err.message), '情境3：aiDraft 遇既有三段式擬辦必須直接拒寫');
  assert.strictEqual(env.getConfirmCalls(), 0, '情境3：aiDraft 應直接拒絕而不是詢問覆蓋');
}

// 情境 4：花蓮三段式缺少「擬辦」、只有「主旨」→ 絕不退回改填「主旨」
{
  const env = createEditorEnv(`
    <p id="主旨">主旨：原本公文主旨</p>
    <p id="說明">說明：原本說明</p>
  `);
  const target = env.win.__gwFindSignContentTarget(env.win.CKEDITOR.instances.editor1.editable());
  assert.strictEqual(target, null, '情境4：找不到「擬辦」時 findSignContentTarget 必須回傳 null，絕不退回填「主旨」');
  assert.strictEqual(env.win.__gwHasSignEditable(), false, '情境4：沒有擬辦欄時 hasSignEditable 必須回傳 false');
}

// 情境 5：桃園單一「不分段有項次」便簽向下相容
{
  const env = createEditorEnv(`
    <div>
      <p id="不分段有項次" contenteditable="true">擬陳閱後存查</p>
      <p prngroup="不分段有項次" contenteditable="true">第二行內容</p>
    </div>
  `);
  assert.strictEqual(env.win.__gwHasSignEditable(), true, '情境5：桃園不分段便簽仍須辨識');
  assert.strictEqual(env.win.__gwSignText(), '擬陳閱後存查第二行內容', '情境5：桃園不分段便簽仍須讀出全部可編輯段落');
  env.setConfirmAnswer(false);
  let threw = null;
  try {
    env.win.__gwConfirmOverwrite({ label: '新範本', text: '新內容' }, '', ['便簽']);
  } catch (e) { threw = e; }
  assert.strictEqual(env.getConfirmCalls(), 1, '情境5：桃園不分段便簽已有內容時仍須跳 confirm');
  assert.ok(threw && threw.gwCancelled === true, '情境5：取消時仍須拋出 gwCancelled');
}

// 情境 6：fillMemoSectionIfEmpty 保留既有內容 & 保留內聯標籤前綴
{
  const env = createEditorEnv(`
    <p id="主旨">主旨：</p>
    <p id="說明">說明：既有說明絕不可蓋掉</p>
  `);
  const zhu = env.wrapEl(env.doc.getElementById('主旨'));
  const shuo = env.wrapEl(env.doc.getElementById('說明'));
  env.win.__gwFillMemoSectionIfEmpty(zhu, '來文測試主旨', '主旨');
  env.win.__gwFillMemoSectionIfEmpty(shuo, '依據新函辦理。', '說明');
  assert.strictEqual(env.doc.getElementById('主旨').textContent, '主旨：來文測試主旨', '情境6：空白主旨補填時必須保留「主旨：」前綴');
  assert.strictEqual(env.doc.getElementById('說明').textContent, '說明：既有說明絕不可蓋掉', '情境6：已有說明必須完整保留不可覆蓋');
}

// 情境 7：setContent 寫入花蓮三段式「<p>擬辦：</p>」時，單行與多行皆須保留「擬辦：」內聯標籤
(async () => {
  const envSingle = createEditorEnv(`
    <p id="主旨">主旨：既有來文主旨</p>
    <p id="說明">說明：既有說明</p>
    <p id="擬辦">擬辦：</p>
  `);
  await envSingle.win.__gwSetContent('陳閱後，文存查。');
  assert.strictEqual(envSingle.doc.getElementById('擬辦').textContent, '擬辦：陳閱後，文存查。', '情境7a：單行寫入花蓮三段式便簽必須保留「擬辦：」前綴');

  const envMulti = createEditorEnv(`
    <p id="主旨">主旨：既有來文主旨</p>
    <p id="擬辦">擬辦：</p>
  `);
  await envMulti.win.__gwSetContent('一、公告周知。\n二、陳閱後存查。');
  assert.ok(envMulti.doc.getElementById('擬辦').innerHTML.startsWith('擬辦：'), '情境7b：多行 HTML 寫入花蓮三段式便簽必須保留「擬辦：」前綴');

  console.log('EDMS_MEMO_SIM_PASSED (7/7 behavioral scenarios)');
  process.exit(0);
})().catch((err) => {
  console.error('EDMS_MEMO_SIM_FAILED:', err);
  process.exit(1);
});
