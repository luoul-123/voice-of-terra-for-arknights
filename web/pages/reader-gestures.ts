import type {TouchEvent as ReactTouchEvent} from "react";

type ReaderTouch=ReactTouchEvent<HTMLElement>;
type Swipe={reader:HTMLElement;doc:Document;stepId:string;finger:number;x:number;y:number;rotated:boolean};
const SWIPE_DISTANCE=48;

// Chromium may snap a tap in the gap to the nearby range or a button.
// Use the original finger position before a native seek or synthetic click.
// React touch listeners are passive, so register this guard on the bar itself.
export function protectControlGaps(bar:HTMLElement|null){
 if(!bar)return;
 const guard=(event:TouchEvent)=>{
  const target=(event.target as Element).closest("button,input");
  const finger=event.changedTouches[0];
  if(!target||!finger||!event.cancelable)return;
  const hit=bar.ownerDocument.elementFromPoint(finger.clientX,finger.clientY);
  if(!target.contains(hit))event.preventDefault();
 };
 bar.addEventListener("touchstart",guard,{passive:false,capture:true});
 return ()=>bar.removeEventListener("touchstart",guard,true);
}

function atBottom(reader:HTMLElement){
  // scrollTop can be fractional even though the two heights are rounded.
  return reader.scrollHeight-reader.clientHeight-reader.scrollTop<=1;
}

function isRotated(reader:HTMLElement){
  const style=reader.ownerDocument.defaultView?.getComputedStyle(reader);
  return style?.getPropertyValue("--reader-rotated").trim()==="1";
}

// Keep one instance per theater. React may re-render while a finger is down.
export function createReaderGestures(){
  let dialogueId:string|undefined;
  let swipe:Swipe|null=null;

  function dialogueRef(stepId:string){
    return (node:HTMLElement|null)=>{
      if(!node||dialogueId===stepId)return;
      dialogueId=stepId;
      node.scrollTop=0;
    };
  }

  function cancelSwipe(){
    if(!swipe)return;
    swipe.doc.removeEventListener("touchstart",cancelSwipe,true);
    swipe=null;
  }

  function scrollTouch(stepId:string|undefined){
    return {
      onTouchStart(e:ReaderTouch){
        cancelSwipe();
        const reader=e.currentTarget;
        if(!stepId||e.touches.length!==1||!atBottom(reader))return;
        if((e.target as Element).closest("button,a,input,select,textarea"))return;
        const finger=e.touches[0],doc=reader.ownerDocument;
        swipe={reader,doc,stepId,finger:finger.identifier,x:finger.clientX,y:finger.clientY,rotated:isRotated(reader)};
        // Document capture has already passed for this touch. A later finger
        // can start and end outside the reader while the first stays still.
        doc.addEventListener("touchstart",cancelSwipe,{capture:true,passive:true});
      },
      onTouchMove(e:ReaderTouch){
        if(swipe&&(e.touches.length!==1||e.touches[0].identifier!==swipe.finger||!atBottom(e.currentTarget)))cancelSwipe();
      },
      onTouchCancel:cancelSwipe,
      onTouchEnd(e:ReaderTouch){
        const start=swipe;
        cancelSwipe();
        if(!start||start.reader!==e.currentTarget||start.stepId!==stepId)return;
        if(e.touches.length||e.changedTouches.length!==1||!atBottom(e.currentTarget))return;
        const finger=e.changedTouches[0];
        if(finger.identifier!==start.finger||start.rotated!==isRotated(e.currentTarget))return;
        const dx=finger.clientX-start.x,dy=finger.clientY-start.y;
        // The portrait reader is rotated 90 degrees clockwise.
        const up=start.rotated?dx:-dy,across=start.rotated?dy:dx;
        if(up<SWIPE_DISTANCE||up<=Math.abs(across))return;
        if(e.cancelable)e.preventDefault();
        return true;
      }
    };
  }

  return {dialogueRef,scrollTouch,cancelSwipe};
}
