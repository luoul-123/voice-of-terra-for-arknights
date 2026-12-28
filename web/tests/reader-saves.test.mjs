import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseReaderStory,resumeIndex} from "../lib/story.mjs";
import {loadPageStory} from "../pages/story-resources.mjs";
import {readReaderSaves,entryAfterSave,saveSlot,deleteSlot,renameSlot,saveProgress} from "../pages/reader-saves.mjs";

const SLOTS="terra-save-slots",MANUAL="terra-manual-save",PROGRESS="zhousheng-progress";
const chapter={id:"obt/main/level_main_00-01_beg",title:"坍塌",code:"0-1",tag:"行动前"};
const at=(index,name)=>({chapter,index,stepId:chapter.id+":"+index,choice:"2",decisions:{branch:"2"},time:100+index,...(name?{name}:{})});
function memory(initial={}){
 const data=new Map(Object.entries(initial).map(([key,value])=>[key,JSON.stringify(value)]));
 return {
  getItem:key=>data.get(key)??null,
  setItem:(key,value)=>data.set(key,value),
  removeItem:key=>data.delete(key),
  read:key=>JSON.parse(data.get(key)??"null")
 };
}

test("E03 deleting B at startup replaces the prepared 002 before entering and saving 003",()=>{
 const storage=memory();
 const a=saveSlot(storage,at(0,"A")).resume;
 const b=saveSlot(storage,at(1,"B")).resume;
 const auto={...at(2),choice:null,decisions:{}};
 saveProgress(storage,auto);
 const initial={chapter,resume:readReaderSaves(storage,{migrate:false}).resume,start:false};
 const script=readFileSync(new URL("../pages/public/story/main_0/level_main_00-01_beg.txt",import.meta.url),"utf8");
 const {steps}=parseReaderStory(script,chapter.id);
 assert.equal(resumeIndex(steps,initial.resume),1);
 const next=entryAfterSave(initial,false,deleteSlot(storage,b.id),steps);
 assert.equal(next.preloaded,steps);
 assert.equal(next.start,false);
 assert.deepEqual(next.resume,auto);
 assert.deepEqual(storage.read(PROGRESS),auto);
 const index=resumeIndex(next.preloaded,next.resume);
 assert.equal(index,2);
 saveProgress(storage,{...next.resume,index,stepId:steps[index].id});
 assert.deepEqual(readReaderSaves(storage),{slots:[a],resume:auto});
});

test("E03 a cross-chapter fallback keeps the auto target through a failed load and retry",async()=>{
 const other={...chapter,id:"obt/main/level_main_00-01_end",tag:"行动后"};
 const auto={...at(2),chapter:other,stepId:other.id+":2"};
 const storage=memory({[PROGRESS]:auto});
 const b=saveSlot(storage,at(1,"B")).resume;
 const next=entryAfterSave({chapter,resume:b,start:false},false,deleteSlot(storage,b.id),[{id:b.stepId}]);
 assert.deepEqual(next.chapter,other);
 assert.equal(next.preloaded,undefined);
 assert.equal(next.start,false);
 await assert.rejects(loadPageStory(next.chapter.id,{},"/",()=>{throw Error("offline");}));
 assert.deepEqual(next.resume,auto);
 assert.deepEqual(storage.read(PROGRESS),auto);
 assert.equal(storage.getItem(MANUAL),null);
 const {steps}=await loadPageStory(next.chapter.id,{},"/",()=>new Response("001\n002\n003"));
 assert.equal(steps[resumeIndex(steps,next.resume)].id,auto.stepId);
});

test("E03 an explicit chapter selection, active reading and a direct slot load keep their own target",()=>{
 const storage=memory({[PROGRESS]:at(2)});
 const b=saveSlot(storage,at(1,"B")).resume;
 const remaining=deleteSlot(storage,b.id);
 for(const selected of [chapter,{...chapter,id:"other"}]){
  assert.equal(entryAfterSave({chapter:selected,start:false},false,remaining,[]),null);
 }
 assert.equal(entryAfterSave({chapter,resume:b,start:false},true,remaining,[]),null);
 assert.equal(entryAfterSave({chapter,resume:b,start:true},false,remaining,[]),null);
});

