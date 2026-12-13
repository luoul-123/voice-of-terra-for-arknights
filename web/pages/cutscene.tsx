import {useEffect,useRef,useState} from "react";
import {ChevronRight,RefreshCw} from "lucide-react";

export default function Cutscene({src,onContinue,paused}:{src?:string|null;onContinue:()=>void;paused:boolean}){
 const video=useRef<HTMLVideoElement>(null);
 const [failed,setFailed]=useState(false);

 useEffect(()=>{
  if(paused)video.current?.pause();
 },[paused]);

 return <section className="cutscene" aria-label="剧情过场">
  <div className="cutscene-screen">
   {src&&!failed
    ? <video ref={video} src={src} aria-label="剧情过场视频" controls playsInline autoPlay={!paused}
       preload="metadata" onEnded={onContinue} onError={()=>setFailed(true)}/>
    : <div className="cutscene-error" role="status">
       <span>这段过场视频暂时无法播放</span>
       {src&&<button onClick={()=>setFailed(false)}><RefreshCw size={16}/>重新加载</button>}
      </div>}
  </div>
  <button className="cutscene-skip" onClick={onContinue}>{src&&!failed?"跳过过场":"继续剧情"}<ChevronRight size={16}/></button>
 </section>;
}
