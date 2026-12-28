import {useEffect,useRef,useState} from "react";
import {ChevronRight,RefreshCw} from "lucide-react";

type CutsceneProps={
 src?:string|null;
 onContinue:()=>void;
 paused:boolean;
 onPlay?:()=>void;
 onPause?:()=>void;
};

export default function Cutscene({src,onContinue,paused,onPlay,onPause}:CutsceneProps){
 const video=useRef<HTMLVideoElement>(null);
 const [failed,setFailed]=useState(false);

 const resume=useRef(false);
 useEffect(()=>{
  const el=video.current;
  if(!el)return;
  if(paused){
   // A manually paused video stays paused when closing a reader drawer.
   resume.current=Boolean(onPlay)||!el.paused;
   el.pause();
  }else if(resume.current){
   resume.current=false;
   void el.play().catch(()=>{ /* Native controls are still available. */ });
  }
 },[paused,onPlay]);

 return <section className="cutscene" aria-label="剧情过场">
  <div className="cutscene-screen">
   {src&&!failed
    ? <video ref={video} src={src} aria-label="剧情过场视频" controls playsInline autoPlay={!paused}
       onPlay={onPlay} onPause={e=>{if(!paused&&!e.currentTarget.ended&&!e.currentTarget.error)onPause?.();}}
       preload="metadata" onEnded={onContinue} onError={()=>setFailed(true)}/>
    : <div className="cutscene-error" role="status">
       <span>这段过场视频暂时无法播放</span>
       {src&&<button onClick={()=>setFailed(false)}><RefreshCw size={16}/>重新加载</button>}
      </div>}
  </div>
  <button className="cutscene-skip" onClick={onContinue}>{src&&!failed?"跳过过场":"继续剧情"}<ChevronRight size={16}/></button>
 </section>;
}
