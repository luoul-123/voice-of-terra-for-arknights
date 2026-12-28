import test from "node:test";
import assert from "node:assert/strict";
import {getEventListeners} from "node:events";
import {readFileSync} from "node:fs";
import postcss from "postcss";
import {protectControlGaps} from "../pages/reader-gestures.ts";
import {routeToStep} from "../pages/reader-path.mjs";
import {createProgressDrag} from "../pages/reader-progress.ts";

const point=(clientY,identifier=1,clientX=59)=>({clientX,clientY,identifier});

function slider(){
 // TL-ST-1, 375 x 667. Model the document capture and bar guard before the range.
 const rect={left:47,top:16,width:24,height:635};
 const doc=new EventTarget();
 const range=Object.assign(new EventTarget(),{
  ownerDocument:doc,rotated:true,max:"264",valueAsNumber:0,
  getBoundingClientRect:()=>rect,closest:()=>range,contains:node=>node===range
 });
 doc.defaultView={getComputedStyle:()=>({
  getPropertyValue:name=>name==="--reader-rotated"&&range.rotated?" 1 ":""
 })};
 doc.elementFromPoint=(x,y)=>x>=rect.left&&x<rect.left+rect.width&&y>=rect.top&&y<rect.top+rect.height?range:null;
 protectControlGaps(range);
 const drag=createProgressDrag(),handlers=drag.handlers(true,{});
 const detach=handlers.ref(range);
 const inputs=[];
 range.addEventListener("input",event=>{
  assert.equal(event.bubbles,true);
  inputs.push(range.valueAsNumber);
 });
 const touch=(type,touches,changedTouches=touches,cancelable=true)=>{
  if(type==="touchstart")doc.dispatchEvent(new Event(type));
  const event=Object.assign(new Event(type,{cancelable}),{touches,changedTouches});
  range.dispatchEvent(event);
  return event.defaultPrevented;
 };
 const start=y=>touch("touchstart",[point(y)]);
 const move=y=>touch("touchmove",[point(y)]);
 const end=y=>touch("touchend",[],[point(y)]);
 return {range,doc,rect,inputs,touch,start,move,end,detach,drag,handlers};
}

test("E01: TL-ST-1 drag (59,34) to (59,334), tap and reverse, with one input per new index",()=>{
 const {start,move,end,inputs,range}=slider();
 const drag=(from,to)=>{
  assert.ok(start(from));
  for(let i=1;i<=32;i++)move(from+(to-from)*i/32);
  move(to);
  assert.ok(end(to));
 };
 drag(34,334);
 assert.equal(range.valueAsNumber+1,133);
 assert.equal(inputs.length,32);
 assert.ok(inputs.every((n,i)=>n>(inputs[i-1]??0)));
 start(334);end(334);
 assert.equal(inputs.length,32);
 drag(334,34);
 assert.equal(inputs.length,64);
 assert.equal(range.valueAsNumber,0);
 start(334);
 assert.equal(inputs.length,64);
 end(334);
 assert.equal(inputs.length,65);
 assert.equal(inputs.at(-1),132);
});

test("E01: actual track bounds, CSS thumb centers, rounding and clamping",()=>{
 const {start,move,end,inputs,rect,range}=slider();
 const widths={};
 for(const file of ["pages.css","touch-reader.css"]){
  const css=postcss.parse(readFileSync(new URL("../pages/"+file,import.meta.url),"utf8"));
  for(const pseudo of ["::-webkit-slider-thumb","::-moz-range-thumb"]){
   css.walkRules("input.progress-track"+pseudo,rule=>rule.walkDecls("width",d=>{widths[pseudo]=d.value;}));
  }
 }
 const width=parseFloat(widths["::-webkit-slider-thumb"]);
 assert.equal(widths["::-moz-range-thumb"],width+"px");
 rect.top=46.5;rect.height=400+width;
 range.max="4000";
 const first=rect.top+width/2;
 start(first);move(first+100.76);move(first+399);move(800);move(-5);end(first);
 assert.deepEqual(inputs,[1008,3990,4000,0]);
});

test("E01: keep landscape, desktop and rejected gap touches out of the rotated handler",()=>{
 const {start,move,end,touch,range,inputs}=slider();
 assert.ok(touch("touchstart",[point(334,1,41)]));
 move(220);end(220);
 assert.equal(touch("touchstart",[point(34)],undefined,false),false);
 move(334);end(334);
 range.rotated=false;
 assert.equal(start(34),false);
 assert.equal(move(334),false);
 assert.equal(end(334),false);
 assert.deepEqual(inputs,[]);
 const drag=createProgressDrag(),desktop=drag.handlers(false,{a:"b"});
 assert.equal(desktop.ref,undefined);
 assert.equal(desktop.onKeyDown,undefined);
 desktop.onPointerDown({isPrimary:true,pointerType:"mouse"});
 assert.deepEqual(drag.origin(),{a:"b"});
 desktop.onPointerUp({pointerType:"mouse"});
 assert.equal(drag.origin(),null);
});

test("E01: cancellation, blur, rotation, disabling or detaching never commit a stale endpoint",()=>{
 for(const cancel of [
  s=>s.touch("touchcancel",[]),s=>s.touch("pointercancel",[]),s=>s.touch("blur",[]),
  s=>{s.range.rotated=false;},s=>{s.range.disabled=true;},s=>s.detach()
 ]){
  const s=slider();
  s.start(34);s.move(334);cancel(s);s.move(500);
  s.range.rotated=true;s.range.disabled=false;s.end(633);
  assert.deepEqual(s.inputs,[132]);
  assert.equal(getEventListeners(s.doc,"touchstart").length,0);
 }
});

test("E01: no seek on a second finger, including a brief touch outside the range",()=>{
 const {doc,touch,start,move,end,inputs}=slider();
 const one=point(34),two=point(500,2);
 start(34);touch("touchstart",[one,two],[two]);end(334);
 start(34);touch("touchmove",[one,two]);end(334);
 start(34);touch("touchmove",[two]);end(334);
 start(34);touch("touchend",[],[two]);
 start(34);doc.dispatchEvent(new Event("touchstart"));move(334);end(334);
 assert.deepEqual(inputs,[]);
 start(34);move(334);end(334);
 assert.deepEqual(inputs,[132]);
 assert.equal(getEventListeners(doc,"touchstart").length,0);
});

test("E01: keep the original answer through a rerender and pointerup before final touchend",()=>{
 const {range,start,move,end,drag,handlers}=slider();
 const steps=[
  {type:"choice",id:"q",choices:[{value:"a"},{value:"b"}]},
  {type:"line",route:["a"]},{type:"line",route:["b"]},{type:"line"}
 ];
 range.max="3";
 let decisions={q:"b"};
 const bind=()=>drag.handlers(true,decisions);
 range.addEventListener("input",()=>{
  decisions=routeToStep(steps,range.valueAsNumber,drag.origin()??decisions).decisions;
 });
 bind().onPointerDown({pointerType:"touch",isPrimary:true});
 start(34);move(234);
 assert.equal(decisions.q,"a");
 const rerender=bind();
 assert.equal(rerender.ref,handlers.ref);
 rerender.onPointerUp({pointerType:"touch"});
 end(633);
 rerender.onTouchEnd();
 assert.equal(decisions.q,"b");
 assert.equal(drag.origin(),null);
});
