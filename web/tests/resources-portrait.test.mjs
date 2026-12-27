import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {tsImport} from "tsx/esm/api";
import {createPortraitLookup,portraitFrame,portraitUrl,resolvePortrait} from "../lib/portrait.mjs";
import {imageUrl,parseReaderStory,resolveScene} from "../lib/story.mjs";

const media=await tsImport("../pages/static-media.ts",import.meta.url);
function setup(t){
  const previous=globalThis.__terraPortraitUrl;
  t.after(()=>{
    if(previous===undefined)delete globalThis.__terraPortraitUrl;
    else globalThis.__terraPortraitUrl=previous;
  });
  media.setupStaticMedia();
}
function read(group,slug){
  const path=new URL(`../pages/public/story/${group}/${slug}.txt`,import.meta.url);
  return parseReaderStory(fs.readFileSync(path,"utf8"),"obt/main/"+slug).steps;
}

test("Pages passes missing portraits through as null and leaves the studio fallback intact",t=>{
  setup(t);
  assert.equal(globalThis.__terraPortraitUrl,media.portraitUrl);
  const name="char_missing";
  assert.equal(imageUrl("character",name),null);
  const {steps}=parseReaderStory('[Character(name="char_missing")]\n[name="甲"]测试');
  assert.equal(steps[0].scene.actors[0].url,null);
  assert.equal(resolveScene(steps,0).actors[0].url,null);
  delete globalThis.__terraPortraitUrl;
  assert.equal(imageUrl("character",name),"/api/media?kind=portrait&name=char_missing");
});

test("0-10 uses real indexed paths for Mephisto, Nearl and Faust without changing script keys",t=>{
  setup(t);
  const steps=read("main_0","level_main_00-10_beg");
  for(const [i,speaker,key,asset] of [
    [0,"梅菲斯特","char_1507_Mephisto_1#4","char_1507_mephisto_1"],
    [1,"临光","char_148_nearl_1","char_148_nearl_1"],
    [10,"浮士德","char_1508_Faust_1#2","char_1508_faust_1"],
  ]){
    const [actor]=resolveScene(steps,i).actors;
    assert.equal(steps[i].speaker,speaker);
    assert.equal(actor.key,key);
    assert.equal(actor.url,steps[i].scene.actors[0].url);
    assert.ok(actor.url.endsWith(`/characters/${asset}/${asset}.png`));
    assert.deepEqual(portraitFrame(key,"m"),portraitFrame(asset,"m"));
  }
});

test("7-7 Fumizuki uses the root PNG and her original layout, including the two-actor scene",t=>{
  setup(t);
  const steps=read("main_7","level_st_07-02");
  for(const i of [1,2,5]){
    const [actor]=resolveScene(steps,i).actors;
    assert.equal(steps[i].speaker,"文月");
    assert.equal(actor.key,"char_2006_weiywfmzuki_1");
    assert.match(actor.url,/\/characters\/char_2006_fmzuki_1\.png$/);
    assert.deepEqual(portraitFrame(actor.key,"m"),{width:1024,height:1024,x:0,y:200});
  }
});

test("TL-1 003–007 keeps the soldier's script key and uses the verified alternate pose between Nine's lines",t=>{
  setup(t);
  const slug="level_act55side_01_beg";
  const raw=fs.readFileSync(new URL(`../pages/public/sample/${slug}.txt`,import.meta.url),"utf8");
  const {steps}=parseReaderStory(raw,"activities/act55side/"+slug);
  const key="avg_npc_2432_1#1$1";
  assert.deepEqual(resolvePortrait(key),{asset:"avg_npc_2432_1$2",folder:"avg_npc_2432_1",indexed:true});
  assert.deepEqual(portraitFrame(key,"m"),{width:1000,height:1000,x:30,y:210});
  for(const [i,speaker,expected] of [
    [2,"九","avg_npc_1983_1#9$1"],
    [3,"整合运动战士",key],
    [4,"整合运动战士",key],
    [5,"整合运动战士",key],
    [6,"九","avg_npc_1983_1#1$1"],
  ]){
    const {actors}=resolveScene(steps,i);
    assert.equal(steps[i].speaker,speaker);
    assert.equal(actors.length,1);
    assert.equal(actors[0].key,expected);
    assert.equal(actors[0].url,steps[i].scene.actors[0].url);
    const asset=expected===key?"avg_npc_2432_1$2":expected;
    assert.ok(actors[0].url.endsWith(`/characters/${expected.split("#")[0]}/${encodeURIComponent(asset)}.png`));
  }
});

