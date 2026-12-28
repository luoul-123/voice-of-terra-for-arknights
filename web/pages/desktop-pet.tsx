import {useLayoutEffect,useRef,useState} from "react";
import {Pause,Play,RefreshCw,ExternalLink} from "lucide-react";

type DesktopPetProps={
  chapter:string;
  speaker:string;
  dialogue:string;
  status:string;
  disabled?:boolean;
  rate:number;
  onToggle:()=>void;
  onRateChange:(rate:number)=>void;
  onReturn:()=>void;
};

const styles=`
  :root{color-scheme:dark;font:12px/1.45 "Microsoft YaHei","PingFang SC",sans-serif}
  *{box-sizing:border-box}
  html,body,#pet-root{width:100%;height:100%;margin:0}
  body{overflow:hidden;background:#0c171c;color:#f1f6ee}
  button{font:inherit;cursor:pointer;border:0;color:inherit}
  button:focus-visible{outline:2px solid #e8fa62;outline-offset:1px}
  .pet-shell{position:relative;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto;overflow:hidden;
    background:radial-gradient(ellipse at 50% 31%,#4f7166 0%,#213d3d 35%,transparent 72%),linear-gradient(#14252e,#091418)}
  .pet-stage{position:relative;display:flex;align-items:flex-end;justify-content:center;min-height:0;
    background:radial-gradient(#fff3 .7px,transparent 1px) center/19px 19px;isolation:isolate}
  .pet-stage::before{content:"";position:absolute;bottom:7%;height:74%;aspect-ratio:1;border-radius:50%;
    background:linear-gradient(145deg,#e2f0b35c,#b9f5d203 78%);border:1px solid #d3fcb955;
    outline:1px dashed #d3fcb951;outline-offset:6px;z-index:-1}
  .pet-stage::after{content:"";position:absolute;bottom:-3%;width:54%;height:10%;background:radial-gradient(ellipse,#030d13bf,transparent 70%);z-index:-1}
  .pet-stage picture{display:flex;justify-content:center;width:92%;height:96%;pointer-events:none}
  .pet-figure{width:100%;height:100%;object-fit:contain;object-position:center bottom;filter:drop-shadow(0 4px 4px #0b19197a)}
  .pet-heading{position:absolute;inset:7px 8px auto;display:flex;justify-content:space-between;align-items:center;
    color:#eff9ed;text-shadow:0 1px 3px #071114;font:600 11px Consolas,monospace}
  .pet-wave{height:14px;display:flex;gap:2px;align-items:center}
  .pet-wave i{display:block;width:2px;height:5px;background:#def58c;border-radius:1px}
  .pet-wave i:nth-child(2){height:11px;animation-delay:-.28s}
  .pet-wave i:nth-child(3){height:8px;animation-delay:-.47s}
  .pet-wave i:nth-child(4){height:13px;animation-delay:-.65s}
  .pet-dock{position:relative;min-width:0;margin:5px 7px 7px;border:1px solid #d1f1d427;border-radius:15px;
    padding:6px 9px 7px;background:linear-gradient(135deg,#1b3033ee,#101e24ef);box-shadow:0 5px 16px #0003}
  .pet-transcript{text-align:center;margin-bottom:6px}
  .pet-transcript strong{display:block;font-size:11px;font-weight:600;line-height:16px;color:#cde7ba;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pet-scroll{overflow:hidden;white-space:nowrap;line-height:18px}
  .pet-scroll span{display:inline-block;vertical-align:top}
  .pet-actions{display:flex;align-items:center;justify-content:center;gap:clamp(6px,6vw,20px)}
  .pet-actions button{display:flex;align-items:center;justify-content:center;width:36px;height:36px;
    background:#e5ffea10;border-radius:50%;box-shadow:inset 0 0 0 1px #dafbe71a}
  .pet-actions button:hover,.pet-speed-button[aria-expanded="true"]{background:#d4f4da2b}
  .pet-actions button:disabled{opacity:.48;cursor:default}
  .pet-actions .pet-play{background:#dbf37d;color:#102122;box-shadow:0 2px 14px #d2f97530}
  .pet-actions .pet-play:enabled:hover{background:#ebffa1}
  .pet-actions .pet-speed-button{font:600 11px Consolas,monospace}
  .pet-speed-options{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));margin-bottom:5px;gap:2px}
  .pet-speed-options button{padding:0;height:24px;border-radius:6px;background:#ffffff09;font-size:11px}
  .pet-speed-options button:hover{background:#335049}
  .pet-speed-options button[aria-checked="true"]{color:#142218;background:#dbf37d}
  @media(prefers-reduced-motion:no-preference){
    .pet-wave.playing i{animation-name:pulse;animation-duration:.68s;animation-iteration-count:infinite;animation-direction:alternate}
    .pet-scroll.moving span{animation:read-line var(--duration) linear infinite alternate}
    .pet-scroll:hover span{animation-play-state:paused}
  }
  @media(prefers-reduced-motion:reduce){.pet-scroll{overflow:auto;scrollbar-width:none}}
  @media(max-height:170px){
    .pet-speed-options{margin-bottom:2px}
    .pet-dock{padding:2px 5px;margin:3px}.pet-transcript{margin:0}.pet-actions button{width:32px;height:32px}
  }
  @keyframes read-line{0%,12%{transform:none}88%,100%{transform:translateX(var(--shift))}}
  @keyframes pulse{to{transform:scaleY(.3)}}
`;