test("E03 renames and inactive deletion leave the preview alone, overwrites update its source",()=>{
 const storage=memory({[PROGRESS]:at(2)});
 const a=saveSlot(storage,at(0,"A")).resume;
 const b=saveSlot(storage,at(1,"B")).resume;
 const initial={chapter,resume:b,start:false};
 const steps=[{id:at(0).stepId},{id:b.stepId},{id:at(2).stepId}];
 assert.equal(entryAfterSave(initial,false,renameSlot(storage,b.id,"new B"),steps),null);
 assert.equal(entryAfterSave(initial,false,deleteSlot(storage,a.id),steps),null);
 const created=entryAfterSave(initial,false,saveSlot(storage,at(1,"C")),steps);
 const replaced=entryAfterSave(created,false,saveSlot(storage,{...at(1),id:b.id}),steps);
 assert.equal(replaced.resume.id,b.id);
 assert.equal(replaced.resume.name,"new B");
 const moved=entryAfterSave(replaced,false,saveSlot(storage,{...at(0),id:b.id}),steps);
 assert.equal(moved.resume.index,0);
 assert.deepEqual(entryAfterSave(moved,false,deleteSlot(storage,b.id),steps).resume,at(2));
});

test("E03 without auto progress fall back to another slot, then clear the deleted position",()=>{
 const storage=memory();
 const a=saveSlot(storage,at(1,"A")).resume;
 const b=saveSlot(storage,at(2,"B")).resume;
 const steps=[0,1,2].map(i=>({id:at(i).stepId,type:"line"}));
 const fallback=entryAfterSave({chapter,resume:b,start:false},false,deleteSlot(storage,b.id),steps);
 assert.deepEqual(fallback.resume,a);
 const empty=entryAfterSave(fallback,false,deleteSlot(storage,a.id),steps);
 assert.deepEqual(empty.chapter,chapter);
 assert.equal(empty.resume,undefined);
 assert.equal(resumeIndex(empty.preloaded,empty.resume),0);
 assert.equal(storage.getItem(PROGRESS),null);
});

test("03 deleting active B keeps A listed but resumes auto 003, also after reload",()=>{
 const storage=memory();
 const a=saveSlot(storage,at(0,"A")).resume;
 const b=saveSlot(storage,at(1,"B")).resume;
 const auto=at(2);
 saveProgress(storage,auto);
 assert.deepEqual(readReaderSaves(storage),{slots:[b,a],resume:b});
 const remaining=deleteSlot(storage,b.id);
 assert.deepEqual(remaining,{slots:[a],resume:auto});
 assert.equal(storage.getItem(MANUAL),null);
 assert.deepEqual(readReaderSaves(storage),remaining);
 assert.deepEqual(renameSlot(storage,a.id,"renamed").resume,auto);
 assert.equal(storage.getItem(MANUAL),null);
 const empty=deleteSlot(storage,a.id);
 assert.deepEqual(empty,{slots:[],resume:auto});
 assert.equal(storage.getItem(MANUAL),null);
 assert.deepEqual(storage.read(SLOTS),[]);
 assert.deepEqual(storage.read(PROGRESS),auto);
 assert.deepEqual(readReaderSaves(storage),empty);
});

test("03 deleting a non-active slot or renaming either slot preserves manual priority over auto",()=>{
 const storage=memory();
 const a=saveSlot(storage,at(0,"A")).resume;
 const b=saveSlot(storage,at(1,"B")).resume;
 saveProgress(storage,at(5));
 assert.deepEqual(renameSlot(storage,a.id,"first").resume,b);
 assert.deepEqual(storage.read(MANUAL),b);
 const renamed=renameSlot(storage,b.id,"second").resume;
 assert.deepEqual(renamed,{...b,name:"second"});
 assert.deepEqual(deleteSlot(storage,a.id),{slots:[renamed],resume:renamed});
 assert.deepEqual(storage.read(MANUAL),renamed);
 const replaced=saveSlot(storage,{...at(3),id:b.id});
 assert.deepEqual(replaced.resume,{...at(3,"second"),id:b.id});
 assert.deepEqual(readReaderSaves(storage),replaced);
 assert.deepEqual(storage.read(PROGRESS),at(5));
});

