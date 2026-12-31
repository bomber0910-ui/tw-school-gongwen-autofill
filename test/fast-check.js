/*
 * 快速平行驗證總檢（test/fast-check.js）
 * 目的：以 Node.js 平行執行所有必檢測試與單校殘留掃描，將原本 10–15 秒的長指令串縮短為 1–3 秒，
 *       避免指令掉進背景任務或遇系統重啟中斷。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const EXT = path.join(ROOT, 'extension');
const START = Date.now();

const TESTS = [
  'test/akai-redteam.js',
  'test/edms-memo-sim.js',
  'test/archive-outgoing-sim.js',
  'test/hualien-checks.js',
  'test/edms-fileno.js',
  'test/unit.js',
];

function runTest(rel) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    execFile(process.execPath, [path.join(ROOT, rel)], { cwd: ROOT, timeout: 15000 }, (err, stdout, stderr) => {
      const ms = Date.now() - t0;
      const lines = String(stdout || '').trim().split(/\r?\n/).filter(Boolean);
      const lastLine = lines[lines.length - 1] || '';
      resolve({ rel, ok: !err, ms, summary: lastLine, err: err ? String(stderr || err.message).trim() : '' });
    });
  });
}

function scanResiduals(dir) {
  const re = /豐裡|flps|FLPS|llps|校務站/;
  const exts = new Set(['.js', '.html', '.json', '.css', '.md']);
  const hits = [];
  const walk = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, ent.name);
      if (ent.isDirectory()) walk(p);
      else if (exts.has(path.extname(ent.name).toLowerCase())) {
        const text = fs.readFileSync(p, 'utf8');
        text.split(/\r?\n/).forEach((line, idx) => {
          if (re.test(line)) hits.push(`${path.relative(ROOT, p)}:${idx + 1}: ${line.trim()}`);
        });
      }
    }
  };
  walk(dir);
  return hits;
}

(async () => {
  const results = await Promise.all(TESTS.map(runTest));
  const residualHits = scanResiduals(EXT);
  let failed = false;

  for (const r of results) {
    console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.rel} (${r.ms}ms) ${r.ok ? r.summary : ''}`);
    if (!r.ok) {
      failed = true;
      console.error(r.err);
    }
  }
  if (residualHits.length) {
    failed = true;
    console.error('FAIL residual scan:\n' + residualHits.join('\n'));
  } else {
    console.log('PASS EXTENSION_AUDIT_ZERO_RESIDUALS');
  }

  const totalMs = Date.now() - START;
  console.log(`${failed ? 'FAST_CHECK_FAILED' : 'FAST_CHECK_PASSED'} (${totalMs}ms)`);
  if (failed) process.exit(1);
})();
