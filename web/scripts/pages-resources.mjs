import {createHash} from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {resolvePortrait} from "../lib/portrait.mjs";
import {parseReaderStory} from "../lib/story.mjs";
import {storyTextForVersion} from "../pages/story-resources.mjs";

// Match complete catalog IDs to the exact names Vite copies from public/.
// A slug alone is not unique across story groups.
export function collectPagesResources(pages){
  const catalog=JSON.parse(fs.readFileSync(path.join(pages,"catalog.json"),"utf8"));
  const root=path.join(pages,"public");
  const files=new Set(fs.readdirSync(root,{recursive:true})
    .filter(file=>file.endsWith(".txt")).map(file=>file.split(path.sep).join("/")));
  const stories=Object.create(null),used=new Set(),missing=new Map(),unindexed=new Set();
  for(const group of catalog)for(const {id} of group.chapters){
    const slug=id.split("/").at(-1)+".txt";
    const file=group.id==="act55side"&&files.has("sample/"+slug)
      ?"sample/"+slug:`story/${group.id}/${slug}`;
    if(!files.has(file))continue;
    if(used.has(file)||stories[id])throw Error(`剧情文本映射冲突：${id} → ${file}`);
    used.add(file);
    const raw=fs.readFileSync(path.join(root,file),"utf8");
    const version=createHash("sha256").update(storyTextForVersion(raw)).digest("base64");
    stories[id]=[file,version];

    const {steps}=parseReaderStory(raw,id);
    for(const {events} of steps)for(const {name,a} of events){
      if(name!=="character"&&name!=="charslot")continue;
      for(const key of name==="character"?[a.name,a.name2]:[a.name]){
        if(!key)continue;
        const portrait=resolvePortrait(key);
        if(!portrait)missing.set(key,file);
        else if(!portrait.indexed)unindexed.add(key);
      }
    }
  }
  return {stories,missing,unindexed};
}
