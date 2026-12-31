/*
 * 花蓮縣學校版專屬自動化檢查（test/hualien-checks.js）
 * 驗證項目：
 *   1. manifest.json 合法、無 debugger 權限、含 odis/edms 花蓮網域與 *.hlc.edu.tw 可選權限
 *   2. extension/*.js 無 chrome.debugger 實際呼叫
 *   3. extension/*.js 無殘留桃園網域（tycg/tyc.edu/smes）與單校寫死（llps.hlc.edu.tw）
 *   4. extension/*.js 無 postMessage(..., '*') 寬鬆目標
 *   5. extension/*.js 無外部 AI API 連線
 *   6. background.js 與 options.js 皆保留 /modules/tadnews/post.php 網址
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const EXT = path.join(ROOT, 'extension');

const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
assert.ok(!manifest.permissions.includes('debugger'), 'manifest.json must NOT contain debugger permission');
assert.ok(manifest.host_permissions.includes('https://odis.hl.gov.tw/*'), 'missing odis.hl.gov.tw host permission');
assert.ok(manifest.host_permissions.includes('https://edms.hl.gov.tw/*'), 'missing edms.hl.gov.tw host permission');
assert.ok(manifest.host_permissions.includes('https://*.hlc.edu.tw/*'), 'missing *.hlc.edu.tw host permission');

const jsFiles = fs.readdirSync(EXT).filter((f) => f.endsWith('.js'));
const failures = [];

for (const file of jsFiles) {
  const full = path.join(EXT, file);
  const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
  lines.forEach((line, idx) => {
    const trimmed = line.trim();
    const isComment = trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*');
    if (!isComment && /chrome\.debugger\b/.test(line)) {
      failures.push(`${file}:${idx + 1}: active chrome.debugger call`);
    }
    if (/tycg\.gov\.tw|tyc\.edu\.tw|\bsmes\b/i.test(line)) {
      failures.push(`${file}:${idx + 1}: remaining Taoyuan domain reference`);
    }
    if (/llps\.hlc\.edu\.tw|flps\.hlc\.edu\.tw/i.test(line)) {
      failures.push(`${file}:${idx + 1}: hardcoded pilot school domain`);
    }
    if (/postMessage\(/.test(line) && /'\*'/.test(line)) {
      failures.push(`${file}:${idx + 1}: postMessage wildcard '*'`);
    }
    if (/api\.openai\.com|generativelanguage\.googleapis\.com|api\.anthropic\.com/i.test(line)) {
      failures.push(`${file}:${idx + 1}: external AI API endpoint`);
    }
  });
}

for (const target of ['background.js', 'options.js']) {
  const code = fs.readFileSync(path.join(EXT, target), 'utf8');
  assert.ok(/modules\\\/tadnews\\\/post\\\.php/.test(code), `${target} must preserve /modules/tadnews/post.php`);
}

// 7. 驗證 parser.js 不會誤刪內文區換行的研習代碼與日期（同時仍過濾頁碼與收文章時間）
const P = require(path.join(EXT, 'parser.js'));
const mkItem = (str, x, y, h = 12) => ({ str, x, y, w: str.length * 6, h });
const parsedSample = P.parseGongwen({
  pages: [
    {
      page: 1,
      width: 595,
      height: 842,
      links: [],
      items: [
        mkItem('花蓮縣測試國民小學 函', 120, 740, 18),
        mkItem('主旨：檢送教師研習資訊，請查照。', 90, 680),
        mkItem('說明：', 90, 650),
        mkItem('一、研習代碼：', 90, 620),
        mkItem('521489', 90, 600),
        mkItem('二、活動日期：', 90, 570),
        mkItem('116/01/15', 90, 550),
        mkItem('三、西元日期：', 90, 520),
        mkItem('2027/01/20', 90, 500),
        mkItem('四、連字號日期：', 90, 470),
        mkItem('116-02-03', 90, 450),
        mkItem('115/12/29 08:30', 460, 40),
        mkItem('2', 295, 40),
      ],
    },
  ],
});
const bodyText = JSON.stringify(parsedSample.paragraphs || {});
assert.ok(bodyText.includes('521489'), 'wrapped workshop code 521489 in body must NOT be dropped as page number');
assert.ok(bodyText.includes('116/01/15'), 'wrapped event date 116/01/15 in body must NOT be dropped as stamp time');
assert.ok(bodyText.includes('2027/01/20'), 'wrapped Gregorian date 2027/01/20 in body must survive');
assert.ok(bodyText.includes('116-02-03'), 'wrapped hyphen date 116-02-03 in body must survive');
assert.ok(!bodyText.includes('115/12/29 08:30'), 'bottom-right receipt stamp must be filtered');

// 8. 驗證 manifest.json 精準收斂 TadNews content_scripts（不將 pdf.min.js 注入非公告頁）
const panelScript = manifest.content_scripts.find((c) => (c.js || []).includes('panel.js'));
assert.ok(panelScript && panelScript.matches.every((m) => m.includes('/modules/tadnews/post.php')), 'panel.js should only match TadNews post.php');
const fabScript = manifest.content_scripts.find((c) => (c.js || []).includes('school-news-fab.js'));
assert.ok(fabScript && fabScript.matches.every((m) => m.includes('/modules/tadnews/')), 'school-news-fab.js should only match TadNews module');
const optionsCode = fs.readFileSync(path.join(EXT, 'options.js'), 'utf8');
assert.ok(/hasFullNewsParams[\s\S]{0,200}tadnews/.test(optionsCode), 'options.js hasFullNewsParams must recognize TadNews');
const fabCode = fs.readFileSync(path.join(EXT, 'school-news-fab.js'), 'utf8');
assert.ok(/tadnews\/post\.php/.test(fabCode), 'school-news-fab.js must support TadNews post.php');

// 9. 驗證已排除桃園 Chrome Web Store 連結殘留（屏東版 Issue #7 同款排雷）
assert.ok(!/mgngigfchifffeiajgekeeadcoglcfbe/.test(optionsCode), 'options.js must NOT contain Taoyuan Chrome Web Store ID');

// 10. 驗證二次紅旗守門員（新竹版 Issue #3）與第二層決行遇校長停下（桃園 v1.9.98 / Issue #6）
const edmsCode = fs.readFileSync(path.join(EXT, 'edms.js'), 'utf8');
assert.ok(/enforceEdmsAutoSendGuard/.test(edmsCode), 'edms.js must include enforceEdmsAutoSendGuard');
const edmsMainCode = fs.readFileSync(path.join(EXT, 'edms-main.js'), 'utf8');
assert.ok(/\/校長\/\.test\(user\)/.test(edmsMainCode), 'edms-main.js must stop when level 2 decision targets principal');

// 11. 驗證騎縫章數字過濾（上游 v2.0.0）
const parsedStamp = P.parseGongwen({
  pages: [
    {
      page: 1,
      width: 595,
      height: 842,
      links: [],
      items: [
        mkItem('花蓮縣測試國民小學 函', 120, 740, 18),
        mkItem('主旨：112年', 90, 680),
        mkItem('3', 560, 680),
      ],
    },
  ],
});
assert.ok(!/1123/.test(String(parsedStamp.subject || '')), 'right-margin riding stamp digit must NOT merge into 112年');

// 12. 驗證 Tier 3 花蓮處務公告（news.hlc.edu.tw）擷取與無障礙 HTML 生成
assert.ok(manifest.host_permissions.includes('https://news.hlc.edu.tw/*'), 'missing news.hlc.edu.tw host permission');
const hlcNewsCode = fs.readFileSync(path.join(EXT, 'hlc-news.js'), 'utf8');
assert.ok(!/\.innerHTML\s*=/.test(hlcNewsCode), 'hlc-news.js must NOT assign innerHTML directly');
require(path.join(EXT, 'hlc-news.js'));
const { JSDOM } = require('jsdom');
const hlcDom = new JSDOM(`<!doctype html><html><body>
  <div id="news_content">
    <h3><a id="news_favorite">★</a>花蓮縣 115 學年度研習公告</h3>
    <div id="news_info">
      <div class="col"><b>主辦單位：</b><span class="val">課程教學科</span></div>
      <div class="col"><b>公告時間：</b><span class="val">2026-12-29 09:00:00</span></div>
      <div class="col"><b>連絡電話：</b><span class="val">03-8462860</span></div>
    </div>
    <p>請於期限前至 https://forms.gle/test123 完成報名。</p>
    <div id="news_files"><ul class="tuf-icon">
      <li class="tuf-icon-item">
        <a class="thumbnail pdf" href="/index.php?op=tufdl&amp;files_sn=123&amp;fn=guide.pdf">PDF</a>
        <div class="file_description">研習實施計畫.pdf</div>
      </li>
      <li class="tuf-icon-item">
        <a class="thumbnail odt" href="javascript:void(0)" onclick="downloadFile(456, '報名表.odt')">ODT</a>
        <div class="file_description">報名表.odt</div>
      </li>
    </ul></div>
  </div>
</body></html>`, { url: 'https://news.hlc.edu.tw/index.php?page=department&id=134502' });
const hlcHelper = globalThis.HlcNewsHelper;
assert.ok(hlcHelper.isDetailPage('https://news.hlc.edu.tw/index.php?page=department&id=134502'));
const hlcData = hlcHelper.extractAnnouncement(hlcDom.window.document, 'https://news.hlc.edu.tw/index.php?page=department&id=134502');
assert.strictEqual(hlcData.title, '花蓮縣 115 學年度研習公告');
assert.strictEqual(hlcData.meta.unit, '課程教學科');
assert.strictEqual(hlcData.attachments.length, 2);
assert.ok(hlcData.attachments[1].url.startsWith('https://news.hlc.edu.tw/index.php?op=tufdl&files_sn=456'));
const hlcHtml = hlcHelper.buildAccessibleHtml(hlcData);
assert.ok(hlcHtml.includes('<h3>相關附件</h3>'), 'missing attachments heading');
assert.ok(hlcHtml.includes('href="https://forms.gle/test123"'), 'body URL must be linkified');
assert.ok(!/javascript:/i.test(hlcHtml), 'accessible HTML must NOT contain javascript: URLs');

// 13. 驗證花蓮獨有創意功能（v0.4.0）：LINE 懶人包、處務公告加 Google 日曆、防災／停班停課優先警示
const workshopData = {
  title: '花蓮縣 115 學年度 AI 研習',
  meta: { unit: '課程教學科', publishDate: '2026-12-29 09:00:00', phone: '03-8462860' },
  paragraphs: ['研習代碼：521489', '活動日期：116年1月15日，報名連結：https://forms.gle/hl123'],
  attachments: [{ name: '簡章.pdf', url: 'https://news.hlc.edu.tw/index.php?op=tufdl&files_sn=1&fn=a.pdf', ext: 'PDF' }],
  sourceUrl: 'https://news.hlc.edu.tw/index.php?page=department&id=999',
};
const lineText = hlcHelper.buildLineSummary(workshopData);
assert.ok(lineText.includes('521489'), 'LINE summary must include workshop code');
assert.ok(lineText.includes('https://forms.gle/hl123'), 'LINE summary must include first link');
assert.ok(lineText.includes('簡章.pdf'), 'LINE summary must include attachment name');
assert.strictEqual(hlcHelper.detectDisasterAlert(workshopData), '', 'normal workshop must NOT trigger disaster alert');
const calUrl = hlcHelper.buildCalendarUrl(workshopData);
assert.ok(calUrl.startsWith('https://calendar.google.com/calendar/render?'), 'must generate valid Google Calendar URL');
assert.ok(calUrl.includes('dates=20270115%2F20270116'), 'must parse ROC date 116年1月15日 into 20270115/20270116');
const quakeData = { title: '地震災損通報提醒', paragraphs: ['因地震及豪雨影響，請各校確認停班停課。'], meta: {}, attachments: [] };
assert.ok(hlcHelper.detectDisasterAlert(quakeData), 'disaster announcement must trigger alert badge');
assert.ok(hlcHelper.buildLineSummary(quakeData).includes('防災／緊急優先'), 'LINE summary must show disaster badge');
assert.ok(/停班停課|地震/.test(edmsCode), 'edms.js red-flag guard must include Hualien disaster keywords');

// 14. 回歸測試（阿凱老師 Issue #6 對照 14 則處務公告實測回饋，v0.4.1）
const refDateData = {
  title: '轉知研習公告',
  meta: { publishDate: '2026-12-29 09:00:00' },
  paragraphs: ['一、依據教育部115年10月1日臺教字第1150099999號函辦理。', '二、活動日期：116年2月20日（星期六）。'],
  attachments: [],
};
assert.strictEqual(hlcHelper.extractFirstEventDate(refDateData), '20270220', 'must skip reference letter date and pick actual event date');
const brDom = new JSDOM(`<!doctype html><html><body>
  <div id="news_content">
    <h3><a id="news_favorite">★</a>換行測試公告</h3>
    <p>一、第一點說明。<br>二、第二點說明。<br/>三、第三點說明。</p>
  </div>
</body></html>`, { url: 'https://news.hlc.edu.tw/index.php?page=department&id=134599' });
const brData = hlcHelper.extractAnnouncement(brDom.window.document, 'https://news.hlc.edu.tw/index.php?page=department&id=134599');
assert.strictEqual(brData.paragraphs.length, 3, 'paragraphs separated by <br> must split into 3 distinct lines');
assert.strictEqual(brData.paragraphs[1], '二、第二點說明。');

// 15. 回歸測試（上游 Issue #1 高雄／臺南實測經驗：批示否定句不誤判綠標＋isMain 非 PDF 防呆）
const odisCode = fs.readFileSync(path.join(EXT, 'odis.js'), 'utf8');
const runiMatch = odisCode.match(/return\s+(\/\^\(\?:擬\|擬辦\|准\)\?如擬[\s\S]*?\$)\/\.test\(t\);/);
assert.ok(runiMatch, 'odis.js must keep strict anchored 如擬 regex');
const runiRegex = new RegExp(runiMatch[1].slice(1));
assert.ok(runiRegex.test('如擬'), '如擬 should match');
assert.ok(runiRegex.test('擬如擬辦理'), '擬如擬辦理 should match');
for (const bad of ['不同意', '不可', '礙難同意', '請修正後如擬', '不宜如擬', '如擬，惟請修正']) {
  assert.ok(!runiRegex.test(bad), `negative/conditional opinion "${bad}" must NOT match 如擬`);
}
const bgCode = fs.readFileSync(path.join(EXT, 'background.js'), 'utf8');
assert.ok(/P\.isMainDocName\(f\.name\)\s*&&\s*\/\\\.pdf\$\/i\.test\(f\.name\)/.test(bgCode), 'background.js must verify .pdf before treating isMainDocName as main PDF');
const isMainHits = bgCode.match(/P\.isMainDocName\(f\.name\)/g) || [];
const isMainGuarded = bgCode.match(/P\.isMainDocName\(f\.name\)\s*&&\s*\/\\\.pdf\$\/i\.test\(f\.name\)/g) || [];
assert.strictEqual(isMainGuarded.length, isMainHits.length, 'every P.isMainDocName check in background.js must be guarded by .pdf check');

// 16. 回歸測試（parser.js buildCalendarUrl 跳過含「辦理／研習」之「依據…號函」舊公文發文日）
const calRefSingle = P.buildCalendarUrl({
  date: '115年12月29日',
  subject: '轉知教師研習資訊',
  paragraphs: {
    '說明': [
      { text: '一、依據教育部115年10月1日臺教字第1150099999號函辦理本縣教師研習。' },
      { text: '二、活動日期：116年2月20日上午9時至11時。' },
    ],
  },
});
assert.ok(calRefSingle && calRefSingle.dateLabel.startsWith('2027/02/20'), `buildCalendarUrl must skip ref letter date even when clause contains 辦理/研習, got: ${calRefSingle && calRefSingle.dateLabel}`);
const calRefSamePara = P.buildCalendarUrl({
  date: '115年12月29日',
  subject: '檢送活動實施計畫',
  paragraphs: {
    '說明': [
      { text: '依據教育部115年10月1日臺教字第1150099999號函辦理。活動訂於116年3月5日舉行。' },
    ],
  },
});
assert.ok(calRefSamePara && calRefSamePara.dateLabel.startsWith('2027/03/05'), `buildCalendarUrl must split sentences inside same paragraph, got: ${calRefSamePara && calRefSamePara.dateLabel}`);

// 17. 回歸測試（最高規格總體檢 P1/P2：Native Host 一致性、禁桃園商店 ID、PIN null 安全、title 移除 script/style）
const editionCode = fs.readFileSync(path.join(EXT, 'edition.js'), 'utf8');
const psInstaller = fs.readFileSync(path.join(EXT, 'native', 'install-converter.ps1'), 'utf8');
const edHostMatch = editionCode.match(/convertHost:\s*'([^']+)'/);
const psHostMatch = psInstaller.match(/\$name\s*=\s*'([^']+)'/);
assert.ok(edHostMatch && psHostMatch && edHostMatch[1] === psHostMatch[1], 'edition.js convertHost must match install-converter.ps1 $name');
assert.ok(!/mgngigfchifffeiajgekeeadcoglcfbe|smes/i.test(psInstaller), 'install-converter.ps1 must NOT contain Taoyuan store ID or SMES');
assert.ok(/bomber0910-ui\/tw-school-gongwen-autofill\/hualien\/extension\/native\//.test(optionsCode), 'options.js native installer URL must point to hualien branch');
assert.ok(!/pinEl\.value|getElementById\(['"]rtbcPIN_CODE['"]\)\.value/.test(edmsMainCode), 'edms-main.js must NOT read rtbcPIN_CODE.value (v0.5.18+ zero-PIN-read hardening)');
assert.ok(/花蓮縣公文自動填入小幫手[\s\S]{0,30}esc\(ver\)/.test(odisCode), 'odis.js update banner must use Hualien name and esc(ver)');
assert.ok(/querySelectorAll\([^)]*script,\s*style/.test(hlcNewsCode), 'hlc-news.js extractTitle must strip script/style tags');

// 18. 回歸測試（公文處理流程 4 項預防性強化：5A 跨登入頁草稿接續、4B 文章分類提醒、3A 人工點擊說明、6B 彈出式視窗 FAQ）
const panelCode = fs.readFileSync(path.join(EXT, 'panel.js'), 'utf8');
assert.ok(/\/hlc-news-draft\/\.test\(location\.hash\)/.test(panelCode), 'panel.js must handle #hlc-news-draft hash');
assert.ok(/else if \(hasChromeStorage\)[\s\S]{0,400}hlcNewsDraft/.test(panelCode), 'panel.js must keep fallback to consume hlcNewsDraft when hash is dropped by login redirect');
assert.ok(/文章分類/.test(panelCode), 'panel.js must remind users to verify article category before publishing');
assert.ok(/花蓮安全版已移除背景自動點擊/.test(odisCode), 'odis.js batch archive intro must explain manual OK click in Hualien build');
const guideHtml = fs.readFileSync(path.join(ROOT, 'hualien', '花蓮縣公文自動填入小幫手_教學手冊.html'), 'utf8');
assert.ok(/彈出式視窗/.test(guideHtml), 'tutorial guide must include pop-up blocker FAQ');
assert.ok(!/戰情室|戰情|系統管理員|管理員|承辦|豐裡|林榮|校務站/.test(guideHtml), 'tutorial guide must NOT contain forbidden or single-school terms');

// 19. 回歸測試（v0.5.13 花蓮縣公版收斂：移除豐裡專屬選項與單校網址、保留 sensitive-review.js 常駐安全防護）
assert.strictEqual(manifest.version, '0.5.18', 'manifest.json version must be 0.5.18');
assert.ok(fs.existsSync(path.join(EXT, 'sensitive-review.js')), 'missing sensitive-review.js');
assert.ok(!fs.existsSync(path.join(EXT, 'flps-review.js')), 'flps-review.js must be renamed to sensitive-review.js');
assert.ok(!fs.existsSync(path.join(EXT, 'flps-intake.js')), 'flps-intake.js must be removed from public county edition');
assert.ok(!fs.existsSync(path.join(EXT, 'native', 'flps-agent.cjs')), 'flps-agent.cjs must be removed from public county edition');
assert.ok(manifest.host_permissions.includes('https://*.hlc.edu.tw/*'), 'manifest must use county-wide *.hlc.edu.tw');
assert.ok(!/llps\.hlc\.edu\.tw|flps\.hlc\.edu\.tw/.test(JSON.stringify(manifest)), 'manifest must NOT contain single-school domains');
assert.ok(!/豐裡|送到校務站|flpsAI|flps-intake|flps-agent/i.test(fs.readFileSync(path.join(EXT, 'options.html'), 'utf8')), 'options.html must NOT contain Fengli options');
require(path.join(EXT, 'sensitive-review.js'));
const senR = globalThis.HLSensitiveReview;
assert.strictEqual(senR.inspect('主旨：召開本縣研習會議。說明：請準時出席。').key, 'meeting', 'sensitive-review should classify meeting by default');
assert.strictEqual(senR.inspect('密件\n主旨：測試').key, 'hold', 'sensitive-review must block restricted docs');
assert.strictEqual(senR.inspect('主旨：性平事件調查通知').key, 'hold', 'sensitive-review must hold sensitive docs');
assert.ok(/e\.isTrusted\s*&&\s*closestEl\(e\.target,\s*'#RadButtonOK'\)/.test(edmsMainCode), 'edms-main.js must require trusted human click for #RadButtonOK');
assert.ok(/if \(job\.aiDraft\)\s*\{\s*job\.autoSend = false;/.test(edmsMainCode), 'edms-main.js must disable autoSend for aiDraft');
assert.ok(/GDMS_LOGIN/.test(odisCode), 'odis.js must detect GDMS_LOGIN redirect on expired session');

// 20. 回歸測試（純本地 AI local-ai.js：零連網、密件／個資必擋、舊電腦安全降級、範本智慧置頂）
const localAiCode = fs.readFileSync(path.join(EXT, 'local-ai.js'), 'utf8');
assert.ok(!/\bfetch\(|XMLHttpRequest|\.innerHTML\s*=|openai\.com|generativelanguage\.googleapis|anthropic\.com/i.test(localAiCode), 'local-ai.js must be 100% local with zero network calls or innerHTML');
require(path.join(EXT, 'local-ai.js'));
const LA = globalThis.HLLocalAI;
const sampleTpls = [
  { label: '網路公告周知', text: '網路公告周知' },
  { label: '擬存參', text: '擬存參' },
  { label: '出差研習（公差假出席）', text: '職將報名參加研習' },
];
assert.strictEqual(LA.recommendByReview(sampleTpls, { key: 'meeting', title: '會議活動' }).index, 2, 'local-ai recommendByReview must pick meeting template');
assert.strictEqual(LA.recommendByReview(sampleTpls, { key: 'announce', title: '轉知宣導' }).index, 0, 'local-ai recommendByReview must pick announce template');
assert.strictEqual(LA.recommendByReview(sampleTpls, { key: 'inform', title: '存參候選' }).index, 1, 'local-ai recommendByReview must pick inform template');
assert.strictEqual(LA.recommendByReview(sampleTpls, { key: 'hold', title: '人工核對' }), null, 'local-ai must NOT recommend for hold');
Promise.all([
  LA.checkAvailability().then((st) => assert.strictEqual(st, 'unavailable', 'should gracefully return unavailable in Node')),
  LA.suggestDraft({ title: '密件\n測試公文' }).then((r) => assert.ok(r && r.blocked === true, 'restricted doc must be blocked before AI')),
  LA.suggestDraft({ title: '一般研習通知' }).then((r) => assert.ok(r && r.unavailable === true, 'missing Chrome Nano must degrade gracefully')),
]).then(() => {
  // 21. 回歸測試（v0.5.5 花蓮 EDMS 檔號設定彈窗：遞迴辨識、動態欄位索引、null 安全）
  assert.ok(/function findFileNoCols\(d\)/.test(edmsMainCode), 'edms-main.js must dynamically detect file-number table columns');
  assert.ok(/function findFileFrameDeep\(/.test(edmsMainCode) && /isFileNoDoc\(/.test(edmsMainCode), 'edms-main.js must recursively detect RadGrid file-number popup');
  assert.ok(/if \(i\)\s*\{\s*i\.value = caseNo;/.test(edmsMainCode), 'edms-main.js must null-check rtbcCASE_NO');
  assert.ok(/找不到檔號設定視窗的「確定」按鈕/.test(edmsMainCode), 'edms-main.js must provide fallback OK button lookup');
  // 22. 回歸測試（校長角色：免填檔號即可儲存＋快速套用內建校長範例）
  const optHtmlCode = fs.readFileSync(path.join(EXT, 'options.html'), 'utf8');
  assert.ok(/data-director-preset="principal"/.test(optHtmlCode), 'options.html must provide principal quick preset button');
  assert.ok(/principal:\s*\{[\s\S]{0,80}office:\s*'校長室'/.test(optionsCode), 'options.js DIRECTOR_PRESETS must include principal');
  assert.ok(/const isPrincipal = v\.office === '校長室' \|\| \/校長\/\.test\(v\.title\);[\s\S]{0,120}!isPrincipal/.test(optionsCode), 'options.js validate() must allow principal without filing codes');
  // 23. 回歸測試（阿凱老師 v0.5.5 審閱建議：9 組漏攔敏感詞全數攔截＋PRIVACY.md 明確宣告 100% 本機與行政院 AI 指引）
  for (const kw of ['性別事件', '性騷擾', '性侵害', '家庭暴力', '兒童及少年保護', '校安通報', '輔導紀錄', '特殊教育學生鑑定', '中輟']) {
    assert.strictEqual(senR.inspect(`主旨：有關${kw}事項。`).key, 'hold', `sensitive-review must hold sensitive keyword: ${kw}`);
  }
  const privacyMd = fs.readFileSync(path.join(ROOT, 'hualien', 'PRIVACY.md'), 'utf8');
  assert.ok(/sensitive-review\.js/.test(privacyMd) && !/flps-intake\.js|flps-agent\.cjs|豐裡/.test(privacyMd), 'PRIVACY.md must describe county-wide local edition with no Fengli residuals');
  assert.ok(/使用生成式 AI 參考指引/.test(privacyMd), 'PRIVACY.md must reference Executive Yuan generative AI guidelines');
  // 24. 回歸測試（GEMINI.md 8 條鐵律收斂：教學手冊版號必同步、移除不可達自動點確定文案、hlc-news 引用句規則對齊）
  assert.ok(guideHtml.includes(`v${manifest.version}｜互動式教學手冊`), `tutorial guide title must match manifest v${manifest.version}`);
  assert.ok(guideHtml.includes(`hualien-Od-helper-v${manifest.version}.zip`), `tutorial guide zip reference must match v${manifest.version}`);
  assert.ok(!/並自動按下「確定」/.test(edmsMainCode), 'edms-main.js must NOT contain stale auto-click OK message');
  assert.ok(/諒\\s\*達/.test(hlcNewsCode) && /計\\s\*達/.test(hlcNewsCode) && /發\\s\*文/.test(hlcNewsCode), 'hlc-news.js RE_REF must align with parser.js');
  // 25. 回歸測試（v0.5.8 花蓮三段式便簽主旨／說明／擬辦相容，且不誤刪他段）
  assert.ok(/function findSignContentTarget\(editable\)/.test(edmsMainCode), 'edms-main.js must support Hualien 3-section memo target lookup');
  assert.ok(/if \(target\.unified\)/.test(edmsMainCode), 'edms-main.js must only clear sibling paragraphs in unified memo mode');
  // 26. 回歸測試（v0.5.9 花蓮三段式便簽自動補填空白之主旨與說明，且不覆蓋既有內容、不編造缺欄）
  assert.ok(/function readIncomingForMemo\(\)/.test(edmsMainCode), 'edms-main.js must extract incoming doc metadata for Hualien memo');
  assert.ok(/function fillMemoSectionIfEmpty\(/.test(edmsMainCode), 'edms-main.js must only fill empty 主旨/說明 sections');
  assert.ok(/if \(bodyOnly\) return;/.test(edmsMainCode), 'edms-main.js fillMemoSectionIfEmpty must preserve existing content');
  assert.ok(/hasInlineLabel/.test(edmsMainCode), 'edms-main.js fillMemoSectionIfEmpty must preserve inline label prefix');
  assert.ok(/發\\s\*文\\s\*日\\s\*期\|發\\s\*文\\s\*字\\s\*號/.test(edmsMainCode), 'edms-main.js readIncomingForMemo must require incoming letter markers');
  // 27. 回歸測試（v0.5.10 校長「線上簽核決行」意見欄自動填入＋保護花蓮三段式便簽不被會辦／核稿意見覆蓋）
  assert.ok(/function hasSignEditable\(\)[\s\S]{0,220}findSignContentTarget\(ed\)/.test(edmsMainCode), 'hasSignEditable must recognize Hualien 3-section memo via findSignContentTarget');
  assert.ok(/function fillDecisionOpinion\(text\)/.test(edmsMainCode), 'edms-main.js must provide fillDecisionOpinion for Hualien approval dialog');
  assert.ok(/if \(job\.review && \(sendNextFrame\(\) \|\| hasTopMenu\('決行'\)\)\)/.test(edmsMainCode), 'GW_SIGN_FILL must route review opinion to approval dialog when 決行 is present');
  assert.ok(/if \(tChk && !tChk\.unified\)/.test(edmsMainCode), 'edms-main.js must refuse overwriting Hualien 3-section memo with review opinion');
  assert.ok(/ev\.data\.steps\.length === 1 && ev\.data\.steps\[0\] === '意見'/.test(edmsCode), 'edms.js must display clear manual-OK message after filling decision opinion');
  // 28. 回歸測試（v0.5.11 校長模式精簡：免填檔號仍更新 GW_PROFILE、僅顯示「決行意見」、隱藏擬辦範本與分頁）
  const stCode = fs.readFileSync(path.join(EXT, 'sign-templates.js'), 'utf8');
  assert.ok(/if \(cfg\) root\.GW_PROFILE = \{ office: cfg\.office \|\| '', title: cfg\.title \|\| '' \};[\s\S]{0,160}const ok = !!\(cfg && Array\.isArray\(cfg\.templates\)/.test(stCode), 'sign-templates.js must update GW_PROFILE even when classes is empty (principal)');
  assert.ok(/function isPrincipalProfile\(\)/.test(edmsCode) && /const principalOnly = isPrincipal && hasReview;/.test(edmsCode), 'edms.js must compute principalOnly mode');
  assert.ok(/決行意見（自動填入意見欄）/.test(edmsCode) && /<div class="rv-group">決行意見<\/div>/.test(edmsCode), 'edms.js must rename label to 決行意見 for principal');
  assert.ok(/const isPrincipalCfg =/.test(optionsCode) && /'我的決行意見'/.test(optionsCode) && /rv\.check = \[\]/.test(optionsCode), 'options.js must show only 決行意見 and auto-merge legacy check items for principal');
  // 29. 回歸測試（v0.5.12 最嚴謹 8 大類學校敏感詞矩陣：寧可誤攔，不可漏攔）
  for (const kw of [
    '學生自我傷害', '教師考核會', '學生名單', '性別平等教育委員會會議紀錄',
    '自傷', '自殺', '體罰', '不當管教', 'IEP', '個別化教育計畫', '低收入戶',
    '成績考核會', '教評會', '教師評審委員會', '懲處', '解聘', '職場霸凌',
    '政風', '法院', '地檢署', '審計', '媒體', '診斷證明', '銀行帳號', '清冊',
    '學 生 名 單', '性 別 平 等 教 育 委 員 會', '底價', '評選委員', '群聚', '停班停課', '毒品',
  ]) {
    assert.strictEqual(senR.inspect(`主旨：有關${kw}事項。`).key, 'hold', `sensitive-review must hold strict sensitive keyword: ${kw}`);
  }
  assert.strictEqual(senR.inspect('主旨：召開本縣教師專業成長研習會議。說明：請準時出席。').key, 'meeting', 'ordinary public workshop must still classify as meeting');
  // 30. 回歸測試（v0.5.14 吸收純本機安全亮點：校網公開發布前二次攔截＋30 分鐘同標題 SHA-256 防重複發文提醒）
  for (const kw of ['不得公開', '不宜公開', '禁止公開', '內部使用', '禁止轉載', '限校內', '戶籍', '聯絡清冊']) {
    assert.strictEqual(senR.checkPublicRisk(`測試內容含${kw}`), true, `checkPublicRisk must flag non-public keyword: ${kw}`);
  }
  assert.strictEqual(senR.checkPublicRisk('本縣辦理教師專業成長研習，歡迎報名參加。'), false, 'checkPublicRisk must allow ordinary public workshop');
  const postScript = manifest.content_scripts.find((c) => (c.matches || []).some((m) => m.includes('post.php')) && (c.js || []).includes('panel.js'));
  assert.ok(postScript && postScript.js.includes('sensitive-review.js'), 'manifest must load sensitive-review.js before panel.js on post.php');
  assert.ok(/checkPublicRisk\(/.test(panelCode) && /hlRecentPosts/.test(panelCode) && /SHA-256/.test(panelCode), 'panel.js must run public-risk check and SHA-256 30-min duplicate guard');
  // 31. 回歸測試（阿凱老師 Issue #6 對 v0.5.10 / v0.5.14 檢核建議：三段式便簽防覆蓋、不退回主旨、補 10 詞、提示命中詞）
  assert.ok(/function signParas\(\)[\s\S]{0,600}findSignContentTarget\(editable\)/.test(edmsMainCode), 'signParas() must inspect Hualien 3-section 擬辦 field so confirmOverwrite & aiDraft work');
  assert.ok(!/findMemoSection\(editable,\s*'主旨'\)/.test(edmsMainCode.match(/function findSignContentTarget[\s\S]*?\n  \}/)[0]), 'findSignContentTarget must NOT fall back to 主旨');
  for (const kw of ['性侵案件', '校安事件', '自殘', '輕生', '未成年懷孕', '保護令', '轉介輔導', '獎懲委員會', '情緒障礙', '監護權']) {
    assert.strictEqual(senR.inspect(`主旨：有關${kw}事項。`).key, 'hold', `sensitive-review must hold Akai review keyword: ${kw}`);
  }
  const sampleHits = senR.findPublicRiskHits('防災演練及得獎名單 A123456789');
  assert.ok(sampleHits.includes('防災') && sampleHits.includes('名單') && sampleHits.includes('身分證字號') && !sampleHits.includes('A123456789'), 'findPublicRiskHits must report matched keywords and mask PII numbers');
  assert.ok(/findPublicRiskHits\(/.test(panelCode) && /命中字詞/.test(panelCode), 'panel.js warning must display matched keywords');
  // 32. 回歸測試（M1 對稱性守門員：凡 edms-main.js 引用「不分段有項次」的函式，必同步支援花蓮三段式便簽）
  const allowedUnifiedRefs = ['hasSignEditable', 'signParas', 'findSignContentTarget', 'setContent', 'contentHtml'];
  const unifiedMatches = edmsMainCode.match(/(?:function\s+(\w+)[\s\S]{0,600}?)?不分段有項次/g) || [];
  assert.ok(unifiedMatches.length >= 3, 'edms-main.js must contain unified memo checks in expected helper functions');
  for (const fnName of ['hasSignEditable', 'signParas', 'findSignContentTarget']) {
    const m = edmsMainCode.match(new RegExp(`function ${fnName}\\([\\s\\S]*?\\n  \\}`));
    assert.ok(m, `missing expected function ${fnName}`);
    const body = m[0];
    if (fnName !== 'findSignContentTarget') {
      assert.ok(/findSignContentTarget\(/.test(body), `M1 symmetry guard: ${fnName}() must delegate to findSignContentTarget() for Hualien 3-section memos`);
    }
  }
  assert.ok(allowedUnifiedRefs.includes('setContent') && /if \(target\.unified\)/.test(edmsMainCode), 'setContent() must branch cleanly on target.unified');
  // 33. 回歸測試（阿凱視角自我體檢：擬辦內聯前綴保留、密等：密 hits 非空、連字號手機遮蔽攔截、panel.js DOMParser）
  assert.ok(/keepNiLabel/.test(edmsMainCode), 'edms-main.js setContent must preserve inline 擬辦： prefix for Hualien 3-section memos');
  assert.strictEqual(senR.checkPublicRisk('請聯繫 0912-345-678'), true, 'sensitive-review must catch hyphenated mobile number');
  assert.deepStrictEqual(senR.findPublicRiskHits('密等：密'), ['密等標記'], 'findPublicRiskHits must report 密等標記 for 密等：密');
  assert.ok(/new DOMParser\(\)\.parseFromString\(String\(rawHtml/.test(panelCode) && /extractPlainText\(pubHtml\)/.test(panelCode), 'panel.js must parse pubHtml with DOMParser instead of innerHTML');
  // 34. 回歸測試（v0.5.18 單件發文歸檔整合與 M1 對稱性：不讀 PIN 值、統一 2000 字視窗、排除來文號、ev.origin 對稱、保留 v0.5.17 掛鉤）
  const edmsCode34 = fs.readFileSync(path.join(EXT, 'edms.js'), 'utf8');
  assert.ok(!/pinEl\.value/.test(edmsMainCode), 'edms-main.js must NOT read rtbcPIN_CODE.value');
  assert.ok(/window\.__gwVerifyArchiveDocument/.test(edmsMainCode) && /window\.__gwSignText/.test(edmsMainCode), 'edms-main.js must keep v0.5.17 and v0.5.18 test hooks');
  assert.ok(/\.slice\(0,\s*2000\)/.test(edmsCode34) && /\.slice\(0,\s*2000\)/.test(edmsMainCode), 'documentRoute() and verifyArchiveDocument() must share 2000-char scan window');
  assert.ok(/\(\?:\^\|\[[^\]]*發收來\]\)文號/.test(edmsCode34), 'edms.js pageDocNo() must exclude 來文號/收文號/發文號');
  assert.ok(/ev\.origin !== POST_ORIGIN/.test(edmsCode34.slice(edmsCode34.indexOf('GW_ARCHIVE_ASK') - 160, edmsCode34.indexOf('GW_ARCHIVE_ASK'))), 'GW_ARCHIVE_ASK listener must verify ev.origin');
  assert.ok(/data-gw-archive-only/.test(odisCode) && /handleArchiveConfirm/.test(odisCode) && /e\.isTrusted/.test(odisCode), 'odis.js must support self-created outgoing docs and enforce e.isTrusted');
  // 35. 回歸測試（Claude × ChatGPT 雙視角整體檢核：全域 origin 對稱、busy 回報、常駐核對提示、禁用詞、PRIVACY 同步）
  for (const [name, src] of [['edms.js', edmsCode34], ['edms-main.js', edmsMainCode]]) {
    const handlers = src.match(/window\.addEventListener\('message',[\s\S]{0,180}/g) || [];
    assert.ok(handlers.length >= 4, `${name} must have message listeners`);
    for (const h of handlers) {
      assert.ok(/origin\s*[!=]==\s*POST_ORIGIN/.test(h), `M1 symmetry guard: every message listener in ${name} must check origin against POST_ORIGIN -> ${h.split('\n')[1]}`);
    }
  }
  assert.ok(/if \(busy\) \{[\s\S]{0,200}GW_ARCHIVE_DONE/.test(edmsMainCode), 'edms-main.js must reply GW_ARCHIVE_DONE when busy');
  assert.ok(/if \(ev\.data\.type === 'GW_ARCHIVE_ASK'\) say\(ev\.data\.msg, false, 0\);/.test(edmsCode34), 'GW_ARCHIVE_ASK toast must stay visible until user acts');
  assert.ok(/archiveKind\(tr\) !== '存查歸檔'/.test(odisCode), 'getArchiveCandidates() must reuse archiveKind()');
  const optionsHtml35 = fs.readFileSync(path.join(EXT, 'options.html'), 'utf8');
  assert.ok(!/別的處室承辦/.test(optionsHtml35) && !/別的處室承辦/.test(optionsCode), 'options.html/options.js must NOT use forbidden term 承辦 in user-facing UI');
  const privacyMd35 = fs.readFileSync(path.join(ROOT, 'hualien', 'PRIVACY.md'), 'utf8');
  assert.ok(/hlRecentPosts/.test(privacyMd35), 'PRIVACY.md must document hlRecentPosts SHA-256 hash storage');
  if (failures.length) {
    console.error('Hualien checks FAILED:\n' + failures.join('\n'));
    process.exit(1);
  }
  console.log(`HUALIEN_CHECKS_PASSED (${jsFiles.length} JS files scanned, manifest v${manifest.version})`);
}).catch((err) => {
  console.error('Hualien async checks FAILED:', err);
  process.exit(1);
});
