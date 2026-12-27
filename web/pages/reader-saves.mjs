const SLOTS="terra-save-slots",MANUAL="terra-manual-save",PROGRESS="zhousheng-progress";

function parse(raw){
 try{return JSON.parse(raw);}catch{return null;}
}
function isSnapshot(value){
 return typeof value?.chapter?.id==="string"&&value.chapter.id.trim().length>0;
}
function result(slots,active,progress){
 // A fallback slot may be read, but must not become the active manual save.
 const resume=active??progress??slots.reduce((best,slot)=>!best||(slot.time??0)>(best.time??0)?slot:best,null);
 return {slots,resume};
}
function activeSlot(slots,manual){
 if(!isSnapshot(manual))return null;
 if(manual.id)return slots.find(slot=>slot.id===manual.id);
 // Older slots could be renamed without updating the manual snapshot.
 const matches=slots.filter(slot=>slot.chapter.id===manual.chapter.id&&slot.time===manual.time&&
  (manual.stepId?slot.stepId===manual.stepId:slot.index===manual.index));
 return matches.find(slot=>slot.name===manual.name)??matches[0];
}
function load(storage){
 const rawSlots=storage.getItem(SLOTS),rawManual=storage.getItem(MANUAL);
 const stored=parse(rawSlots),manual=parse(rawManual);
 // Only pre-slot versions saved a standalone snapshot. An explicit [] means deleted.
 const legacy=rawSlots==null&&isSnapshot(manual)&&!manual.id;
 const source=Array.isArray(stored)?stored:legacy?[manual]:[];
 const ids=new Set(),reserved=new Set(source.map(slot=>slot?.id));
 const slots=source.filter(isSnapshot).map((slot,i)=>{
  let id=slot.id;
  if(typeof id!=="string"||!id||ids.has(id)){
   // Stable even if the browser refuses a migration write.
   id=`legacy-${slot.time??0}-${i}`;
   while(reserved.has(id)||ids.has(id))id+="-";
  }
  ids.add(id);
  return {...slot,id,name:typeof slot.name==="string"&&slot.name?slot.name:"旧版存档"};
 });
 // The array owns the content. Never restore a stale copy from a deleted or overwritten slot.
 const active=activeSlot(slots,manual);
 const progress=parse(storage.getItem(PROGRESS));
 return {rawSlots,rawManual,slots,active,progress:isSnapshot(progress)?progress:null,
  canMigrate:rawSlots==null||(Array.isArray(stored)&&stored.length===slots.length)};
}

function write(storage,key,value){
 if(value===null)storage.removeItem(key);
 else storage.setItem(key,value);
}
function persist(storage,before,slots,activeId=before.active?.id){
 const active=slots.find(slot=>slot.id===activeId);
 const list=slots.length||before.rawSlots!=null?JSON.stringify(slots):null;
 const manual=active?JSON.stringify(active):null;
 if(list!==before.rawSlots)write(storage,SLOTS,list);
 try{
  if(manual!==before.rawManual)write(storage,MANUAL,manual);
 }catch(error){
  if(list!==before.rawSlots)write(storage,SLOTS,before.rawSlots);
  throw error;
 }
 return result(slots,active,before.progress);
}

export function readReaderSaves(storage,{migrate=true}={}){
 let state;
 try{state=load(storage);}catch{return {slots:[],resume:null};}
 const {slots,active,progress}=state;
 if(migrate&&state.canMigrate){
  try{return persist(storage,state,slots);}catch{ /* Read-only storage can still resume. */ }
 }
 return result(slots,active,progress);
}

// Only a save-backed entry follows slot changes. An explicit chapter selection
// has no resume, and entering a preloaded chapter leaves request.start false.
export function entryAfterSave(request,started,{resume},steps){
 const previous=request.resume;
 if(started||request.start||!previous)return null;
 if(resume&&previous.id===resume.id&&previous.time===resume.time&&previous.chapter.id===resume.chapter.id&&
  previous.stepId===resume.stepId&&previous.index===resume.index)return null;
 const chapter=resume?.chapter??request.chapter;
 const preloaded=chapter.id===request.chapter.id&&steps.length?steps:undefined;
 return {chapter,resume:resume??undefined,start:false,preloaded};
}

export function saveSlot(storage,snapshot,limit=Infinity){
 if(!isSnapshot(snapshot))throw new TypeError("无效存档");
 const state=load(storage);
 const old=snapshot.id?state.slots.find(slot=>slot.id===snapshot.id):null;
 if(snapshot.id&&!old)throw new Error("存档已被删除");
 const id=old?.id??globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random()}`;
 const name=old?.name||snapshot.name?.trim()||snapshot.chapter.title||snapshot.chapter.id;
 const slot={...snapshot,id,name,time:snapshot.time??Date.now()};
 if(limit!==Infinity&&(!Number.isInteger(limit)||limit<1))throw new RangeError("无效存档数量");
 const slots=old?state.slots.map(item=>item.id===id?slot:item):[slot,...state.slots].slice(0,limit);
 return persist(storage,state,slots,id);
}

export function deleteSlot(storage,id){
 const state=load(storage);
 return persist(storage,state,state.slots.filter(slot=>slot.id!==id));
}

export function renameSlot(storage,id,name){
 const state=load(storage);
 const trimmed=name.trim();
 const slots=state.slots.map(slot=>slot.id===id&&trimmed?{...slot,name:trimmed}:slot);
 return persist(storage,state,slots);
}

export function saveProgress(storage,snapshot){
 if(!isSnapshot(snapshot))throw new TypeError("无效阅读进度");
 storage.setItem(PROGRESS,JSON.stringify(snapshot));
}
