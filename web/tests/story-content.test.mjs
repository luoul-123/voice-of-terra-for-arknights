import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {clean,imageUrl,isMultilineStep,nextIndex,parseReaderStory,parseStory,previousStep,resolveScene,resumeIndex} from "../lib/story.mjs";

const read=path=>fs.readFileSync(new URL("../pages/"+path,import.meta.url),"utf8");

test("a portrait hook can hide an actor without falling back to the local media API",t=>{
 const previous=Object.getOwnPropertyDescriptor(globalThis,"__terraPortraitUrl");
 t.after(()=>{
  if(previous)Object.defineProperty(globalThis,"__terraPortraitUrl",previous);
  else delete globalThis.__terraPortraitUrl;
 });
 delete globalThis.__terraPortraitUrl;
 assert.equal(imageUrl("character","one#1$1"),"/api/media?kind=portrait&name=one%231%241");
 globalThis.__terraPortraitUrl=name=>name==="one#1$1"?"/portraits/one.png":null;
 assert.equal(imageUrl("character","one#1$1"),"/portraits/one.png");
 assert.equal(imageUrl("character","hidden"),null);
 const {steps}=parseReaderStory('[Character(name="one#1$1",name2="hidden")]\n甲\n[charslot(slot="l",name="hidden")]\n乙');
 assert.deepEqual(steps[0].scene.actors.map(a=>a.url),["/portraits/one.png",null]);
 assert.deepEqual(resolveScene(steps,1).actors.map(a=>a.url),[null,null]);
});

test("TL-1 shows both captive lines without renumbering the published dialogue",()=>{
 const slug="level_act55side_01_beg",id="activities/act55side/"+slug;
 const raw=read("public/sample/"+slug+".txt");
 const {steps}=parseReaderStory(raw,id);
 const original=parseStory(raw,id).steps;
 assert.deepEqual(steps.filter(s=>!isMultilineStep(s)).map(s=>s.id),original.map(s=>s.id));
 const audio=JSON.parse(read("audio-manifest.json"));
 const indices=original.filter(s=>s.type==="line"&&s.text).map(s=>Number(s.id.slice(id.length+1)));
 assert.deepEqual(indices,audio[id]??audio[slug]);
 assert.deepEqual(steps.slice(28,32).map(s=>s.id),[id+":28",id+":multiline:0",id+":multiline:1",id+":29"]);
 assert.equal(steps[28].speaker,"旁白");
 assert.equal(steps[31].speaker,"九");
 assert.deepEqual(steps.slice(29,31).map(s=>[s.type,s.speaker,s.text]),[
  ["line","被俘的乌萨斯士兵","……我只想和你们的头儿说话。我不是第四集团军的探子——"],
  ["line","被俘的乌萨斯士兵","呃……炎国人？"]
 ]);
 for(let i=28;i<31;i++)assert.equal(nextIndex(steps,i,null,{skipEmptyLines:true}),i+1);
 assert.equal(resumeIndex(steps,{index:29}),31);
 assert.equal(resumeIndex(steps,{index:29,stepId:id+":29"}),31);
 assert.equal(resumeIndex(steps,{index:29,stepId:id+":multiline:1"}),30);
 const first=steps.findIndex(s=>s.id===id+":multiline:2");
 assert.equal(resolveScene(steps,first).actors[0].key,"avg_npc_2249_1#4$1");
 assert.equal(resolveScene(steps,first+1).actors[0].key,"avg_npc_2249_1#2$1");
});

