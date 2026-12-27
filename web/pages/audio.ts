import {DialogueAudio,type DialogueLine,type DialogueVoice} from "../lib/audio.mjs";
import manifest from "./audio-manifest.json";
import audioSites from "./audio-sites.json";
import audioRevisions from "./audio-revisions.json";

const available=manifest as Record<string,number[]>;
const sites=audioSites as {chapters:Record<string,string>;prefixes:Record<string,string>};
export const VOICED_COUNT=Object.keys(available).length;
export const KALTSIT={id:"kaltsit",speaker:"凯尔希",version:"static"};
export function staticAudioPath(stepId:string){
  const match=/^([^:]+):(\d+)$/.exec(stepId);
  if(!match)return null;
  const chapterId=match[1],slug=chapterId.split("/").pop()||"";
  const indices=available[chapterId]??(chapterId.startsWith("activities/act55side/")?available[slug]:undefined);
  if(!indices?.includes(Number(match[2])))return null;
  const prefix=Object.keys(sites.prefixes).filter(key=>chapterId.startsWith(key)).sort((a,b)=>b.length-a.length)[0];
  const base=sites.chapters[chapterId]??(prefix?sites.prefixes[prefix]:undefined)??import.meta.env.BASE_URL;
  const revision=(audioRevisions as Record<string,string>)[stepId];
  return base.replace(/\/?$/,"/")+"audio/"+slug+"/"+match[2]+".mp3"+(revision?"?v="+encodeURIComponent(revision):"");
}
export function isVoicedChapter(id:string){
  const slug=id.split("/").pop()||"";
  return Boolean(available[id]?.length||(id.startsWith("activities/act55side/")&&available[slug]?.length));
}
export class StaticDialogueAudio extends DialogueAudio{
  key(line:DialogueLine,voice:DialogueVoice){
    const url=line.id&&staticAudioPath(line.id);
    if(!url||voice?.id!==KALTSIT.id)throw Error("这一句暂无配音");
    return url;
  }
  protected async fetchBlob(url:string,signal:AbortSignal){
    // The browser may still have a failed HTTP response or undecodable bytes.
    const response=await this.fetcher(url,{signal,cache:this.needsReload(url)?"reload":"default"});
    if(!response.ok)throw Error("音频暂时无法加载");
    return response.blob();
  }
}
