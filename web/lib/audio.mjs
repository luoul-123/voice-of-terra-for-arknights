const CACHE_LIMIT=24;
const aborted=()=>new DOMException("Audio load cancelled","AbortError");

// A selection owns its playback, but its download may also have prefetch callers.
export class DialogueAudio {
 constructor({debounceMs=220,fetcher=(...args)=>globalThis.fetch(...args),makeAudio=()=>new Audio(),onState=()=>{}}={}){
  this.debounceMs=debounceMs;this.streamId=globalThis.crypto?.randomUUID?.()||String(Math.random());
  this.fetcher=fetcher;this.makeAudio=makeAudio;this.onState=onState;
  this.cache=new Map();this.pending=new Map();this.retryKeys=new Set();this.disposed=false;
  this.generation=0;this.playback=null;this.current=null;this.element=null;
  this.state="idle";this.paused=false;this.volume=1;this.rate=1;
 }
 get loading(){return !!this.playback&&!this.current;}
 emit(state,message){this.state=state;this.onState(state,message);}
 key(line,voice){return [line.text,line.speaker,voice?.id,voice?.version].join("|");}
 needsReload(key){return this.retryKeys.has(key);}
 markForReload(key){
  if(!key||this.disposed||this.cache.has(key))return;
  this.retryKeys.delete(key);
  this.retryKeys.add(key);
  if(this.retryKeys.size>CACHE_LIMIT)this.retryKeys.delete(this.retryKeys.values().next().value);
 }
 async fetchBlob(key,signal,line,voice){
  const response=await this.fetcher("/api/voice/speech",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({text:line.text,speaker:line.speaker||"",voiceId:voice.id,version:voice.version,streamId:this.streamId,sequence:this.generation}),signal});
  if(!response.ok){const j=await response.json().catch(()=>({}));throw Error(j.error||"配音生成失败");}
  return response.blob();
 }
 release(key,url){
  if(this.cache.get(key)!==url)return;
  this.cache.delete(key);URL.revokeObjectURL(url);
 }
 store(key,blob){
  if(this.cache.has(key))return this.cache.get(key);
  const url=URL.createObjectURL(blob);
  this.cache.set(key,url);
  this.retryKeys.delete(key);
  if(this.cache.size>CACHE_LIMIT){
   for(const [oldKey,oldUrl] of this.cache){
    if(oldKey===this.playback?.key)continue;
    this.release(oldKey,oldUrl);break;
   }
  }
  return url;
 }
 async download(key,line,voice,request){
  let url,error;
  try{
   const blob=await this.fetchBlob(key,request.controller.signal,line,voice);
   // An aborted fetch (or response.blob()) can still finish after a replacement.
   if(this.pending.get(key)!==request)return;
   url=this.store(key,blob);
  }catch(e){error=e||Error("音频暂时无法加载");}
  if(this.pending.get(key)!==request)return;
  this.pending.delete(key);
  // A prefetch can cache an HTTP error even when no playback is waiting.
  if(error&&error.name!=="AbortError")this.markForReload(key);
  for(const finish of request.waiters)finish(error,url);
 }
 cancelRequest(key,request){
  if(this.pending.get(key)!==request)return;
  this.pending.delete(key);
  request.controller.abort();
  for(const finish of request.waiters)finish(aborted());
 }
 async load(line,voice,signal){
  if(this.disposed||signal?.aborted)throw aborted();
  const key=this.key(line,voice);
  if(this.cache.has(key))return this.cache.get(key);
  const existing=this.pending.get(key);
  const request=existing||{controller:new AbortController(),waiters:new Set()};
  return new Promise((resolve,reject)=>{
   const finish=(error,url)=>{
    signal?.removeEventListener("abort",cancel);
    request.waiters.delete(finish);
    if(error)reject(error);else resolve(url);
   };
   const cancel=()=>{
    finish(aborted());
    if(!request.waiters.size)this.cancelRequest(key,request);
   };
   signal?.addEventListener("abort",cancel,{once:true});
   request.waiters.add(finish);
   if(!existing){
    this.pending.set(key,request);
    this.download(key,line,voice,request);
   }
  });
 }
 async prefetch(line,voice){
  if(!line||!voice||this.disposed)return;
  try{await this.load(line,voice);}catch{} // Playback can retry a failed prefetch.
 }
 clearPlayback(){
  const playback=this.playback,audio=this.current;
  this.playback=null;this.current=null;this.paused=false;
  playback?.controller.abort();
  if(audio){
   audio.onended=null;audio.onerror=null;
   audio.pause();audio.removeAttribute?.("src");audio.load?.();
  }
 }
 stop(){this.generation++;this.clearPlayback();this.emit("idle");}
 fail(playback,message,invalid=false){
  if(this.playback!==playback)return;
  this.clearPlayback();
  if(invalid){
   this.release(playback.key,playback.url);
   this.markForReload(playback.key);
  }
  this.emit("error",message||"音频播放失败");
 }
 setOptions({volume=this.volume,rate=this.rate}={}){this.volume=volume;this.rate=rate;if(this.current){this.current.volume=volume;this.current.playbackRate=rate;}}
 async play(line,voice,{volume=this.volume,rate=this.rate,onEnd=()=>{}}={}){
  if(this.disposed)return;
  this.stop();this.setOptions({volume,rate});
  const playback=this.playback={controller:new AbortController(),attempt:0};
  this.emit("loading");
  try{
   if(this.debounceMs)await new Promise(resolve=>setTimeout(resolve,this.debounceMs));
   if(this.playback!==playback)return;
   // Pin the key before awaiting, even on a cache hit racing other downloads.
   playback.key=this.key(line,voice);
   playback.url=await this.load(line,voice,playback.controller.signal);
   if(this.playback!==playback)return;
   const audio=this.element||(this.element=this.makeAudio());
   this.current=audio;
   audio.onended=()=>{
    if(this.playback!==playback||this.paused)return;
    const generation=this.generation;
    this.clearPlayback();this.emit("ended");
    if(this.generation===generation)onEnd();
   };
   audio.onerror=()=>this.fail(playback,"音频播放失败",audio.error?.code!==1);
   audio.src=playback.url;audio.volume=this.volume;audio.playbackRate=this.rate;
   if(this.playback===playback&&!this.paused)await this.start(playback);
  }catch(e){this.fail(playback,e?.message);}
 }
 async start(playback){
  // A pause/resume can supersede play() without changing the selected line.
  const audio=this.current,attempt=++playback.attempt;
  try{
   await audio.play();
   if(this.playback===playback&&attempt===playback.attempt)this.emit("playing");
  }catch(e){
   if(this.playback!==playback||attempt!==playback.attempt)return;
   const invalid=audio.error?.code>=3||e?.name==="NotSupportedError"||e?.name==="EncodingError";
   this.fail(playback,invalid?"音频播放失败":e?.message,invalid);
  }
 }
 pause(){
  if(!this.playback||this.paused)return;
  this.paused=true;this.playback.attempt++;
  this.current?.pause();this.emit("paused");
 }
 async resume(){
  const playback=this.playback;
  if(!playback||!this.paused)return;
  this.paused=false;this.emit("loading");
  if(this.playback===playback&&this.current&&!this.paused)await this.start(playback);
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;this.stop();this.element=null;
  for(const [key,request] of this.pending)this.cancelRequest(key,request);
  for(const [key,url] of this.cache)this.release(key,url);
  this.retryKeys.clear();
 }
}

export function resolveVoice(voices,line,override=null){if(override)return override;const dedicated=voices.find(v=>!v.kind&&(v.speaker===line.speaker||v.aliases?.includes(line.speaker||"")));if(dedicated)return dedicated;return voices.find(v=>v.kind===(!line.speaker||line.speaker==="旁白"?"narrator":"fallback"));}
