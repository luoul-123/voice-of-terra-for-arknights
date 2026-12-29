import {parseReaderStory} from "../lib/story.mjs";

const SOURCES=[
  "https://cdn.jsdelivr.net/gh/ArknightsAssets/ArknightsGamedata@master/cn/gamedata/story/",
  "https://raw.githubusercontent.com/ArknightsAssets/ArknightsGamedata/master/cn/gamedata/story/",
];

// fetch-pages-story.py strips the BOM and line-end whitespace. Git checkouts
// and the upstream mirrors can also differ in their newline convention.
export function storyTextForVersion(raw){
  return raw.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").replace(/[ \t]+$/gm,"").trimEnd();
}

async function matchesVersion(raw,version){
  const bytes=new TextEncoder().encode(storyTextForVersion(raw));
  const hash=await crypto.subtle.digest("SHA-256",bytes);
  return btoa(String.fromCharCode(...new Uint8Array(hash)))===version;
}

export async function loadPageStory(id,stories,baseUrl,request=fetch,externalFallback=true){
  if(typeof id!=="string"||id.length>180||!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(id))throw Error("无效章节");
  const local=Object.hasOwn(stories,id)?stories[id]:null;
  // Without Web Crypto (HTTP previews), trust only the bundled copy.
  const verify=local&&globalThis.crypto?.subtle;
  const urls=local?[baseUrl+local[0]]:[];
  if(externalFallback&&(!local||verify))urls.push(...SOURCES.map(base=>base+id+".txt"));
  let mismatch=false;
  for(const url of urls){
    try{
      const response=await request(url,{signal:AbortSignal.timeout?.(15000)});
      if(!response.ok)continue;
      const raw=await response.text();
      if(!raw.trim()||/^\s*</.test(raw))continue;
      // A different revision can shift every published audio and save ID.
      if(verify&&!await matchesVersion(raw,local[1])){
        mismatch=true;
        continue;
      }
      const data=parseReaderStory(raw,id);
      if(data.steps.length)return data;
    }catch{}
  }
  if(mismatch)throw Error("剧情版本与站内版本不一致，请刷新后重试");
  throw Error("剧情源暂时无法连接，请稍后重试");
}
