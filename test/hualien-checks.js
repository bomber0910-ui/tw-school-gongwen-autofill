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

if (failures.length) {
  console.error('Hualien checks FAILED:\n' + failures.join('\n'));
  process.exit(1);
}

console.log(`HUALIEN_CHECKS_PASSED (${jsFiles.length} JS files scanned, manifest v${manifest.version})`);
