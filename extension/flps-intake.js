// v0.5.2. Isolated content script, no storage of document text or attachment data.
(() => {
  'use strict';
  const site = 'https://flps-funding.hcs1210.chatgpt.site';
  if (!['https://odis.hl.gov.tw','https://edms.hl.gov.tw'].includes(location.origin)) return;
  const restricted = value => FLPSReview.restricted(value);
  const clean = value => String(value || '').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').trim();
  const visible = el => !!el.getClientRects().length && el.ownerDocument.defaultView.getComputedStyle(el).visibility !== 'hidden';
  const blocked = '偵測到密件或限閱標示，請留在公文系統處理。';
  function readEditor(doc = document, out = [], seen = new Set()) {
    if (seen.has(doc)) return out;
    seen.add(doc);
    const sel = clean(doc.defaultView.getSelection()?.toString());
    for (const el of doc.querySelectorAll('#area1')) {
      if (!visible(el)) continue;
      const text = clean(el.innerText);
      if (text) out.push({text,label:'公文本文'});
    }
    if (sel) out.push({text:sel,label:'選取文字'});
    for (const frame of doc.querySelectorAll('iframe,frame')) {
      try { if (visible(frame) && frame.contentDocument) readEditor(frame.contentDocument, out, seen); } catch (_) {}
    }
    return out;
  }
  async function listText(job, download) {
    if(globalThis.GW_UI_BUTTONS?.flps!==true)return {blocked:true};
    const {meta={},gov,items=[]}=job;
    if (job.restricted || restricted(meta.subject)) return {blocked:true};
    const main=items.filter(f=>/_print\.pdf$/i.test(f.name));
    if(main.length!==1) return {note:'未找到唯一的本文 PDF，未讀取附件。請核對原件後貼入一般公文本文。'};
    const [file]=await download(gov,main);
    if (!file || file.size>12*1024*1024) return {note:'本文超過 12 MB 或未能讀取，請手動貼入一般公文本文。'};
    const r=await chrome.runtime.sendMessage({type:'GW_FLPS_READ_MAIN',file});
    if (r?.blocked) return {blocked:true};
    if (!r?.ok || !r.text) return {note:'無法辨識完整本文，請核對原件後貼入一般公文文字。未改用附件。'};
    return {meta:{attachment:items.length>1},docs:[{text:r.text,label:'本文 PDF'}]};
  }
  let current=null;
  window.addEventListener('gw-config-changed',()=>{if(globalThis.GW_UI_BUTTONS?.flps!==true)current?.()});
  function open({docs=[],note='',blocked:locked=false,rowsFn=null,editor=null,meta={}}={}) {
    if (globalThis.GW_UI_BUTTONS?.flps !== true) return;
    current?.();
    locked=locked||docs.some(d=>FLPSReview.restricted(d.text));
    const host=document.createElement('div');
    host.id='gw-flps-preview';
    const root=host.attachShadow({mode:'closed'});
    root.innerHTML=`<style>
      :host{all:initial}dialog{box-sizing:border-box;width:min(620px,95vw);max-height:94vh;overflow:auto;color:#193b3b;background:white;padding:20px;border:1px solid #acc6c4;border-radius:14px;box-shadow:0 18px 60px #102d3640;font:15px/1.6 system-ui,"Microsoft JhengHei",sans-serif}
      dialog::backdrop{background:#0c253975}h2{margin:0;font-size:20px}p{margin:7px 0}textarea,select,button{font:inherit;color:inherit;border:1px solid #9dbab7;border-radius:7px;padding:8px;background:#fff}
      textarea,select{display:block;box-sizing:border-box;width:100%;margin-top:8px}textarea{min-height:100px;height:32vh;resize:vertical}button{padding:7px 13px;cursor:pointer}button:disabled{opacity:.55;cursor:default}button:focus-visible,textarea:focus-visible{outline:3px solid #b4781b}
      #send{background:#145b55;color:white;border-color:#145b55;font-weight:650}.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}#cancel{margin-right:auto}#msg{color:#854008}small{color:#486966}[hidden]{display:none!important}
    #ai{background:#edf6f4;border-radius:10px;margin:10px 0;padding:10px 13px}#ai select{margin:0;width:auto;max-width:100%}.line{display:flex;align-items:center;gap:10px;justify-content:space-between;flex-wrap:wrap}.line+.line,#tools,#assessment,#proposal,#editor,#queue{margin-top:9px}#assessment{border-top:1px solid #b4ccc7;padding-top:9px}#why{font-size:14px;overflow-wrap:anywhere}#ai #note{height:78px;min-height:60px;margin:4px 0}#ai #results{width:100%}#start{background:#145b55;color:#fff}#ai button{font-size:14px;padding:5px 10px}#ai label{cursor:pointer}#ai input{accent-color:#145b55}#ai:has(#tools:not([hidden]))~textarea{height:18vh}#assessment>.line:not(:empty){margin-top:8px}
    </style><dialog aria-labelledby="head"><h2 id="head">送到豐裡校務站</h2>
    <p>僅限豐裡國小一般公文。請核對本文、移除個資與非必要內容，勿帶入密件或限閱資料。</p>
    <section id="ai"><div class="line"><label for="mode"><b>AI 自動辦理</b></label>
    <select id="mode"><option value="manual">手動</option><option value="assist">輔助 · 本件</option><option value="batch">批次 · 本頁初審</option></select></div>
    <div id="tools" hidden>
     <div class="line"><label><input id="cli" type="checkbox"> win-agy-cli 複核</label><button id="start">分析本件</button></div>
     <small>預設本機分析。勾選後只將分類標記交給 Windows 的 agy，可能使用雲端模型。請先核對同案歷程，初審不代表辦結。</small>
     <div id="queue" hidden><label id="storeLabel"><input type="checkbox" id="storeBatch"> 一併下載可判讀一般件的本文與附件至「下載／公文」</label><p id="progress" role="status"></p><select id="results" aria-label="逐件核對"></select></div>
     <div id="assessment" hidden><b id="route"></b><div id="why"></div>
      <div id="proposal"><label for="note">擬辦草稿</label><textarea id="note" maxlength="500"></textarea>
       <label><input type="checkbox" id="include"> 連同草稿帶到校務站預覽</label>
       <div id="editor" hidden><div class="line"><select id="level" aria-label="決行層級"></select><button id="fill">填入便簽</button></div><small id="editorHint"></small></div>
      </div>
      <div class="line"><button id="archive" hidden>開啟存查歸檔核對</button><button id="back">回原列核對</button><button id="saveFiles">存檔本文與附件</button></div>
     </div>
    </div></section>
    <label for="bodyText" id="bodyCaption">公文本文</label><select id="sources" aria-label="選擇本文"></select><textarea id="bodyText" maxlength="45000" aria-label="準備送出的文字" placeholder="請貼入一般公文本文"></textarea>
    <small>只送核對過的本文及勾選的草稿，不含附件。到「收文分流」確認儲存後才會登錄。</small>
    <p id="msg" role="status"></p><div class="actions"><button id="cancel">取消</button><button id="copy">複製文字</button><button id="send">送到校務站預覽</button></div></dialog>`;
    const $=s=>root.querySelector(s),dialog=$('dialog'),text=$('#bodyText'),list=$('#sources'),msg=$('#msg'),send=$('#send'),copy=$('#copy');
    let dest=null,timer,hint,confirmed=null,sent=false;
    function stop(){
      window.removeEventListener('message',receive);
      clearTimeout(timer); clearTimeout(hint); dest=null; confirmed=null; sent=false; send.disabled=false;
    }
    function close(){if(dialog.open)dialog.close();ended=true;turn++;stop();draft.value='';rows=[];text.value='';host.remove();if(current===close)current=null;window.removeEventListener('pagehide',close);}
    function valid(){
      if(locked||active?.locked||restricted(text.value)||restricted(draftForSite())){msg.textContent=blocked;return false;}
      if(!text.value.trim()||text.value.length>45000){msg.textContent='請輸入 1 至 45,000 字的一般公文。';return false;}
      return true;
    }
    function receive(e){
      if (ended||globalThis.GW_UI_BUTTONS?.flps!==true||!dialog.open||!dest||e.origin!==site||e.source!==dest||confirmed!==text.value) return;
      if (e.data==='flps-accepted'&&sent){dialog.close();return;}
      if (e.data==='flps-ready'&&!sent&&valid()) {
        sent=true;
        dest.postMessage({type:'flps-notice-v1',text:confirmed,...(draftForSite()?{draft:draftForSite()}:{})},site);
        msg.textContent='已傳送預覽文字，請在校務站核對。';
      }
    }
    current=close;window.addEventListener('pagehide',close);
    dialog.onclose=close;
    dialog.oncancel=()=>{ended=true;stop()};
    $('#cancel').onclick=()=>{ended=true;stop();dialog.close()};
    list.hidden=docs.length<2||locked;
    if(!locked)docs.forEach((d,i)=>list.add(new Option(d.label+' '+(i+1)+' · '+d.text.slice(0,32),i)));
    text.oninput=()=>{stop();
      if(!batch())single=text.value;
      if(active){active.text=text.value;active.edited=true;active.include=false;
        active.r=FLPSReview.hold('本文已修改，請重新核對');active.draft='';}
      hideReport();controls();msg.textContent=restricted(text.value)?blocked:'';};
    if(locked){text.hidden=copy.hidden=send.hidden=true;msg.textContent=blocked;}
    else {text.value=docs[list.selectedIndex]?.text||'';msg.textContent=note;}
    const mode=$('#mode'),tools=$('#tools'),cli=$('#cli'),start=$('#start'),queue=$('#queue'),results=$('#results'),progress=$('#progress');
    const report=$('#assessment'),draft=$('#note'),include=$('#include'),files=$('#saveFiles'),back=$('#back');
    let single=text.value;
    const initial=text.value,firstMeta=meta, R=globalThis.FLPSReview;
    let rows=[],busy=false,paused=false,ended=false,turn=0,active=null,at=0,cliLost=false;
    const batch=()=>mode.value==='batch';
    const hideReport=()=>{report.hidden=true;draft.value='';include.checked=false;active=null;};
    const context=()=>rows.find(x=>x.selected);
    const manual=()=>mode.value==='manual';
    function controls(){
      mode.disabled=cli.disabled=results.disabled=list.disabled=busy;
      $('#storeBatch').disabled=busy||at>0;
      results.hidden=!at;
      if(batch()&&!active&&!text.value)text.hidden=true;
      $('#bodyCaption').hidden=text.hidden;
      text.readOnly=busy;
      send.disabled=copy.disabled=busy||!!dest||!!active?.locked||batch()&&!text.value;
      start.textContent=busy?'暫停':batch()?(at&&at<rows.length?'繼續初審':'開始本頁初審'):'分析本件';
      start.disabled=busy&&!batch()||batch()&&!busy&&at>=rows.length;
      start.hidden=batch()&&!busy&&at>=rows.length;
      report.hidden=busy||!active;copy.textContent=active?.r.note?'複製擬辦':'複製文字';
    }
    function render(item){
      stop();hideReport();active=item;
      text.value=item.text||'';text.hidden=!!item.locked;
      const r=item.r,row=item.row;
      $('#route').textContent=(row?.id?row.id+' · ':'')+r.title;
      $('#why').textContent=r.why;
      $('#proposal').hidden=!r.note;
      draft.value=item.draft??r.note;include.checked=!!item.include;
      files.hidden=!row||!r.note||item.locked||item.archived||item.edited;
      files.disabled=!!item.saved;
      files.textContent=item.saved?'已請求存檔，請查下載紀錄':'存檔本文與附件';
      back.hidden=!row;
      $('#archive').hidden=!item.archived||!row?.candidate;
      $('#editor').hidden=!editor||!r.note||item.text!==initial||!initial||list.selectedIndex!==0||docs[0]?.label!=='公文本文'||docs.filter(x=>x.label==='公文本文').length!==1;
      msg.textContent='';controls();
    }
    function reset(){
      ++turn;stop();hideReport();paused=false;cliLost=false;at=0;results.replaceChildren();
      tools.hidden=manual();queue.hidden=!batch();list.hidden=docs.length<2||batch();
      text.hidden=false;text.value=batch()?'':single;
      msg.textContent=note;
      rows=rowsFn?.()||[];
      $('#storeBatch').checked=false;
      $('#storeLabel').hidden=rows.some(x=>x.archive);
      results.hidden=true;
      if(batch())progress.textContent='本頁可讀取 '+rows.length+' 件。逐件辨識，保留疑義件。24 小時內已初審的同一列會略過，可點選重讀。';
      controls();
    }
    async function fingerprint(row){
      const b=new TextEncoder().encode([location.pathname,row.id,row.sig].join('|'));
      return 'flps50_'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),i=>i.toString(16).padStart(2,'0')).join('');
    }
    async function review(row,source,details){
      const hold=(why,locked=false)=>({row,text:locked?'':source,locked,r:R.hold(why)});
      if(row){
        if(!row.valid())throw Error('stale');
        if(row.blocked()||!/^\d{10}$/.test(row.id))return hold('限閱或文號不明，請回原系統',true);
        if(row.conflict()&&!row.archive)return hold('已有簽稿、辦理紀錄或批示，請核對同案歷程',true);
        if(row.risk())return hold('急件或敏感事項，請回原系統',true);
        if(row.archive)return {row,text:'',locked:true,archived:true,r:{...R.hold('請核對決行紀錄、主管批示與存查條件，再使用原批次歸檔功能'),title:row.candidate?'存查歸檔候選':'人工核對'}};
        if(source==null){
          const d=await row.read();
          if(!row.valid()||row.blocked())throw Error('stale');
          if(d.blocked||!d.docs?.[0])return hold(d.note||'請回原系統核對',true);
          source=d.docs[0].text;details=d.meta;
        }
      }
      if(!source||R.restricted(source)||source.length>45000)return hold('無法安全讀取完整本文，請回原系統',true);
      const id=compactId(source);
      if(id&&row&&id!==row.id)return hold('本文收文號與清單不同',true);
      if(ended||paused)return hold('暫停',true);
      if(R.risk(source))return hold('急件、敏感或涉及個人資料，請回原系統',true);
      const r=await R.evaluate(source,details,cli.checked&&!cliLost);
      if(r.offline)cliLost=true;
      else if(cliLost&&r.note)r.why='CLI 斷線，僅本機建議 · '+r.why;
      return {row,text:source,r,edited:source!==initial&&!batch()};
    }
    function compactId(t){return (t.normalize('NFKC').match(/收文(?:字)?號\s*:\s*(\d{10})(?!\d)/)||[])[1]}
    function showProgress(reason=''){
      const count=rows.slice(0,at).filter(x=>x.result?.r.key==='hold').length;
      progress.textContent='已檢查 '+at+'／'+rows.length+' · 人工核對 '+count+' 件'+(cliLost?' · CLI 離線，已改本機':'')+' '+reason;
    }
    async function scan(){
      const storage=chrome.storage.local;
      const ids=await Promise.all(rows.map(fingerprint));
      const keys=storage.getKeys?(await storage.getKeys()).filter(k=>/^flps(?:50|Dl)_[a-f0-9]{64}$/.test(k)):ids;
      const previous=await storage.get(keys);
      const old=Object.keys(previous).filter(k=>/^flps(?:50|Dl)_[a-f0-9]{64}$/.test(k)&&!((previous[k]?.until||previous[k])>Date.now()));
      if(old.length)await chrome.storage.local.remove(old);
      const counts=new Map();
      for(const x of rows)counts.set(x.id,1+(counts.get(x.id)||0));
      while(at<rows.length&&!paused&&!ended){
        const row=rows[at];
        if(!row.valid())throw Error('stale');
        const id=ids[at];
        const prior=previous[id];
        const held=reason=>({row,locked:true,r:R.hold(reason)});
        let item;
        if(counts.get(row.id)>1)item=held('同文號重複，請回原系統查對');
        else if(!row.blocked()&&!row.conflict()&&!row.risk()&&prior?.until>Date.now()&&!row.archive){
          item={row,cached:true,saved:!!prior.saved,locked:true,r:{key:prior.hold?'hold':'seen',title:prior.hold?'先前保留':'已初審',why:'選此列重新讀取，正式狀態請回原系統核對。'}};
        }else item=await review(row,null,{});
        if(paused||ended)return;
        if(!row.valid())throw Error('stale');
        if($('#storeBatch').checked&&item.r.note&&!item.locked&&!item.cached&&!row.archive){
          if(paused||ended)return;
          item.saved=true;
          try{
            const saved=await guardedSave(row,item.text);
            item.r.why+=' · 已請求下載 '+saved.saved+' 個檔案';
          }catch{
            item.r=R.hold('下載狀態待查，請查看下載紀錄，未自動重試');
            paused=true;
          }
        }
        if(!item.cached&&!row.blocked()&&!row.archive&&!item.locked)
          await chrome.storage.local.set({[id]:{until:Date.now()+86400000,hold:item.r.key==='hold',saved:!!item.saved}});
        row.result=item;
        results.add(new Option((row.id||'無文號')+' · '+item.r.title+(item.cached?'（重讀）':''),String(at)));
        at++;showProgress();
        if(at<rows.length)await new Promise(resolve=>setTimeout(resolve,280));
      }
    }
    async function choose(){
      const row=rows[Number(results.value)];if(!row?.result||busy||results.value==='')return;
      stop();
      const id=++turn;busy=true;paused=false;controls();
      try{
        if(!row.valid())throw Error('stale');
        if(row.result.cached){
          const saved=row.result.saved;row.result=await review(row,null,{});row.result.saved=saved;
          results.selectedOptions[0].textContent=row.id+' · '+row.result.r.title;
          showProgress();
        }
        if(turn===id&&!ended)render(row.result);
      }catch{hideReport();text.hidden=true;text.value='';msg.textContent='無法核對，請重新登入或重新開啟原案。';}
      finally{busy=false;controls()}
    }
    start.onclick=async e=>{
      if(!e.isTrusted)return;
      if(busy){paused=true;start.disabled=true;showProgress('處理完目前讀取後暫停');return}
      if(!batch()&&!valid())return;
      if(batch()&&!at&&$('#storeBatch').checked&&!confirm('本頁共 '+rows.length+' 件，將下載可判讀一般件的本文和全部附件到原「下載／公文」資料夾。附件內容未分析，疑義與已初審件略過。確定開始？'))return;
      const id=++turn;
      stop();hideReport();busy=true;paused=false;controls();msg.textContent='讀取中…';
      try{
        if(batch()){
          await scan();
          if(ended||id!==turn)return;
          showProgress(paused?'已暫停，請確認目前結果':'初審完成，請逐件核對');
          msg.textContent='';
          if(rows[0]?.result?.cached&&results.options.length===at){
            const prompt=new Option('選取先前初審件以重讀','');prompt.disabled=true;results.add(prompt,0);results.selectedIndex=0;
          }
          const item=results.value===''?null:rows[Number(results.value)]?.result;
          if(item)render(item);
        }else{
          cliLost=false;
          const r=await review(context(),text.value,firstMeta);
          if(!ended&&id===turn)render(r);
        }
      }catch{
        msg.textContent='讀取中斷。請檢查登入、清單及網路，確認後再續辦。';
        if(batch())showProgress('已暫停');
      }finally{busy=false;controls()}
    };
    results.onchange=choose;
    mode.onchange=reset;
    cli.onchange=()=>{cliLost=false;};
    draft.oninput=()=>{stop();if(active)active.draft=draft.value};
    include.onchange=()=>{stop();if(active)active.include=include.checked};
    back.onclick=e=>{if(e.isTrusted&&active?.row?.valid()){active.row.focus();dialog.close()}};
    $('#archive').onclick=e=>{
      if(!e.isTrusted||!active?.archived||!active?.row?.candidate||!active.row.valid())return;
      const row=active.row;dialog.close();row.archiveDialog();
    };
    async function guardedSave(row,original){
      const key='flpsDl_'+(await fingerprint(row)).slice(7);
      const once=async()=>{
        if(ended||!row.valid()||row.blocked()||row.conflict()||row.risk()||(await chrome.storage.local.get(key))[key]>Date.now())throw Error('check');
        await chrome.storage.local.set({[key]:Date.now()+86400000});
        if(ended||!row.valid())throw Error('check');
        return row.save(original,()=>!ended&&(!busy||!paused));
      };
      return navigator.locks? navigator.locks.request(key,once):once();
    }
    files.onclick=async e=>{
      const item=active;if(!e.isTrusted||files.hidden||!item?.row||item.saved)return;
      files.disabled=true;item.saved=true;
      try{
        const r=await guardedSave(item.row,item.text);
        if(active===item)msg.textContent='已交給瀏覽器下載 '+r.saved+' 個檔案。請核對下載紀錄。';
      }catch{if(active===item)msg.textContent='存檔結果待查，請核對下載紀錄，未自動重試。'}
    };
    if(editor){
      $('#level').add(new Option('選擇決行層級',''));
      for(const l of editor.levels)$('#level').add(new Option(l,l));
      $('#editorHint').textContent='文號 '+editor.id+' · 檔號 '+editor.cls+' · 僅填入，不送出。';
      $('#fill').onclick=e=>{
        if(!e.isTrusted||!active||$('#editor').hidden||!valid()||text.value!==initial||!readEditor().some(x=>x.label==='公文本文'&&x.text===initial)||!editor.fill(draft.value,$('#level').value)){
          msg.textContent='請核對文號、本文、擬辦和決行層級。';return;
        }
        dialog.close();
      };
    }
    function draftForSite(){return active?.r.note&&include.checked?draft.value.trim():''}
    if(!locked){
      reset();
      $('#mode option[value=batch]').disabled=!rows.length;
    }else {$('#ai').hidden=true;$('#bodyCaption').hidden=true;}
    list.onchange=()=>{stop();hideReport();text.value=docs[list.selectedIndex]?.text||'';single=text.value;controls();msg.textContent=note};
    copy.onclick=async e=>{
      if(!e.isTrusted||!valid())return;
      try{await navigator.clipboard.writeText(active?.r.note?draft.value:text.value);msg.textContent=active?.r.note?'已複製草稿。':'已複製本文。';}
      catch{ const target=active?.r.note?draft:text;target.focus();target.select();msg.textContent='請按 Ctrl+C 或 ⌘C 複製。'; }
    };
    send.onclick=e=>{
      if(!e.isTrusted||!valid()||dest)return;
      if(R.risk(text.value)||R.risk(draftForSite())){msg.textContent='偵測到敏感、急件或個資標記，請回原系統核對或先移除非必要資料。';return;}
      if(active?.row&&!active.row.valid()){msg.textContent='清單已變動，請重開原件。';return;}
      confirmed=text.value;
      window.addEventListener('message',receive);
      dest=window.open(site+'/#intake','_blank');
      if(!dest){stop();msg.textContent='新分頁被封鎖，請複製文字到「收文分流」。';return;}
      send.disabled=true;msg.textContent='等候校務站開啟，請在新分頁登入並核對。';
      hint=setTimeout(()=>{msg.textContent='若登入後未出現預覽，請複製文字貼入「收文分流」。';},7000);
      timer=setTimeout(()=>{stop();msg.textContent='連線逾時。請先確認校務站是否收到，再重試或複製文字。';},60000);
    };
    document.body.appendChild(host);dialog.showModal();
  }
  globalThis.GW_FLPS={
    read:listText,
    fromList:async (job,download,rowsFn)=>{let result;try{result=await listText(job,download);}catch{result={note:'本文讀取失敗，請核對原件後貼入一般公文。'};}open({...result,rowsFn});},
    fromEditor:editor=>{if(globalThis.GW_UI_BUTTONS?.flps!==true)return;const docs=readEditor();open({editor,docs,note:docs.length?'':'未辨識到本文，請貼入文字，或在公文畫面選取文字後再開啟。'});}
  };
})();