test("the 2432 pose substitution is limited to the missing key and yields to restored artwork",()=>{
  const key="avg_npc_2432_1#1$1",pose="avg_npc_2432_1$1",alternate="avg_npc_2432_1$2";
  const index={[alternate]:"avg_npc_2432_1"};
  assert.equal(createPortraitLookup({...index,[pose]:"original"})(key).asset,pose);
  assert.equal(createPortraitLookup({...index,[pose]:"original",[key]:"exact"})(key).asset,key);
  assert.equal(createPortraitLookup({})(key).indexed,false);
  const lookup=createPortraitLookup({...index,"avg_npc_2431_1$2":"avg_npc_2431_1"});
  for(const other of [pose,"avg_npc_2432_1#2$1","avg_npc_2431_1#1$1"]){
    assert.equal(lookup(other).asset,other);
  }
  assert.equal(resolvePortrait("avg_npc_2432_1#1$2").asset,"avg_npc_2432_1#1$2");
});

test("aliases select indexed artwork without guessing an outfit or losing valid expressions",()=>{
  for(const [name,file] of [
    ["char_136_hsguma","char_136_hsguma/char_136_hsguma_1"],
    ["char_136_hsguma_ns_3","char_136_hsguma_ns_1/char_136_hsguma_ns_3"],
    ["char_1504_cqbw#2","char_1504_cqbw/char_1504_cqbw_1"],
    ["char_259_Jessica_1#3","char_259_jessica_1/char_259_jessica_1"],
    ["npc_10002","npc_10002_1"],
    ["avg_474_gladiia_1#4","avg_474_gladiia_1/avg_474_gladiia_1_4"],
    ["avgnew_147_shining_1#1$2","avgnew_147_shining_1/avgnew_147_shining_1%231%241"],
    ["avg_338_IRIS_1#3$1","avg_338_iris_1/avg_338_iris_1%233%241"],
    ["avg_npc_279_1#1$1","avg_npc_279_1%241"],
  ]){
    assert.equal(resolvePortrait(name).indexed,true,name);
    assert.ok(portraitUrl(name).endsWith("/characters/"+file+".png"),name);
  }
  assert.equal(resolvePortrait("avg_future_1#1$2").indexed,false);
  assert.match(portraitUrl("avg_future_1#1$2"),/\/avg_future_1\/avg_future_1%231%242\.png$/);
  for(const key of ["char_136_unknown","../char_136_hsguma","constructor","__proto__"])assert.equal(portraitUrl(key),null);
});

test("exact case wins, only unambiguous folded names resolve, and collisions cannot leak into AVG guessing",()=>{
  const lookup=createPortraitLookup({avg_Same:"one",avg_same:"two",avg_SAME:"three",Unique:"other",npc_10002:"exact"});
  assert.equal(lookup("avg_Same").folder,"one");
  assert.equal(lookup("avg_same#1").folder,"two");
  assert.equal(lookup("avg_sAmE"),null);
  assert.equal(lookup("avg_saMe#2$1"),null);
  assert.equal(lookup("unique").asset,"Unique");
  assert.equal(lookup("npc_10002").folder,"exact");
});

test("a stray space before the pose in act53side is repaired only inside an actor tag",t=>{
  setup(t);
  const key="avg_4236_tmslot_1#3 $1";
  const {steps}=parseReaderStory(`[charslot(slot = "m", name = "${key}")]\n[name="甲"]${key}`,"sample");
  assert.equal(steps[0].text,key);
  assert.equal(steps[0].id,"sample:0");
  assert.match(resolveScene(steps,0).actors[0].url,/avg_4236_tmslot_1%233%241\.png$/);
});
