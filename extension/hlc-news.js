/*
 * 花蓮縣教育處處務公告（https://news.hlc.edu.tw）→ XOOPS TadNews 一鍵轉無障礙草稿
 *
 * 功能：
 *   1. 在單篇處務公告頁（?page=department&id=...）右下角顯示兩顆按鈕：
 *      - 「</> 複製無障礙 HTML」：一鍵複製符合 WCAG 2.2 AA 的乾淨 HTML，貼到任何校網皆可用
 *      - 「📤 送校網草稿」：自動開啟設定好的校網 TadNews 新增公告頁並填入標題與內容（絕不自動按發布）
 *
 * 資安與隱私原則：
 *   - 100% 瀏覽器本機執行、不接外部 AI、零第三方伺服器連線
 *   - UI 與 DOM 組裝皆使用 createElement / textContent / escapeHtml，絕不直接把外部字串塞進 innerHTML
 *   - 附件連結僅允許 https://news.hlc.edu.tw/index.php?op=tufdl&...（不產生 javascript: 連結）
 */
(function (root) {
  'use strict';

  const NEWS_ORIGIN = 'https://news.hlc.edu.tw';
  const MAX_AGE_MS = 10 * 60 * 1000;

  function escHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function safeUrl(raw) {
    try {
      const u = new URL(String(raw || '').trim(), NEWS_ORIGIN);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
      return u.href;
    } catch {
      return '';
    }
  }

  function isDetailPage(loc) {
    try {
      const u = new URL(loc || location.href);
      return u.origin === NEWS_ORIGIN && /id=\d+/i.test(u.search);
    } catch {
      return false;
    }
  }

  function extractTitle(doc) {
    const h3 = doc.querySelector('#news_content > h3');
    if (!h3) return '';
    const clone = h3.cloneNode(true);
    clone.querySelectorAll('#news_favorite, a, button, i, svg, script, style').forEach((el) => el.remove());
    return String(clone.textContent || '').replace(/\s+/g, ' ').trim();
  }

  function extractMeta(doc) {
    const meta = { unit: '', publishDate: '', phone: '', publisher: '' };
    const cols = doc.querySelectorAll('#news_info > div.col');
    cols.forEach((col) => {
      const b = col.querySelector('b');
      const v = col.querySelector('.val');
      if (!b || !v) return;
      const label = String(b.textContent || '').replace(/\s+/g, '');
      const val = String(v.textContent || '').replace(/\s+/g, ' ').trim();
      if (!val) return;
      if (/^主辦單位/.test(label) && !meta.unit) meta.unit = val;
      else if (/^承辦單位/.test(label) && !meta.unit) meta.unit = val;
      else if (/^公告時間/.test(label)) meta.publishDate = val;
      else if (/^連絡電話/.test(label) || /^聯絡電話/.test(label)) meta.phone = val;
      else if (/^發布者/.test(label)) meta.publisher = val;
    });
    return meta;
  }

  function extractParagraphs(doc) {
    const container = doc.getElementById('news_content');
    if (!container) return [];
    const out = [];
    for (const child of Array.from(container.children)) {
      if (child.tagName === 'H3') continue;
      if (child.id === 'news_info' || child.id === 'news_files') continue;
      if (child.classList && child.classList.contains('dont-print')) continue;
      // 處理以 <br> 換行的公告，避免「一、二、三」黏成同一段（阿凱老師 Issue #6 實測建議）
      const clone = child.cloneNode(true);
      clone.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
      const rawLines = String(clone.textContent || '').split(/\n+/);
      for (const line of rawLines) {
        const text = line.replace(/\s+/g, ' ').trim();
        if (text) out.push(text);
      }
    }
    return out;
  }

  function extractAttachments(doc) {
    const list = [];
    const items = doc.querySelectorAll('#news_files > ul.tuf-icon > li.tuf-icon-item');
    items.forEach((li) => {
      const a = li.querySelector('a.thumbnail');
      const desc = li.querySelector('.file_description');
      const rawName = String((desc && desc.textContent) || (a && a.getAttribute('title')) || '附件').replace(/\s+/g, ' ').trim();
      let href = '';
      if (a) {
        const rawHref = String(a.getAttribute('href') || '').trim();
        const onclick = String(a.getAttribute('onclick') || '');
        if (rawHref && !/^javascript:/i.test(rawHref)) {
          href = safeUrl(rawHref);
        } else {
          // 非 PDF 附件（如 .odt）使用 onclick="downloadFile(<files_sn>, '<filename>')"
          const m = onclick.match(/downloadFile\(\s*(\d+)\s*,\s*['"]([^'"]+)['"]\s*\)/);
          if (m) {
            href = `${NEWS_ORIGIN}/index.php?op=tufdl&files_sn=${encodeURIComponent(m[1])}&fn=${encodeURIComponent(m[2])}`;
          }
        }
      }
      if (!href) return;
      const extMatch = rawName.match(/\.([A-Za-z0-9]{2,5})$/);
      const ext = extMatch ? extMatch[1].toUpperCase() : '檔案';
      list.push({ name: rawName, url: href, ext });
    });
    return list;
  }

  function linkifyText(text) {
    const escaped = escHtml(text);
    return escaped.replace(/https?:\/\/[^\s<>"'，。；、）)]+/g, (raw) => {
      const cleanUrl = raw.replace(/[.,;:!?]+$/, '');
      const tail = raw.slice(cleanUrl.length);
      return `<a href="${cleanUrl}" target="_blank" rel="noopener" title="另開新視窗">${cleanUrl}</a>${tail}`;
    });
  }

  function extractAnnouncement(doc, pageUrl) {
    const title = extractTitle(doc);
    const meta = extractMeta(doc);
    const paragraphs = extractParagraphs(doc);
    const attachments = extractAttachments(doc);
    const sourceUrl = safeUrl(pageUrl || (typeof location !== 'undefined' ? location.href : ''));
    return { title, meta, paragraphs, attachments, sourceUrl };
  }

  function buildAccessibleHtml(data) {
    const parts = [];
    if (data.meta && (data.meta.unit || data.meta.publishDate || data.meta.phone)) {
      const info = [];
      if (data.meta.unit) info.push(`<li><strong>發布單位：</strong>${escHtml(data.meta.unit)}</li>`);
      if (data.meta.publishDate) info.push(`<li><strong>公告時間：</strong>${escHtml(data.meta.publishDate)}</li>`);
      if (data.meta.phone) info.push(`<li><strong>聯絡電話：</strong>${escHtml(data.meta.phone)}</li>`);
      parts.push(`<h3>公告資訊</h3>\n<ul>\n${info.join('\n')}\n</ul>`);
    }
    if (data.paragraphs && data.paragraphs.length) {
      parts.push('<h3>公告內容</h3>');
      data.paragraphs.forEach((p) => {
        parts.push(`<p>${linkifyText(p)}</p>`);
      });
    }
    if (data.attachments && data.attachments.length) {
      const li = data.attachments.map((att) =>
        `<li><a href="${escHtml(att.url)}" target="_blank" rel="noopener" title="${escHtml(att.ext)}文件，另開新視窗">${escHtml(att.name)}</a></li>`
      );
      parts.push(`<h3>相關附件</h3>\n<ul>\n${li.join('\n')}\n</ul>`);
    }
    if (data.sourceUrl) {
      parts.push(`<p>資料來源：<a href="${escHtml(data.sourceUrl)}" target="_blank" rel="noopener" title="另開新視窗">花蓮縣教育處處務公告原頁</a></p>`);
    }
    return parts.join('\n\n');
  }

  function extractWorkshopCode(data) {
    const joined = [data.title || '', ...(data.paragraphs || [])].join(' ');
    const m = joined.match(/(?:研習|課程|活動)\s*代碼\s*[：:]?\s*([A-Za-z0-9\-]{4,14})/);
    return m ? m[1] : '';
  }

  function parseDateToken(s) {
    const mRoc = s.match(/\b(1[0-2]\d)\s*[年\/.\-]\s*(\d{1,2})\s*[月\/.\-]\s*(\d{1,2})\s*日?/);
    if (mRoc) {
      return `${Number(mRoc[1]) + 1911}${String(Number(mRoc[2])).padStart(2, '0')}${String(Number(mRoc[3])).padStart(2, '0')}`;
    }
    const mWest = s.match(/\b(20\d{2})\s*[年\/.\-]\s*(\d{1,2})\s*[月\/.\-]\s*(\d{1,2})\s*日?/);
    if (mWest) {
      return `${mWest[1]}${String(Number(mWest[2])).padStart(2, '0')}${String(Number(mWest[3])).padStart(2, '0')}`;
    }
    return '';
  }

  function extractFirstEventDate(data) {
    // 跳過「依據、字第、號函」等舊公文發文日引用句，避免誤當活動日期（阿凱老師 Issue #6 實測建議）
    const RE_REF = /(?:依\s*據|字\s*第|號\s*函|函\s*示|函\s*知|函\s*轉|發文日期|收文日期|發\s*文|奉\s*核|諒\s*達|計\s*達)/;
    const RE_EVENT_HINT = /(?:活動|研習|會議|報名|截止|期限|日期|時間|辦理|舉行)/;
    const chunks = (data.paragraphs || []).flatMap((p) => String(p).split(/[。；;]+/)).map((s) => s.trim()).filter(Boolean);
    const nonRef = chunks.filter((c) => !RE_REF.test(c));
    // 1. 優先找同時含活動／截止關鍵字的非引用句
    for (const c of nonRef) {
      if (RE_EVENT_HINT.test(c)) {
        const d = parseDateToken(c);
        if (d) return d;
      }
    }
    // 2. 次優先找任何非引用句的第一個日期
    for (const c of nonRef) {
      const d = parseDateToken(c);
      if (d) return d;
    }
    // 3. 都沒有才退回公告時間
    const pub = (data.meta && data.meta.publishDate) || '';
    const mPub = pub.match(/(20\d{2})-(\d{2})-(\d{2})/);
    return mPub ? `${mPub[1]}${mPub[2]}${mPub[3]}` : '';
  }

  function nextDayYmd(ymd) {
    if (!/^\d{8}$/.test(ymd)) return '';
    const dt = new Date(Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6)) - 1, Number(ymd.slice(6, 8)) + 1));
    return `${dt.getUTCFullYear()}${String(dt.getUTCMonth() + 1).padStart(2, '0')}${String(dt.getUTCDate()).padStart(2, '0')}`;
  }

  function detectDisasterAlert(data) {
    const joined = [data.title || '', ...(data.paragraphs || [])].join(' ');
    const m = joined.match(/(?:天然災害|停班停課|停班|停課|地震|豪雨|颱風|土石流|災損|搶修|淹水|撤離)/);
    return m ? m[0] : '';
  }

  function extractFirstUrl(data) {
    const joined = (data.paragraphs || []).join(' ');
    const m = joined.match(/https?:\/\/[^\s<>"'，。；、）)]+/);
    return m ? m[0].replace(/[.,;:!?]+$/, '') : '';
  }

  function buildLineSummary(data) {
    const alert = detectDisasterAlert(data);
    const code = extractWorkshopCode(data);
    const link = extractFirstUrl(data);
    const lines = [];
    if (alert) lines.push(`⚠️ 【防災／緊急優先｜${alert}】`);
    lines.push(`📌 ${data.title || '處務公告'}`);
    if (data.meta && data.meta.unit) lines.push(`🏢 發布單位：${data.meta.unit}`);
    if (data.meta && data.meta.publishDate) lines.push(`🗓 公告時間：${data.meta.publishDate.slice(0, 10)}`);
    if (code) lines.push(`🔢 研習代碼：${code}`);
    if (link) lines.push(`🔗 相關連結：${link}`);
    if (data.attachments && data.attachments.length) {
      const first = data.attachments[0].name;
      lines.push(`📎 附件：${first}${data.attachments.length > 1 ? ` 等 ${data.attachments.length} 件` : ''}`);
    }
    if (data.sourceUrl) lines.push(`🌐 原文：${data.sourceUrl}`);
    return lines.join('\n');
  }

  function buildCalendarUrl(data) {
    const ymd = extractFirstEventDate(data);
    const params = new URLSearchParams();
    params.set('action', 'TEMPLATE');
    params.set('text', data.title || '處務公告事項');
    if (ymd) params.set('dates', `${ymd}/${nextDayYmd(ymd)}`);
    const detail = buildLineSummary(data).slice(0, 1200);
    if (detail) params.set('details', detail);
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
  }

  // 匯出純函式供 Node.js / jsdom 測試使用
  root.HlcNewsHelper = {
    isDetailPage,
    extractAnnouncement,
    buildAccessibleHtml,
    detectDisasterAlert,
    extractWorkshopCode,
    extractFirstEventDate,
    buildLineSummary,
    buildCalendarUrl,
    MAX_AGE_MS,
  };

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (!isDetailPage(location.href)) return;
  if (window.__hlcNewsMounted) return;
  window.__hlcNewsMounted = true;

  function mountUi() {
    const data = extractAnnouncement(document, location.href);
    if (!data.title) return;
    if (document.getElementById('hlc-news-helper-host')) return;

    const host = document.createElement('div');
    host.id = 'hlc-news-helper-host';
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = `
      :host { all: initial; }
      .wrap { position: fixed; right: 20px; bottom: 20px; z-index: 2147483000; display: flex; flex-direction: column; gap: 8px; align-items: flex-end; font-family: "Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif; }
      button { border: 0; cursor: pointer; border-radius: 999px; padding: 10px 16px; font-size: 14px; font-weight: 700; box-shadow: 0 6px 18px rgba(0,0,0,.22); transition: transform .12s ease; }
      button:hover { transform: translateY(-1px); }
      .primary { background: #1e6f43; color: #fff; }
      .secondary { background: #fff; color: #1e6f43; border: 2px solid #1e6f43; }
      .row { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
      .alert-badge { background: #c2410c; color: #fff; font-size: 13px; font-weight: 700; padding: 6px 12px; border-radius: 999px; box-shadow: 0 4px 12px rgba(194,65,12,.35); }
      .toast { background: #1f2937; color: #fff; font-size: 13px; padding: 8px 14px; border-radius: 10px; max-width: 280px; line-height: 1.4; }
    `;
    shadow.appendChild(style);

    const wrap = document.createElement('div');
    wrap.className = 'wrap';

    const toastEl = document.createElement('div');
    toastEl.className = 'toast';
    toastEl.style.display = 'none';
    const showToast = (msg) => {
      toastEl.textContent = msg;
      toastEl.style.display = 'block';
      setTimeout(() => { toastEl.style.display = 'none'; }, 4000);
    };

    const btnSend = document.createElement('button');
    btnSend.type = 'button';
    btnSend.className = 'primary';
    btnSend.textContent = '📤 送校網草稿（處務公告）';
    btnSend.addEventListener('click', async () => {
      try {
        const html = buildAccessibleHtml(data);
        const draft = { title: data.title, html, sourceUrl: data.sourceUrl, ts: Date.now() };
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          await chrome.storage.local.set({ hlcNewsDraft: draft });
          const res = await chrome.runtime.sendMessage({ type: 'GW_OPEN_HLC_DRAFT' });
          if (res && res.ok) showToast('已開啟校網草稿頁，請檢核後自行發布');
          else showToast((res && res.error) || '請先在「我的設定」填寫貴校 TadNews 公告頁網址');
        } else {
          showToast('請於 Chrome 擴充功能環境使用');
        }
      } catch (err) {
        showToast('開啟失敗：' + String((err && err.message) || err));
      }
    });

    const btnCopy = document.createElement('button');
    btnCopy.type = 'button';
    btnCopy.className = 'secondary';
    btnCopy.textContent = '</> 複製 HTML';
    btnCopy.addEventListener('click', async () => {
      const html = buildAccessibleHtml(data);
      try {
        await navigator.clipboard.writeText(html);
        showToast(`已複製無障礙 HTML（含 ${data.attachments.length} 個附件連結）`);
      } catch {
        showToast('複製失敗，請確認瀏覽器剪貼簿權限');
      }
    });

    const btnLine = document.createElement('button');
    btnLine.type = 'button';
    btnLine.className = 'secondary';
    btnLine.textContent = '💬 LINE 懶人包';
    btnLine.addEventListener('click', async () => {
      const summary = buildLineSummary(data);
      try {
        await navigator.clipboard.writeText(summary);
        showToast('已複製 LINE 群組公告懶人包，直接貼上即可');
      } catch {
        showToast('複製失敗，請確認瀏覽器剪貼簿權限');
      }
    });

    const btnCal = document.createElement('button');
    btnCal.type = 'button';
    btnCal.className = 'secondary';
    btnCal.textContent = '📅 加日曆';
    btnCal.addEventListener('click', () => {
      window.open(buildCalendarUrl(data), '_blank', 'noopener');
    });

    const disasterHit = detectDisasterAlert(data);
    wrap.appendChild(toastEl);
    if (disasterHit) {
      const badge = document.createElement('div');
      badge.className = 'alert-badge';
      badge.textContent = `⚠️ 防災／緊急優先（${disasterHit}）`;
      wrap.appendChild(badge);
    }
    wrap.appendChild(btnSend);
    const subRow = document.createElement('div');
    subRow.className = 'row';
    subRow.appendChild(btnLine);
    subRow.appendChild(btnCal);
    subRow.appendChild(btnCopy);
    wrap.appendChild(subRow);
    shadow.appendChild(wrap);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountUi);
  else mountUi();
})(typeof globalThis !== 'undefined' ? globalThis : this);
