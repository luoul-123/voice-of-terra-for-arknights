import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {tsImport} from "tsx/esm/api";
import catalog from "../pages/catalog.json" with {type:"json"};

const {default:Theater}=await tsImport("../pages/theater.tsx",{
 parentURL:import.meta.url,tsconfig:fileURLToPath(new URL("../tsconfig.json",import.meta.url))
});
const chapter=catalog.flatMap(group=>group.chapters).find(c=>c.id==="obt/main/level_st_07-02");
const story=readFileSync(new URL("../pages/public/story/main_7/level_st_07-02.txt",import.meta.url),"utf8");

function* controls(node){
 if(Array.isArray(node)){for(const child of node)yield* controls(child);}
 else if(node?.props){yield node.props;yield* controls(node.props.children);}
}

// Exercise the reader hooks and real player with controlled HTTP and media events.
async function reader(t){
 t.mock.timers.enable({apis:["setTimeout"]});
 const requests=[],data=new Map([["zhousheng-progress",JSON.stringify({chapter,index:0})],["zhousheng-settings",'{"typing":false}']]);
 const localStorage={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
 const events={addEventListener(){},removeEventListener(){}};
 const window={...events,location:new URL("http://offline.invalid/"),HTMLIFrameElement:class{}};
 const document={...events,nodeType:9,defaultView:window,activeElement:null};
 window.document=document;
 const media={plays:0,async play(){this.plays++;},pause(){}};
 // Keep native crypto scheduling outside this fake-timer playback test.
 const globals={window,document,localStorage,crypto:undefined,Audio:class{constructor(){return media;}},IS_REACT_ACT_ENVIRONMENT:true};
 const previous=Object.getOwnPropertyDescriptors(globalThis);
 for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{configurable:true,value});
 t.mock.method(globalThis,"fetch",async(url,options)=>{
  if(url.endsWith("/level_st_07-02.txt"))return new Response(story);
  const {promise,resolve}=Promise.withResolvers();
  requests.push({url,...options,resolve});
  return promise;
 });
 const root=createRoot({...events,nodeType:1,tagName:"DIV",nodeName:"DIV",ownerDocument:document});
 let tree;
 function Probe(){tree=Theater();return null;}
 t.after(async()=>{
  await act(async()=>root.unmount());
  for(const key of Object.keys(globals)){
   if(previous[key])Object.defineProperty(globalThis,key,previous[key]);
   else delete globalThis[key];
  }
 });
 const get=name=>[...controls(tree)].find(p=>p.className?.split(" ").includes(name)||p["aria-label"]===name||p.label===name||p.role===name);
 const run=fn=>act(async()=>{fn();});
 const click=(name="auto-button")=>run(()=>{const button=get(name);assert.ok(button&&!button.disabled,name);button.onClick();});
 const tick=ms=>run(()=>t.mock.timers.tick(ms));
 const reply=(index,status)=>run(()=>requests[index].resolve(new Response("audio",{status})));
 const active=()=>get("auto-button").className.includes("active");
 await run(()=>root.render(createElement(Probe)));
 return {get,run,click,tick,reply,active,requests,media};
}

test("E06: 7-7 delayed 404 after settings stops auto until one click retries and advances",async t=>{
 const r=await reader(t);
 await r.click();await r.tick(400);
 await r.click("阅读设置");await r.click("关闭面板");await r.click();
 assert.ok(r.active());assert.equal(r.requests.length,1);
 await r.reply(0,404);await r.tick(6000);
 assert.equal(r.get("alert").children,"音频暂时无法加载");
 assert.equal(r.active(),false);
 assert.equal(r.get("auto-button")["aria-pressed"],false);
 assert.match(r.get("auto-button").title,/重试.*自动/);
 assert.equal(r.get("progress-track").value,0);assert.equal(r.requests.length,1);
 await r.click();await r.tick(300);
 assert.ok(r.active());assert.equal(r.requests.length,2);
 assert.match(r.requests[0].url,/\/level_st_07-02\/0\.mp3/);
 assert.equal(r.requests[1].url,r.requests[0].url);assert.equal(r.requests[1].cache,"reload");
 await r.reply(1,200);
 assert.equal(r.media.plays,1);assert.equal(r.get("alert"),undefined);
 assert.equal(r.get("auto-button")["aria-pressed"],true);
 assert.equal(r.get("auto-button").title,undefined);
 await r.run(r.media.onended);await r.tick(700);
 assert.equal(r.get("progress-track").value,1);assert.ok(r.active());
});

test("E06: synchronous resume failure wins over activation and stale media errors cannot undo retry",async t=>{
 const r=await reader(t);
 await r.click();await r.tick(400);await r.reply(0,200);
 const {play,onerror}=r.media;
 await r.click("阅读设置");await r.click("关闭面板");
 r.media.play=()=>{throw Error("resume failed");};
 await r.click();
 assert.equal(r.get("alert").children,"resume failed");assert.equal(r.active(),false);
 r.media.play=play;
 await r.click();await r.tick(400);await r.run(onerror);
 assert.equal(r.media.plays,2);assert.ok(r.active());assert.equal(r.get("alert"),undefined);
});

test("E06: a superseded 404 cannot stop auto on the new line",async t=>{
 const r=await reader(t);
 await r.click();await r.tick(400);
 await r.run(()=>r.get("progress-track").onChange({target:{value:"2"}}));
 await r.tick(400);await r.reply(1,200);
 assert.equal(r.requests[0].signal.aborted,true);
 await r.reply(0,404);
 assert.ok(r.active());assert.equal(r.get("alert"),undefined);assert.equal(r.media.plays,1);
});

test("E06: manual failure stays manual and listening retains pause and retry",async t=>{
 const r=await reader(t);
 await r.click("primary");await r.tick(400);await r.reply(0,404);await r.tick(6000);
 assert.equal(r.active(),false);assert.equal(r.requests.length,1);assert.equal(r.get("progress-track").value,0);
 await r.click("listen-toggle");await r.tick(400);await r.click();
 await r.reply(1,404);
 assert.equal(r.get("auto-button")["aria-pressed"],undefined);
 assert.equal(r.get("play-label").children,"播放");
 await r.click();await r.tick(400);await r.reply(2,404);
 assert.equal(r.get("play-label").children,"重试");
 await r.click();await r.tick(400);await r.reply(3,200);
 assert.equal(r.get("play-label").children,"暂停");assert.equal(r.media.plays,1);
});
