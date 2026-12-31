(() => {
 'use strict';
 const rules={
  settle:/核銷|結報|繳回餘款/, approval:/核定|核撥/, apply:/申請|提報計畫/, fund:/經費|補助|預算|請款|核銷|核撥|結報/,
  reply:/回覆|函復|函覆|回復|填報|填送|繳交|報送|回傳|檢送.{0,12}到校|回報|查填|復函/,
  meeting:/開會|會議|出席|研習|座談|參加/, announce:/轉知|公告|宣導|周知|轉達/,
  deadline:/限辦|期限|截止|日前|前完成|前回|前填|前送|前繳|前報|限期|文到.{0,6}日內/,
  inform:/存參|存查|參考|備查|知悉/
 };
 const advice={
   settle:['核銷結報','擬核對核定函、支用憑證與結報期限，會請主計協助辦理。'],
   approval:['核定追蹤','擬核對核定內容及執行期程，依核定事項列管。'],
   apply:['申請作業','擬確認申請資格、應備表件及截止日，彙整資料後陳核。'],
   fund:['經費管考','擬比對原計畫及經費來源，確認應辦事項與時程後列管。'],
   reply:['限辦回覆','擬彙整所需資料，核對回覆期限與送件方式後陳核。'],
   meeting:['會議活動','擬確認出席人員、報名期限與活動時間，依核示辦理。'],
   announce:['轉知宣導','擬核對適用對象與附件後，轉知相關人員參考。'],
   inform:['存參候選','擬陳閱後存參。']
 };
 const compact=t=>String(t||'').normalize('NFKC').replace(/[\s\u200B-\u200F\uFEFF]/g,'');
 const compactId=t=>compact(t).replace(/[-–—]/g,'');
 const RESTRICTED_CORE=/限閱|密件|機密|絕密|極密|密不錄由|限本人閱|(?:密等(?:及解密條件(?:或保密期限)?)?|保密期限|密別|密級)[:：]*(?:極?機密|絕密|普通密|密)(?!等)/;
 const restricted=t=>RESTRICTED_CORE.test(compact(t));
 // 最嚴謹學校級敏感詞矩陣（寧可誤攔走人工核對，不可漏攔）：8 大類
 const RISK_GROUPS=[
  // 1. 急件與校園防災緊急事件
  '最速件|特別件|緊急|災損|防災|颱風|停課|停班停課|地震|土石流|豪雨|傳染病|群聚|食物中毒|食安|重大事故',
  // 2. 性別平等與兒少保護／管教
  '性平|性平會|性別平等|性別事件|性騷擾|性侵害|性侵|性剝削|性霸凌|未成年懷孕|兒少保護|兒童及少年保護|監護權|家暴|家庭暴力|虐待|兒虐|體罰|不當管教|不當對待',
  // 3. 學生安全、心理危機與輔導
  '自我傷害|自傷|自殘|自殺|輕生|高風險|脆弱家庭|高關懷|中輟|拒學|失蹤|協尋|校安通報|校安事件|校園安全事件|輔導紀錄|輔導個案|轉介輔導|晤談紀錄|家庭訪問|家訪|認輔|危機處理|霸凌|毒品|藥物濫用',
  // 4. 特殊教育與弱勢補助個資
  '特殊教育學生鑑定|特教生鑑定|特教鑑定|心評|個別化教育計畫|IEP|鑑定安置|身心障礙|情緒行為障礙|情緒障礙|學籍資料|學籍|低收入戶|中低收入戶|急難救助|清寒補助|扶助名單',
  // 5. 人事考核、懲處與教師異動
  '教師成績考核委員會|成績考核委員會|考核委員會|教師考核會|成績考核會|考核會|教評會|教師評審委員會|獎懲委員會|考績會|考績|懲處|申誡|記過|停聘|解聘|不續聘|資遣|留職停薪|不適任|職場霸凌|停職|免職',
  // 6. 陳情、檢舉、法務與稽核
  '陳情|申訴|檢舉|匿名信|訴訟|起訴|傳票|法院|地檢署|警局|偵查|移送|廉政|政風|保護令|監察院|審計|稽核|糾正|調查報告|議員|議會質詢|媒體',
  // 7. 個資、名冊、醫療與財務帳號
  '身分證|統一編號|護照|名冊|名單|清冊|通訊錄|電話簿|監視器調閱|監視器畫面|調閱監視器|個資|出生年月日|病歷|診斷證明|就醫紀錄|健檢|體檢|疫苗接種|薪資|薪水|所得|扣繳|銀行帳號|存摺|帳戶|帳號密碼|密碼|金鑰|[A-Z][1289]\\d{8}|(?:0|\\+?886-?)9\\d{2}-?\\d{3}-?\\d{3}',
  // 8. 採購底價與內部爭議／資安
  '底價|評選委員|採購申訴|標案爭議|內部檢討|個案|資安事件'
 ];
 const RISK_RE=new RegExp(RISK_GROUPS.join('|'),'i');
 const RISK_GLOBAL_RE=new RegExp(RISK_GROUPS.join('|'),'gi');
 const ID_RE=/[A-Z][1289]\d{8}/gi;
 const risk=t=>RISK_RE.test(compact(t))||/[A-Z][1289]\d{8}/i.test(compactId(t));
 // 校網公開發布前額外攔截之非公開／個資用語
 const NO_PUBLIC_RE=/不得公開|不宜公開|禁止公開|內部使用|不公開|禁止轉載|限校內|限內部|保密資料|戶籍|出生日期|聯絡清冊/;
 const NO_PUBLIC_GLOBAL_RE=/不得公開|不宜公開|禁止公開|內部使用|不公開|禁止轉載|限校內|限內部|保密資料|戶籍|出生日期|聯絡清冊/g;
 const RESTRICTED_HIT_RE=/限閱|密件|機密|絕密|極密|密不錄由|限本人閱|(?:密等(?:及解密條件(?:或保密期限)?)?|保密期限|密別|密級)[:：]*(?:極?機密|絕密|普通密|密)(?!等)/g;
 const maskHit=w=>/^[A-Z][1289]\d{8}$/i.test(w)?'身分證字號':/^(?:0|\+?886-?)9\d{2}-?\d{3}-?\d{3}$/.test(w)?'電話號碼':/(?:密等(?:及解密條件(?:或保密期限)?)?|保密期限|密別|密級)[:：]*(?:極?機密|絕密|普通密|密)/.test(w)?'密等標記':w;
 const findPublicRiskHits=t=>{
   const s=compact(t), sId=compactId(t), hits=[];
   const groups=[RESTRICTED_HIT_RE,NO_PUBLIC_GLOBAL_RE,RISK_GLOBAL_RE];
   const perGroupFirst=[];
   const rest=[];
   for(const re of groups){
     re.lastIndex=0;
     let first=true;
     for(const m of s.matchAll(re)){
       const label=maskHit(m[0]);
       if(first){ first=false; if(!perGroupFirst.includes(label)) perGroupFirst.push(label); }
       else if(!perGroupFirst.includes(label)&&!rest.includes(label)) rest.push(label);
     }
   }
   ID_RE.lastIndex=0;
   if(ID_RE.test(sId)&&!perGroupFirst.includes('身分證字號')&&!rest.includes('身分證字號')) rest.push('身分證字號');
   for(const label of [...perGroupFirst,...rest]){
     if(!hits.includes(label)) hits.push(label);
     if(hits.length>=6) break;
   }
   return hits;
 };
 const checkPublicRisk=t=>restricted(t)||risk(t)||NO_PUBLIC_RE.test(compact(t));
 const hold=why=>({key:'hold',title:'人工核對',why,note:'',tags:[]});
 function inspect(text,{attachment=false,conflict=false}={}){
   const s=compact(text);
   if(restricted(s))return hold('密件或限閱，請回原系統');
   if(conflict)return hold('已有辦理紀錄、批示或簽稿，請先查同案歷程');
   if(risk(s))return hold('涉及急件、個資或敏感事項');
   if(NO_PUBLIC_RE.test(s))return hold('含非公開或個資用語，請人工核對');
   if(s.length>45000||!s.match(/主旨:?.{4,}/))return hold('本文不完整或未辨識主旨');
   if(/免予?回[覆復]|無須|無需|毋須|不必|更正|作廢|撤銷|取消|展延|延期|暫緩|另案/.test(s))return hold('含例外或變更用語');
   const tags=Object.keys(rules).filter(k=>rules[k].test(s));
   if(attachment||/附件:(?!無|0|正本|副本).{1}/.test(s))tags.push('attachment');
   const key=tags.find(k=>advice[k]);
   if(!key||key==='inform'&&(tags.length>1||/請.{0,18}(辦理|協助|配合|提供|辦妥|查明|協查|派員|填|送|依|於|轉)|應辦|報名|邀請|務必/.test(s)))return hold('無法排除另有應辦事項');
   const dates=[...new Set(s.match(/(?:(?:\d{3,4}年)?\d{1,2}月\d{1,2}日|\d{3,4}[./-]\d{1,2}[./-]\d{1,2})(?:[（(]星期[一二三四五六日][）)])?(?:(?:上|下)午)?(?:\d{1,2}時(?:\d{1,2}分)?|\d{1,2}:\d{2})?/g)||[])];
   const why=[tags.filter(t=>advice[t]).map(t=>advice[t][0]).join('、'),tags.includes('deadline')?'須核對期限':'',tags.includes('attachment')?'附件未判讀':'',dates.length?'原文日期（含發文日） '+dates.slice(0,6).join('、'):''].filter(Boolean).join(' · ');
   return {key,tags,title:advice[key][0],note:advice[key][1],why};
 }
 globalThis.HLSensitiveReview={inspect,restricted,risk,checkPublicRisk,findPublicRiskHits,hold};
})();
