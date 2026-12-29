// After npm run build:pages, run node tests/browser-reader-playback.mjs.
// Chromium receives the production bundle, generated silence, and controlled
// failures via CDP. No external assets, running server, or user profile needed.
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {existsSync} from "node:fs";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {setTimeout as sleep} from "node:timers/promises";
import catalog from "../pages/catalog.json" with {type:"json"};

const dist=path.resolve(import.meta.dirname,"../dist-pages");
const entry="http://127.0.0.1/voice-of-terra-for-arknights/";
const browser=[
 process.env.CHROME_BIN,"C:/Program Files/Google/Chrome/Application/chrome.exe",
 "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
 "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome","/usr/bin/google-chrome","/usr/bin/chromium"
].find(file=>file&&existsSync(file));
assert(browser,"Set CHROME_BIN to the Chromium executable");
await fs.access(path.join(dist,"index.html"));

const voice=Buffer.alloc(44+32000); // 2 s of mono 16-bit PCM
voice.write("RIFF");voice.writeUInt32LE(voice.length-8,4);voice.write("WAVEfmt ",8);
voice.writeUInt32LE(16,16);voice.writeUInt16LE(1,20);voice.writeUInt16LE(1,22);
voice.writeUInt32LE(8000,24);voice.writeUInt32LE(16000,28);voice.writeUInt16LE(2,32);
voice.writeUInt16LE(16,34);voice.write("data",36);voice.writeUInt32LE(voice.length-44,40);

let socket,sequence=0,failedVoice=null,holdChapter=null;
const pending=new Map(),errors=[],requests=[];
const send=(method,params={})=>new Promise((resolve,reject)=>{
 const id=++sequence;
 const timer=setTimeout(()=>{pending.delete(id);reject(Error("Timeout "+method));},12000);
 pending.set(id,message=>{
  clearTimeout(timer);
  if(message.error)reject(Error(message.error.message));else resolve(message.result);
 });
 socket.send(JSON.stringify({id,method,params}));
});

async function respond({requestId,request:{url}}){
 if(/^https:\/\/luoul-123\.github\.io\/vot-(audio|story)-[^/]+\/story\//.test(url)){
  url=entry+"story/"+new URL(url).pathname.split("/story/")[1];
 }
 const reply=(body,type,responseCode=200)=>send("Fetch.fulfillRequest",{
  requestId,responseCode,body:body.toString("base64"),
  responseHeaders:[{name:"Content-Type",value:type},{name:"Access-Control-Allow-Origin",value:"*"}]
 });
 if(url.startsWith(entry)){
  const name=new URL(url).pathname.slice(new URL(entry).pathname.length)||"index.html";
  if(name.endsWith("level_main_07-06_beg.txt")&&holdChapter)await holdChapter;
  const file=path.resolve(dist,name);
  assert(file.startsWith(dist+path.sep));
  const type={".js":"text/javascript",".css":"text/css",".html":"text/html",".txt":"text/plain"}[path.extname(file)];
  if(type&&existsSync(file))return reply(await fs.readFile(file),type+"; charset=utf-8");
 }
 if(/^https:\/\/[^/]+\/vot-audio-[^/]+\/audio\/.*\.mp3/.test(url)){
  requests.push(url);
  if(failedVoice==="404")return reply(Buffer.alloc(0),"audio/mpeg",404);
  if(failedVoice==="corrupt")return reply(Buffer.from("invalid audio"),"audio/mpeg");
  return reply(voice,"audio/wav");
 }
 return send("Fetch.failRequest",{requestId,errorReason:"BlockedByClient"});
}
const evaluate=async expression=>{
 const result=await send("Runtime.evaluate",{expression,returnByValue:true,userGesture:true});
 if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||expression);
 return result.result.value;
};
async function until(expression){
 const stop=Date.now()+8000;
 while(Date.now()<stop){
  if(errors.length)throw errors[0];
  if(await evaluate(expression))return;
  await sleep(40);
 }
 throw Error("Timeout waiting for "+expression);
}
const click=(selector,text="")=>evaluate("[...document.querySelectorAll("+JSON.stringify(selector)+")].find(el=>el.textContent.includes("+JSON.stringify(text)+")).click()");
const progress='Number(document.querySelector(".progress-track")?.value)+1';
const saved='JSON.parse(localStorage.getItem("zhousheng-progress"))';
const media="navigator.mediaSession.playbackState";
const listen=()=>click(".listen-toggle"),toggle=()=>click(".auto-button");
async function open(code,index=0,mode="dialogue"){
 const chapter=catalog.flatMap(group=>group.chapters).find(c=>c.code===code);
 assert(chapter);
 const settings=JSON.stringify({typing:false,musicVolume:0,mode});
 const source="localStorage.clear();localStorage.setItem('zhousheng-settings',"+JSON.stringify(settings)+");"+
  "localStorage.setItem('zhousheng-progress',"+JSON.stringify(JSON.stringify({chapter,index}))+");";
 const {identifier}=await send("Page.addScriptToEvaluateOnNewDocument",{source});
 await send("Page.navigate",{url:entry+"?test="+sequence});
 await until('!!document.querySelector(".entry-actions .primary")&&document.querySelector(".chapter-heading").textContent.includes('+JSON.stringify(code)+')');
 await send("Page.removeScriptToEvaluateOnNewDocument",{identifier});
 requests.length=0;
}

