import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {tsImport} from "tsx/esm/api";
import {DialogueAudio} from "../lib/audio.mjs";
import {parseReaderStory} from "../lib/story.mjs";

const {StaticDialogueAudio,KALTSIT,staticAudioPath}=await tsImport("../pages/audio.ts",import.meta.url);
const first={id:"obt/main/level_st_07-02:0",text:"第一句"};
const next={id:"obt/main/level_main_07-04_end:20",text:"下一句"};
const ok=()=>new Response(new Blob(["test"],{type:"audio/mpeg"}));

function deferPlay(audio){
 const started=Promise.withResolvers(),done=Promise.withResolvers();
 audio.play=()=>{started.resolve();return done.promise;};
 return {started:started.promise,resolve:done.resolve,reject:done.reject};
}

function deferBody(){
 const started=Promise.withResolvers(),body=Promise.withResolvers();
 const response={ok:true,blob:()=>{started.resolve();return body.promise;}};
 return {response,started:started.promise,resolve:body.resolve,reject:body.reject};
}

function fixture(t,{Player=StaticDialogueAudio,fetcher=ok,debounceMs=0}={}){
 const requests=[],created=[],revoked=[],states=[];
 t.mock.method(globalThis,"fetch",()=>{throw Error("Unexpected network request");});
 t.mock.method(URL,"createObjectURL",()=>{const url="blob:test-"+created.length;created.push(url);return url;});
 t.mock.method(URL,"revokeObjectURL",url=>revoked.push(url));
 const audio={
  plays:0,pauses:0,resets:0,src:"",
  async play(){this.plays++;},pause(){this.pauses++;},
  removeAttribute(name){assert.equal(name,"src");this.src="";},
  load(){this.resets++;this.error=null;}
 };
 const player=new Player({
  debounceMs,makeAudio:()=>audio,
  fetcher:(url,options)=>{requests.push({url,...options});return fetcher(url,options);},
  onState:(state,message)=>states.push({state,message})
 });
 t.after(()=>{
  player.dispose();
  assert.deepEqual(revoked.toSorted(),created.toSorted(),"each object URL is released exactly once");
 });
 return {player,audio,requests,created,revoked,states};
}

test("10: identical 17-14 lines use their own versioned URL for both prefetch and play",async t=>{
 const {player,audio,requests}=fixture(t);
 const raw=readFileSync(new URL("../pages/public/story/main_17/level_main_17-13_beg.txt",import.meta.url),"utf8");
 const [a,b]=parseReaderStory(raw,"obt/main/level_main_17-13_beg").steps.slice(2,4);
 assert.equal(a.text,b.text);assert.equal(a.speaker,b.speaker);
 const urls=[a,b].map(line=>staticAudioPath(line.id));
 assert.match(urls[0],/\/2\.mp3\?v=.+/);assert.match(urls[1],/\/3\.mp3\?v=.+/);
 assert.deepEqual([a,b].map(line=>player.key(line,KALTSIT)),urls);
 await player.play(a,KALTSIT);
 const original=audio.src;
 await player.prefetch(b,KALTSIT);
 await player.play({...b,text:"changed display text"},KALTSIT);
 assert.notEqual(audio.src,original);assert.equal(audio.src,player.cache.get(urls[1]));
 await player.play(a,KALTSIT);
 assert.equal(audio.src,original);assert.deepEqual(requests.map(r=>r.url),urls);
});

test("legacy chapter aliases and unversioned paths work, invalid voices and missing lines cannot hit cache",async t=>{
 const {player,requests}=fixture(t);
 const legacy={id:"activities/act55side/level_act55side_st01:0"};
 assert.match(staticAudioPath(legacy.id),/\/audio\/level_act55side_st01\/0\.mp3/);
 assert.match(staticAudioPath(first.id),/\/0\.mp3$/);
 await player.prefetch(legacy,KALTSIT);
 await player.play(first,KALTSIT);
 await assert.rejects(player.load(first,{id:"other"}),/暂无配音/);
 await assert.rejects(player.load({...first,id:"obt/main/level_st_07-02:1"},KALTSIT),/暂无配音/);
 assert.equal(requests.length,2);
});

