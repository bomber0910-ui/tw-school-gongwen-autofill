/*
 * 花蓮縣公文自動填入小幫手 — 純本地 AI（Chrome 內建 Gemini Nano / Prompt API）轉接模組
 *
 * 資安與隱私原則：
 *   1. 100% 本機推論、零外部網路連線、零 API Key、0 元免費。
 *   2. 強制先通過 HLSensitiveReview（密件／限閱／個資／性平／霸凌等 8 大類）檢查；敏感件一律拒絕進入模型。
 *   3. 舊電腦或不支援的 Chrome 自動回傳 'unavailable'，無縫退回「7 範本＋本機規則推薦」。
 *   4. 只產生待審閱的擬辦草稿，絕不自動送出或覆蓋已寫內容。
 */
(function (root) {
  'use strict';

  const enabled = () => true;
  const sessions = new Set();
  let epoch = 0;
  const destroy = s => { if (sessions.delete(s)) { try { s.destroy(); } catch (_) {} } };
  function getModelApi() {
    if (!enabled()) return null;
    if (typeof root.LanguageModel !== 'undefined' && root.LanguageModel) return root.LanguageModel;
    if (root.ai && root.ai.languageModel) return root.ai.languageModel;
    return null;
  }

  async function checkAvailability() {
    const api = getModelApi();
    if (!api) return 'unavailable';
    try {
      if (typeof api.availability === 'function') {
        const st = await api.availability();
        if (st === 'readily' || st === 'available') return 'available';
        if (st === 'after-download' || st === 'downloadable') return 'downloadable';
        if (st === 'downloading') return 'downloading';
        return 'unavailable';
      }
      if (typeof api.capabilities === 'function') {
        const cap = await api.capabilities();
        const av = cap && cap.available;
        if (av === 'readily' || av === 'available') return 'available';
        if (av === 'after-download' || av === 'downloadable') return 'downloadable';
        return 'unavailable';
      }
    } catch (e) { /* ignore */ }
    return 'unavailable';
  }

  // 純本機規則保底：依 HLSensitiveReview 8 類初審結果，從既有範本清單挑出最適合置頂的範本
  const KEY_KEYWORDS = {
    settle: ['核銷', '結報', '經費', '依說明'],
    approval: ['核定', '依說明', '陳 鈞長'],
    apply: ['申請', '填報', '依說明'],
    fund: ['經費', '依說明', '陳 鈞長'],
    reply: ['填報', '表單', '依說明'],
    meeting: ['出差', '研習', '公差', '出席'],
    announce: ['公告', '周知', '比賽', '鼓勵'],
    inform: ['存參', '擬存參'],
  };

  function recommendByReview(templates, review) {
    if (!enabled() || !Array.isArray(templates) || !templates.length || !review || !review.key || review.key === 'hold') return null;
    const hints = KEY_KEYWORDS[review.key];
    if (!hints || !hints.length) return null;
    for (const kw of hints) {
      const idx = templates.findIndex((t) => String((t && (t.label || '')) + ' ' + (t && (t.text || ''))).includes(kw));
      if (idx >= 0) {
        return {
          index: idx,
          label: templates[idx].label || '建議範本',
          reason: `本機初審分類：${review.title || review.key}`,
        };
      }
    }
    return null;
  }

  async function suggestDraft({ title = '', summary = '', baseTemplate = '', reviewTitle = '' } = {}) {
    const run = epoch;
    const disabled = {ok:false,blocked:true,error:'本地 AI 功能已停用'};
    if (!enabled()) return disabled;
    const joined = `${title}\n${summary}`.trim();
    const checkText = [title, summary, baseTemplate].filter(Boolean).join('\n').trim();
    const R = root.HLSensitiveReview;
    const blocked = !R || (typeof R.checkPublicRisk === 'function' ? R.checkPublicRisk(checkText) : (R.restricted(checkText) || R.risk(checkText)));
    if (blocked) {
      const hits = R && typeof R.findPublicRiskHits === 'function' ? R.findPublicRiskHits(checkText) : [];
      const tip = hits.length ? `（命中：${hits.join('、')}）` : '';
      return { ok: false, blocked: true, error: `偵測到密件、限閱、敏感、個資或非公開字樣${tip}，已停用本地 AI，請人工處理。` };
    }
    if (!joined) return { ok: false, error: '讀不到公文主旨文字，請先手動選用範本。' };
    const status = await checkAvailability();
    if (!enabled() || epoch !== run) return disabled;
    if (status !== 'available') {
      return { ok: false, unavailable: true, status, error: '此電腦尚未啟用 Chrome 本地 AI（Gemini Nano），請直接點選下方建議範本。' };
    }
    const api = getModelApi();
    let session = null;
    let timer = null;
    try {
      session = await api.create({
        systemPrompt: '你是臺灣國小行政公文擬辦助手。請用繁體中文、公務禮貌語氣，只輸出一句簡潔的擬辦建議（最多 80 字），不可編造日期、文號或法條，不可輸出解釋或 Markdown。',
      });
      sessions.add(session);
      if (!enabled() || epoch !== run) return disabled;
      const prompt = [
        `公文主旨：${String(title).slice(0, 200)}`,
        summary ? `重點摘錄：${String(summary).slice(0, 300)}` : '',
        reviewTitle ? `分類提示：${reviewTitle}` : '',
        baseTemplate ? `參考範本骨架：${String(baseTemplate).slice(0, 150)}` : '',
        '請直接寫出可放進便簽的擬辦草稿：',
      ].filter(Boolean).join('\n');
      const result = await Promise.race([
        session.prompt(prompt),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 12000); }),
      ]);
      if (!enabled() || epoch !== run) return disabled;
      const text = String(result || '').replace(/\s+/g, ' ').trim().slice(0, 240);
      if (!text) return { ok: false, error: '本地 AI 未回傳有效文字，請改用下方範本。' };
      return { ok: true, text };
    } catch (e) {
      return { ok: false, error: '本地 AI 產生逾時或暫時無法使用，請直接點選下方範本。' };
    } finally {
      if (timer) clearTimeout(timer);
      destroy(session);
    }
  }

  root.HLLocalAI = { checkAvailability, recommendByReview, suggestDraft };
})(typeof globalThis !== 'undefined' ? globalThis : this);
