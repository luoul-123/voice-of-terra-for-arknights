import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import postcss from "postcss";

function stylesheet(path){
  const css=postcss.parse(readFileSync(new URL(path,import.meta.url),"utf8"));
  return selector=>{
    const values={};
    css.walkRules(selector,rule=>rule.walkDecls(d=>{values[d.prop]=d.value;}));
    return values;
  };
}
const globalStyle=stylesheet("../app/globals.css");
const shared=stylesheet("../pages/pages.css");
const touch=stylesheet("../pages/touch-reader.css");
const base=globalStyle(".controlbar"),bar=touch(".theater .controlbar");
const button=touch(".controlbar :is(.control-left,.control-center,.control-right) button");
const range={...shared(".controlbar input.progress-track"),...touch("#root .controlbar input.progress-track")};
const px=parseFloat;

// Static geometry check for the existing bottom-aligned flex bar, in stage coordinates.
function bounds(height){
  const innerTop=height-px(bar.height)+px(base["border-top"]);
  const trackCenter=innerTop+px(range.top);
  const buttonCenter=(innerTop+px(bar["padding-top"])+height)/2;
  return {
    rangeTop:trackCenter-px(range.height)/2,rangeBottom:trackCenter+px(range.height)/2,
    buttonTop:buttonCenter-px(button["min-height"])/2,buttonBottom:buttonCenter+px(button["min-height"])/2
  };
}

test("01: the native range and both thumbs fit above the controls and below the text",()=>{
  assert.equal(base["align-items"],"center");
  assert.equal(range.transform,"translateY(-50%)");
  assert.equal(range["touch-action"],"none");
  assert.notEqual(range["pointer-events"],"none");
  assert.ok(px(range.height)>=24);
  assert.equal(px(range["--reader-thumb-offset"]),0);
  for(const pseudo of ["::-webkit-slider-thumb","::-moz-range-thumb"]){
    const selector="input.progress-track"+pseudo;
    const thumb={...shared(selector),...touch(selector)};
    assert.ok(px(thumb.height)<=px(range.height));
    if(pseudo.includes("webkit")){
      const rail=shared("input.progress-track::-webkit-slider-runnable-track");
      assert.equal(px(thumb["margin-top"]),(px(rail.height)-px(thumb.height))/2);
    }
  }
  const {rangeTop,rangeBottom,buttonTop,buttonBottom}=bounds(375);
  assert.ok(buttonTop-rangeBottom>=8);
  assert.ok(buttonBottom<=375);
  for(const selector of [".theater .dialogue-shell",".scroll-reader",".theater .entry-overlay"]){
    assert.ok(375-px(touch(selector).bottom)<=rangeTop,selector);
  }
});

test("01: the reported gap is inert in landscape and rotated portrait, with both buttons reachable",()=>{
  const {rangeTop,rangeBottom,buttonTop,buttonBottom}=bounds(375);
  const padding=px(touch(".controlbar").padding.split(" ")[1]);
  const gap=px(touch(".theater .controlbar :is(.control-left,.control-center,.control-right)").gap);
  const width=px(button["min-width"]);
  const gallery=padding+width+gap,fullscreen=667-padding-width;
  function hit(x,y,portrait=false){
    if(portrait)[x,y]=[y,375-x];
    if(y>=rangeTop&&y<rangeBottom&&x>=px(range.left)&&x<667-px(range.right))return "range";
    if(y>=buttonTop&&y<buttonBottom){
      if(x>=gallery&&x<gallery+width)return "gallery";
      if(x>=fullscreen&&x<fullscreen+width)return "fullscreen";
    }
    return null;
  }
  assert.equal(touch("#root").transform,"rotate(90deg)");
  assert.equal(touch("#root")["--reader-rotated"],"1");
  for(const [x,left,action] of [[69,gallery,"gallery"],[631,fullscreen,"fullscreen"]]){
    assert.equal(hit(x,334),null);
    assert.equal(hit(41,x,true),null);
    assert.equal(hit(x,348),action);
    assert.equal(hit(27,x,true),action);
    assert.equal(hit(left+width/2,(buttonTop+buttonBottom)/2),action);
    assert.equal(hit(x,320),"range");
  }
  const track=(rangeTop+rangeBottom)/2;
  for(const x of [34,167,334,500,633]){
    assert.equal(hit(x,track),"range");
    assert.equal(hit(375-track,x,true),"range");
  }
});