test("multiline fragments keep their own branch and events, including a final fragment",()=>{
 const raw=[
  '[Decision(options="左;右",values="L;R")]',
  '[Predicate(references="L")]','[Background(image="left")]','[multiline]',
  '[MultiLine(name="甲",delay=0.1)]一/t句','[CharSlot(slot="m",name="one#2$1")]',
  '[multiline(name="甲",end=true)]二句',
  '[Predicate(references="R")]','[Background(image="right")]','[multiline(name="乙")]另一句',
  '[Predicate(references="L;R")]','[name="丙"]合流',
  '[CharSlot(slot="m",name="two#1$1")]','[multiline(name="丁")]收尾'
 ].join("\n");
 const {steps,warnings}=parseReaderStory(raw,"s");
 assert.deepEqual(warnings,[]);
 assert.deepEqual(parseStory(raw,"s"),parseStory(raw.replace(/^\[multiline.*$/gim,""),"s"));
 assert.deepEqual(steps.map(s=>s.id),["s:0","s:multiline:0","s:multiline:1","s:multiline:2","s:1","s:multiline:3"]);
 assert.equal(steps[1].text,"一 句");
 assert.deepEqual(steps[1].events.map(e=>e.name),["background"]);
 assert.deepEqual(steps[2].route,["L"]);
 assert.deepEqual(steps[3].route,["R"]);
 assert.equal(nextIndex(steps,0,"L"),1);
 assert.equal(nextIndex(steps,0,"R"),3);
 assert.equal(nextIndex(steps,2,"L"),4);
 for(const value of ["L","R"]){
  const decisions={"s:0":value},left=value==="L";
  assert.equal(previousStep(steps,4,decisions).index,left?2:3);
  const scene=resolveScene(steps,4,decisions);
  assert.match(scene.background,left?/left\.png$/:/right\.png$/);
  assert.deepEqual(scene.actors.map(a=>a.key),left?["one#2$1"]:[]);
  assert.equal(resolveScene(steps,5,decisions).actors[0].key,"two#1$1");
  assert.equal(nextIndex(steps,5,value),-1);
 }
});

test("index-only saves count numbered empty lines and choices, skipping videos and multiline",()=>{
 const raw=[
  '[multiline(name="甲")]开场','[Video(res="video/02.mp4")]','[name="甲"]',
  '[multiline]','[multiline(name="甲")]<b></b>','[multiline(name="甲")]/t',
  '[Decision(options="继续",values="1")]','[multiline(name="乙")]补充','旁白'
 ].join("\n");
 const {steps}=parseReaderStory(raw,"s");
 assert.deepEqual(steps.map(s=>s.id),["s:multiline:0","s:video:0","s:0","s:1","s:multiline:1","s:2"]);
 assert.deepEqual(steps.map(isMultilineStep),[true,false,false,false,true,false]);
 assert.equal(isMultilineStep(undefined),false);
 assert.equal(isMultilineStep(null),false);
 assert.equal(resumeIndex(steps),0);
 for(const [index,expected] of [[-1,2],[0,2],[1,3],[2,5],[99,5]]){
  assert.equal(resumeIndex(steps,{index}),expected);
 }
 assert.equal(resumeIndex(steps,{index:1,stepId:"missing"}),3);
 for(const [i,{id}] of steps.entries())assert.equal(resumeIndex(steps,{index:99,stepId:id}),i);
 const only=parseReaderStory('[multiline(name="甲")]独白').steps;
 assert.equal(resumeIndex(only,{index:3}),0);
 assert.equal(nextIndex(only,0,null),-1);
});

test("TL-6 refocuses the marshal at full opacity after the aide fades out",()=>{
 const {steps}=parseReaderStory(read("public/sample/level_act55side_06_beg.txt"));
 for(const index of [13,14,15]){
  const {actors,focus}=resolveScene(steps,index);
  assert.equal(steps[index].speaker,"斯韦特兰纳");
  assert.equal(actors[focus].key,"avg_npc_2231_1#1$1");
  assert.equal(actors[focus].opacity??1,1);
 }
});

test("slot actions and expressions retain fades, a replacement honors its own opacity",()=>{
 const {steps}=parseReaderStory([
  '[charslot(slot="left",name="one#1$1",posto="10,20",scale=1.2,poszoom="0.2,0.4",ato=0)]','退场',
  '[charslot(slot="l",name="one#2$1")]','换表情',
  '[charslot(slot="l",focus="l")]','重新聚焦',
  '[charslot(slot="l",name="two#1$1",focus="l")]','换人',
  '[charslot(slot="l",name="three#1$1",ato=0.3)]','指定透明度',
  '[charslot(slot="l",ato=0)]','淡出',
  '[charslot(slot="l",name="four",ato=0)]','保持隐藏'
 ].join("\n"));
 const actors=steps.map((_,i)=>resolveScene(steps,i).actors[0]);
 assert.deepEqual(actors.map(a=>a.opacity??1),[0,0,0,1,0.3,0,0]);
 assert.equal(actors[3].slot,"l");
 assert.deepEqual(actors[3].offset,[10,20]);
 assert.equal(actors[3].scale,1.2);
 assert.deepEqual(actors[3].zoomPivot,[0.2,0.4]);
});

test("3-5 replaces nickname variants once at the original line IDs",()=>{
 const raw=read("public/story/main_3/level_main_03-05_beg.txt");
 const id="obt/main/level_main_03-05_beg";
 for(const parse of [parseStory,parseReaderStory]){
  const {steps}=parse(raw,id);
  assert.equal(steps.find(s=>s.id===id+":0").text,"博士……");
  assert.equal(steps.find(s=>s.id===id+":32").text,"不希望博士你看到这样的我。");
  assert.ok(steps.every(s=>!/博士博士|\{@nickname\}/i.test(s.text)));
 }
});

test("only titles next to nickname tokens collapse in dialogue, names and options",()=>{
 assert.equal(clean("博士博士，Dr.{@NICKNAME}！博士，博士！"),"博士博士，Dr.博士！博士，博士！");
 assert.equal(clean("博士 {@NickName}，<b>{@nickname}</b> 博士。"),"博士，博士。");
 const {steps}=parseReaderStory([
  '[name="{@Nickname}/t博士"]{@nickname}，你好。','[multiline(name="{@NICKNAME}")]欢迎，{@NickName}\\t博士。',
  '[Decision(options="{@Nickname}博士;博士{@nickname}",values="1;2")]'
 ].join("\n"));
 assert.deepEqual(steps.slice(0,2).map(s=>[s.speaker,s.text]),[["博士","博士，你好。"],["博士","欢迎，博士。"]]);
 assert.deepEqual(steps[2].choices,[{label:"博士",value:"1"},{label:"博士",value:"2"}]);
});