test("09: HTTP error stays retryable until explicit play, pause/resume during retry never refetches",async t=>{
 const pending=Promise.withResolvers();
 let offline=true;
 const {player,audio,requests,states}=fixture(t,{fetcher:()=>offline?new Response(null,{status:404}):pending.promise});
 await player.play(first,KALTSIT);
 assert.deepEqual(states.at(-1),{state:"error",message:"音频暂时无法加载"});
 assert.equal(player.current,null);assert.equal(player.loading,false);assert.equal(player.cache.size,0);
 player.pause();await player.resume();
 assert.equal(player.state,"error");assert.equal(requests.length,1);
 offline=false;
 const retry=player.play(first,KALTSIT),generation=player.generation;
 assert.equal(player.state,"loading");assert.equal(player.loading,true);
 player.pause();assert.equal(player.paused,true);assert.equal(player.loading,true);
 await player.resume();await player.resume();
 assert.equal(player.paused,false);assert.equal(player.state,"loading");assert.equal(player.current,null);
 pending.resolve(ok());await retry;
 assert.equal(player.state,"playing");assert.equal(player.generation,generation);
 assert.equal(player.current,audio);assert.equal(player.loading,false);
 assert.equal(requests.length,2);assert.equal(audio.plays,1);
 assert.deepEqual(requests.map(r=>r.cache),["default","reload"]);
 assert.equal(requests[0].url,requests[1].url);
});

test("11: a media error detaches and evicts only the failed blob before retry, stale events do nothing",async t=>{
 const {player,audio,requests,revoked,states}=fixture(t);
 let ended=0;
 await player.prefetch(next,KALTSIT);
 await player.play(first,KALTSIT,{onEnd:()=>ended++});
 const broken=audio.src,fail=audio.onerror,end=audio.onended;
 fail();
 assert.equal(player.state,"error");assert.equal(player.current,null);assert.equal(player.loading,false);
 assert.equal(audio.src,"");assert.equal(audio.pauses,1);assert.equal(audio.resets,1);
 assert.equal(audio.onerror,null);assert.equal(audio.onended,null);
 assert.deepEqual(revoked,[broken]);assert.deepEqual([...player.cache.keys()],[staticAudioPath(next.id)]);
 await player.play(first,KALTSIT,{onEnd:()=>ended++});
 const fresh=audio.src;
 assert.notEqual(fresh,broken);assert.equal(requests.length,3);
 assert.equal(requests[2].cache,"reload");assert.equal(requests[1].url,requests[2].url);
 fail();end();
 assert.equal(player.state,"playing");assert.equal(player.cache.get(staticAudioPath(first.id)),fresh);
 assert.equal(ended,0);assert.equal(states.filter(s=>s.state==="error").length,1);
 const finish=audio.onended;finish();finish();
 assert.equal(ended,1);assert.equal(player.state,"ended");assert.equal(player.current,null);
});

test("11: alternating 7-7 lines 001 and 003 each bypass their own bad HTTP cache entry once",async t=>{
 const {player,audio,requests,revoked}=fixture(t);
 const third={id:"obt/main/level_st_07-02:2"};
 const lines=[first,third],urls=lines.map(line=>staticAudioPath(line.id));
 for(const line of lines){
  await player.play(line,KALTSIT);
  audio.error={code:3};audio.onerror();
  assert.equal(player.state,"error");
 }
 assert.equal(revoked.length,2);assert.equal(player.cache.size,0);
 await player.play(first,KALTSIT);
 await Promise.all([player.prefetch(third,KALTSIT),player.play(third,KALTSIT)]);
 await player.play(first,KALTSIT);
 assert.equal(player.state,"playing");
 assert.deepEqual(requests.map(r=>r.url),[...urls,...urls]);
 assert.deepEqual(requests.map(r=>r.cache),["default","default","reload","reload"]);
 // Evict the recovered blobs so a cache hit cannot hide a leftover reload flag.
 player.stop();
 for(let i=0;i<24;i++)await player.prefetch({id:"obt/main/level_main_17-13_beg:"+i},KALTSIT);
 for(const line of lines)await player.play(line,KALTSIT);
 assert.deepEqual(requests.slice(-2).map(r=>r.url),urls);
 assert.deepEqual(requests.slice(-2).map(r=>r.cache),["default","default"]);
});

test("11: repeated failures stay retryable while only the 24 most recent failed addresses are retained",async t=>{
 const {player,audio,requests}=fixture(t);
 const line=i=>({id:"obt/main/level_main_17-13_beg:"+i});
 const fail=async i=>{await player.play(line(i),KALTSIT);audio.onerror();};
 for(let i=0;i<24;i++)await fail(i);
 await fail(0);await fail(24);
 await player.play(line(1),KALTSIT);
 await player.play(line(0),KALTSIT);
 assert.deepEqual(requests.slice(-4).map(r=>r.cache),["reload","default","default","reload"]);
 assert.equal(player.needsReload(staticAudioPath(line(24).id)),true);
 player.dispose();
 assert.equal(player.needsReload(staticAudioPath(line(24).id)),false);
});

