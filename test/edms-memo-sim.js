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
  const multiHtml = envMulti.doc.getElementById('擬辦').innerHTML;
  assert.ok(multiHtml.startsWith('擬辦：'), '情境7b：多行 HTML 寫入花蓮三段式便簽必須保留「擬辦：」前綴');
  assert.ok(multiHtml.includes('data-bullet="一、"') && multiHtml.includes('data-bullet="二、"'), '情境7b：中文項次應轉為公文系統原生 ol/li');
  assert.ok(!multiHtml.includes('一、公告周知'), '情境7b：中文項次不可重複出現「一、一、」');
  envSingle.win.close();
  envMulti.win.close();

  // 情境 7c：未加編號的純多行文字（例：同仁回報之「職已完成線上表單填報。\n陳閱後文存。」）→ 自動轉為「一、二、」項次
  const envPlainMulti = createEditorEnv(`
    <p id="主旨">主旨：既有來文主旨</p>
    <p id="擬辦">擬辦：</p>
  `);
  await envPlainMulti.win.__gwSetContent('職已完成線上表單填報。\r\n陳閱後文存。\n第三行測試。');
  const pmHtml = envPlainMulti.doc.getElementById('擬辦').innerHTML;
  assert.ok(pmHtml.startsWith('擬辦：<ol class="rootlist"'), '情境7c：純多行應保留「擬辦：」並建立原生 ol.rootlist');
  const pmLis = [...envPlainMulti.doc.querySelectorAll('#擬辦 li.item-1')];
  assert.strictEqual(pmLis.length, 3, '情境7c：3 行純文字應轉成 3 個項次');
  assert.deepStrictEqual(pmLis.map((n) => n.getAttribute('data-bullet')), ['一、', '二、', '三、'], '情境7c：項次符號應為 一、二、三、');
  assert.deepStrictEqual(pmLis.map((n) => n.textContent), ['職已完成線上表單填報。', '陳閱後文存。', '第三行測試。'], '情境7c：項次內容不可遺失或錯位');
  envPlainMulti.win.close();

  // 情境 7d：阿凱式紅隊反例（擬：前綴不重複、尾端空行不生多餘 <br>、多行民國年 115. 不被誤當項次）
  {
    const envNiShort = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await envNiShort.win.__gwSetContent('擬：\n第一點。\n第二點。');
    const niShortHtml = envNiShort.doc.getElementById('擬辦').innerHTML;
    assert.ok(niShortHtml.startsWith('擬：<ol class="rootlist"'), '情境7d-1：「擬：」前綴不可重複成「擬辦：擬：」');
    envNiShort.win.close();

    const envTrail = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await envTrail.win.__gwSetContent('一、公告周知。\n二、陳閱後存查。\n');
    assert.ok(!envTrail.doc.getElementById('擬辦').innerHTML.includes('<br>'), '情境7d-2：尾端空行不可在項次內產生多餘 <br>');
    envTrail.win.close();

    const envYear = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await envYear.win.__gwSetContent('115.12.31 前完成填報。\n陳閱後存查。');
    assert.ok(envYear.doc.getElementById('擬辦').innerHTML.includes('115.12.31 前完成填報。'), '情境7d-3：多行民國年「115.」不可被誤吃成項次編號');
    envYear.win.close();

    // 情境 7e：阿凱老師 Issue #6 回報反例（12.31 前 / 1.5 小時不吃數字；「擬：公告周知\n…」抽出「擬：」再編號）
    const envDec = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await envDec.win.__gwSetContent('12.31 前完成填報。\n1.5 小時研習後陳閱。');
    const decHtml = envDec.doc.getElementById('擬辦').innerHTML;
    assert.ok(decHtml.includes('12.31 前完成填報。') && decHtml.includes('1.5 小時研習後陳閱。'), '情境7e-1：「12.31 前」「1.5 小時」不可被吃掉數字變成「31 前」「5 小時」');
    envDec.win.close();

    const envInlineNi = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await envInlineNi.win.__gwSetContent('擬：公告周知\n陳閱後存查。');
    const inlineNiHtml = envInlineNi.doc.getElementById('擬辦').innerHTML;
    assert.ok(inlineNiHtml.startsWith('擬：<ol class="rootlist"'), '情境7e-2：「擬：公告周知」換行應先把「擬：」留在外面');
    const inlineLis = [...envInlineNi.doc.querySelectorAll('#擬辦 li.item-1')];
    assert.deepStrictEqual(inlineLis.map((n) => n.textContent), ['公告周知', '陳閱後存查。'], '情境7e-2：第一項不可包含「擬：」');
    envInlineNi.win.close();

    // 情境 7f：阿凱老師 Issue #6 回報（項次後直接接日期時，號碼接得上仍應算項次）
    const envItemDate1 = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await envItemDate1.win.__gwSetContent('1.115年1月5日前填報\n2.存查');
    const id1Lis = [...envItemDate1.doc.querySelectorAll('#擬辦 li.item-1')];
    assert.deepStrictEqual(id1Lis.map((n) => n.getAttribute('data-bullet')), ['一、', '二、'], '情境7f-1：「1.115年1月5日前填報」換行「2.存查」應編為一、二、');
    assert.deepStrictEqual(id1Lis.map((n) => n.textContent), ['115年1月5日前填報', '存查'], '情境7f-1：日期內容須完整保留');
    envItemDate1.win.close();

    const envItemDate2 = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await envItemDate2.win.__gwSetContent('1.公告周知\n2.115年1月5日前回報\n3.存查');
    const id2Lis = [...envItemDate2.doc.querySelectorAll('#擬辦 li.item-1')];
    assert.deepStrictEqual(id2Lis.map((n) => n.getAttribute('data-bullet')), ['一、', '二、', '三、'], '情境7f-2：第 2 項直接接日期不可併入第 1 項');
    assert.deepStrictEqual(id2Lis.map((n) => n.textContent), ['公告周知', '115年1月5日前回報', '存查'], '情境7f-2：三項內容皆須完整保留');
    envItemDate2.win.close();

    // 情境 7g：阿凱老師 Issue #6 回報（「1、2年級參加」不吃「1、」；「1.115學年度計畫」「1.1月底前填報」正常編項次）
    const envGrade = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await envGrade.win.__gwSetContent('1、2年級參加\n3、4年級參加');
    const gradeLis = [...envGrade.doc.querySelectorAll('#擬辦 li.item-1')];
    assert.deepStrictEqual(gradeLis.map((n) => n.textContent), ['1、2年級參加', '3、4年級參加'], '情境7g-1：「1、2年級」「3、4年級」不可少掉頓號前數字');
    envGrade.win.close();

    const envAcad = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await envAcad.win.__gwSetContent('1.115學年度計畫\n2.存查');
    const acadLis = [...envAcad.doc.querySelectorAll('#擬辦 li.item-1')];
    assert.deepStrictEqual(acadLis.map((n) => n.getAttribute('data-bullet')), ['一、', '二、'], '情境7g-2：「1.115學年度計畫」換行「2.存查」應編為一、二、');
    assert.deepStrictEqual(acadLis.map((n) => n.textContent), ['115學年度計畫', '存查'], '情境7g-2：學年度文字須完整保留');
    envAcad.win.close();

    const envMonthEnd = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await envMonthEnd.win.__gwSetContent('1.1月底前填報\n2.存查');
    const meLis = [...envMonthEnd.doc.querySelectorAll('#擬辦 li.item-1')];
    assert.deepStrictEqual(meLis.map((n) => n.getAttribute('data-bullet')), ['一、', '二、'], '情境7g-3：「1.1月底前填報」換行「2.存查」應編為一、二、');
    assert.deepStrictEqual(meLis.map((n) => n.textContent), ['1月底前填報', '存查'], '情境7g-3：月底文字須完整保留');
    envMonthEnd.win.close();
  }

  // 情境 8：校長「線上簽核決行」浮動視窗（fillDecisionOpinion）— 空白填入、已有意見先問、框紅確定不自動點、零讀取 PIN
  {
    const env = createEditorEnv('<p id="擬辦">擬辦：處室已擬。</p>');
    const iframe = env.doc.createElement('iframe');
    iframe.id = 'dlg-decision';
    iframe.style.display = 'block';
    const rect = () => [{ width: 300, height: 40, top: 10, left: 10, right: 310, bottom: 50 }];
    iframe.getClientRects = rect;
    env.doc.body.appendChild(iframe);
    const fWin = iframe.contentWindow;
    const fDoc = fWin.document;
    fDoc.body.innerHTML = `
      <input id="rcbcEVN_NAME_Input" value="決行">
      <input id="rtbcPIN_CODE" type="password">
      <textarea id="rtbcOPINION"></textarea>
      <button id="RadButtonOK" type="button">確定</button>
    `;
    const flow = fDoc.getElementById('rcbcEVN_NAME_Input');
    flow.getClientRects = rect;
    const op = fDoc.getElementById('rtbcOPINION');
    op.getClientRects = rect;
    const okBtn = fDoc.getElementById('RadButtonOK');
    okBtn.getClientRects = rect;
    let pinReads = 0;
    let okClicks = 0;
    Object.defineProperty(fDoc.getElementById('rtbcPIN_CODE'), 'value', { get() { pinReads += 1; return '123456'; } });
    okBtn.addEventListener('click', () => { okClicks += 1; });

    await env.win.__gwFillDecisionOpinion('如擬');
    assert.strictEqual(op.value, '如擬', '情境8a：空白意見應填入「如擬」');
    assert.strictEqual(okClicks, 0, '情境8a：絕不可自動點擊確定');
    assert.strictEqual(pinReads, 0, '情境8a：絕不可讀取 rtbcPIN_CODE.value');
    assert.ok(fDoc.getElementById('gw-ok-pulse-style'), '情境8a：必須加上框紅提示樣式');

    // 已有意見 → 取消保護原文
    env.resetConfirms();
    env.setConfirmAnswer(false);
    let cancelled = null;
    try { await env.win.__gwFillDecisionOpinion('准予辦理'); } catch (e) { cancelled = e; }
    assert.strictEqual(env.getConfirmCalls(), 1, '情境8b：已有意見時必須跳 confirm');
    assert.ok(cancelled && cancelled.gwCancelled === true, '情境8b：按取消必須拋出 gwCancelled');
    assert.strictEqual(op.value, '如擬', '情境8b：按取消必須保留原意見');

    // 已有意見 → 按確定才替換
    env.resetConfirms();
    env.setConfirmAnswer(true);
    await env.win.__gwFillDecisionOpinion('准予辦理');
    assert.strictEqual(op.value, '准予辦理', '情境8c：按確定後應替換意見');
    assert.strictEqual(pinReads, 0, '情境8c：全程不可讀取 PIN');
    assert.strictEqual(okClicks, 0, '情境8c：全程不可自動點擊確定');
    env.win.close();
  }

  // 情境 9：範本文字本身已含「擬辦：」前綴時，不可變成「擬辦：擬辦：」
  {
    const env = createEditorEnv('<p id="主旨">主旨：測試</p><p id="擬辦">擬辦：</p>');
    await env.win.__gwSetContent('擬辦：陳閱後存查。');
    assert.strictEqual(env.doc.getElementById('擬辦').textContent, '擬辦：陳閱後存查。', '情境9：範本已含前綴時不可重複加上「擬辦：」');
    env.win.close();
  }

  // 情境 10：data-bullet 無內聯標籤變體 → 寫入後不硬塞多餘前綴
  {
    const env = createEditorEnv('<p id="主旨" data-bullet="主旨：">測試</p><p id="擬辦" data-bullet="擬辦："></p>');
    await env.win.__gwSetContent('陳閱後存查。');
    assert.strictEqual(env.doc.getElementById('擬辦').textContent, '陳閱後存查。', '情境10：data-bullet 空白欄寫入後應為純內容');
    env.win.close();
  }

  // 情境 11：全形冒號與夾空白之「擬辦」判空邊界
  {
    const envEmpty = createEditorEnv('<p id="擬辦">擬　辦 ： 　</p>');
    assert.strictEqual(envEmpty.win.__gwSignText(), '', '情境11a：僅有全形空白與冒號之「擬辦」必須判為空白');
    assert.strictEqual(envEmpty.win.__gwConfirmOverwrite({ label: '擬存參', text: '擬存參' }, '', ['便簽']), '', '情境11a：空白不跳確認');
    assert.strictEqual(envEmpty.getConfirmCalls(), 0, '情境11a：confirm 次數應為 0');
    envEmpty.win.close();

    const envFilled = createEditorEnv('<p id="擬辦">擬　辦 ： 已 寫 內 容</p>');
    assert.strictEqual(envFilled.win.__gwSignText(), '已寫內容', '情境11b：全形標籤去除後須讀出已寫內容');
    envFilled.setConfirmAnswer(false);
    let err = null;
    try { envFilled.win.__gwConfirmOverwrite({ label: '擬存參', text: '擬存參' }, '', ['便簽']); } catch (e) { err = e; }
    assert.strictEqual(envFilled.getConfirmCalls(), 1, '情境11b：已寫內容必跳確認');
    assert.ok(err && err.gwCancelled === true, '情境11b：取消須保護原稿');
    envFilled.win.close();
  }

  // 情境 12：GW_ARCHIVE 跨源訊息忽略與同源訊息不崩潰
  {
    const env = createEditorEnv('<p id="擬辦">擬辦：</p>');
    const got = [];
    env.win.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'GW_ARCHIVE_DONE') got.push(e.data);
    });
    // 跨源偽造訊息：必須被忽略，不可產生任何 GW_ARCHIVE_DONE 回覆
    env.win.dispatchEvent(new env.win.MessageEvent('message', {
      source: env.win,
      origin: 'https://evil.example.com',
      data: { type: 'GW_ARCHIVE', docNo: '1150000101', expected: '發文歸檔' },
    }));
    await new Promise((r) => setTimeout(r, 80));
    assert.strictEqual(got.length, 0, '情境12a：跨源 GW_ARCHIVE 必須被忽略');
    // 同源 GW_ARCHIVE_PROBE 必須正常回應 GW_SIGN_READY
    let readyCount = 0;
    env.win.addEventListener('message', (e) => {
      if (e.data && e.data.type === 'GW_SIGN_READY') readyCount += 1;
    });
    env.win.dispatchEvent(new env.win.MessageEvent('message', {
      source: env.win,
      origin: env.win.location.origin,
      data: { type: 'GW_ARCHIVE_PROBE' },
    }));
    await new Promise((r) => setTimeout(r, 50));
    assert.strictEqual(readyCount, 1, '情境12b：同源 GW_ARCHIVE_PROBE 必須回應 GW_SIGN_READY');
    env.win.close();
  }

  console.log('EDMS_MEMO_SIM_PASSED (12/12 behavioral scenarios)');
  process.exit(0);
})().catch((err) => {
  console.error('EDMS_MEMO_SIM_FAILED:', err);
  process.exit(1);
});
