import test from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {tsImport} from "tsx/esm/api";
import catalog from "../pages/catalog.json" with {type:"json"};

const {default:StoryArchive}=await tsImport("../pages/story-archive.tsx",import.meta.url);
const groups=catalog.filter(g=>["main_0","main_9","act56side"].includes(g.id));
const currentId="obt/main/level_main_00-01_beg";
const render=props=>renderToStaticMarkup(createElement(StoryArchive,{groups,...props}));

test("a story link opens the requested chapter list on first render, ahead of saved progress",()=>{
 for(const props of [{focusGroupId:"main_9",currentId},{focusGroupId:"act56side",mobile:true}]){
  const group=groups.find(g=>g.id===props.focusGroupId);
  const html=render(props);
  assert.match(html,/data-detail="true"/);
  assert.ok(html.includes(group.title));
  assert.equal(html.match(/class="chapter-row/g)?.length,group.chapters.length);
  assert.ok(html.includes("返回目录"));
  assert.doesNotMatch(html,/data-current="true"/);
 }
});

test("missing or invalid story links keep the directory and its reading-position marker",()=>{
 for(const focusGroupId of [null,"","missing"]){
  const html=render({focusGroupId,currentId});
  assert.match(html,/data-detail="false"/);
  assert.equal(html.match(/data-current="true"/g)?.length,1);
  assert.match(html,/data-current="true"[^>]*>[^]*?黑暗时代·上/);
 }
 assert.doesNotMatch(render({focusGroupId:"missing"}),/data-current="true"/);
});

test("a story link does not open a CG gallery detail",()=>{
 const html=render({gallery:true,focusGroupId:"act56side",currentId});
 assert.match(html,/data-detail="false"/);
 assert.match(html,/搜索 CG 图鉴/);
 assert.equal(html.match(/data-current="true"/g)?.length,1);
});