test("11: play rejection for decoding invalidates the blob, autoplay policy rejection preserves it",async t=>{
 const {player,audio,requests,revoked}=fixture(t);
 const play=audio.play;
 audio.play=async()=>{throw new DOMException("blocked","NotAllowedError");};
 await player.play(first,KALTSIT);
 assert.equal(player.state,"error");assert.equal(player.current,null);assert.equal(revoked.length,0);
 audio.play=async()=>{throw new DOMException("bad media","NotSupportedError");};
 await player.play(first,KALTSIT);
 assert.equal(player.state,"error");assert.equal(player.cache.size,0);assert.equal(revoked.length,1);
 audio.play=play;await player.play(first,KALTSIT);
 assert.equal(requests.length,2);assert.equal(player.state,"playing");
 assert.equal(requests[1].cache,"reload");
});

test("11: decode failure on resume wins over a later error event, an interrupted source remains cached",async t=>{
 const {player,audio,states,revoked,requests}=fixture(t);
 await player.play(first,KALTSIT);player.pause();
 const fail=audio.onerror,play=audio.play;
 audio.play=async()=>{audio.error={code:3};throw Error("decoder");};
 await player.resume();fail();
 assert.equal(player.state,"error");assert.equal(player.current,null);
 assert.equal(states.filter(s=>s.state==="error").length,1);assert.equal(revoked.length,1);
 audio.play=play;await player.play(first,KALTSIT);
 const source=audio.src;
 audio.error={code:1};audio.onerror();
 await player.play(first,KALTSIT);
 assert.equal(audio.src,source);assert.equal(requests.length,2);assert.equal(revoked.length,1);
});

test("19: 7-5 post-operation line 021 bypasses a cached prefetch 404 on first play",async t=>{
 let cached404,serverHits=0;
 const {player,requests,states,audio}=fixture(t,{fetcher:(_,{cache})=>{
  if(cache==="default"&&cached404)return cached404.clone();
  if(++serverHits===1){
   cached404=new Response(null,{status:404,headers:{"Cache-Control":"public, max-age=600"}});
   return cached404.clone();
  }
  cached404=null;return ok();
 }});
 const url=staticAudioPath(next.id);
 await player.prefetch(next,KALTSIT);
 assert.deepEqual(states,[]);assert.equal(requests.length,1);assert.equal(player.pending.size,0);
 await player.play(next,KALTSIT);
 assert.equal(player.state,"playing");assert.equal(audio.plays,1);assert.equal(serverHits,2);
 assert.deepEqual(requests.map(r=>[r.url,r.cache]),[[url,"default"],[url,"reload"]]);
 assert.equal(player.needsReload(url),false);
});

test("19: an aborted prefetch leaves no reload flag",async t=>{
 const {player,requests,states}=fixture(t,{fetcher:()=>{throw new DOMException("cancelled","AbortError");}});
 await player.prefetch(next,KALTSIT);
 assert.equal(player.needsReload(staticAudioPath(next.id)),false);
 assert.deepEqual(states,[]);assert.equal(requests.length,1);assert.equal(player.pending.size,0);
});

test("19: a cancelled download's late 404 cannot mark its replacement for reload",async t=>{
 const stale=Promise.withResolvers(),fresh=Promise.withResolvers();
 const queue=[stale,fresh];
 const {player,requests}=fixture(t,{fetcher:()=>queue.shift().promise});
 const download=t.mock.method(player,"download"),url=staticAudioPath(next.id);
 const old=player.play(next,KALTSIT);
 player.stop();await old;
 assert.equal(requests[0].signal.aborted,true);
 const current=player.play(next,KALTSIT);
 stale.resolve(new Response(null,{status:404}));await download.mock.calls[0].result;
 assert.equal(player.needsReload(url),false);assert.equal(player.state,"loading");
 fresh.resolve(ok());await current;
 assert.deepEqual(requests.map(r=>r.cache),["default","default"]);
 assert.equal(player.state,"playing");
});

