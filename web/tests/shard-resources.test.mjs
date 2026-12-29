import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {fileURLToPath} from "node:url";
import {portraitUrl,resolvePortrait} from "../lib/portrait.mjs";
import {parseReaderStory,resolveScene} from "../lib/story.mjs";
import {resourceGroup,shardImage,shardScene,shardStories} from "../pages/shard-resources.mjs";
import {loadPageStory} from "../pages/story-resources.mjs";
import {collectPagesResources} from "../scripts/pages-resources.mjs";
import catalog from "../pages/catalog.json" with {type:"json"};

test("all main and SideStory groups have complete owned resources and collections remain separate",()=>{
 for(const group of catalog){
  const resources=resourceGroup(group.id);
  if(!["main","side"].includes(group.category)){
   assert.equal(resources,null);continue;
  }
  assert.ok(resources,group.id);
  assert.match(resources.base,/^https:\/\/luoul-123\.github\.io\/vot-audio-\d{8}\/$/);
  for(const chapter of group.chapters)assert.ok(resources.stories[chapter.id],chapter.id);
  for(const [original,item] of Object.entries(resources.images))assert.ok(item,original);
 }
 const shared=resourceGroup("main_0").base;
 for(let i=1;i<=4;i++)assert.equal(resourceGroup("main_"+i).base,shared);
});
test("default faces use #1 and explicit expressions remain distinct",()=>{
 for(const n of [139,140,141,142,144]){
  const name="avg_npc_"+n;
  assert.equal(resolvePortrait(name).asset,name+"#1");
  assert.equal(resolvePortrait(name+"#2").asset,name+"#2");
  assert.notEqual(portraitUrl(name),portraitUrl(name+"#2"));
 }
});
test("migrated scenes resolve all imagery on their own shard",()=>{
 globalThis.__terraPortraitUrl=portraitUrl;
 const {stories}=collectPagesResources(fileURLToPath(new URL("../pages",import.meta.url)));
 for(const [id,entry] of Object.entries(stories)){
  const g=resourceGroup(id);if(!g)continue;
  const raw=fs.readFileSync(new URL("../pages/public/"+entry[0],import.meta.url),"utf8");
  const steps=parseReaderStory(raw,id).steps;
  assert.equal(shardStories(id,stories)[id][1],entry[1]);
  for(const [i,step] of steps.entries()){
   const s=shardScene(resolveScene(steps,i),id);
   for(const url of [s.background,s.cg,...s.actors.map(a=>a.url)])if(url)assert.ok(url.startsWith(g.base));
   for(const url of [step.scene.background,step.scene.cg,...step.scene.actors.map(a=>a.url)])if(url)assert.ok(shardImage(url,id),"Unmapped "+url);
  }
 }
 delete globalThis.__terraPortraitUrl;
});
test("a failed migrated story request never uses upstream fallbacks",async()=>{
 const calls=[];
 await assert.rejects(loadPageStory("a/b",{"a/b":["https://example.invalid/story.txt","x"]},"",async url=>{calls.push(url);return {ok:false}},false));
 assert.deepEqual(calls,["https://example.invalid/story.txt"]);
});
