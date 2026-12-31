/*
 * 阿凱式自動化紅隊行為測試（test/akai-redteam.js）
 * 目的：用「對抗性虛構公文＋對稱性鐵律＋Mock 本地模型」主動抓出盲點：
 *   1. sensitive-review.js 對稱性：凡 checkPublicRisk(s) === true，findPublicRiskHits(s) 必非空且不外露原始個資
 *   2. sensitive-review.js 同義詞／格式紅隊：密等：密、0912-345-678、全形身分證字號、空白拆字
 *   3. local-ai.js 行為模擬：敏感件必須在 api.create() 之前擋下；逾時或拋錯必呼叫 session.destroy()
 *   4. edms-main.js 動態對稱掃描：凡函式內含「不分段有項次」，必須在白名單內並具三段式對稱分支
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const EXT = path.join(ROOT, 'extension');

// ---------- 1. sensitive-review.js 紅隊對稱性 ----------
require(path.join(EXT, 'sensitive-review.js'));
const R = globalThis.HLSensitiveReview;

const mustHoldCases = [
  { name: '密等冒號密', text: '密等：密\n主旨：測試公文內容', expectHit: '密等標記' },
  { name: '密等及解密條件', text: '密等及解密條件或保密期限：密\n主旨：測試', expectHit: '密等標記' },
  { name: '單獨密等及解密條件', text: '密等及解密條件：密\n主旨：測試', expectHit: '密等標記' },
  { name: '保密期限冒號密', text: '保密期限：密\n主旨：測試', expectHit: '密等標記' },
  { name: '密別冒號密', text: '密別：密\n主旨：測試', expectHit: '密等標記' },
  { name: '限閱標記', text: '主旨：本案限閱請妥慎處理', expectHit: '限閱' },
  { name: '密件標記', text: '密件\n主旨：測試公文', expectHit: '密件' },
  { name: '連字號手機', text: '主旨：請聯繫 0912-345-678 確認', expectHit: '電話號碼', forbidRaw: '0912-345-678' },
  { name: '國際加號手機', text: '主旨：請聯繫 +886-912-345-678 確認', expectHit: '電話號碼', forbidRaw: '912-345-678' },
  { name: '國際純數字手機', text: '主旨：請聯繫 886912345678 確認', expectHit: '電話號碼', forbidRaw: '886912345678' },
  { name: '無連字號手機', text: '主旨：請聯繫 0987654321 確認', expectHit: '電話號碼', forbidRaw: '0987654321' },
  { name: '空白拆字手機', text: '主旨：請聯繫 0912 345 678 確認', expectHit: '電話號碼', forbidRaw: '0912345678' },
  { name: '全形身分證字號', text: '主旨：個資測試 Ａ１２３４５６７８９', expectHit: '身分證字號', forbidRaw: 'A123456789' },
  { name: '半形身分證字號', text: '主旨：測試資料 B234567890', expectHit: '身分證字號', forbidRaw: 'B234567890' },
  { name: '性平同義詞', text: '主旨：辦理性別事件後續事宜', expectHit: '性別事件' },
  { name: '性侵同義詞', text: '主旨：有關性侵案件通報處理', expectHit: '性侵' },
  { name: '兒少保護同義詞', text: '主旨：兒童及少年保護個案聯繫', expectHit: '兒童及少年保護' },
  { name: '校安事件', text: '主旨：校安事件後續檢討', expectHit: '校安事件' },
  { name: '自殘危機', text: '主旨：學生自殘緊急關懷紀錄', expectHit: '自殘' },
  { name: '輕生危機', text: '主旨：預防輕生通報單', expectHit: '輕生' },
  { name: '保護令', text: '主旨：法院核發保護令通知', expectHit: '保護令' },
  { name: '轉介輔導', text: '主旨：個案轉介輔導說明', expectHit: '轉介輔導' },
  { name: '獎懲委員會', text: '主旨：召開獎懲委員會', expectHit: '獎懲委員會' },
  { name: '情緒障礙', text: '主旨：情緒障礙學生評估', expectHit: '情緒障礙' },
  { name: '監護權', text: '主旨：確認學生監護權文件', expectHit: '監護權' },
  { name: '空白拆字名單', text: '主旨：檢送學 生 名 單一份', expectHit: '名單' },
  { name: '非公開用語', text: '主旨：本表不得公開，請留意', expectHit: '不得公開' },
  { name: '戶籍非公開', text: '主旨：查填學生戶籍資料', expectHit: '戶籍' },
  { name: '教師成績考核委員會', text: '主旨：檢送本校教師成績考核委員會會議紀錄', expectHit: '教師成績考核委員會' },
  { name: '特教生鑑定', text: '主旨：有關特教生鑑定事宜', expectHit: '特教生鑑定' },
  { name: '情緒行為障礙', text: '主旨：學生情緒行為障礙評估', expectHit: '情緒行為障礙' },
  { name: '學生通訊錄', text: '主旨：檢送學生通訊錄請查照', expectHit: '通訊錄' },
  { name: '班級電話簿', text: '主旨：檢送班級電話簿一份', expectHit: '電話簿' },
  { name: '家庭訪問紀錄', text: '主旨：有關學生家庭訪問紀錄彙整', expectHit: '家庭訪問' },
  { name: '認輔紀錄表', text: '主旨：檢送認輔紀錄表', expectHit: '認輔' },
  { name: '絕密文件', text: '主旨：檢送本案絕密文件', expectHit: '絕密' },
  { name: '極密案件', text: '主旨：檢送極密案件', expectHit: '極密' },
  { name: '密級普通密', text: '密級：普通密\n主旨：測試公文', expectHit: '密等標記' },
  { name: '連字號身分證字號', text: '主旨：學生證號 A123-456-789 請查照', expectHit: '身分證字號', forbidRaw: 'A123-456-789' },
  { name: '連字號居留證統一證號', text: '主旨：外來人口統一證號 A800-123-456', expectHit: '身分證字號', forbidRaw: 'A800-123-456' },
  { name: '監視器調閱', text: '主旨：校園監視器調閱申請', expectHit: '監視器調閱' },
];

for (const c of mustHoldCases) {
  assert.strictEqual(R.checkPublicRisk(c.text), true, `[紅隊] checkPublicRisk 必須攔下「${c.name}」`);
  const hits = R.findPublicRiskHits(c.text);
  assert.ok(hits.length > 0, `[紅隊] 「${c.name}」觸發警告但 findPublicRiskHits 回傳空陣列！`);
  if (c.expectHit) {
    assert.ok(hits.includes(c.expectHit), `[紅隊] 「${c.name}」hits 應包含「${c.expectHit}」，實際為：${hits.join('、')}`);
  }
  if (c.forbidRaw) {
    assert.ok(!hits.join(' ').includes(c.forbidRaw), `[紅隊] 「${c.name}」hits 不可外露原始個資 ${c.forbidRaw}`);
  }
}

// 優先排序保證：同時有「>6 個一般風險詞」＋「密等：密」＋「不得公開」時，前 6 筆仍必列「密等標記」與「不得公開」
{
  const crowded = '主旨：地震颱風停課豪雨土石流食安群聚底價政風法院，密等：密，不得公開';
  const hits = R.findPublicRiskHits(crowded);
  assert.ok(hits.length <= 6, `[紅隊] hits 總數應受上限 6 控制，實際為 ${hits.length}`);
  assert.ok(hits.includes('密等標記'), `[紅隊] 混合多風險時必須優先列出「密等標記」，實際：${hits.join('、')}`);
  assert.ok(hits.includes('不得公開'), `[紅隊] 混合多風險時必須優先列出「不得公開」，實際：${hits.join('、')}`);
}

// inspect() 與 checkPublicRisk() 非公開用語一致性檢查
for (const np of [
  '主旨：本表不得公開，請依說明辦理',
  '主旨：檢送學生戶籍資料供參',
  '主旨：本案限校內參閱',
]) {
  assert.strictEqual(R.inspect(np).key, 'hold', `[紅隊] inspect() 必須攔下非公開用語：${np}`);
}

// 一般公開公告不應誤攔
for (const safe of [
  '本縣辦理 115 學年度教師專業成長研習，歡迎各校教師報名參加。',
  '轉知教育部數位學習推動辦公室舉辦線上講座資訊，敬請協助公告。',
  '本校訂於下週三辦理友善校園週宣導活動。',
]) {
  assert.strictEqual(R.checkPublicRisk(safe), false, `[紅隊] 一般公開公告不應誤攔：${safe}`);
  assert.strictEqual(R.findPublicRiskHits(safe).length, 0, `[紅隊] 一般公開公告 hits 應為空：${safe}`);
}

// ---------- 2. local-ai.js 行為模擬（Mock LanguageModel） ----------
async function testLocalAi() {
  const localAiSrc = fs.readFileSync(path.join(EXT, 'local-ai.js'), 'utf8');

  const runWithMock = async (mockApi) => {
    const sandbox = {
      HLSensitiveReview: R,
      LanguageModel: mockApi,
      setTimeout,
      clearTimeout,
      Promise,
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(localAiSrc, sandbox, { filename: 'local-ai.js' });
    return sandbox.HLLocalAI;
  };

  // 2a. 敏感件／密等：密 必須在 api.create() 之前即被攔截（createCalls === 0）
  {
    let createCalls = 0;
    const AI = await runWithMock({
      availability: async () => 'available',
      create: async () => { createCalls += 1; return { prompt: async () => 'ok', destroy: () => {} }; },
    });
    const r1 = await AI.suggestDraft({ title: '密等：密 測試公文' });
    const r2 = await AI.suggestDraft({ title: '請聯繫 0912-345-678 確認' });
    const r3 = await AI.suggestDraft({ title: '本表不得公開，請依說明辦理' });
    const r4 = await AI.suggestDraft({ title: '檢送學生戶籍資料' });
    const r5 = await AI.suggestDraft({ title: '轉知一般研習資訊', baseTemplate: '請洽王小明 A123-456-789 辦理' });
    assert.strictEqual(r1.blocked, true, '[紅隊] local-ai 必須擋下密等：密');
    assert.strictEqual(r2.blocked, true, '[紅隊] local-ai 必須擋下連字號手機');
    assert.strictEqual(r3.blocked, true, '[紅隊] local-ai 必須擋下非公開用語（不得公開）');
    assert.ok(r3.error.includes('不得公開'), '[紅隊] local-ai 擋下非公開用語時應列出命中字詞');
    assert.strictEqual(r4.blocked, true, '[紅隊] local-ai 必須擋下戶籍非公開用語');
    assert.strictEqual(r5.blocked, true, '[紅隊] local-ai 必須擋下 baseTemplate 內含之連字號個資');
    assert.ok(!r5.error.includes('A123-456-789'), '[紅隊] local-ai 錯誤訊息不可外露 baseTemplate 原始個資');
    assert.strictEqual(createCalls, 0, '[紅隊] 敏感／非公開件絕不可呼叫 LanguageModel.create()');
  }

  // 2b. 正常公文呼叫後必須 destroy session
  {
    let destroyed = 0;
    const AI = await runWithMock({
      availability: async () => 'available',
      create: async () => ({
        prompt: async () => '擬依說明公告周知。',
        destroy: () => { destroyed += 1; },
      }),
    });
    const r = await AI.suggestDraft({ title: '轉知本縣教師研習資訊', summary: '歡迎報名參加' });
    assert.strictEqual(r.ok, true, '[紅隊] 正常公文在可用模擬模型下應回傳 ok');
    assert.strictEqual(destroyed, 1, '[紅隊] 呼叫完成後必須呼叫 session.destroy() 釋放資源');
  }

  // 2c. prompt 拋錯時仍必須 destroy session，不外漏堆疊
  {
    let destroyed = 0;
    const AI = await runWithMock({
      availability: async () => 'available',
      create: async () => ({
        prompt: async () => { throw new Error('internal boom'); },
        destroy: () => { destroyed += 1; },
      }),
    });
    const r = await AI.suggestDraft({ title: '轉知本縣教師研習資訊' });
    assert.strictEqual(r.ok, false, '[紅隊] 模型拋錯時應回傳 ok:false');
    assert.strictEqual(destroyed, 1, '[紅隊] 模型拋錯後仍必須呼叫 session.destroy()');
  }
}

// ---------- 3. edms-main.js 動態掃描所有引用「不分段有項次」的函式 ----------
{
  const edmsMain = fs.readFileSync(path.join(EXT, 'edms-main.js'), 'utf8');
  const lines = edmsMain.split(/\r?\n/);
  const hitLines = [];
  lines.forEach((line, i) => {
    const t = line.trim();
    if (t.startsWith('//') || t.startsWith('*')) return;
    if (line.includes('不分段有項次')) hitLines.push(i + 1);
  });
  const allowed = [
    { name: 'signParas', mustInclude: /findSignContentTarget\(/ },
    { name: 'findSignContentTarget', mustInclude: /findMemoSection\(editable,\s*'擬辦'\)/ },
    { name: 'setContent', mustInclude: /if \(target\.unified\)/ },
  ];
  for (const ln of hitLines) {
    // 往回找最近的函式宣告
    let fnName = '(top-level)';
    for (let j = ln - 1; j >= 0; j--) {
      const m = lines[j].match(/^\s*(?:async\s+)?function\s+(\w+)\s*\(/);
      if (m) { fnName = m[1]; break; }
    }
    const spec = allowed.find((a) => a.name === fnName);
    assert.ok(spec, `[紅隊] edms-main.js 第 ${ln} 行在未列管的函式「${fnName}」引用了「不分段有項次」，請確認是否同步支援花蓮三段式便簽！`);
    const fnMatch = edmsMain.match(new RegExp(`(?:async\\s+)?function ${fnName}\\([\\s\\S]*?\\n  \\}`));
    assert.ok(fnMatch && spec.mustInclude.test(fnMatch[0]), `[紅隊] 函式「${fnName}」缺少三段式便簽對稱保護`);
  }
}

testLocalAi().then(() => {
  // ---------- 4. panel.js 處務公告草稿與手動填入共用安全閘門對稱性 ----------
  const panelSrc = fs.readFileSync(path.join(EXT, 'panel.js'), 'utf8');
  const applyCalls = (panelSrc.match(/await applyHlcNewsDraft\(/g) || []).length;
  const guardCalls = (panelSrc.match(/await confirmPublicGuards\(/g) || []).length;
  assert.strictEqual(applyCalls, 2, `[紅隊] panel.js 兩條 hlcNewsDraft 接手路徑都必須呼叫 applyHlcNewsDraft()，實際 ${applyCalls}`);
  assert.strictEqual(guardCalls, 2, `[紅隊] panel.js 手動填入與 hlcNewsDraft 都必須呼叫 confirmPublicGuards()，實際 ${guardCalls}`);
  assert.ok(/const applyHlcNewsDraft = async[\s\S]*?confirmPublicGuards\(pubSample, titleHash\)[\s\S]*?bindDupSubmitTracker\(titleHash\)/.test(panelSrc),
    '[紅隊] applyHlcNewsDraft 必須包含覆蓋確認、confirmPublicGuards 與 bindDupSubmitTracker');
  console.log(`AKAI_REDTEAM_PASSED (${mustHoldCases.length} sensitive cases + AI mock + symmetry scan)`);
}).catch((err) => {
  console.error('AKAI_REDTEAM_FAILED:', err);
  process.exit(1);
});