function PetCaption({line}:{line:string}){
  const viewport=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const box=viewport.current!,label=box.firstElementChild as HTMLElement;
    const measure=()=>{
      const overflow=Math.max(0,label.offsetWidth-box.clientWidth);
      box.style.setProperty("--shift",`-${overflow}px`);
      box.style.setProperty("--duration",`${Math.max(3,overflow/35+1.5)}s`);
      box.classList.toggle("moving",overflow>0);
    };
    const observer=new ResizeObserver(measure);
    observer.observe(box);
    observer.observe(label);
    measure();
    return ()=>observer.disconnect();
  },[line]);
  return <div className="pet-scroll" ref={viewport} title={line}><span key={line}>{line}</span></div>;
}

function KaltsitChibi(){
  const base=import.meta.env.BASE_URL+"pet/kaltsit-idle";
  return <picture>
    <source media="(prefers-reduced-motion: reduce)" srcSet={base+".png"}/>
    <img className="pet-figure" src={base+".webp"} alt="《明日方舟》游戏中的凯尔希战斗小人待机动画" draggable={false}/>
  </picture>;
}

export default function DesktopPet({chapter,speaker,dialogue,status,disabled,rate,onToggle,onRateChange,onReturn}:DesktopPetProps){
  const [speedOpen,setSpeedOpen]=useState(false);
  const paused=status==="paused",retry=status==="error";
  const action=retry?"重试配音":paused?"继续播放":"暂停播放";
  return <>
    <style>{styles}</style>
    <div id="pet-root" className="pet-shell" onKeyDown={e=>{if(e.key==="Escape")setSpeedOpen(false);}}>
      <div className="pet-stage" onClick={()=>setSpeedOpen(false)}>
        <div className="pet-heading"><span className={"pet-wave "+status} aria-hidden="true"><i/><i/><i/><i/><i/></span><span>{chapter}</span></div>
        <KaltsitChibi/>
      </div>
      <div className="pet-dock">
        {!speedOpen&&<div className="pet-transcript"><strong>{speaker}</strong><PetCaption line={status==="choice"?"等待选择…":status==="ended"?"本节播放完毕":dialogue||"等待下一句台词"}/></div>}
        {speedOpen&&<div className="pet-speed-options" role="radiogroup" aria-label="播放速度">
          {[.7,.8,.9,1,1.1,1.2,1.3,1.4,1.5].map(option=><button key={option} type="button" role="radio" aria-checked={Math.abs(rate-option)<.05} onClick={()=>{onRateChange(option);setSpeedOpen(false);}}>{option.toFixed(1)}×</button>)}
        </div>}
        <div className="pet-actions">
          <button className="pet-speed-button" type="button" onClick={()=>setSpeedOpen(value=>!value)} aria-expanded={speedOpen} aria-label={`播放速度 ${rate.toFixed(1)} 倍，选择速度`}>{rate.toFixed(1)}×</button>
          <button className="pet-play" type="button" disabled={disabled} title={action} onClick={()=>{setSpeedOpen(false);onToggle();}} aria-label={action}>
            {retry?<RefreshCw size={16}/>:paused?<Play size={16} fill="currentColor"/>:<Pause size={16} fill="currentColor"/>}
          </button>
          <button className="pet-return" type="button" onClick={onReturn} title="回到网页" aria-label="回到网页"><ExternalLink size={16}/></button>
        </div>
      </div>
    </div>
  </>;
}
