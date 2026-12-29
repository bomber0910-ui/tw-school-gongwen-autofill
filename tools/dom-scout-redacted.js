/*
 * 花蓮林榮國小「公文自動填入小幫手」— 去識別化 DOM 偵察腳本
 *
 * 使用方式：
 *   1. 在 Chrome 登入 odis.hl.gov.tw（或 www.llps.hlc.edu.tw 公告新增頁）
 *   2. 按 F12 開啟 DevTools → 切換到「Console」分頁
 *   3. 整段貼上本檔內容並按 Enter
 *   4. 腳本會自動把「去識別化結構 JSON」複製到剪貼簿，直接貼回給改裝團隊即可
 *
 * 隱私保護保證：
 *   - 絕不讀取任何 input/textarea/select 的 .value（已填入的文字與密碼）
 *   - 絕不讀取公文主旨、內文段落、文號或姓名
 *   - 網址查詢參數僅保留「參數名稱（keys）」，移除參數值（values）
 *   - 按鈕標籤僅保留 12 字以內且不含連續 4 位以上數字的短介面文字
 *   - 全程只在瀏覽器本機執行，不會發出任何網路請求
 */
(() => {
  'use strict';

  const MAX_ITEMS = 120;
  const MAX_DEPTH = 4;

  function redactUrl(raw) {
    try {
      const u = new URL(raw, location.href);
      const keys = Array.from(new Set(u.searchParams.keys())).slice(0, 20);
      return {
        origin: u.origin,
        pathname: u.pathname.replace(/\d{4,}/g, '{NUM}'),
        queryKeys: keys,
      };
    } catch {
      return { origin: '', pathname: '', queryKeys: [] };
    }
  }

  function safeShortLabel(el) {
    if (!el) return '';
    const tag = el.tagName.toLowerCase();
    // 僅對按鈕或表單標籤讀取短文字，避免撈到公文內文
    if (!['button', 'label', 'a', 'th'].includes(tag) && el.getAttribute('role') !== 'button') {
      return '';
    }
    const raw = (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!raw || raw.length > 12) return '';
    if (/\d{4,}/.test(raw)) return ''; // 排除文號、電話、民國日期數字串
    return raw;
  }

  function cssHint(el) {
    const cls = typeof el.className === 'string'
      ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 4).join('.')
      : '';
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id ? el.id.replace(/\d{6,}/g, '{NUM}') : '',
      name: el.getAttribute('name') || '',
      class: cls,
      type: el.getAttribute('type') || '',
      role: el.getAttribute('role') || '',
      ariaLabel: (() => {
        const a = (el.getAttribute('aria-label') || '').trim();
        return a && a.length <= 16 && !/\d{4,}/.test(a) ? a : '';
      })(),
      placeholder: (() => {
        const p = (el.getAttribute('placeholder') || '').trim();
        return p && p.length <= 16 && !/\d{4,}/.test(p) ? p : '';
      })(),
      disabled: !!el.disabled,
      label: safeShortLabel(el),
      hasOnclick: el.hasAttribute('onclick'),
    };
  }

  function detectEditors(doc, win) {
    const found = [];
    if (win.CKEDITOR || doc.querySelector('.cke, .cke_editable, .ck-editor')) found.push('CKEditor');
    if (win.tinymce || doc.querySelector('.tox-tinymce, .mce-tinymce')) found.push('TinyMCE');
    if (doc.querySelector('[contenteditable="true"]')) found.push('contenteditable');
    if (doc.querySelector('input[type="file"]')) found.push('file-input');
    return found;
  }

  function scanDoc(doc, win, framePath, depth) {
    const forms = Array.from(doc.querySelectorAll('form')).slice(0, 15).map((f) => ({
      id: f.id || '',
      name: f.getAttribute('name') || '',
      method: (f.getAttribute('method') || 'get').toLowerCase(),
      action: f.getAttribute('action') ? redactUrl(f.getAttribute('action')) : null,
      fieldCount: f.querySelectorAll('input, textarea, select').length,
    }));

    const inputs = Array.from(doc.querySelectorAll('input, textarea, select'))
      .filter((el) => el.getAttribute('type') !== 'hidden' && el.getAttribute('type') !== 'password')
      .slice(0, MAX_ITEMS)
      .map(cssHint);

    const buttons = Array.from(doc.querySelectorAll('button, input[type="button"], input[type="submit"], [role="button"], a[onclick]'))
      .slice(0, MAX_ITEMS)
      .map((el) => {
        const info = cssHint(el);
        if (el.tagName.toLowerCase() === 'input') {
          // 僅對 button/submit 保留短標籤，絕不讀 text/password input 的 value
          const t = (el.getAttribute('type') || '').toLowerCase();
          if (t === 'button' || t === 'submit') {
            const v = (el.getAttribute('value') || '').trim();
            if (v && v.length <= 12 && !/\d{4,}/.test(v)) info.label = v;
          }
        }
        return info;
      });

    const passwordFieldPresent = !!doc.querySelector('input[type="password"]');
    const frames = [];

    if (depth < MAX_DEPTH) {
      const frameEls = Array.from(doc.querySelectorAll('iframe, frame')).slice(0, 20);
      frameEls.forEach((fr, idx) => {
        const srcMeta = fr.getAttribute('src') ? redactUrl(fr.getAttribute('src')) : null;
        const entry = {
          index: idx,
          path: `${framePath} > ${fr.tagName.toLowerCase()}[${idx}]`,
          id: fr.id || '',
          name: fr.getAttribute('name') || '',
          src: srcMeta,
          sameOrigin: false,
        };
        try {
          const cdoc = fr.contentDocument;
          const cwin = fr.contentWindow;
          if (cdoc && cwin) {
            entry.sameOrigin = true;
            entry.scan = scanDoc(cdoc, cwin, entry.path, depth + 1);
          }
        } catch {
          entry.sameOrigin = false;
        }
        frames.push(entry);
      });
    }

    return {
      framePath,
      url: redactUrl(win.location.href),
      editors: detectEditors(doc, win),
      hasPasswordInput: passwordFieldPresent,
      forms,
      inputs,
      buttons,
      frames,
    };
  }

  const report = {
    tool: 'hualien-od-helper-dom-scout-redacted',
    schemaVersion: 1,
    capturedAt: new Date().toISOString().slice(0, 10),
    page: scanDoc(document, window, 'top', 0),
  };

  const json = JSON.stringify(report, null, 2);
  console.log('[偵察完成] 去識別化 DOM 結構（已排除所有輸入值與公文內容）：', report);

  if (typeof copy === 'function') {
    copy(json);
    console.log('[已複製] 結果 JSON 已複製到剪貼簿，可直接貼回對話中。請再目視確認不含個資。');
  } else {
    console.log('[手動複製] 請複製下方 JSON：\n' + json);
  }

  return report;
})();
