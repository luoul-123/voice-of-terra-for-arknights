import test from "node:test";
import assert from "node:assert/strict";
import {createReaderGestures,protectControlGaps} from "../pages/reader-gestures.ts";

test("01: reject a gap tap retargeted to a control and allow the actual thumb or icon",()=>{
 let handler,hit,prevented=0;
 const bar={
  ownerDocument:{elementFromPoint:(x,y)=>{assert.equal(x,631);assert.equal(y,334);return hit;}},
  addEventListener:(name,fn,opts)=>{assert.equal(name,"touchstart");assert.equal(opts.passive,false);handler=fn;},
  removeEventListener:(name,fn)=>{if(fn===handler)handler=null;}
 };
 const remove=protectControlGaps(bar);
 const thumbOrIcon={},control={contains:n=>n===thumbOrIcon||n===control};
 const tap=()=>handler({target:{closest:()=>control},changedTouches:[{clientX:631,clientY:334}],cancelable:true,preventDefault:()=>prevented++});
 hit=bar;tap();assert.equal(prevented,1);
 hit=thumbOrIcon;tap();hit=control;tap();assert.equal(prevented,1);
 remove();assert.equal(handler,null);
});

test("16: reset a reused dialogue on line changes, never on same-line renders",()=>{
  const {dialogueRef}=createReaderGestures();
  const shell={scrollTop:0};
  const line14=dialogueRef("obt/main/level_st_08-01:13");
  line14(shell);
  shell.scrollTop=55;
  line14(null);
  dialogueRef("obt/main/level_st_08-01:13")(shell);
  assert.equal(shell.scrollTop,55);
  dialogueRef("obt/main/level_st_08-01:14")(shell);
  assert.equal(shell.scrollTop,0);
  shell.scrollTop=30;
  line14(shell);
  assert.equal(shell.scrollTop,0);
});

const point=(clientX,clientY,identifier=1)=>({clientX,clientY,identifier});
function transcript(){
  const gestures=createReaderGestures();
  const reader={scrollHeight:549,clientHeight:280,scrollTop:269,rotated:false};
  const starts=new Set();
  reader.ownerDocument={
    defaultView:{getComputedStyle:()=>({
      getPropertyValue:name=>name==="--reader-rotated"&&reader.rotated?"1":""
    })},
    addEventListener(type,listener,options){
      assert.equal(type,"touchstart");
      assert.equal(options.capture,true);
      assert.equal(options.passive,true);
      starts.add(listener);
    },
    removeEventListener(type,listener,capture){
      assert.equal(type,"touchstart");
      assert.equal(capture,true);
      assert.ok(starts.delete(listener));
    }
  };
  const result={advanced:0,prevented:0};
  const bind=(id="TL-ST-1:7")=>{
    const {onTouchEnd,...handlers}=gestures.scrollTouch(id);
    return {...handlers,onTouchEnd(event){if(onTouchEnd(event))result.advanced++;}};
  };
  const event=(touches,changedTouches=touches)=>({
    currentTarget:reader,target:{closest:()=>null},touches,changedTouches,cancelable:true,
    preventDefault(){result.prevented++;}
  });
  return {reader,result,bind,event,starts,cancelSwipe:gestures.cancelSwipe};
}

test("17: one bottom swipe advances once on release, even across a render",()=>{
  const {reader,result,bind,event}=transcript();
  const start=bind();
  reader.scrollTop=268.5;
  start.onTouchStart(event([point(420,260)]));
  for(const y of [220,160,100])start.onTouchMove(event([point(420,y)]));
  assert.equal(result.advanced,0);
  const end=bind();
  end.onTouchEnd(event([],[point(420,100)]));
  end.onTouchEnd(event([],[point(420,100)]));
  assert.deepEqual(result,{advanced:1,prevented:1});
  end.onTouchStart(event([point(420,260)]));
  end.onTouchEnd(event([],[point(420,212)]));
  assert.equal(result.advanced,2);
  assert.equal("onWheel" in end,false);
});

test("17: leave taps, short, downward and sideways gestures and the continue button alone",()=>{
  const {result,bind,event,starts}=transcript(),touch=bind();
  for(const last of [point(420,260),point(420,213),point(420,320),point(520,180)]){
    touch.onTouchStart(event([point(420,260)]));
    touch.onTouchEnd(event([],[last]));
  }
  const button=event([point(420,260)]);
  button.target.closest=selector=>selector.includes("button")?{}:null;
  touch.onTouchStart(button);
  assert.equal(starts.size,0);
  touch.onTouchEnd(event([],[point(420,100)]));
  assert.deepEqual(result,{advanced:0,prevented:0});
});