test("03 deleting the only save without auto progress also clears the resume button",()=>{
 const storage=memory();
 const {resume}=saveSlot(storage,at(0,"A"));
 assert.deepEqual(deleteSlot(storage,resume.id),{slots:[],resume:null});
 assert.equal(storage.getItem(MANUAL),null);
 assert.equal(readReaderSaves(storage).resume,null);
 assert.throws(()=>saveSlot(storage,resume),/已被删除/);
});

test("03 migrate a standalone pre-slot save once and keep legacy index semantics",()=>{
 const legacy={chapter,index:1,choice:"2",decisions:{branch:"2"}};
 const storage=memory({[MANUAL]:legacy,[PROGRESS]:at(8)});
 const initial=readReaderSaves(storage,{migrate:false});
 assert.equal(storage.getItem(SLOTS),null);
 assert.deepEqual(storage.read(MANUAL),legacy);
 const state=readReaderSaves(storage);
 assert.deepEqual(initial,state);
 assert.equal(state.slots.length,1);
 assert.ok(state.resume.id);
 assert.deepEqual(state.resume,{...legacy,id:state.resume.id,name:"旧版存档"});
 assert.deepEqual(storage.read(SLOTS),state.slots);
 assert.deepEqual(storage.read(MANUAL),state.resume);
 assert.deepEqual(readReaderSaves(storage),state);
 const steps=["line","video","line"].map((type,i)=>({id:String(i),type}));
 assert.equal(resumeIndex(steps,state.resume),2);
 assert.deepEqual(deleteSlot(storage,state.resume.id).resume,at(8));
});

test("03 an explicit empty array wins over a deleted legacy snapshot",()=>{
 const storage=memory({[SLOTS]:[],[MANUAL]:at(0,"A"),[PROGRESS]:at(2)});
 assert.deepEqual(readReaderSaves(storage),{slots:[],resume:at(2)});
 assert.equal(storage.getItem(MANUAL),null);
});

test("03 legacy slots get distinct stable IDs even with equal timestamps and renamed saves",()=>{
 const a=at(0,"A"),b={...at(1,"B"),time:a.time};
 const storage=memory({[SLOTS]:[a,{...b,name:"renamed"}],[MANUAL]:b});
 const state=readReaderSaves(storage);
 const [first,second]=state.slots;
 assert.notEqual(first.id,second.id);
 assert.equal(state.resume.id,second.id);
 assert.equal(state.resume.name,"renamed");
 assert.deepEqual(readReaderSaves(storage),state);
 assert.deepEqual(renameSlot(storage,first.id," other ").resume,second);
 const renamed=renameSlot(storage,second.id," chosen ");
 assert.equal(renamed.resume.name,"chosen");
 assert.deepEqual(storage.read(MANUAL),renamed.resume);
 assert.deepEqual(deleteSlot(storage,first.id),{slots:[renamed.resume],resume:renamed.resume});
});

test("03 migration distinguishes identical positions and keeps already assigned IDs",()=>{
 const a=at(0,"A"),b=at(0,"B");
 const storage=memory({[SLOTS]:[a,b],[MANUAL]:b,[PROGRESS]:at(9)});
 const {slots,resume}=readReaderSaves(storage);
 assert.equal(resume.name,"B");
 assert.equal(resume.id,slots[1].id);
 storage.setItem(SLOTS,JSON.stringify([at(0,"new"),...slots]));
 const mixed=readReaderSaves(storage);
 assert.deepEqual(mixed.slots.slice(1),slots);
 assert.equal(new Set(mixed.slots.map(slot=>slot.id)).size,3);
 assert.deepEqual(mixed.resume,resume);
});

test("03 overwrite retains identity, position and name and repairs an obsolete manual copy",()=>{
 const storage=memory();
 const a=saveSlot(storage,at(0,"A")).resume;
 const b=saveSlot(storage,at(1,"B")).resume;
 const c=saveSlot(storage,at(2,"C")).resume;
 const overwritten=saveSlot(storage,{...at(3,"ignored"),id:a.id});
 const updated={...at(3,"A"),id:a.id};
 assert.deepEqual(overwritten,{slots:[c,b,updated],resume:updated});
 assert.deepEqual(storage.read(MANUAL),updated);
 storage.setItem(MANUAL,JSON.stringify(a));
 assert.deepEqual(readReaderSaves(storage),overwritten);
 assert.deepEqual(storage.read(MANUAL),updated);
 const d=saveSlot(storage,at(4,"D")).resume;
 assert.deepEqual(deleteSlot(storage,d.id).resume,updated);
 assert.equal(storage.getItem(MANUAL),null);
 assert.deepEqual(readReaderSaves(storage).resume,updated);
 saveProgress(storage,at(5));
 assert.deepEqual(readReaderSaves(storage).resume,at(5));
});

