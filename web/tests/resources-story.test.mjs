import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {tsImport} from "tsx/esm/api";
import audio from "../pages/audio-manifest.json" with {type:"json"};
import catalog from "../pages/catalog.json" with {type:"json"};
import {collectPagesResources} from "../scripts/pages-resources.mjs";
import {loadPageStory} from "../pages/story-resources.mjs";
import {shardStories} from "../pages/shard-resources.mjs";

const pages=path.resolve(import.meta.dirname,"../pages");
const root=path.join(pages,"public");
const {stories,missing,unindexed}=collectPagesResources(pages);
const base="/voice-of-terra-for-arknights/";
const storm="obt/main/level_st_09-01";
const stormPath="story/main_9/level_st_09-01.txt";
const stormText=fs.readFileSync(path.join(root,stormPath),"utf8");

test("the public story API can expose the catalog outside Vite and uses the injected manifest for loadStory(id)",async t=>{
  const standalone=await tsImport("../pages/story-api.ts",import.meta.url);
  assert.equal(standalone.CATALOG.length,catalog.length);
  globalThis.__PAGES_STORIES__=stories;
  t.after(()=>{delete globalThis.__PAGES_STORIES__;});
  const request=t.mock.method(globalThis,"fetch",()=>new Response(stormText));
  const {loadStory}=await tsImport("../pages/story-api.ts",import.meta.url);
  assert.equal((await loadStory(storm)).id,storm);
  const shard=shardStories(storm,stories);
  assert.deepEqual(request.mock.calls.map(call=>call.arguments[0]),[shard?shard[storm][0]:"/"+stormPath]);
});

test("9-1 opens directly under the Pages base with both external sources blocked",async()=>{
  const requests=[];
  const {id,steps}=await loadPageStory(storm,stories,base,url=>{
    requests.push(url);
    if(url!==base+stormPath)throw Error("offline");
    return new Response(stormText);
  });
  assert.deepEqual(requests,[base+stormPath]);
  assert.equal(id,storm);
  assert.equal(steps[0].id,storm+":0");
  assert.match(steps[0].text,/冬眠的山/);
});

test("every shipped story loads locally with the original voice IDs, including legacy sample keys and video-only sections",async()=>{
  const files=fs.readdirSync(root,{recursive:true}).map(f=>f.split(path.sep).join("/"))
    .filter(f=>/^(sample|story)\/.*\.txt$/.test(f));
  assert.deepEqual(Object.values(stories).map(([file])=>file).sort(),files.sort());
  assert.deepEqual([...missing],[]);
  for(const name of unindexed)assert.match(name,/^avg_/);
  let voiced=0;
  for(const [id,[file]] of Object.entries(stories)){
    const requests=[];
    const {steps}=await loadPageStory(id,stories,base,url=>{
      requests.push(url);
      if(url!==base+file)throw Error("offline");
      return new Response(fs.readFileSync(path.join(root,file)));
    });
    assert.deepEqual(requests,[base+file],id);
    const key=id.startsWith("activities/act55side/")?id.split("/").at(-1):id;
    const expected=audio[id]??audio[key];
    if(expected){
      const ids=steps.filter(s=>s.type==="line"&&s.text&&/^[^:]+:\d+$/.test(s.id)).map(s=>s.id);
      assert.deepEqual(ids,expected.map(n=>id+":"+n),id);
      voiced++;
    }
    if(id==="obt/main/level_main_14-20_beg")assert.deepEqual(steps.map(s=>s.id),[id+":video:0"]);
  }
  assert.equal(voiced,Object.keys(audio).length);
});

test("unavailable local files and mismatched mirrors fall through only to the shipped revision",async()=>{
  for(const failure of [()=>new Response("",{status:404}),()=>new Response("<!doctype html>"),()=>{throw Error("timeout");}]){
    const requests=[];
    const story=await loadPageStory(storm,stories,base,url=>{
      requests.push(url);
      if(requests.length===1)return failure();
      if(requests.length===2)return new Response("插入一行\n"+stormText);
      return new Response("\uFEFF"+stormText.replace(/\r?\n/g,"  \n"));
    });
    assert.deepEqual(requests.map(url=>new URL(url,"https://local.test").hostname),
      ["local.test","cdn.jsdelivr.net","raw.githubusercontent.com"]);
    assert.match(story.steps[0].text,/冬眠的山/);
  }
  const changed=stormText.replace("冬眠的山","不同的山");
  await assert.rejects(loadPageStory(storm,stories,base,()=>new Response(changed)),/版本/);
});

test("HTTP previews without Web Crypto can read local text but cannot substitute an unchecked mirror",async t=>{
  t.mock.getter(globalThis,"crypto",()=>undefined);
  const requests=[];
  const request=url=>{
    requests.push(url);
    return new Response(requests.length===1?stormText:"<html>Missing</html>");
  };
  assert.equal((await loadPageStory(storm,stories,base,request)).id,storm);
  await assert.rejects(loadPageStory(storm,stories,base,request),/剧情源暂时无法连接/);
  assert.deepEqual(requests,[base+stormPath,base+stormPath]);
});

test("unbundled chapters retain both remote sources, rejecting HTML and empty scripts",async()=>{
  const id=catalog.flatMap(g=>g.chapters).find(ch=>!stories[ch.id]).id;
  const requests=[];
  const {steps}=await loadPageStory(id,stories,base,url=>{
    requests.push(url);
    return new Response(requests.length===1?"  <html>Not found</html>":'[name="甲"]正文');
  });
  assert.equal(requests.length,2);
  assert.ok(requests.every(url=>url.startsWith("https://")&&url.endsWith("/story/"+id+".txt")));
  assert.equal(steps[0].id,id+":0");
  await assert.rejects(loadPageStory(id,stories,base,()=>new Response("[Dialog]")),/剧情源暂时无法连接/);
});

test("malformed chapter IDs never issue a request",async()=>{
  let requests=0;
  for(const id of ["","/a","../x","a//x","a/","x?y","a%2Fb","x".repeat(181),null]){
    await assert.rejects(loadPageStory(id,stories,base,()=>requests++),/无效章节/);
  }
  assert.equal(requests,0);
});