test("19: entering a line during prefetch shares one request and one object URL",async t=>{
 const pending=Promise.withResolvers();
 const {player,requests,created,audio}=fixture(t,{fetcher:()=>pending.promise});
 const a=player.prefetch(next,KALTSIT),b=player.prefetch(next,KALTSIT);
 const play=player.play(next,KALTSIT);
 assert.equal(requests.length,1);assert.equal(player.loading,true);
 pending.resolve(ok());await Promise.all([a,b,play]);
 assert.deepEqual(created,[audio.src]);assert.equal(audio.plays,1);assert.equal(player.pending.size,0);
});

test("09/19: a shared body failure settles all callers, only explicit playback reports error and retries",async t=>{
 const body=deferBody();
 let broken=true;
 const {player,requests,states,created}=fixture(t,{fetcher:()=>broken?body.response:ok()});
 const prefetch=player.prefetch(next,KALTSIT),play=player.play(next,KALTSIT);
 await body.started;body.reject(Error("interrupted"));await Promise.all([prefetch,play]);
 assert.equal(requests.length,1);assert.equal(created.length,0);assert.equal(player.pending.size,0);
 assert.equal(states.filter(s=>s.state==="error").length,1);assert.equal(player.state,"error");
 broken=false;await player.play(next,KALTSIT);
 assert.equal(requests.length,2);assert.equal(requests[1].cache,"reload");assert.equal(player.state,"playing");
});

test("19: cancelling a play subscriber leaves a later prefetch alive; returning joins it",async t=>{
 const pending=Promise.withResolvers();
 const {player,requests,audio}=fixture(t,{fetcher:()=>pending.promise});
 const old=player.play(next,KALTSIT),prefetch=player.prefetch(next,KALTSIT);
 player.stop();await old;
 assert.equal(requests[0].signal.aborted,false);assert.equal(player.loading,false);
 const current=player.play(next,KALTSIT);
 pending.resolve(ok());await Promise.all([prefetch,current]);
 assert.equal(requests.length,1);assert.equal(audio.plays,1);assert.equal(player.state,"playing");
});

test("19: last subscriber aborts the request, a stale response cannot remove or fill the replacement",async t=>{
 const stale=Promise.withResolvers(),fresh=Promise.withResolvers();
 const queue=[stale,fresh];
 const {player,requests,created}=fixture(t,{fetcher:()=>queue.shift().promise});
 const download=t.mock.method(player,"download");
 const a=new AbortController(),b=new AbortController();
 const old=[a,b].map(c=>assert.rejects(player.load(next,KALTSIT,c.signal),{name:"AbortError"}));
 a.abort();assert.equal(requests[0].signal.aborted,false);
 b.abort();assert.equal(requests[0].signal.aborted,true);await Promise.all(old);
 const current=player.play(next,KALTSIT);
 stale.resolve(ok());await download.mock.calls[0].result;
 assert.equal(created.length,0);assert.equal(player.cache.size,0);
 const other=player.prefetch(next,KALTSIT);
 assert.equal(requests.length,2);
 fresh.resolve(ok());await Promise.all([current,other]);
 assert.equal(created.length,1);assert.equal(player.state,"playing");
});

test("disposing while a shared response body is pending prevents late URL allocation and playback",async t=>{
 const body=deferBody();
 const {player,requests,created,audio}=fixture(t,{fetcher:()=>body.response});
 const download=t.mock.method(player,"download");
 const prefetch=player.prefetch(next,KALTSIT),play=player.play(next,KALTSIT);
 await body.started;player.dispose();await Promise.all([prefetch,play]);
 assert.equal(requests[0].signal.aborted,true);
 body.resolve(new Blob(["late"]));await download.mock.calls[0].result;
 assert.equal(created.length,0);assert.equal(player.pending.size,0);assert.equal(player.cache.size,0);
 assert.equal(player.state,"idle");assert.equal(audio.plays,0);
});

test("bounded cache keeps a paused source live during concurrent prefetch and evicts it after stop",async t=>{
 const {player,audio,revoked}=fixture(t);
 await player.play(first,KALTSIT);player.pause();
 const active=audio.src,line=i=>({id:"obt/main/level_main_17-13_beg:"+i});
 await Promise.all(Array.from({length:30},(_,i)=>player.prefetch(line(i),KALTSIT)));
 assert.equal(player.cache.size,24);assert.equal(revoked.length,7);assert.ok(!revoked.includes(active));
 await player.resume();assert.equal(audio.src,active);assert.equal(player.state,"playing");
 player.stop();await player.prefetch(line(30),KALTSIT);
 assert.ok(revoked.includes(active));assert.equal(player.cache.size,24);
});

