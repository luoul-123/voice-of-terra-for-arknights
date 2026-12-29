import test from "node:test";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {act,createElement} from "react";
import {createRoot} from "react-dom/client";
import {tsImport} from "tsx/esm/api";
import catalog from "../pages/catalog.json" with {type:"json"};
import {saveSlot} from "../pages/reader-saves.mjs";

const {default:Theater}=await tsImport("../pages/theater.tsx",{
 parentURL:import.meta.url,tsconfig:fileURLToPath(new URL("../tsconfig.json",import.meta.url))
});
const chapters=catalog.find(g=>g.id==="main_0").chapters;
const first=chapters.find(c=>c.id==="obt/main/level_main_00-01_beg");
const next=chapters[chapters.indexOf(first)+1];
const snapshot=(chapter,index)=>({chapter,index,stepId:chapter.id+":"+index,choice:null,decisions:{}});
const progress="zhousheng-progress";

function* controls(node){
 if(Array.isArray(node)){for(const child of node)yield* controls(child);}
 else if(node?.props){yield node.props;yield* controls(node.props.children);}
}
function hasLabel(node,label){
 if(typeof node==="string")return node.trim()===label;
 if(Array.isArray(node))return node.some(child=>hasLabel(child,label));
 return !!node?.props&&hasLabel(node.props.children,label);
}

// Run Theater's hooks and effects, retaining its JSX callbacks without mounting child DOM.
async function reader(t,offline=false){
 const writes=[],data=new Map([[progress,JSON.stringify(snapshot(first,2))],["zhousheng-settings",'{"typing":false}']]);
 const storage={
  getItem:key=>data.get(key)??null,removeItem:key=>data.delete(key),
  setItem(key,value){data.set(key,value);if(key===progress)writes.push(JSON.parse(value).stepId);}
 };
 const events={addEventListener(){},removeEventListener(){}};
 const window={...events,location:new URL("http://offline.invalid/"),history:{replaceState(){}},HTMLIFrameElement:class{}};
 const document={...events,nodeType:9,defaultView:window,activeElement:null};
 window.document=document;
 // Synthetic story fixtures run as HTTP previews; integrity has separate tests.
 const globals={window,document,localStorage:storage,crypto:undefined,IS_REACT_ACT_ENVIRONMENT:true};
 const previous=Object.getOwnPropertyDescriptors(globalThis);
 for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{configurable:true,value});
 t.mock.method(globalThis,"fetch",async()=>({ok:!offline,text:async()=>"one\ntwo\nthree"}));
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
 const find=(predicate,scope=tree)=>[...controls(scope)].find(predicate);
 const byClass=name=>find(p=>p.className===name);
 const fire=async fn=>{await act(async()=>{fn();});};
 const click=(name,scope)=>fire(()=>{
  const button=find(p=>p.onClick&&(p["aria-label"]===name||p.title===name||hasLabel(p.children,name)),scope);
  assert.ok(button&&!button.disabled,name);
  button.onClick();
 });
 const retry=async()=>{
  assert.ok(find(p=>p.children==="选择其他章节"));
  offline=false;
  await click("重新加载");
 };
 await fire(()=>root.render(createElement(Probe)));
 return {storage,writes,find,byClass,fire,click,retry,disconnect(){offline=true;}};
}

test("04 repeated failures continuing 0-1 at 003 resume directly without writing 001",async t=>{
 const r=await reader(t);
 r.disconnect();
 await r.click("继续上次阅读");
 await r.click("重新加载");
 assert.deepEqual(r.writes,[]);
 await r.retry();
 assert.equal(r.byClass("line-number")?.children[0],"003");
 assert.deepEqual(r.writes,[first.id+":2"]);
});

test("04 retry reads the selected manual slot even if another slot is active",async t=>{
 const r=await reader(t);
 saveSlot(r.storage,{...snapshot(next,1),name:"selected"});
 saveSlot(r.storage,{...snapshot(first,0),name:"active"});
 await r.click("存档");
 r.disconnect();
 const selected=r.find(p=>p.className==="save-slot"&&hasLabel(p.children,"selected"));
 await r.click("读取",selected.children);
 await r.retry();
 assert.equal(r.byClass("line-number")?.children[0],"002");
 assert.deepEqual(r.writes,[next.id+":1"]);
});

test("04 initial restore and ordinary chapter selection both wait for entry after retry",async t=>{
 const r=await reader(t,true);
 await r.retry();
 assert.ok(r.byClass("entry-overlay"));
 assert.equal(r.byClass("progress-track").value,2);
 await r.click("剧情档案");
 r.disconnect();
 await r.fire(()=>r.find(p=>p.onSelect).onSelect(next));
 await r.retry();
 assert.ok(r.byClass("entry-overlay"));
 assert.equal(r.byClass("progress-track").value,0);
 assert.deepEqual(r.writes,[]);
 await r.click("进入剧情");
 assert.deepEqual(r.writes,[next.id+":0"]);
});

test("04 a failed countdown chapter change still starts the next chapter on retry",async t=>{
 const r=await reader(t);
 await r.click("进入剧情");
 await r.click("下一句");
 r.disconnect();
 await r.fire(r.find(p=>p.finish).finish);
 await r.retry();
 assert.equal(r.byClass("line-number")?.children[0],"001");
 assert.deepEqual(r.writes,[first.id+":2",next.id+":0"]);
});

test("04 retrying a chapter change leaves paused listening paused",async t=>{
 const r=await reader(t);
 await r.click("收听有声剧情");
 await r.click("暂停");
 r.disconnect();
 await r.click("下一章");
 await r.retry();
 assert.equal(r.byClass("play-label").children,"播放");
 assert.ok(hasLabel(r.byClass("listen-badge").children,"已暂停"));
 assert.deepEqual(r.writes,[first.id+":2",next.id+":0"]);
});
