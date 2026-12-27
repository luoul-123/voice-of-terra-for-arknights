import type {PointerEvent as ReaderPointer} from "react";

// Both range thumbs in pages.css are 36px wide along the unrotated track.
const THUMB_WIDTH=36;

// Keep the decisions from the start of a drag. Crossing another branch
// temporarily must not change the route when the finger moves back.
export function createProgressDrag(){
 let origin:Record<string,string>|null=null;
 const clear=()=>{origin=null;};
 function handlers(mobile:boolean,decisions:Record<string,string>){
  return {
   ref:mobile?bindRotatedProgress:undefined,
   onPointerDown:(event:ReaderPointer)=>{if(event.isPrimary)origin=decisions;},
   // The native touchend listener can still seek after pointerup. Reset the
   // origin on React's bubbling touchend, after the range has emitted input.
   onPointerUp:(event:ReaderPointer)=>{if(!mobile||event.pointerType!=="touch")clear();},
   onTouchEnd:clear,onTouchCancel:clear,onPointerCancel:clear,onBlur:clear
  };
 }
 return {handlers,clear,origin:()=>origin};
}

// Chromium can deliver touchmove without input on a clockwise-rotated range.
// React's touchstart listener is passive, so claim only that case on the input.
function bindRotatedProgress(range:HTMLInputElement|null){
 if(!range)return;
 const doc=range.ownerDocument;
 const rotated=()=>doc.defaultView?.getComputedStyle(range).getPropertyValue("--reader-rotated").trim()==="1";
 let finger:number|null=null;
 const cancel=()=>{
  finger=null;
  doc.removeEventListener("touchstart",cancel,{capture:true});
 };
 const start=(event:TouchEvent)=>{
  // The control bar's capture listener has already rejected retargeted gap taps.
  if(event.defaultPrevented||!event.cancelable||range.disabled||!rotated())return;
  event.preventDefault();
  if(event.touches.length!==1||event.changedTouches.length!==1)return;
  finger=event.changedTouches[0].identifier;
  // A second finger can land outside the range and lift before the first moves.
  doc.addEventListener("touchstart",cancel,{capture:true,passive:true});
 };
 const update=(event:TouchEvent)=>{
  if(finger===null)return;
  if(event.cancelable)event.preventDefault();
  const end=event.type==="touchend",point=event.changedTouches[0];
  if(event.touches.length!==(end?0:1)||event.changedTouches.length!==1||
     point.identifier!==finger||range.disabled||!rotated())return cancel();
  const {top,height}=range.getBoundingClientRect();
  const travel=height-THUMB_WIDTH;
  if(travel<=0)return cancel();
  const ratio=Math.max(0,Math.min(1,(point.clientY-top-THUMB_WIDTH/2)/travel));
  const target=Math.round(ratio*Number(range.max));
  if(target!==range.valueAsNumber){
   // Leave React's tracked `value` untouched so onChange runs the existing seek.
   range.valueAsNumber=target;
   range.dispatchEvent(new Event("input",{bubbles:true}));
  }
  if(end)cancel();
 };
 range.addEventListener("touchstart",start,{passive:false});
 range.addEventListener("touchmove",update,{passive:false});
 range.addEventListener("touchend",update,{passive:false});
 range.addEventListener("touchcancel",cancel);
 range.addEventListener("pointercancel",cancel);
 range.addEventListener("blur",cancel);
 return ()=>{
  cancel();
  range.removeEventListener("touchstart",start);
  range.removeEventListener("touchmove",update);
  range.removeEventListener("touchend",update);
  range.removeEventListener("touchcancel",cancel);
  range.removeEventListener("pointercancel",cancel);
  range.removeEventListener("blur",cancel);
 };
}
