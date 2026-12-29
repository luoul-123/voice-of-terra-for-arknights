"use client";
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {BookOpen,Settings2,Volume2,VolumeX,Play,Pause,History,ChevronRight,X,Maximize,Minimize,Headphones,Check,RefreshCw,LoaderCircle,SkipBack,SkipForward,Triangle,Save,PictureInPicture2,ArrowLeftRight,Images} from "lucide-react";
import StoryArchive from "./story-archive";
import StoryMusic from "./story-music";
import Cutscene from "./cutscene";
import DesktopPet from "./desktop-pet";
import VisitCounter from "./visit-counter";
import {StaticDialogueAudio,KALTSIT,staticAudioPath,isVoicedChapter} from "./audio";
import {CATALOG,loadStory} from "./story-api";
import {automaticChoice,routeToStep,readerTranscript} from "./reader-path.mjs";
import {createReaderGestures,protectControlGaps} from "./reader-gestures";
import {createProgressDrag} from "./reader-progress";
import {ReaderCountdown} from "./reader-countdown";
import {readReaderSaves,entryAfterSave,saveSlot,renameSlot,deleteSlot,saveProgress,type ReaderRequest,type ReaderSaves,type ReaderSlot,type ReaderSnapshot} from "./reader-saves.mjs";
import {nextIndex,nextChapter,resolveScene,MEDIA_ROOT,resumeIndex,choiceForStep,isEmptyLine,isMultilineStep} from "../lib/story.mjs";
import {portraitFrame} from "../lib/portrait.mjs";
type Scene={background:string|null;cg:string|null;actors:{key:string;url:string|null}[];focus:number};
type Step={id:string;type:string;text?:string;speaker?:string;video?:string|null;route:string[]|null;choices?:{label:string;value:string}[];scene:Scene};
type Chapter={id:string;title:string;code:string;tag:string};
type Group=(typeof CATALOG)[number];
type ReaderSettings={typing:boolean;volume:number;musicVolume:number;mode:"dialogue"|"scroll"};
function readSettings():ReaderSettings{
 const defaults:ReaderSettings={typing:true,volume:.85,musicVolume:.35,mode:"dialogue"};
 try{
  const saved=JSON.parse(localStorage.getItem("zhousheng-settings")||"null");
  if(!saved)return defaults;
  const level=(n:number,fallback:number)=>Number.isFinite(n)?Math.max(0,Math.min(1,n)):fallback;
  return {typing:saved.typing!==false,mode:saved.mode==="scroll"?"scroll":"dialogue",
   volume:level(saved.volume,defaults.volume),musicVolume:level(saved.musicVolume,defaults.musicVolume)};
 }catch{return defaults;}
}
type ListenMode="off"|"playing"|"paused";
type DocumentPictureInPictureApi={requestWindow:(options:{width:number;height:number;preferInitialWindowPlacement?:boolean;disallowReturnToOpener?:boolean})=>Promise<Window>};
const FIRST:Chapter={id:"activities/act55side/level_act55side_st01",title:"复生的奇迹",code:"TL-ST-1",tag:"幕间"};
import {shardScene,shardImage} from "./shard-resources.mjs";
const BG=MEDIA_ROOT+"backgrounds/bg_cher_1.png";

