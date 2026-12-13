import portraits from "../backend/media-index/portraits.json" with {type:"json"};
import layouts from "../backend/media-index/portrait-layouts.json" with {type:"json"};

const ASSET_ROOT="https://raw.githubusercontent.com/ArknightsAssets/ArknightsAssets2/";
const aliases={npc_10002:"npc_10002_1"};
const slotCenter = {l:440, m:640, r:840};

// Coordinates are relative to the centre of the 1280 × 720 reference stage.
// The character table anchors the canvas centre above the bottom of the stage.
export function portraitFrame(name, slot, [moveX, moveY] = [0, 0]) {
  const base = name.split(/[#\$]/)[0].toLowerCase();
  const folder = portraits[assetName(name)]?.toLowerCase();
  const layout = layouts[folder] ?? layouts[base];
  if (!Array.isArray(layout)) return null;
  const [width, height, x, y] = layout;
  return {width, height, x:(slotCenter[slot] ?? 640) - 640 + x + moveX, y:360 - y - moveY};
}

function assetName(name){
  if(Object.hasOwn(portraits,name))return name;
  const withoutExpression=name.replace(/#[^$]*/,"");
  if(Object.hasOwn(portraits,withoutExpression))return withoutExpression;
  const base=name.replace(/[#\$].*$/,"");
  if(Object.hasOwn(portraits,base))return base;
  const alias=aliases[name]||aliases[base];
  return alias&&Object.hasOwn(portraits,alias)?alias:null;
}

export function portraitUrl(name,revision="cn"){
  const asset=assetName(name);
  if(!asset && !/^avg_[a-zA-Z0-9_]+(?:#[a-zA-Z0-9_]+)?(?:\$[a-zA-Z0-9_]+)?$/.test(name))return null;
  const folder=asset?portraits[asset]:name.split(/[#\$]/)[0];
  const path=folder==="characters"?"":encodeURIComponent(folder)+"/";
  return ASSET_ROOT+revision+"/assets/dyn/avg/characters/"+path+encodeURIComponent(asset||name)+".png";
}
