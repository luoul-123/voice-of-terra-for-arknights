import {useEffectEvent,useLayoutEffect,useRef,useState} from "react";

const DURATION=3000;

// Both the choice prompt and the section outro use a three-second countdown.
// Freeze the remaining milliseconds across pauses instead of starting over.
type CountdownProps={paused:boolean;finish:()=>void;resetOnInput?:boolean};
export function ReaderCountdown({paused,finish,resetOnInput=false}:CountdownProps){
 const remaining=useRef(DURATION);
 const [seconds,setSeconds]=useState(3);
 const onFinish=useEffectEvent(finish);

 useLayoutEffect(()=>{
  if(paused)return;
  let deadline=performance.now()+remaining.current;
  let timer:number;
  const tick=()=>{
   const left=deadline-performance.now();
   if(left<=0){onFinish();return;}
   setSeconds(Math.ceil(left/1000));
   timer=window.setTimeout(tick,Math.ceil(left%1000||1000));
  };
  const reset=(event:Event)=>{
   // Pausing from the bottom bar must not reset the outro first.
   if(event.target instanceof Element&&event.target.closest(".auto-button"))return;
   if(event instanceof KeyboardEvent&&event.key.toLowerCase()==="a")return;
   deadline=performance.now()+DURATION;
   setSeconds(3);
  };
  timer=window.setTimeout(tick,0);
  if(resetOnInput){
   window.addEventListener("pointerdown",reset);
   window.addEventListener("keydown",reset);
  }
  return ()=>{
   clearTimeout(timer);
   remaining.current=Math.max(0,deadline-performance.now());
   window.removeEventListener("pointerdown",reset);
   window.removeEventListener("keydown",reset);
  };
 },[paused,resetOnInput]);
 return seconds;
}
