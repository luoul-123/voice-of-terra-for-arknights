import portraits from "../backend/media-index/portraits.json" with {type:"json"};
import layouts from "../backend/media-index/portrait-layouts.json" with {type:"json"};

const ASSET_ROOT="https://raw.githubusercontent.com/ArknightsAssets/ArknightsAssets2/";
// Script IDs are not always filenames. Keep these explicit: e.g. Hoshiguma
// has multiple outfits, and a numeric character ID alone is not a pose.
const aliases=new Map([
  ["npc_10002","npc_10002_1"],
  ["char_1504_cqbw","char_1504_cqbw_1"],
  ["char_136_hsguma","char_136_hsguma_1"],
  ["char_2006_weiywfmzuki_1","char_2006_fmzuki_1"],
  // This folder stores its five expressions as _1 ... _5 instead of #1 ... #5.
  ...[1,2,3,4,5].map(n=>[`avg_474_gladiia_1#${n}`,`avg_474_gladiia_1_${n}`]),
  // This outfit only has pose $1 in the index.
  ["avgnew_147_shining_1#1$2","avgnew_147_shining_1#1$1"],
]);
const slotCenter = {l:440, m:640, r:840};

// Coordinates are relative to the centre of the 1280 × 720 reference stage.
// The character table anchors the canvas centre above the bottom of the stage.
export function portraitFrame(name, slot, [moveX, moveY] = [0, 0]) {
  const base = name.split(/[#$]/)[0].toLowerCase();
  const folder = resolvePortrait(name)?.folder.toLowerCase();
  const layout = layouts[folder] ?? layouts[base];
  if (!Array.isArray(layout)) return null;
  const [width, height, x, y] = layout;
  return {width, height, x:(slotCenter[slot] ?? 640) - 640 + x + moveX, y:360 - y - moveY};
}

export function createPortraitLookup(index){
  const folded=new Map();
  for(const key of Object.keys(index)){
    const lower=key.toLowerCase();
    folded.set(lower,folded.has(lower)?null:key);
  }
  return name=>{
    if(typeof name!=="string"||!/^[a-zA-Z0-9_#$-]+$/.test(name))return null;
    if(Object.hasOwn(index,name))return {asset:name,folder:index[name],indexed:true};
    // A script can omit its default face number. Never substitute a different
    // expression when the script explicitly supplies one.
    if(!name.includes("#")&&!name.includes("$")&&Object.hasOwn(index,name+"#1")){
      const asset=name+"#1";return {asset,folder:index[asset],indexed:true};
    }
    const base=name.split(/[#$]/)[0];
    // Prefer the requested expression, then its pose, then the base artwork.
    for(const key of [name,name.replace(/#[^$]*/,""),base]){
      const asset=Object.hasOwn(index,key)?key:folded.get(key.toLowerCase());
      if(asset===null)return null; // Ambiguous spelling, even for an avg_ path.
      if(asset)return {asset,folder:index[asset],indexed:true};
    }
    const alias=aliases.get(name.toLowerCase())??aliases.get(base.toLowerCase());
    if(alias&&Object.hasOwn(index,alias))return {asset:alias,folder:index[alias],indexed:true};
    // New AVG art can predate an index sync. Preserve the existing URL convention.
    if(/^avg_[a-zA-Z0-9_]+(?:#[a-zA-Z0-9_]+)?(?:\$[a-zA-Z0-9_]+)?$/.test(name)){
      return {asset:name,folder:base,indexed:false};
    }
    return null;
  };
}

export const resolvePortrait=createPortraitLookup(portraits);

export function portraitUrl(name,revision="cn"){
  const match=resolvePortrait(name);
  if(!match)return null;
  const {asset,folder}=match;
  const path=folder==="characters"?"":encodeURIComponent(folder)+"/";
  return ASSET_ROOT+revision+"/assets/dyn/avg/characters/"+path+encodeURIComponent(asset)+".png";
}