function ChapterDial({chapter,title}:{chapter:Chapter;title:string}){
 return <div className="chapter-dial" aria-hidden="true">
  <svg viewBox="0 0 320 320" fill="none" stroke="currentColor">
   <circle cx="160" cy="160" r="144" opacity=".28"/>
   <circle cx="160" cy="160" r="136" pathLength="180" strokeDasharray=".2 .8" strokeWidth="5" opacity=".56"/>
   <circle className="dial-sweep" cx="160" cy="160" r="144" pathLength="100" strokeDasharray="13 3 1 30 2 51" strokeWidth="2"/>
   <path d="M160 6v26m0 256v26M6 160h26m256 0h26M46 51h10m-5-5v10m213 213h10m-5-5v10"/>
   <path className="dial-wave" d="M56 160h42l4-6 4 14 5-21 4 19 5-12 6 6h9l4-9 4 17 5-32 5 44 6-52 5 62 5-46 5 24 4-12 4 4h12l5-7 5 15 5-23 6 19 5-4h44"/>
  </svg>
  <strong>{chapter.code}</strong><span>{title}</span>
 </div>;
}
function IconButton({label,onClick,active=false,children}:{label:string;onClick:()=>void;active?:boolean;children:React.ReactNode}){return <button className={"icon-button "+(active?"active":"")} title={label} aria-label={label} onClick={onClick}>{children}</button>;}
// Some expression PNGs contain only the face. Compare with the canvas for
// the same pose before choosing an image to place on the stage.
const portraitDimensions = new Map<string, Promise<number[]>>();
function dimensions(url: string) {
 let size = portraitDimensions.get(url);
 if (!size) {
  size = new Promise<number[]>(resolve => {
   const image = new Image();
   image.onload = () => resolve([image.naturalWidth, image.naturalHeight]);
   image.onerror = () => { portraitDimensions.delete(url); resolve([0, 0]); };
   image.src = url;
  });
  portraitDimensions.set(url, size);
 }
 return size;
}
type ActorState=ReturnType<typeof resolveScene>["actors"][number];
function Actor({actor,focus,total}:{actor:ActorState;focus:boolean;total:number}){
 const [source,setSource]=useState<string|null>(null);
 useEffect(()=>{
  let active=true;
  const url=actor.url;
  if(!url)return;
  const pose=url.replace(/%23[a-z0-9_]+(?=%24|\.png$)/i,"");
  const choose=async()=>{
   const [[width,height],[poseWidth,poseHeight]]=await Promise.all([dimensions(url),dimensions(pose)]);
   const partial=poseHeight>0 && width<=poseWidth*.65 && height<=poseHeight*.65;
   if(active)setSource((partial || !width) && poseWidth ? pose : width ? url : null);
  };
  void choose();
  return ()=>{active=false;};
 },[actor.url]);
 if(!actor.url||!source)return null;
 const slot=total===1?"m":actor.slot||"m";
 const [x,y]=actor.offset||[0,0];
 const frame=portraitFrame(actor.key,slot,[x,y]);
 const [pivotX,pivotY]=actor.zoomPivot||[.5,.5];
 const scale=actor.scale!==undefined&&Number.isFinite(actor.scale) && actor.scale>0 ? actor.scale : 1;
 if(frame){
  const unit=(value:number)=>`calc(var(--portrait-unit) * ${value})`;
  return <img alt="" className={`actor ${focus?"focused":"dimmed"}`}
   style={{width:unit(frame.width),height:unit(frame.height),bottom:"auto",objectFit:"fill",
    left:`calc(50% + ${unit(frame.x)})`,top:`calc(50% + ${unit(frame.y)})`,opacity:actor.opacity,
    transformOrigin:"top left",transform:`scale(${scale}) translate(${-100*pivotX}%, ${-100*(1-pivotY)}%)`}} src={source}/>;
 }
 return <img alt="" className={`actor ${focus?"focused":"dimmed"} actor-slot-${slot}`}
  style={{opacity:actor.opacity,transform:`translate(calc(-50% + ${x/19.2}cqw), ${-y/10.8}cqh) scale(${scale})`,
   transformOrigin:`${pivotX*100}% ${(1-pivotY)*100}%`}} src={source}/>;
}
type ChapterRequest=ReaderRequest<Step>;
function initialRequest():ChapterRequest{
 try{
  // Render only reads the snapshot. Slot migration runs when loading finishes.
  const resume=readReaderSaves(localStorage,{migrate:false}).resume;
  if(resume)return {chapter:resume.chapter,resume,start:false};
 }catch{ /* Storage may be disabled. The reader can still open. */ }
 return {chapter:FIRST,start:false};
}
export default function Theater({mobile=false}:{mobile?:boolean}={}){
 const [request,setRequest]=useState<ChapterRequest>(initialRequest);
 const {chapter}=request;
 const [steps,setSteps]=useState<Step[]>([]),[index,setIndex]=useState(0),[choice,setChoice]=useState<string|null>(null),[decisions,setDecisions]=useState<Record<string,string>>({});
 const [focusGroupId,setFocusGroupId]=useState(()=>{
  const group=new URLSearchParams(window.location.search).get("group");
  return CATALOG.some(item=>item.id===group)?group:null;
 });
 const [catalog,setCatalog]=useState<Group[]>(CATALOG),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [drawer,setDrawer]=useState<string|null>(focusGroupId?"chapters":null);
 const [preferences,setPreferences]=useState(readSettings);
 const {typing,mode,volume,musicVolume}=preferences;
 const [shown,setShown]=useState(0);
 const [gestures]=useState(createReaderGestures);
 const [progressDrag]=useState(createProgressDrag);
 const [listenMode,setListenMode]=useState<ListenMode>("off");
 const listening=listenMode!=="off",paused=listenMode==="paused";
 const listeningRef=useRef<ListenMode>("off");
 const [petWindow,setPetWindow]=useState<Window|null>(null),petWindowRef=useRef<Window|null>(null);
 const changeListening=useCallback((value:ListenMode)=>{
  listeningRef.current=value;
  setListenMode(value);
  if(value==="off"&&petWindowRef.current){
   petWindowRef.current.close();petWindowRef.current=null;setPetWindow(null);
  }
 },[]);
 const [auto,setAuto]=useState(false),[muted,setMuted]=useState(false),[rate,setRate]=useState(1);
 const [voiceStatus,setVoiceStatus]=useState("idle"),[voiceError,setVoiceError]=useState("");
 const [started,setStarted]=useState(false),[ended,setEnded]=useState(false),[full,setFull]=useState(false),[hasSaved,setHasSaved]=useState(false),[saves,setSaves]=useState<ReaderSlot[]>([]),[saveName,setSaveName]=useState(""),[toast,setToast]=useState("");
 const player=useRef<StaticDialogueAudio|null>(null),scrollReader=useRef<HTMLElement>(null);
 const bindScrollReader=useCallback((node:HTMLElement|null)=>{
  scrollReader.current=node;
  if(!node)gestures.cancelSwipe();
 },[gestures]);
 const backlogRef=useRef<HTMLDivElement>(null),wheelTime=useRef(0);
 const transcript=useMemo(()=>readerTranscript(steps,index,decisions),[steps,index,decisions]);
 useEffect(()=>{if(drawer==="history"&&backlogRef.current)backlogRef.current.scrollTop=backlogRef.current.scrollHeight;},[drawer,index]);
 const step=steps[index],text=step?.text||"",characters=Array.from(text),complete=mode==="scroll"||!typing||shown>=characters.length;
 const cutscene=started&&!ended&&step?.type==="video";
 useEffect(()=>{
  const audio=new StaticDialogueAudio({onState:(state:string,msg?:string)=>{
   if(player.current!==audio)return;
   setVoiceStatus(state);setVoiceError(msg||"");
   if(state==="error"&&listeningRef.current==="off")setAuto(false);
  }});
  player.current=audio;
  return ()=>{audio.dispose();player.current=null;window.speechSynthesis?.cancel();};
 },[]);
 useEffect(()=>{
  if("mediaSession" in navigator)navigator.mediaSession.playbackState=paused||voiceStatus==="paused"?"paused":voiceStatus==="playing"?"playing":"none";
 },[paused,voiceStatus]);
 const updateSettings=(patch:Partial<ReaderSettings>)=>{
  const next={...preferences,...patch};
  setPreferences(next);
  try{localStorage.setItem("zhousheng-settings",JSON.stringify(next));}
  catch{setToast("阅读设置未能保存");}
 };
 const applySaves=useCallback(({slots,resume}:ReaderSaves)=>{
  setSaves(slots);setHasSaved(Boolean(resume));
 },[]);
 const refreshSaves=useCallback(()=>{
  try{
   const state=readReaderSaves(localStorage);
   applySaves(state);
   return state.resume;
  }catch{setToast("无法读取浏览器存档");return null;}
 },[applySaves]);
 const loadChapter=useCallback((chapter:Chapter,resume?:ReaderSnapshot,start=false)=>{
  player.current?.stop();window.speechSynthesis?.cancel();progressDrag.clear();
  setStarted(false);setLoading(true);setError("");setEnded(false);setSteps([]);
  setRequest({chapter,resume,start});
 },[progressDrag]);
 // A request owns both the chapter data and its start intent. Cleanup runs
 // on replacement, even when two consecutive requests name the same chapter.
 useLayoutEffect(()=>{
  let active=true;
  const {chapter,resume,start}=request;
  const open=async()=>{
   try{
    const loaded=request.preloaded??(await loadStory(chapter.id)).steps;
    if(!active)return;
    if(!loaded.length)throw Error("本章暂时没有可播放的剧情");
    const target=resumeIndex(loaded,resume);
    const path=routeToStep(loaded,target,resume?.decisions??{},resume?.choice??null);
    setSteps(loaded);setIndex(target);setChoice(path.choice);setDecisions(path.decisions);
    const keepListening=isVoicedChapter(chapter.id)||loaded.every((item:Step)=>item.type==="video");
    if(!keepListening)changeListening("off");
    const enter=start||(listeningRef.current!=="off"&&keepListening);
    if(!enter)refreshSaves();
    setStarted(enter);
   }catch(e){
    if(active)setError((e as Error).message||"章节加载失败");
   }finally{
    if(active)setLoading(false);
   }
  };
  void open();
  return ()=>{active=false;};
 },[request,changeListening,refreshSaves]);
 const typingId=typing&&step?.type==="line"?step.id:null;
 const [shownFor,setShownFor]=useState(typingId);
 if(shownFor!==typingId){setShownFor(typingId);setShown(0);}
 useEffect(()=>{
  if(!typingId||shown>=characters.length)return;
  const timer=window.setTimeout(()=>setShown(n=>Math.min(n+1,characters.length)),30);
  return ()=>clearTimeout(timer);
 },[typingId,shown,characters.length]);
 useEffect(()=>{
  if(!step||loading||!started)return;
  try{
   saveProgress(localStorage,{chapter,index,stepId:step.id,choice,decisions,time:Date.now()});
  }catch{
   const nextFrame=requestAnimationFrame(()=>setToast("自动进度未能保存，请检查浏览器存储空间"));
   return ()=>cancelAnimationFrame(nextFrame);
  }
 },[chapter,index,choice,decisions,step,loading,started]);
 useEffect(()=>{player.current?.setOptions({volume,rate});},[volume,rate]);
 const voiceFor=useCallback((line:Step)=>staticAudioPath(line.id)?KALTSIT:null,[]);
 const nextStepIndex=useCallback((route:string|null)=>
  nextIndex(steps,index,route,{skipEmptyLines:listeningRef.current==="playing"}),[steps,index]);
 const move=useCallback((selected?:string)=>{
  if(!step)return;if(step.type==="choice"&&!selected)return;
  player.current?.stop();window.speechSynthesis?.cancel();
  if(selected)setDecisions(d=>({...d,[step.id]:selected}));
  const route=selected??choiceForStep(step,choice);const next=nextStepIndex(route);
  if(next<0){setEnded(true);setVoiceStatus("ended");return;}
  setChoice(route);setIndex(next);
 },[step,choice,nextStepIndex]);
 const playCurrent=useCallback(()=>{
  if(!step||step.type!=="line"||ended||listeningRef.current==="paused")return;
  player.current?.stop();window.speechSynthesis?.cancel();
  if(!started||muted)return;
  // Seeking, restoring a save or enabling listening can land directly on a blank line.
  // It has no audio to fire onEnd, so advance through the usual branch-aware path.
  if(listeningRef.current==="playing"&&isEmptyLine(step)){move();return;}
  const voice=voiceFor(step);
  const active=player.current;
  if(voice&&active){
   const playback=active.play(step,voice,{onEnd:()=>{if(listeningRef.current==="playing")move();}});
   const next=steps[nextStepIndex(choice)];
   const nextVoice=next?.type==="line"?voiceFor(next):null;
   if(nextVoice){
    const generation=active.generation;
    playback.then(()=>setTimeout(()=>{
     if(active===player.current&&active.generation===generation&&active.current&&!active.paused)active.prefetch(next,nextVoice);
    },800));
   }
  }
 },[step,started,muted,voiceFor,steps,nextStepIndex,choice,ended,move]);
 useEffect(()=>{
  playCurrent();
  return ()=>{player.current?.stop();window.speechSynthesis?.cancel();};
 },[playCurrent]);
 const currentGroup=catalog.find(g=>g.chapters.some(c=>c.id===chapter.id));
 const chapterIndex=currentGroup?.chapters.findIndex(c=>c.id===chapter.id)??-1;
 const previousChapter=currentGroup?.chapters[chapterIndex-1];
 const nextInStory=currentGroup?.chapters[chapterIndex+1];
 const nextSection=nextChapter(catalog,chapter.id);
 const countdown=<ReaderCountdown key={ended?"end":step?.id} paused={paused||Boolean(drawer)} resetOnInput={ended}
  finish={()=>{
   if(listeningRef.current==="paused")return;
   if(ended&&nextInStory)void loadChapter(nextInStory,undefined,true);
   else if(step?.type==="choice")move(automaticChoice(step,decisions));
  }}/>;
 const advance=useCallback(()=>{if(drawer||loading||ended)return;if(!started){setStarted(true);return;}if(step?.type==="choice"||step?.type==="video")return;if(!complete){setShown(characters.length);return;}move();},[drawer,loading,ended,started,step,complete,characters.length,move]);
 // In listening mode the drawer leaves dialogue playback running, including
 // the reading delay for lines without audio. Choices and outros still wait.
 const blockDialogue=Boolean(drawer)&&!listening;
 useEffect(()=>{
  if(!started||!complete||blockDialogue||ended||paused||step?.type!=="line")return;
  // Reader-only lines have no published MP3 and cannot fire an audio end event.
  if(listening?(!muted&&!isMultilineStep(step)):!auto)return;
  if(["loading","playing","paused","error"].includes(voiceStatus))return;
  const timer=setTimeout(()=>move(),voiceStatus==="ended"?700:Math.max(1600,text.length*110));
  return()=>clearTimeout(timer);
 },[listening,auto,started,complete,blockDialogue,ended,paused,muted,step,voiceStatus,text,move]);
 const pausePlayback=useCallback(()=>{
  if(listeningRef.current!=="off")changeListening("paused");
  player.current?.pause();
 },[changeListening]);
 const resumePlayback=useCallback(()=>{
  if(listeningRef.current==="paused")changeListening("playing");
  if(loading||error)return;
  if(!started){setStarted(true);return;}
  if(ended||step?.type!=="line")return;
  const audio=player.current;
  if(audio?.paused)void audio.resume();
  else if(!audio?.loading&&!audio?.current)playCurrent();
 },[changeListening,loading,error,started,ended,step,playCurrent]);
 const retry=listening&&voiceStatus==="error"&&!paused;
 const canPlay=paused||retry;
 const playbackDisabled=Boolean(error)||(!listening&&(cutscene||loading));
 const togglePlayback=useCallback(()=>{
  if(playbackDisabled)return;
  if(listening){
   if(canPlay)resumePlayback();else pausePlayback();
   return;
  }
  setAuto(!auto);
  if(!auto){
   if(!started)setStarted(true);
   else if(voiceStatus==="paused"||voiceStatus==="error"||voiceStatus==="idle")resumePlayback();
  }
 },[playbackDisabled,listening,canPlay,pausePlayback,resumePlayback,auto,started,voiceStatus]);
 const openDrawer=useCallback((name:string)=>{
  if(name==="chapters")setFocusGroupId(null);
  setDrawer(name);
  if(!listening){setAuto(false);player.current?.pause();}
  if(name==="saves")refreshSaves();
 },[listening,refreshSaves]);
 useEffect(()=>{
  const listener=(e:KeyboardEvent)=>{
   if(e.key==="Escape"){setDrawer(null);return;}
   const target=e.target as HTMLElement;
   if(drawer||target.closest("input,textarea,select,video,.cutscene button,[contenteditable=true]"))return;
   if((e.key==="Enter"||e.key===" ")&&target.closest("button,a"))return;
   if(e.key===" "||e.key==="Enter"||e.key==="ArrowRight"){
    e.preventDefault();
    if(e.key===" "&&e.repeat)return;
    advance();
   }
   if(e.key.toLowerCase()==="a"&&!e.repeat)togglePlayback();
   if(e.key.toLowerCase()==="h")openDrawer("history");
  };
  window.addEventListener("keydown",listener);return()=>window.removeEventListener("keydown",listener);
 },[drawer,togglePlayback,openDrawer,advance]);
 useEffect(()=>{if(mode==="scroll"&&scrollReader.current)scrollReader.current.scrollTop=scrollReader.current.scrollHeight;},[index,mode,started,loading]);
 useEffect(()=>{if(!toast)return;const t=setTimeout(()=>setToast(""),2500);return()=>clearTimeout(t);},[toast]);
 const goBack=useCallback(()=>{
  if(previousChapter)void loadChapter(previousChapter,undefined,true);
 },[previousChapter,loadChapter]);
 const scene=useMemo(()=>step?shardScene(resolveScene(steps,index,decisions),chapter.id):null,[step,steps,index,decisions,chapter.id]);
 const [music,setMusic]=useState<ReturnType<typeof resolveScene>["music"]>(null);
 if(scene?.music&&scene.music.event!==music?.event)setMusic(scene.music);
 else if(scene?.musicStopped&&music)setMusic(null);
 useEffect(()=>{
  if(!("mediaSession" in navigator))return;
  navigator.mediaSession.metadata=new MediaMetadata({title:step?.type==="choice"?"请选择剧情分支":chapter.code+" · "+chapter.title,artist:step?.speaker||"旁白",album:"泰拉之声 · 随身听"});
  const handlers:Record<string,()=>void>={
   play:resumePlayback,pause:pausePlayback,nexttrack:()=>move(),previoustrack:goBack,
   stop:()=>{player.current?.stop();changeListening("off");setAuto(false);}
  };
  for(const [action,handler] of Object.entries(handlers)){try{navigator.mediaSession.setActionHandler(action as MediaSessionAction,handler);}catch{}}
  return()=>{for(const action of Object.keys(handlers)){try{navigator.mediaSession.setActionHandler(action as MediaSessionAction,null);}catch{}}};
 },[step,chapter,resumePlayback,pausePlayback,changeListening,move,goBack]);
 useEffect(()=>()=>{petWindowRef.current?.close();},[]);
 const openPet=()=>{
  const api=(window as Window & {documentPictureInPicture?:DocumentPictureInPictureApi}).documentPictureInPicture;
  if(!api){setToast("当前浏览器不支持悬浮桌宠，随身听仍可使用");return;}
  if(petWindowRef.current&&!petWindowRef.current.closed){petWindowRef.current.close();petWindowRef.current=null;setPetWindow(null);return;}
  void api.requestWindow({width:180,height:220,preferInitialWindowPlacement:true,disallowReturnToOpener:true}).then(pip=>{
   if(listeningRef.current==="off"){pip.close();return;}
   pip.document.title="凯尔希 · 泰拉之声";
   petWindowRef.current=pip;
   pip.addEventListener("pagehide",()=>{if(petWindowRef.current===pip){petWindowRef.current=null;setPetWindow(null);}},{once:true});
   setPetWindow(pip);
  }).catch(()=>setToast("悬浮桌宠未能打开，随身听仍可使用"));
 };
 const toggleListening=()=>{
  if(!listening&&(!isVoicedChapter(chapter.id)||loading||error))return;
  changeListening(listening?"off":"playing");setAuto(false);
  if(!listening){
   setStarted(true);setMuted(false);
   if(started&&!muted)playCurrent();
   setToast("随身听已开启");
  }
 };
 const continueSection=()=>{
  if(!nextSection)return;
  setDrawer(null);
  void loadChapter(nextSection,undefined,true);
 };
 useEffect(()=>{
  const sync=()=>setFull(Boolean(document.fullscreenElement));
  document.addEventListener("fullscreenchange",sync);
  return ()=>document.removeEventListener("fullscreenchange",sync);
 },[]);
 const fullScreen=async()=>{
  (document.activeElement as HTMLElement)?.blur?.();
  try{
   if(document.fullscreenElement){await document.exitFullscreen();return;}
   const target=mobile?document.documentElement:document.querySelector<HTMLElement>("main.theater");
   await target?.requestFullscreen();
  }catch{setToast("当前浏览器无法进入全屏");return;}
  if(mobile){
   const orientation=screen.orientation as (ScreenOrientation & {lock?:(mode:"landscape")=>Promise<void>})|undefined;
   await orientation?.lock?.("landscape").catch(()=>{ /* The landscape layout also works without a system lock. */ });
  }
 };
 const resumeReading=()=>{
  const resume=refreshSaves();
  if(resume)void loadChapter(resume.chapter,resume,true);
 };
 const updateSaves=(operation:()=>ReaderSaves)=>{
  let state:ReaderSaves;
  try{state=operation();}
  catch{setToast("存档未能写入，请检查浏览器存储空间后重试");return false;}
  applySaves(state);
  const next=entryAfterSave(request,started,state,steps);
  if(next?.preloaded)setRequest(next);
  else if(next)loadChapter(next.chapter,next.resume);
  return true;
 };
 const storeCurrent=(slot?:ReaderSlot)=>{
  if(loading||!step)return;
  const snapshot={chapter,index,stepId:step.id,choice,decisions,time:Date.now(),
   id:slot?.id,name:slot?.name||saveName.trim()||`${chapter.code} · ${chapter.title}`};
  if(!updateSaves(()=>saveSlot(localStorage,snapshot)))return;
  if(!slot)setSaveName("");
  setToast(slot?"已覆盖存档："+slot.name:"已保存新存档");
 };
 const seek=(target:number)=>{
  // Intermediate positions while dragging must not overwrite existing answers.
  const path=routeToStep(steps,target,progressDrag.origin()??decisions);
  setChoice(path.choice);setDecisions(path.decisions);
  setIndex(target);setEnded(false);setStarted(true);
 };
 const {onTouchEnd,...scrollTouch}=gestures.scrollTouch(step?.id);
 return <main className="theater" data-theme="dark">
  <StoryMusic music={music} volume={musicVolume*(scene?.musicVolume??1)} active={(started||loading)&&!cutscene&&!paused}/>
  <div className="scene" onClick={advance} aria-hidden="true">
   <img key={scene?.background||"blank"} className="background" style={{opacity:started&&!scene?.background?0:undefined}} src={scene?.background||shardImage(BG,chapter.id)||undefined} alt="" onError={e=>{e.currentTarget.style.opacity="0";}}/>
   <div className="scene-shade"/>
   {!scene?.cg&&<div className="actors">{scene?.actors?.map((actor,i)=><Actor key={actor.key+i} actor={actor} focus={scene.focus<0||scene.focus===i} total={scene.actors.length}/>)}</div>}
   {scene?.cg&&<img key={scene.cg} className="cg" src={scene.cg} alt="剧情 CG" onError={e=>{e.currentTarget.style.opacity="0";}}/>}
   <div className="scene-grain"/><div className="vignette"/>
  </div>
  <header className="topbar">
   <div className="brand-group"><a className="brand-github" title="GitHub 项目" aria-label="GitHub 项目" href="https://github.com/luoul-123/voice-of-terra-for-arknights" target="_blank" rel="noreferrer"><svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.1c-3.3.7-4-1.4-4-1.4-.5-1.4-1.3-1.8-1.3-1.8-1.1-.8.1-.8.1-.8 1.2.1 1.8 1.2 1.8 1.2 1.1 1.9 2.8 1.4 3.5 1.1.1-.8.4-1.4.8-1.7-2.7-.3-5.5-1.4-5.5-6a4.7 4.7 0 0 1 1.2-3.2c-.1-.3-.5-1.6.1-3.3 0 0 1-.3 3.3 1.2a11.4 11.4 0 0 1 6 0c2.3-1.5 3.3-1.2 3.3-1.2.6 1.7.2 3 .1 3.3a4.7 4.7 0 0 1 1.2 3.2c0 4.6-2.8 5.7-5.5 6 .4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .5Z"/></svg></a><button className="brand" onClick={()=>openDrawer("chapters")}><b>泰拉之声</b><span className="brand-en">VOICE OF TERRA</span></button><button className="top-labeled reading-mode-toggle" aria-label={mode==="dialogue"?"阅读模式：点击阅读，切换到滚动阅读":"阅读模式：滚动阅读，切换到点击阅读"} title={mode==="dialogue"?"当前：点击阅读 · 点击切换为滚动阅读":"当前：滚动阅读 · 点击切换为点击阅读"} aria-pressed={mode==="scroll"} onClick={()=>updateSettings({mode:mode==="dialogue"?"scroll":"dialogue"})}><ArrowLeftRight size={19}/><small>阅读模式</small></button></div>
   <div className="chapter-heading"><span>{catalog.find(g=>g.chapters.some(c=>c.id===chapter.id))?.title||"剧情档案"}</span><span className="divider"/><b>{chapter.code} · {chapter.title}</b><span className="tag">{chapter.tag}</span></div>
   <div className="top-actions"><button className={"top-labeled listen-toggle "+(listening?"active":"")} onClick={toggleListening} disabled={!listening&&(loading||Boolean(error)||!isVoicedChapter(chapter.id))} title={listening?"退出随身听":isVoicedChapter(chapter.id)?"收听有声剧情":"本章仅支持阅读"}><Headphones size={19}/><small>{listening?"随身听中":"随身听"}</small></button>{listening&&"documentPictureInPicture" in window&&<button className={"top-labeled "+(petWindow?"active":"")} onClick={openPet} aria-pressed={!!petWindow} aria-label={petWindow?"关闭桌宠":"打开桌宠"}><PictureInPicture2 size={18}/><small>桌宠</small></button>}<button className="top-labeled" onClick={()=>openDrawer("chapters")} aria-label="剧情档案"><BookOpen size={19}/><small>剧情档案</small></button>{!mobile&&<button className="top-labeled" onClick={()=>openDrawer("gallery")} aria-label="CG 图鉴"><Images size={19}/><small>CG 图鉴</small></button>}<button className="top-labeled" onClick={()=>openDrawer("settings")} aria-label="阅读设置"><Settings2 size={19}/><small>阅读设置</small></button></div>
  </header>
  <aside className="scene-meta"><span className="tiny-cross">+</span><span>RHODES ISLAND</span><div/><span>STORY ARCHIVE / {chapter.code}</span></aside>
  {loading&&<div className="center-card loading"><LoaderCircle className="spin" size={27}/><h2>正在打开泰拉的故事</h2><p>加载章节与演出资源</p></div>}
  {error&&<div className="center-card"><h2>这一页暂时没有打开</h2><p>{error}</p><button className="primary" onClick={()=>loadChapter(request.chapter,request.resume,request.start)}><RefreshCw size={16}/>重新加载</button><button onClick={()=>openDrawer("chapters")}>选择其他章节</button></div>}
  {!loading&&!error&&!started&&<div className="entry-overlay" key={chapter.id}>
   <div className="entry-copy">
    <span className="eyebrow">ARKNIGHTS · VOICED STORY THEATER</span>
    <h1>让故事，<br/>有声而至<span>。</span></h1>
    <p>{isVoicedChapter(chapter.id)?"本章节为 AI 合成配音，点击「随身听」即可收听。":"本章节的有声内容仍在持续更新，先来读读这段故事吧。"}</p>
    <div className="entry-actions">
     <button className="primary" onClick={()=>setStarted(true)}><Play size={17} fill="currentColor"/>进入剧情<span>{chapter.code} / {chapter.title}</span></button>
     {hasSaved&&<button className="text-button" onClick={resumeReading}>继续上次阅读 <ChevronRight size={15}/></button>}
    </div>
   </div>
   <ChapterDial chapter={chapter} title={catalog.find(g=>g.chapters.some(c=>c.id===chapter.id))?.title||chapter.title}/>
  </div>}
  {cutscene&&<Cutscene key={step.id} src={step.video} paused={paused||Boolean(drawer)} onContinue={()=>move()}
   onPlay={listening&&!drawer?resumePlayback:undefined} onPause={listening?pausePlayback:undefined}/>}
  {started&&step?.type==="choice"&&!ended&&<div className="choice-panel">{(auto||listening)&&<div className="choice-timer" role="timer"><b>{countdown}s</b>{paused?" · 已暂停":" 后自动跳过"}</div>}{step.choices?.map((c,i)=><button key={c.value+i} onClick={()=>move(c.value)}><span>0{i+1}</span>{c.label}<ChevronRight size={17}/></button>)}</div>}
  {ended&&<div className="center-card chapter-complete"><span className="eyebrow">TO BE CONTINUED</span><h2>本段故事已读完</h2>{nextInStory?<><p><strong className="countdown">{countdown}</strong>{paused?" 秒 · 已暂停 · ":" 秒后继续："}{nextInStory.code} · {nextInStory.title}</p><button className="primary" onClick={continueSection}>立即继续 <ChevronRight size={17}/></button></>:<p>这一系列暂时读完了，去探索其他故事吧。</p>}<button onClick={()=>openDrawer("chapters")}>打开剧情档案</button></div>}
  {started&&!loading&&!error&&mode==="scroll"&&!ended&&!cutscene&&<section className="scroll-reader" aria-label="滚动阅读" key={chapter.id} ref={bindScrollReader} {...scrollTouch} onTouchEnd={e=>{if(onTouchEnd(e))advance();}} onWheel={e=>{const el=e.currentTarget;if(e.deltaY>0&&el.scrollHeight-el.scrollTop-el.clientHeight<8&&Date.now()-wheelTime.current>500){wheelTime.current=Date.now();advance();}}}>{transcript.map(({step:s,index:i})=><div className={"reading-line "+(i===index?"current":"")} key={s.id}><b>{s.speaker||"旁白"}</b><span className="reading-marker" aria-hidden="true">{i===index?"▶":""}</span><p>{s.text}</p></div>)}{step?.type!=="choice"&&<button className="reading-continue" onClick={advance}>{mobile?"上滑或点击继续":"向下滚动或按空格继续"} <ChevronRight size={14}/></button>}</section>}
  {started&&!loading&&!error&&mode==="dialogue"&&step?.type==="line"&&!ended&&<section ref={gestures.dialogueRef(step.id)} className="dialogue-shell" aria-label="剧情对话">
   <div className="dialogue-header"><div className="speaker-rule"/><h2>{step.speaker||"旁白"}</h2></div>
   <button className="dialogue-text" onClick={advance} aria-label={complete?"下一句":"显示完整台词"}><span>{typing?characters.slice(0,shown).join(""):text}</span><span className="advance-glyph">{complete?<Triangle size={11} fill="currentColor"/>:<span className="typing-cursor"/>}</span></button>
   <div className="dialogue-bottom"><span className="line-number">{String(index+1).padStart(3,"0")} <span>/ {String(steps.length).padStart(3,"0")}</span></span>{voiceError&&<span className="click-hint" role="alert">{voiceError}</span>}</div>
  </section>}
  <footer className="controlbar" ref={mobile?protectControlGaps:undefined}>
   <input className="progress-track" type="range" aria-label="剧情进度，拖动跳转" min="0" max={Math.max(0,steps.length-1)}
    value={index} disabled={loading||!steps.length}
    {...progressDrag.handlers(mobile&&!loading&&steps.length>0,decisions)}
    onChange={e=>seek(+e.target.value)}
    style={{backgroundImage:`linear-gradient(90deg,var(--mint) ${steps.length>1?index/(steps.length-1)*100:0}%,var(--line) 0)`}}/>
   <div className="control-left"><button onClick={()=>openDrawer("chapters")}><BookOpen size={16}/>目录</button>{mobile&&<button onClick={()=>openDrawer("gallery")} aria-label="CG 图鉴"><Images size={16}/>CG 图鉴</button>}<span className="control-sep"/><button onClick={()=>openDrawer("history")}><History size={16}/>回顾</button><button disabled={loading||!step} onClick={()=>openDrawer("saves")}><Save size={16}/>存档</button></div>
   <div className="control-center">
    <button className="chapter-nav-button" aria-label="上一章" title="上一章" disabled={loading||!previousChapter} onClick={goBack}><SkipBack size={19}/><small>上一章</small></button>
    <button className={"auto-button "+(auto?"active":"")} disabled={playbackDisabled} onClick={togglePlayback}
     aria-pressed={listening?undefined:auto} title={!listening&&voiceStatus==="error"?"重试配音并开启自动播放":undefined}>
     {retry?<RefreshCw size={14}/>:(listening?!paused:auto)?<Pause size={14}/>:<Play size={14}/>}
     <span className="play-label">{retry?"重试":listening?(paused?"播放":"暂停"):"自动"}</span><span>{listening?"LISTEN":"AUTO"}</span>
    </button>
    <button className="chapter-nav-button" aria-label="下一章" title={nextSection?"下一章："+nextSection.code+" · "+nextSection.title+" · "+nextSection.tag:"没有下一章"} disabled={loading||!nextSection} onClick={continueSection}><small>下一章</small><SkipForward size={17}/></button>
   </div>
   <div className="control-right"><button className="voice-control" aria-label={muted?"打开配音":"关闭配音"} onClick={()=>{if(isVoicedChapter(chapter.id))setMuted(m=>!m);}}>{muted?<VolumeX size={18}/>:<Volume2 size={18}/>}<small>{muted?"打开配音":"关闭配音"}</small></button><span className="control-sep"/><IconButton label="全屏" onClick={fullScreen}>{full?<Minimize size={17}/>:<Maximize size={17}/>}</IconButton></div>
  </footer>
  {listening&&started&&!cutscene&&step?.type!=="choice"&&<div className="listen-badge"><Headphones size={13}/>{paused?"已暂停":ended?"本节播放完毕":retry?"播放遇到问题，请重试":isMultilineStep(step)?"此句暂无配音，稍后继续":voiceStatus==="loading"?"正在准备下一句":"随身听 · 可切换到后台"}</div>}
  {toast&&<div className="toast"><Check size={16}/>{toast}</div>}
  {drawer&&<div className={"drawer-backdrop "+(drawer==="settings"?"settings-backdrop":drawer==="history"?"history-backdrop":"")} onClick={()=>setDrawer(null)}><aside className={"drawer"+((drawer==="chapters"||drawer==="gallery")?" archive-drawer":drawer==="history"?" history-drawer":drawer==="saves"?" saves-drawer":" settings-drawer")} onClick={e=>e.stopPropagation()}>
   <div className="drawer-head"><div><span className="eyebrow">{drawer==="gallery"?"CG GALLERY":drawer==="chapters"?"STORY ARCHIVE":drawer==="history"?"BACKLOG":drawer==="saves"?"SAVE SLOTS":"PREFERENCES"}</span><h2>{{chapters:"剧情档案",gallery:"CG 图鉴",history:"对话回顾",settings:"阅读设置",saves:"存档管理"}[drawer]}</h2></div><IconButton label="关闭面板" onClick={()=>setDrawer(null)}><X size={21}/></IconButton></div>
   {listening&&started&&!cutscene&&<div className="drawer-player">
    <Headphones size={17}/><div><b>{paused?"收听已暂停":retry?"播放遇到问题":ended?"本段播放完毕":step?.type==="choice"?"等待剧情选择":"正在收听"} · {chapter.code}</b><span>{step?.speaker||"旁白"} · {text.slice(0,32)}</span></div>
    <button aria-label={retry?"重试配音":paused?"继续随身听":"暂停随身听"} onClick={togglePlayback}>{retry?<RefreshCw size={16}/>:paused?<Play size={16}/>:<Pause size={16}/>}</button>
    {ended&&nextSection&&<button aria-label="确认进入下一段" onClick={continueSection}><ChevronRight size={17}/></button>}
    <button aria-label="随身听下一句" onClick={()=>move()}><SkipForward size={17}/></button>
   </div>}
   {(drawer==="chapters"||drawer==="gallery")&&<StoryArchive key={drawer} gallery={drawer==="gallery"} mobile={mobile} groups={catalog} currentId={chapter.id} focusGroupId={focusGroupId} onSelect={(c:Chapter)=>{const url=new URL(window.location.href);url.searchParams.delete("group");window.history.replaceState(null,"",url);setFocusGroupId(null);setDrawer(null);loadChapter(c);}} onRetry={()=>setCatalog(CATALOG)}/>}
   {drawer==="history"&&<div className="backlog" ref={backlogRef}>{!transcript.length?<p className="muted">读过的台词会出现在这里。</p>:transcript.map(({index:i,step:s})=><div className={"backlog-entry "+(i===index?"current":"")} key={s.id} aria-current={i===index?"true":undefined}><span>{i===index?"▶":String(i+1).padStart(3,"0")}</span><div><b>{s.speaker||"旁白"}</b><p>{s.text}</p></div></div>)}</div>}
   {drawer==="saves"&&<div className="save-manager"><p>存档保存在当前浏览器中。</p>
    <div className="save-form">
     <input aria-label="存档名称" placeholder="给这个存档命名" value={saveName} maxLength={32} onChange={e=>setSaveName(e.target.value)}/>
     <button className="primary" disabled={loading||!step} onClick={()=>storeCurrent()}>新建存档</button>
    </div>
    {saves.map(s=><div className="save-slot" key={s.id}>
     <div><b>{s.name}</b><small>{s.chapter.code} · {new Date(s.time??0).toLocaleString("zh-CN")}</small></div>
     <button onClick={()=>{setDrawer(null);void loadChapter(s.chapter,s,true);}}>读取</button>
     <button disabled={loading||!step} title="用当前阅读进度覆盖此存档，保留名称" aria-label={"覆盖存档："+s.name} onClick={()=>storeCurrent(s)}>覆盖</button>
     <input aria-label="修改存档名称" defaultValue={s.name} maxLength={32} onBlur={e=>{
      const name=e.target.value.trim();
      if(!name||name===s.name||!updateSaves(()=>renameSlot(localStorage,s.id,name)))e.target.value=s.name;
     }}/>
     <button onClick={()=>updateSaves(()=>deleteSlot(localStorage,s.id))}>删除</button>
    </div>)}
   </div>}
   {drawer==="settings"&&<div className="settings">
    <div className="setting-row"><div><b>逐字显示台词</b><p>点击补全，再点击推进剧情</p></div><button className={"switch "+(typing?"on":"")} aria-label="逐字显示台词" aria-pressed={typing} onClick={()=>updateSettings({typing:!typing})}><span/></button></div>
    <label className="slider-setting"><span>背景音乐音量 <b>{Math.round(musicVolume*100)}%</b></span><input aria-label="背景音乐音量" type="range" min="0" max="1" step=".05" value={musicVolume} style={{"--filled":`${Math.round(musicVolume*100)}%`} as React.CSSProperties} onChange={e=>updateSettings({musicVolume:+e.target.value})}/></label>
    <label className="slider-setting"><span>配音音量 <b>{Math.round(volume*100)}%</b></span><input type="range" min="0" max="1" step=".05" aria-label="配音音量" value={volume} style={{"--filled":`${Math.round(volume*100)}%`} as React.CSSProperties} onChange={e=>updateSettings({volume:+e.target.value})}/></label>
    <label className="slider-setting"><span>播放速度 <b>{rate.toFixed(1)}×</b></span><input type="range" min=".7" max="1.5" step=".1" aria-label="播放速度" value={rate} style={{"--filled":`${Math.round((rate-.7)/.8*100)}%`} as React.CSSProperties} onChange={e=>setRate(+e.target.value)}/></label>
    <VisitCounter/>
    <a className="developer-log-link" href="https://github.com/luoul-123/voice-of-terra-for-arknights/blob/main/web/docs/developer-log.md" target="_blank" rel="noopener noreferrer">开发者日志 <span aria-hidden="true">↗</span></a>
   </div>}
  </aside></div>}
  {petWindow&&createPortal(<DesktopPet chapter={chapter.code} speaker={step?.speaker||"旁白"} dialogue={text} status={paused?"paused":ended?"ended":step?.type==="choice"?"choice":muted?"silent":voiceStatus} disabled={playbackDisabled||(ended&&!nextInStory)} rate={rate} onToggle={togglePlayback} onRateChange={setRate} onReturn={()=>window.focus()}/>,petWindow.document.body)}
 </main>;
}
