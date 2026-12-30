// FLPS 0.5.0. One native message per process. Never accept commands, text or paths from the extension.
'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFile,execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const name='tw.edu.hualien.flps_advice';
const config=path.join(__dirname,'flps-local.json');
const manifest=path.join(__dirname,name+'.json');
const key='HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\'+name;
const tags=['fund','reply','meeting','announce','inform','deadline','apply','settle','attachment','approval'];
const choices=['fund','reply','meeting','announce','inform','apply','settle','approval','hold'];
function allowed(input) {
 return !!input && Object.keys(input).sort().join(',')==='tags,v' && input.v===1 && Array.isArray(input.tags)
   && input.tags.length>0 && input.tags.length<=tags.length && input.tags.every(t=>tags.includes(t)) && new Set(input.tags).size===input.tags.length;
}
async function advise(input,exe,launch=execFile) {
 if(!allowed(input)) return {ok:false};
 const task='Pick the primary school workflow given only these flags: '+input.tags.join(', ')+'. '+
 'Priority: funding settlement, funding approval, application, funding, mandatory reply, meeting, announcement, information. '+
 'Choose only a provided flag (except attachment or deadline), or hold if uncertain. Return one lowercase word only. Do not use tools or access files.';
 return new Promise(resolve=>{
   launch(exe,['--mode','plan','-p',task],{cwd:path.dirname(config),timeout:22000,maxBuffer:16384,windowsHide:true,shell:false,encoding:'utf8'},(err,out)=>{
    const pick=String(out||'').trim();
    resolve(!err&&choices.includes(pick)&&(pick==='hold'||input.tags.includes(pick))?{ok:true,pick}:{ok:false});
   }).stdin?.end();
 });
}
function setup(remove){
 if(+process.versions.node.split('.')[0]<22)throw Error('Please install Node.js 22 or newer.');
 if(process.platform!=='win32') throw Error('Windows only');
 const sys=path.join(process.env.SystemRoot,'System32');
 const reg=(...args)=>execFileSync(path.join(sys,'reg.exe'),args,{stdio:'ignore'});
 const cmd=path.join(__dirname,'flps-run.bat');
 if(remove){
   try{reg('delete',key,'/f')}catch{console.log('Please verify registry entry was removed.')}
   for(const p of [manifest,config,cmd])fs.rmSync(p,{force:true});
   console.log('FLPS bridge files removed.');return;
 }
 const id=process.env.FLPS_ID||createHash('sha256').update(Buffer.from(path.dirname(__dirname).replace(/^[a-z]:/,s=>s.toUpperCase()),'utf16le')).digest('hex').slice(0,32).replace(/./g,x=>String.fromCharCode(97+parseInt(x,16)));
 if(!/^[a-p]{32}$/.test(id))throw Error('Invalid extension ID');
 const candidates=[path.join(os.homedir(),'.local','bin'),...process.env.PATH.split(';').map(d=>d.replace(/"/g,''))];
 const exe=candidates.filter(d=>/^[a-z]:\\/i.test(d)).map(d=>path.join(d,'agy.exe')).find(f=>fs.existsSync(f)&&fs.statSync(f).isFile());
 if(!exe)throw Error('agy.exe not found. Check PATH and sign in with agy first.');
 if(/[^ -~]|[%!]/.test(process.execPath))throw Error('Please use a standard Node.js installation path.');
 const origin='chrome-extension://'+id+'/';
 console.log('Chrome ID:',id,'\nNode:',process.execPath,'\nAntigravity:',exe);
 if(process.argv[3]!=='--register')return;
 fs.writeFileSync(cmd,'@echo off\r\nsetlocal DisableDelayedExpansion\r\n"'+process.execPath+'" "%~dp0flps-agent.cjs" "%~1"\r\n','ascii');
 fs.writeFileSync(config,JSON.stringify({origin,exe}));
 fs.writeFileSync(manifest,JSON.stringify({name,description:'FLPS school routing hints',path:cmd,type:'stdio',allowed_origins:[origin]}));
 reg('add',key,'/ve','/t','REG_SZ','/d',manifest,'/f');
 console.log('Registered for this user only.');
}
function receive(stream,send,handle){
 let b=Buffer.alloc(0),done=false;
 const finish=v=>{if(!done){done=true;send(v)}};
 stream.on('data',chunk=>{
   if(done)return;
   b=Buffer.concat([b,chunk]); if(b.length<4)return;
   const n=b.readUInt32LE();
   if(!n||n>640||b.length>4+n)return finish({ok:false});
   if(b.length===4+n){
    stream.pause();
    Promise.resolve().then(()=>handle(JSON.parse(b.subarray(4).toString('utf8')))).then(finish,()=>finish({ok:false}));
   }
 });
}
if(require.main===module){
 if(process.argv[2]==='test'){
   const cfg=JSON.parse(fs.readFileSync(config,'utf8'));
   if(!path.isAbsolute(cfg.exe)||path.basename(cfg.exe).toLowerCase()!=='agy.exe')throw Error('Check installation');
   advise({v:1,tags:['meeting']},cfg.exe).then(r=>console.log(r.pick==='meeting'?'CLI test OK.':'CLI unavailable. Local analysis is still available.'));
 }else if(['install','remove'].includes(process.argv[2])){
  try{setup(process.argv[2]==='remove')}catch(e){console.error(e.message);process.exitCode=1}
 }else receive(process.stdin,r=>{
    const data=Buffer.from(JSON.stringify(r)),hdr=Buffer.alloc(4);hdr.writeUInt32LE(data.length);
    process.stdout.write(Buffer.concat([hdr,data]),()=>process.exit(0));
 },async msg=>{
    const cfg=JSON.parse(fs.readFileSync(config,'utf8'));
    if(process.argv[2]!==cfg.origin||!/^chrome-extension:\/\/[a-p]{32}\/$/.test(cfg.origin)||!path.isAbsolute(cfg.exe)||path.basename(cfg.exe).toLowerCase()!=='agy.exe')return {ok:false};
    return advise(msg,cfg.exe);
 });
}
module.exports={allowed,advise,receive};
