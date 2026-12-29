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
assert.ok((manifest.optional_host_permissions || []).includes('https://*.hlc.edu.tw/*'), 'missing *.hlc.edu.tw optional host permission');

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

if (failures.length) {
  console.error('Hualien checks FAILED:\n' + failures.join('\n'));
  process.exit(1);
}

console.log(`HUALIEN_CHECKS_PASSED (${jsFiles.length} JS files scanned, manifest v${manifest.version})`);