async function keypress(key,code,vk){
 for(const type of ["keyDown","keyUp"]){
  const text=type==="keyDown"&&key===" "?" ":"";
  await send("Input.dispatchKeyEvent",{type,key,code,text,windowsVirtualKeyCode:vk,nativeVirtualKeyCode:vk});
 }
}
const touch=(type,...touchPoints)=>send("Input.dispatchTouchEvent",{type,touchPoints});

async function run(){
 await send("Page.enable");await send("Runtime.enable");
 await send("Fetch.enable",{patterns:[{urlPattern:"http://*"},{urlPattern:"https://*"}]});
 await send("Emulation.setDeviceMetricsOverride",{width:1366,height:768,deviceScaleFactor:1,mobile:false});
 await open("7-2",4);await listen();
 await until('document.querySelector(".choice-timer b")?.textContent==="2s"');
 await toggle();await until(media+'==="paused"');
 await sleep(3300);
 assert.equal(await evaluate(progress),5);
 assert.equal(await evaluate('document.querySelector(".choice-timer b").textContent'),"2s");
 assert.deepEqual(await evaluate(saved+".decisions"),{});
 const resumed=Date.now();await toggle();await until(progress+"===6");
 assert(Date.now()-resumed<2800,"resuming should use the remaining time");
 console.log("PASS paused branch and remaining time");

 await open("7-7");await toggle();await until(media+'==="playing"');
 await click('[aria-label="阅读设置"]');await until(media+'==="paused"');
 await click('[aria-label="关闭面板"]');await toggle();
 await until(media+'==="playing"');await until(progress+"===3");
 console.log("PASS automatic playback resumes after settings");

 for(const failure of ["404","corrupt"]){
  await open("7-7");failedVoice=failure;await listen();
  await until('!!document.querySelector("[role=alert]")');
  assert.match(await evaluate('document.querySelector(".auto-button").textContent'),/重试/);
  failedVoice=null;await toggle();await until(media+'==="playing"');
  assert.equal(requests.filter(url=>url===requests[0]).length,2);
  assert.equal(await evaluate('!!document.querySelector("[role=alert]")'),false);
  console.log("PASS one-click retry after",failure);
 }

 await open("7-7");failedVoice="404";await listen();
 await until('!!document.querySelector("[role=alert]")');
 const focused='document.activeElement===document.querySelector(".auto-button")';
 for(let i=0;i<25&&!await evaluate(focused);i++)await keypress("Tab","Tab",9);
 assert(await evaluate(focused),"Tab should reach the retry button");
 failedVoice=null;await keypress(" ","Space",32);
 await until(media+'==="playing"');
 assert.equal(await evaluate(progress),1);
 assert.equal(requests.filter(url=>url===requests[0]).length,2);
 console.log("PASS Space activates focused retry without skipping line 001");

 await open("7-7");await click(".entry-actions .primary");await until(progress+"===1");
 let release;
 holdChapter=new Promise(resolve=>{release=resolve;});
 await click('[aria-label="下一章"]');await until('!!document.querySelector(".loading")');
 await click('[aria-label="剧情档案"]');await click(".archive-group-row","苦难摇篮");await click(".chapter-row","并肩之约-2");
 await until('!!document.querySelector(".entry-overlay")&&document.querySelector(".chapter-heading").innerText.includes("7-5")');
 release();holdChapter=null;
 await until('performance.getEntriesByType("resource").some(e=>e.name.endsWith("level_main_07-06_beg.txt"))');
 await sleep(350);
 assert(await evaluate('!!document.querySelector(".entry-overlay")'));
 assert.equal(await evaluate(saved+".chapter.code"),"7-7");
 console.log("PASS stale chapter completion does not start the new chapter");

 await send("Emulation.setUserAgentOverride",{userAgent:"Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"});
 await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:5});
 await send("Emulation.setDeviceMetricsOverride",{width:667,height:375,deviceScaleFactor:2,mobile:true});
 await open("TL-ST-1");await click(".entry-actions .primary");await until('!!document.querySelector(".line-number")');
 const tap=async (x,y)=>{
  await send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x,y,id:1}]});
  await sleep(90);await send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});await sleep(320);
 };
 for(const x of [631,69]){
  await tap(x,334);
  assert.equal(await evaluate(progress),1);
  assert.equal(await evaluate(saved+".index"),0);
  assert.equal(await evaluate('!!(document.fullscreenElement||document.querySelector(".drawer"))'),false);
 }
 await tap(69,348);await until('document.querySelector(".drawer-head h2")?.innerText==="CG 图鉴"');
 console.log("PASS touch gaps and intended button");

 await send("Emulation.setDeviceMetricsOverride",{width:375,height:667,deviceScaleFactor:2,mobile:true});
 await open("TL-ST-1");await click(".entry-actions .primary");await until('!!document.querySelector(".line-number")');
 const drag=async(from,to)=>{
  await touch("touchStart",{id:1,x:59,y:from});
  for(let i=1;i<=12;i++)await touch("touchMove",{id:1,x:59,y:from+(to-from)*i/12});
  await touch("touchEnd");
 };
 await drag(34,334);await until(progress+"===133&&"+saved+".index===132");
 await drag(334,34);await until(progress+"===1&&"+saved+".index===0");
 console.log("PASS portrait drag moves the slider and the automatic save in both directions");

 await send("Emulation.setDeviceMetricsOverride",{width:844,height:390,deviceScaleFactor:2,mobile:true});
 await open("TL-ST-1",7,"scroll");await click(".entry-actions .primary");
 await until('!!document.querySelector(".scroll-reader")&&'+progress+"===8");
 const swipe=async(second)=>{
  await touch("touchStart",{id:7,x:420,y:260});
  const finger={id:7,x:420,y:100};
  await touch("touchMove",finger);
  // Chromium releases the lower ID first. The header touch ends before the text touch.
  if(second)await touch("touchStart",finger,{id:1,x:420,y:30});
  await touch("touchEnd");await sleep(350);
 };
 await swipe(true);assert.equal(await evaluate(progress),8);
 await swipe(false);assert.equal(await evaluate(progress),9);
 console.log("PASS a second finger outside the reader cancels only the current swipe");
 assert.deepEqual(errors,[]);
}