test("pause and resume during debounce preserve the latest selection and its single download",async t=>{
 const {player,requests,audio}=fixture(t,{debounceMs:10});
 const skipped=player.play(first,KALTSIT),latest=player.play(next,KALTSIT);
 player.pause();assert.equal(player.loading,true);assert.equal(player.state,"paused");
 await player.resume();
 assert.equal(player.state,"loading");assert.equal(requests.length,0);
 await Promise.all([skipped,latest]);
 assert.deepEqual(requests.map(r=>r.url),[staticAudioPath(next.id)]);
 assert.equal(audio.plays,1);assert.equal(player.state,"playing");
});

test("a late play promise cannot undo pause or overwrite a newer resume on the same media",async t=>{
 const {player,audio,states,requests}=fixture(t);
 const initial=deferPlay(audio);
 const play=player.play(first,KALTSIT);
 await initial.started;player.pause();
 initial.resolve();await play;
 assert.equal(player.state,"paused");assert.equal(player.current,audio);assert.equal(player.loading,false);
 const resume=deferPlay(audio);
 const old=player.resume();await resume.started;player.pause();
 audio.play=async()=>{audio.plays++;};
 await Promise.all([player.resume(),player.resume()]);
 resume.reject(new DOMException("stale","NotSupportedError"));await old;
 assert.equal(player.state,"playing");assert.equal(audio.plays,1);assert.equal(requests.length,1);
 assert.equal(states.filter(s=>s.state==="playing").length,1);
 assert.equal(player.cache.size,1);
});

test("late resume completion and old media events cannot advance or report playing for a new line",async t=>{
 const pending=Promise.withResolvers();
 const {player,audio,states}=fixture(t,{fetcher:url=>url===staticAudioPath(next.id)?pending.promise:ok()});
 let ended=0;
 await player.play(first,KALTSIT,{onEnd:()=>ended++});
 const end=audio.onended,fail=audio.onerror;
 player.pause();
 const resume=deferPlay(audio),old=player.resume();
 await resume.started;
 const current=player.play(next,KALTSIT);
 const count=states.length;
 resume.resolve();await old;end();fail();
 assert.equal(ended,0);assert.equal(states.length,count);assert.equal(player.state,"loading");
 assert.equal(player.current,null);assert.equal(player.cache.size,1);
 pending.resolve(ok());await current;
 assert.equal(player.state,"playing");assert.equal(audio.src,player.cache.get(staticAudioPath(next.id)));
});

test("media error followed by a rejected play promise reports once and cannot poison an immediate retry",async t=>{
 const {player,audio,requests,states}=fixture(t);
 const play=audio.play,old=deferPlay(audio);
 const failed=player.play(first,KALTSIT);
 await old.started;audio.onerror();
 audio.play=play;await player.play(first,KALTSIT);
 old.reject(new DOMException("decode failed","NotSupportedError"));await failed;
 assert.equal(player.state,"playing");assert.equal(player.cache.size,1);assert.equal(requests.length,2);
 assert.equal(states.filter(s=>s.state==="error").length,1);
});

test("dynamic synthesis keeps its POST payload and sequence, cancels an unshared skip and ignores late success",async t=>{
 const late=Promise.withResolvers();
 const voice={id:"v",version:"123"},line={text:"new",speaker:"story"};
 const {player,requests,created,audio}=fixture(t,{
  Player:DialogueAudio,fetcher:(_,options)=>JSON.parse(options.body).text==="old"?late.promise:ok()
 });
 const download=t.mock.method(player,"download");
 const old=player.play({text:"old"},voice);
 await player.play(line,voice);
 assert.equal(requests[0].signal.aborted,true);
 assert.equal(requests[1].url,"/api/voice/speech");assert.equal(requests[1].method,"POST");
 assert.equal(requests[1].headers["Content-Type"],"application/json");
 const before=JSON.parse(requests[0].body),after=JSON.parse(requests[1].body);
 assert.ok(before.streamId);assert.ok(before.sequence<after.sequence);
 assert.deepEqual(after,{...line,voiceId:voice.id,version:voice.version,streamId:before.streamId,sequence:player.generation});
 late.resolve(ok());await Promise.all([old,download.mock.calls[0].result]);
 assert.deepEqual(created,[audio.src]);assert.equal(player.cache.size,1);assert.equal(audio.plays,1);
 await player.play({...line,id:"new id"},voice);
 assert.equal(requests.length,2);
});
