import {useState} from "react";
import {Pause,Play,ExternalLink,ChevronUp,Gauge} from "lucide-react";

type DesktopPetProps={
  chapter:string;
  speaker:string;
  dialogue:string;
  status:string;
  rate:number;
  onToggle:()=>void;
  onRateChange:(rate:number)=>void;
  onReturn:()=>void;
};

const styles=`
  :root{color-scheme:dark;font-family:"Microsoft YaHei","PingFang SC",sans-serif}
  *{box-sizing:border-box}
  html,body,#pet-root{width:100%;height:100%;margin:0}
  body{overflow:hidden;background:#101d20;color:#e5eee9}
  button,input{font:inherit}
  button{cursor:pointer}
  button:focus-visible,input:focus-visible{outline:2px solid #e8fa62;outline-offset:2px}
  .pet-shell{display:grid;grid-template-rows:minmax(0,1fr) auto;width:100%;height:100%;overflow:hidden;background:#101d20}
  .pet-stage{position:relative;display:flex;align-items:flex-end;justify-content:center;min-height:0;overflow:hidden;background:radial-gradient(ellipse at 50% 15%,#364948 0,#203534 42%,transparent 73%),linear-gradient(180deg,#122326 0%,#122829 62%,#0c161b 100%)}
  .pet-stage:before{content:"";position:absolute;inset:auto -14% -37px;height:42%;border-radius:50% 50% 0 0;background:#60939029;transform:rotate(-7deg)}
  .pet-stage:after{content:"";position:absolute;inset:auto -10% -55px;height:35%;border-radius:50% 50% 0 0;background:#4c948537;transform:rotate(8deg)}
  .pet-heading{position:absolute;top:8px;left:10px;right:10px;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:5px;color:#e0ece5;font-size:9px;letter-spacing:.04em}
  .pet-heading strong{font-size:10px;font-weight:650;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pet-heading span{font-size:9px;color:#c1d7c9}
  .pet-stage picture{z-index:1;display:flex;align-items:flex-end;justify-content:center;width:100%;height:calc(100% - 22px);pointer-events:none}
  .pet-figure{display:block;width:96%;height:100%;object-fit:contain;object-position:center bottom;filter:drop-shadow(0 10px 9px #395a4844)}
  .pet-dock{position:relative;z-index:3;display:grid;gap:4px;padding:7px;background:#0f1b20;border-top:1px solid #344942;box-shadow:0 -8px 24px #638b7240}
  .pet-transcript{display:grid;gap:3px;min-width:0;font-size:10px;color:#d3e4d9}.pet-transcript strong{font-size:10px}.pet-scroll{overflow:hidden;white-space:nowrap;color:#c1d7c9}.pet-scroll span{display:inline-block;min-width:100%;padding-left:100%;animation:pet-line-scroll 12s linear infinite}@keyframes pet-line-scroll{to{transform:translateX(-100%)}}
  .pet-actions{display:grid;grid-template-columns:56px 56px 32px;align-items:center;justify-content:center;gap:6px}
  .pet-actions button{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:3px;width:100%;height:32px;min-width:0;min-height:32px;padding:0 3px;border:1px solid #45605b;border-radius:999px;background:#1d3334;color:#d3e4d9;transition:transform .15s,background .15s}
  .pet-actions button:hover{background:#355453;transform:translateY(-1px)}
  .pet-actions button:disabled{opacity:.45;cursor:not-allowed;transform:none}
  .pet-actions .pet-play{border-color:#478f70;background:#478f70;color:white;font-size:10px;font-weight:650;box-shadow:0 5px 12px #46866850}
  .pet-actions .pet-play:hover{background:#367e60}
  .pet-actions .pet-speed-button{font-size:9px;gap:2px;padding:0 2px}
  .pet-actions .pet-speed-button[aria-expanded="true"]{background:#29463b;border-color:#75aa87}
  .pet-actions .pet-return{padding:0;color:#bed6c2}
  .pet-speed-options{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:5px;padding:7px 0 3px;animation:pet-menu-in .16s ease-out}
  .pet-speed-options button{min-height:28px;padding:3px 0;border:1px solid #415854;border-radius:6px;background:#1a2b2e;color:#d0dfd2;font-size:10px}
  .pet-speed-options button:hover,.pet-speed-options button[aria-checked="true"]{background:#478f70;border-color:#478f70;color:white}
  @keyframes pet-menu-in{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:translateY(0)}}
`;

function KaltsitChibi(){
  const base=import.meta.env.BASE_URL+"pet/kaltsit-idle";
  return <picture>
    <source media="(prefers-reduced-motion: reduce)" srcSet={base+".png"}/>
    <img className="pet-figure" src={base+".webp"} alt="《明日方舟》游戏中的凯尔希战斗小人待机动画" draggable={false}/>
  </picture>;
}

export default function DesktopPet({chapter,speaker,dialogue,status,rate,onToggle,onRateChange,onReturn}:DesktopPetProps){
  const [speedOpen,setSpeedOpen]=useState(false);
  const paused=status==="paused";
  const canToggle=!["choice","ended","silent"].includes(status);
  return <>
    <style>{styles}</style>
    <div id="pet-root" className="pet-shell">
      <div className="pet-stage">
        <div className="pet-heading"><strong>凯尔希 · 随身听</strong><span>{chapter}</span></div>
        <KaltsitChibi/>
      </div>
      <div className="pet-dock">
        <div className="pet-transcript"><strong>{speaker}</strong><div className="pet-scroll"><span key={dialogue}>{dialogue||"等待下一句台词"}</span></div></div>
        {speedOpen&&<div className="pet-speed-options" role="radiogroup" aria-label="播放速度">
          {[.7,.8,.9,1,1.1,1.2,1.3,1.4,1.5].map(option=><button key={option} type="button" role="radio" aria-checked={Math.abs(rate-option)<.05} onClick={()=>{onRateChange(option);setSpeedOpen(false);}}>{option.toFixed(1)}×</button>)}
        </div>}
        <div className="pet-actions">
          <button className="pet-play" type="button" disabled={!canToggle} onClick={onToggle} aria-label={paused?"继续播放":"暂停播放"}>{paused?<Play size={14} fill="currentColor"/>:<Pause size={14} fill="currentColor"/>}{paused?"播放":"暂停"}</button>
          <button className="pet-speed-button" type="button" onClick={()=>setSpeedOpen(value=>!value)} aria-expanded={speedOpen} aria-label={`播放速度 ${rate.toFixed(1)} 倍，选择速度`}><Gauge size={12}/>{rate.toFixed(1)}×<ChevronUp size={10}/></button>
          <button className="pet-return" type="button" onClick={onReturn} title="回到网页" aria-label="回到网页"><ExternalLink size={14}/></button>
        </div>
      </div>
    </div>
  </>;
}
