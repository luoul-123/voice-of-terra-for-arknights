import {useEffect,useRef,useState} from "react";
import {ChevronLeft,ChevronRight} from "lucide-react";
import {shardImage,resourceGroup} from "./shard-resources.mjs";
import {MEDIA_ROOT} from "../lib/story.mjs";

function Illustration({name,label,groupId,thumbnail=false}:{name:string;label:string;groupId:string;thumbnail?:boolean}){
 const [attempt,setAttempt]=useState(0);
 const path="images/"+encodeURIComponent(name)+".png";
 if(attempt===2)return thumbnail?null:<div role="status" className="cg-error">
  <span>这张 CG 暂时无法加载</span><button onClick={()=>setAttempt(0)}>重新加载</button>
 </div>;
 const root=attempt===0?MEDIA_ROOT:"https://cdn.jsdelivr.net/gh/ArknightsAssets/ArknightsAssets2@cn/assets/dyn/avg/";
 return <img src={shardImage(root+path,groupId)||undefined} alt={label} loading={thumbnail?"lazy":"eager"} fetchPriority={thumbnail?"low":"high"}
  decoding="async" draggable={false} onError={()=>setAttempt(resourceGroup(groupId)?2:attempt+1)}/>;
}

export default function CgViewer({title,images,groupId}:{title:string;images:string[];groupId:string}){
 const [index,setIndex]=useState(0);
 const rail=useRef<HTMLElement>(null);
 const [visibleThumbs,setVisibleThumbs]=useState<Set<number>>(()=>new Set());
 useEffect(()=>{
  const nav=rail.current;
  if(!nav||!("IntersectionObserver" in window))return;
  const observer=new IntersectionObserver(entries=>{
   setVisibleThumbs(previous=>{
    const visible=new Set(previous);
    for(const entry of entries){
     const position=Number((entry.target as HTMLElement).dataset.index);
     if(entry.isIntersecting)visible.add(position);
     else visible.delete(position);
    }
    return visible;
   });
  },{root:nav});
  for(const button of nav.children)observer.observe(button);
  return ()=>observer.disconnect();
 },[images]);
 useEffect(()=>{
  function flip(e:KeyboardEvent){
   if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||(e.target as HTMLElement)?.closest("input,select,textarea"))return;
   if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;
   e.preventDefault();
   setIndex(i=>Math.max(0,Math.min(images.length-1,i+(e.key==="ArrowRight"?1:-1))));
  }
  window.addEventListener("keydown",flip);
  return ()=>window.removeEventListener("keydown",flip);
 },[images.length]);
 useEffect(()=>{
  const nav=rail.current,thumb=nav?.children[index] as HTMLElement|undefined;
  if(nav&&thumb)nav.scrollLeft=thumb.offsetLeft+(thumb.offsetWidth-nav.clientWidth)/2;
 },[index]);
 if(!images.length)return <p className="muted">这部剧情暂无可展示的 CG。</p>;
 return <section className="cg-viewer" aria-label={title+" CG"}>
  <div className="cg-stage">
   <button aria-label="上一张 CG" disabled={index===0} onClick={()=>setIndex(index-1)}><ChevronLeft/></button>
   <div className="cg-picture"><Illustration groupId={groupId} key={images[index]} name={images[index]} label={title+" · 第 "+(index+1)+" 张 CG"}/></div>
   <button aria-label="下一张 CG" disabled={index===images.length-1} onClick={()=>setIndex(index+1)}><ChevronRight/></button>
  </div>
  <div className="cg-navigation">
   <span aria-live="polite">{index+1} / {images.length}</span>
   <nav ref={rail} aria-label="CG 缩略图">
    {images.map((name,i)=><button key={name} data-index={i} aria-label={"查看第 "+(i+1)+" 张 CG"} aria-current={i===index?"true":undefined} onClick={()=>setIndex(i)}>
     {(i===index||visibleThumbs.has(i))&&<Illustration groupId={groupId} name={name} label="" thumbnail/>}<small>{i+1}</small>
    </button>)}
   </nav>
  </div>
 </section>;
}
