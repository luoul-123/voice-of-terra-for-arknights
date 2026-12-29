"use client";
import {useEffect,useMemo,useRef,useState} from "react";
import {Search,ChevronRight,CalendarDays,Headphones,SlidersHorizontal} from "lucide-react";
import {CATEGORIES,releaseDate} from "../lib/story.mjs";
import {isVoicedChapter} from "./audio";
import type {CATALOG} from "./story-api";
import {STORY_CHRONOLOGY} from "./story-chronology";
import {shardImage} from "./shard-resources.mjs";
import CgViewer from "./cg-viewer";
import cgIndex from "./cg-index.json";
const illustrations:Record<string,string[]>=cgIndex;
const archiveCategories=CATEGORIES.filter(category=>category.id!=="other");
const ASSET_ROOT="https://raw.githubusercontent.com/ArknightsAssets/ArknightsAssets2/cn/assets/dyn/";
const mainCoverIds:Record<string,string>={main_15:"permanent_main_1_zone1",main_16:"permanent_main_2_zone1",main_17:"permanent_main_3_zone1"};
type Group=(typeof CATALOG)[number];
type ArchiveProps={
 mobile?:boolean;
 gallery?:boolean;
 groups:Group[];
 currentId:string;
 onSelect:(chapter:Group["chapters"][number])=>void;
 onRetry:()=>void;
 focusGroupId:string|null;
};
function coverFor(g:Group){return ASSET_ROOT+(g.category==="main"?`arts/ui/stage/%5Buc%5Dhomeentry/${mainCoverIds[g.id]||g.id}.png`:`arts/ui/storyreview/hubs/activity/storyentrypic_${g.id==="1stact"?"act1d0":g.id}.png`);}
function storyEra(g:Group){return STORY_CHRONOLOGY[g.id]?.era||"年代未详";}
function storyRank(g:Group){const record=STORY_CHRONOLOGY[g.id];return record?.era.startsWith("泰拉历")?record.order:record?.era==="联动剧情"?100000+record.order:200000+(g.releasedAt||0);}
export default function StoryArchive({mobile=false,gallery=false,groups,currentId,onSelect,onRetry,focusGroupId}:ArchiveProps){
 const targetId=!gallery&&focusGroupId&&groups.some(g=>g.id===focusGroupId)?focusGroupId:null;
 const [view,setView]=useState("timeline"),[category,setCategory]=useState(gallery?"main":"all"),[query,setQuery]=useState(""),[order,setOrder]=useState("oldest"),[year,setYear]=useState("all"),[selection,setSelected]=useState<string|null>();
 // Only the initial view follows the link. An explicit null means "返回目录".
 const selected=selection===undefined?targetId:selection;
 const [filtersOpen,setFiltersOpen]=useState(false);
 const listRef=useRef<HTMLDivElement>(null),savedScroll=useRef<number|null>(null);
 const q=query.trim().toLocaleLowerCase(),storyView=category==="all"&&view==="story";
 const years=[...new Set<string>(groups.filter(g=>g.releasedAt).map(g=>releaseDate(g.releasedAt).slice(0,4)))].sort();
 const eras=[...new Set(Object.values(STORY_CHRONOLOGY).map(item=>item.era))].filter(era=>era.startsWith("泰拉历")).sort().concat("联动剧情","年代未详");
 const entries=useMemo(()=>{
  const matches=(g:Group)=>!q||[g.title,g.operator,...g.chapters.flatMap(c=>[c.title,c.code,c.operator])].filter(Boolean).join(" ").toLocaleLowerCase().includes(q);
  return groups.filter(g=>(category==="all"||g.category===category)&&matches(g)&&(!storyView||g.category!=="personal")&&(year==="all"||(storyView?storyEra(g)===year:releaseDate(g.releasedAt).startsWith(year)))).sort((a,b)=>{
  if(storyView){const datedA=storyEra(a).startsWith("泰拉历"),datedB=storyEra(b).startsWith("泰拉历");if(datedA!==datedB)return datedA?-1:1;return (order==="newest"?-1:1)*(storyRank(a)-storyRank(b))||a.groupSort-b.groupSort;}
  if(!a.releasedAt||!b.releasedAt)return a.releasedAt?-1:b.releasedAt?1:0;
  return (order==="newest"?-1:1)*(a.releasedAt-b.releasedAt)||a.groupSort-b.groupSort;
  });
 },[groups,category,q,year,storyView,order]);
 const active=groups.find(g=>g.id===selected);
 const buckets=useMemo(()=>{const result:{label:string;items:Group[]}[]=[];for(const g of entries){const label=category==="all"?(storyView?storyEra(g):g.releasedAt?releaseDate(g.releasedAt).slice(0,4):g.category==="personal"?"干员密录":"日期待补"):"";let bucket=result[result.length-1];if(!bucket||bucket.label!==label){bucket={label,items:[]};result.push(bucket);}bucket.items.push(g);}return result;},[entries,category,storyView]);
 useEffect(()=>{const frame=listRef.current;if(!frame)return;const raf=requestAnimationFrame(()=>{
  if(selected){const row=frame.querySelector<HTMLElement>(".chapter-row.selected");frame.scrollTop=row?row.offsetTop-(mobile?0:frame.offsetTop)-frame.clientHeight/2:0;}
  else if(savedScroll.current!==null)frame.scrollTop=savedScroll.current;
  else{
   const row=frame.querySelector<HTMLElement>('[data-current="true"]');
   if(row)frame.scrollTop=mobile?row.offsetTop-frame.clientHeight/3:frame.scrollTop+row.getBoundingClientRect().top-frame.getBoundingClientRect().top-frame.clientHeight/3;
  }
 });return()=>cancelAnimationFrame(raf);},[selected,currentId,targetId,mobile]);
 const reset=()=>{setSelected(null);savedScroll.current=0;if(listRef.current)listRef.current.scrollTop=0;};
 const chooseCategory=(id:string)=>{reset();setFiltersOpen(false);setCategory(id);setYear("all");};
 const hasVoice=(g:Group)=>g.chapters.some(c=>isVoicedChapter(c.id));
 const partialVoice=active&&!gallery&&hasVoice(active)&&active.chapters.some(c=>!isVoicedChapter(c.id));
 const badge=(g:Group)=>gallery?<small className="cg-count">{illustrations[g.id]?.length??0} 张 CG</small>:hasVoice(g)&&<span className="archive-voiced-badge"><Headphones size={12}/>有声</span>;
 const open=(event:React.MouseEvent<HTMLButtonElement>)=>{
  setFiltersOpen(false);
  savedScroll.current=listRef.current?.scrollTop??0;
  setSelected(event.currentTarget.value);
 };
 const categories=gallery?archiveCategories.filter(c=>c.id==="main"||c.id==="side"):archiveCategories;
 const search=<label className="search"><Search size={17}/><input aria-label={gallery?"搜索 CG 图鉴":"搜索剧情档案"} placeholder="搜索章节、活动、剧情或干员" value={query} onChange={e=>{reset();setQuery(e.target.value);}}/></label>;
 const timeline=category==="all"&&<div className="archive-views" role="tablist" aria-label="剧情时间线"><button role="tab" aria-selected={!storyView} onClick={()=>{reset();setView("timeline");setYear("all");}}><CalendarDays size={15}/>实装时间线</button><button role="tab" aria-selected={storyView} onClick={()=>{reset();setView("story");setYear("all");}}><CalendarDays size={15}/>剧情时间线</button></div>;
 const filters=<>
  <div className="timeline-toolbar"><label>{storyView?"剧情年代":"实装年份"}<select aria-label={storyView?"剧情年代":"实装年份"} value={year} onChange={e=>{reset();setYear(e.target.value);}}><option value="all">全部</option>{(storyView?eras:years).map(y=><option key={y}>{y}</option>)}</select></label><select aria-label="时间顺序" value={order} onChange={e=>{reset();setOrder(e.target.value);}}><option value="oldest">从最早到最新</option><option value="newest">从最新到最早</option></select></div>
  {storyView&&<p className="timeline-note">按故事主要发生时期排列，干员密录请在独立分类查看。<a href="https://fables.lone-trail.com/timeline/" target="_blank" rel="noreferrer">考据参考 ↗</a></p>}
 </>;
 return <div className="story-archive archive-browser" data-detail={Boolean(active)}>
  <nav className="archive-categories" aria-label="剧情分类">{!gallery&&<button aria-pressed={category==="all"} className={category==="all"?"selected":""} onClick={()=>chooseCategory("all")}>全部</button>}{categories.map(c=><button key={c.id} aria-pressed={category===c.id} className={category===c.id?"selected":""} onClick={()=>chooseCategory(c.id)}>{c.label}</button>)}</nav>
  <div className="archive-main">
   {active?<div className="archive-detail-heading"><button onClick={()=>setSelected(null)}><ChevronRight className="back-arrow" size={17}/>返回目录</button><h3>{active.title}</h3><small>{active.category==="personal"?active.operator||"干员密录":active.date}{!gallery&&" · "+active.chapters.length+" 段剧情"}</small>{badge(active)}</div>:<>
    {mobile?<><div className="archive-tools">
     {search}
     <button type="button" className="touch-filter-button" aria-expanded={filtersOpen} aria-controls="catalog-filters" onClick={()=>setFiltersOpen(open=>!open)}><SlidersHorizontal size={16}/>筛选</button>
    </div>
    <div id="catalog-filters" className="archive-filters" data-open={filtersOpen}>
     {timeline}{filters}
     <button type="button" className="touch-filter-button filter-done" onClick={()=>setFiltersOpen(false)}>完成</button>
    </div></>:<>{timeline}{search}{filters}</>}
   </>}
   {gallery&&active?<CgViewer groupId={active.id} key={active.id} title={active.title} images={illustrations[active.id]??[]}/>:<div className="archive-content" ref={listRef}>
    {active?active.chapters.map(c=><button className={"chapter-row "+(c.id===currentId?"selected":"")} key={c.id} aria-current={c.id===currentId?"true":undefined} onClick={()=>onSelect(c)}><span>{c.code||"ST"}</span><div><b>{c.title}</b><small>{c.tag}{partialVoice&&isVoicedChapter(c.id)&&" · 有声"}</small></div><ChevronRight size={16}/></button>):buckets.map((bucket,i)=><section className="archive-bucket" key={bucket.label+i}>
     {bucket.label&&<h3 className="timeline-date">{bucket.label}</h3>}
     <div className={["all","personal","collection"].includes(category)?"archive-grid timeline-grid":"archive-grid"}>{bucket.items.map(g=>{
      const card=["main","side"].includes(category),current=targetId?g.id===targetId:g.chapters.some(c=>c.id===currentId);
      return <button key={g.id} className={card?"archive-card":"archive-group-row"} data-current={current?"true":undefined} value={g.id} onClick={open}>
       {card&&<div className={`archive-cover archive-cover-${g.category}`}><img src={shardImage(coverFor(g),g.id)||undefined} alt="" loading="lazy" onError={e=>{e.currentTarget.style.display="none";e.currentTarget.parentElement?.classList.add("cover-unavailable");}}/><b className="archive-cover-fallback">{g.title}</b></div>}
       <div className="archive-card-meta"><b>{g.title}</b><small>{g.category==="personal"?g.operator||"干员密录":g.date||"日期待补"}</small>{badge(g)}</div>{!card&&<ChevronRight size={16}/>}
      </button>;
     })}</div>
    </section>)}
    {!active&&!entries.length&&<p className="muted">没有找到符合条件的剧情。{!groups.length&&<button onClick={onRetry}>重新加载</button>}</p>}
   </div>}
  </div>
  <p className="source-note">剧情与演出素材归鹰角网络及相关权利人所有。<a href="https://github.com/ArknightsAssets/ArknightsGamedata" target="_blank" rel="noreferrer">数据来源</a></p>
 </div>;
}