const profile=await fs.mkdtemp(path.join(os.tmpdir(),"terra-reader-"));
const child=spawn(browser,["--headless=new","--user-data-dir="+profile,"--remote-debugging-port=0",
 "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1","--disable-background-networking",
 "--disable-sync","--no-first-run","--no-default-browser-check","--mute-audio","about:blank"
],{windowsHide:true,stdio:"ignore"});
const stopped=new Promise(resolve=>child.once("exit",resolve));
try{
 for(let i=0;i<100&&!socket;i++){
  await sleep(80);
  try{
   const port=Number((await fs.readFile(path.join(profile,"DevToolsActivePort"),"utf8")).split("\n")[0]);
   const tabs=await (await fetch("http://127.0.0.1:"+port+"/json")).json();
   const page=tabs.find(tab=>tab.type==="page");
   if(page)socket=new WebSocket(page.webSocketDebuggerUrl);
  }catch{ /* Chromium is starting. */ }
 }
 assert(socket,"Chromium did not start");
 await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
 socket.onmessage=({data})=>{
  const message=JSON.parse(data);
  if(message.id){pending.get(message.id)?.(message);pending.delete(message.id);}
  if(message.method==="Fetch.requestPaused")respond(message.params).catch(e=>errors.push(e));
  if(message.method==="Runtime.exceptionThrown")errors.push(Error(message.params.exceptionDetails.text));
 };
 await run();
}finally{
 if(socket?.readyState===1){await send("Browser.close").catch(()=>{});socket.close();}
 if(child.exitCode===null)child.kill();
 await stopped;
 if(path.dirname(profile)===path.resolve(os.tmpdir())&&/^terra-reader-[a-zA-Z0-9]{6}$/.test(path.basename(profile))){
  await fs.rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:180});
 }
}