test("03 evicted slots cannot reappear from either a legacy or an ID-based pointer",()=>{
 const storage=memory();
 const a=saveSlot(storage,at(0,"A")).resume;
 const b=saveSlot(storage,at(1,"B")).resume;
 const state=saveSlot(storage,at(2,"C"),2);
 assert.deepEqual(state.slots,[state.resume,b]);
 saveProgress(storage,at(3));
 const expected={slots:state.slots,resume:at(3)};
 for(const stale of [a,at(0,"A")]){
  storage.setItem(MANUAL,JSON.stringify(stale));
  assert.deepEqual(readReaderSaves(storage),expected);
  assert.equal(storage.getItem(MANUAL),null);
 }
 assert.deepEqual(deleteSlot(storage,a.id),expected);
});

test("04 continue reads current progress even after opening a different chapter entry",()=>{
 const storage=memory({[PROGRESS]:at(0)});
 const initial=readReaderSaves(storage);
 assert.equal(initial.resume.index,0);
 saveProgress(storage,at(2));
 assert.deepEqual(readReaderSaves(storage),{slots:[],resume:at(2)});
 storage.setItem(PROGRESS,JSON.stringify(at(3)));
 assert.deepEqual(readReaderSaves(storage),{slots:[],resume:at(3)});
 storage.removeItem(PROGRESS);
 assert.deepEqual(readReaderSaves(storage),{slots:[],resume:null});
});

test("04 advancing only writes the progress key once per step without reading slots",()=>{
 const calls=[];
 const storage={
  getItem(key){calls.push(["get",key]);return null;},
  removeItem(key){calls.push(["remove",key]);},
  setItem(key,value){calls.push(["set",key,JSON.parse(value)]);}
 };
 for(const index of [0,1,2])assert.equal(saveProgress(storage,at(index)),undefined);
 assert.deepEqual(calls,[["set",PROGRESS,at(0)],["set",PROGRESS,at(1)],["set",PROGRESS,at(2)]]);
});

test("malformed records do not mask independent valid progress or slots",()=>{
 const storage=memory({[PROGRESS]:at(2)});
 storage.setItem(MANUAL,"{");
 storage.setItem(SLOTS,"[");
 assert.deepEqual(readReaderSaves(storage),{slots:[],resume:at(2)});
 assert.equal(storage.getItem(SLOTS),"[");
 storage.setItem(SLOTS,JSON.stringify([null,{},at(1,"valid")]));
 storage.setItem(PROGRESS,"{");
 const {slots,resume}=readReaderSaves(storage);
 assert.equal(slots.length,1);
 assert.equal(resume.name,"valid");
 assert.equal(slots[0].id,resume.id);
});

test("failed mirror writes roll back the list and failed migration remains readable",()=>{
 const storage=memory({[MANUAL]:at(0,"legacy")});
 const denied=()=>{throw new Error("storage denied");};
 const readOnly={...storage,setItem:denied,removeItem:denied};
 const state=readReaderSaves(readOnly);
 assert.equal(state.resume.name,"legacy");
 assert.deepEqual(readReaderSaves(readOnly),state);
 assert.equal(storage.getItem(SLOTS),null);
 assert.deepEqual(readReaderSaves({...readOnly,getItem:denied}),{slots:[],resume:null});
 assert.throws(()=>saveProgress(readOnly,at(1)),/storage denied/);
 assert.deepEqual(readReaderSaves(storage),state);
 const failing={...storage,setItem:(key,value)=>key===MANUAL?denied():storage.setItem(key,value),removeItem:denied};
 assert.throws(()=>saveSlot(failing,at(1,"new")),/storage denied/);
 assert.deepEqual(storage.read(SLOTS),state.slots);
 assert.throws(()=>deleteSlot(failing,state.resume.id),/storage denied/);
 assert.deepEqual(storage.read(SLOTS),state.slots);
 assert.deepEqual(storage.read(MANUAL),state.resume);
});