test("17: reaching bottom, leaving it or cancelling a native scroll cannot advance",()=>{
  const {reader,result,bind,event}=transcript(),touch=bind();
  const start=()=>touch.onTouchStart(event([point(420,260)]));
  const end=()=>touch.onTouchEnd(event([],[point(420,100)]));
  reader.scrollTop=264;
  start();
  reader.scrollTop=269;
  end();
  start();
  reader.scrollTop=180;
  touch.onTouchMove(event([point(420,350)]));
  reader.scrollTop=269;
  end();
  start();
  reader.scrollHeight+=100;
  end();
  reader.scrollTop+=100;
  start();
  touch.onTouchMove(event([point(420,120)]));
  touch.onTouchCancel();
  end();
  assert.deepEqual(result,{advanced:0,prevented:0});
  start();
  end();
  assert.equal(result.advanced,1);
});

test("17: reject multiple fingers, a different finger and a stale line after wheel or auto advance",()=>{
  const {result,bind,event,starts}=transcript(),touch=bind();
  const one=point(420,260),two=point(460,250,2),last=point(420,100);
  const start=()=>touch.onTouchStart(event([one]));
  const end=()=>touch.onTouchEnd(event([],[last]));
  start();
  touch.onTouchStart(event([one,two],[two]));
  end();
  start();
  touch.onTouchMove(event([one,two]));
  end();
  start();
  touch.onTouchEnd(event([two],[last]));
  end();
  start();
  touch.onTouchEnd(event([],[point(420,100,2)]));
  start();
  bind("TL-ST-1:8").onTouchEnd(event([],[last]));
  assert.equal(starts.size,0);
  assert.deepEqual(result,{advanced:0,prevented:0});
});

test("17: a second finger on the title cancels the held bottom swipe in either release order",()=>{
  const {result,bind,event,starts}=transcript();
  const down=point(420,260,7),held=point(420,100,7),title=point(420,30);
  for(const titleFirst of [true,false]){
    const touch=bind();
    touch.onTouchStart(event([down]));
    touch.onTouchMove(event([held]));
    // Only the document sees the title touch. The first finger stays still.
    for(const listener of [...starts])listener({touches:[held,title],changedTouches:[title]});
    assert.equal(starts.size,0);
    bind().onTouchEnd(event(titleFirst?[]:[title],[held]));
    assert.deepEqual(result,{advanced:0,prevented:0});
  }
  const next=bind();
  next.onTouchStart(event([down]));
  next.onTouchEnd(event([],[held]));
  assert.deepEqual(result,{advanced:1,prevented:1});
  assert.equal(starts.size,0);
});

test("17: the document listener follows only an eligible swipe through replacement and unmount",()=>{
  const {reader,result,bind,event,starts,cancelSwipe}=transcript(),touch=bind();
  const down=point(420,260),start=()=>touch.onTouchStart(event([down]));
  reader.scrollTop=0;
  start();
  assert.equal(starts.size,0);
  reader.scrollTop=269;
  start();
  assert.equal(starts.size,1);
  reader.scrollTop=240;
  touch.onTouchMove(event([down]));
  assert.equal(starts.size,0);
  reader.scrollTop=269;
  start();
  touch.onTouchCancel();
  touch.onTouchCancel();
  assert.equal(starts.size,0);
  start();
  const other=transcript();
  touch.onTouchStart(other.event([down]));
  assert.equal(starts.size,0);
  assert.equal(other.starts.size,1);
  cancelSwipe();
  cancelSwipe();
  assert.equal(other.starts.size,0);
  touch.onTouchEnd(other.event([],[point(420,100)]));
  assert.deepEqual(result,{advanced:0,prevented:0});
});

test("17: rotated reader uses screen right as up and drops gestures across rotation",()=>{
  const {reader,result,bind,event}=transcript(),touch=bind();
  reader.rotated=true;
  const start=()=>touch.onTouchStart(event([point(130,420)]));
  for(const last of [point(130,260),point(20,420),point(200,540)]){
    start();
    touch.onTouchEnd(event([],[last]));
  }
  start();
  reader.rotated=false;
  touch.onTouchEnd(event([],[point(290,420)]));
  assert.deepEqual(result,{advanced:0,prevented:0});
  reader.rotated=true;
  start();
  touch.onTouchEnd(event([],[point(290,420)]));
  assert.deepEqual(result,{advanced:1,prevented:1});
});
