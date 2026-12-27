import {choiceForStep} from "../lib/story.mjs";

// Older saves can contain a nested answer without its parent. When equally
// few answers need changing, prefer the path that actually visits that answer.
function better(a,b){
 return !b||a.changes<b.changes||(a.changes===b.changes&&a.matches>b.matches);
}

// A legacy seek could leave the parent on the opposite branch. Only correct
// that answer when the last two choices prove a sibling switch at this merge.
function savedSibling(best,path,decisions,preferred){
 if(!path?.parent||path.parent!==best.parent||best.changes!==0||path.changes!==1)return false;
 const parent=path.parent.id;
 return decisions[parent]===best.decisions[parent]&&decisions[parent]!==path.decisions[parent]&&
  decisions[path.last.id]===preferred&&!best.last.choices.some(option=>option.value===preferred);
}

export function automaticChoice(step,decisions){
 const options=step.choices??[];
 return options.find(option=>option.value===decisions[step.id])?.value??options[0]?.value;
}

/**
 * @param {Record<string,string>} decisions
 * @param {string|null} preferred Active route from a legacy snapshot, when known.
 */
export function routeToStep(steps,index,decisions={},preferred=null){
 let paths=new Map([[null,{decisions,changes:0,matches:0}]]);
 for(let i=0;i<index;i++){
  const step=steps[i];
  if(step.type!=="choice")continue;
  const next=new Map();
  const keep=(route,path)=>{
   if(better(path,next.get(route)))next.set(route,path);
  };
  for(const [route,path] of paths){
   if(step.route&&!step.route.includes(route)){keep(route,path);continue;}
   const answer=decisions[step.id];
   for(const {value} of step.choices){
    const matched=answer===value;
    keep(value,{
     parent:path.last,last:step,
     decisions:matched?path.decisions:{...path.decisions,[step.id]:value},
     changes:path.changes+(matched||answer==null?0:1),
     matches:path.matches+(matched?1:0)
    });
   }
  }
  paths=next;
 }
 let best;
 for(const [choice,path] of paths){
  if(steps[index]?.route&&!steps[index].route.includes(choice))continue;
  if(better(path,best)||(!better(best,path)&&choice===preferred))best={...path,choice};
 }
 if(preferred!=null&&best&&best.choice!==preferred&&steps[index]?.route?.includes(preferred)){
  const saved=paths.get(preferred);
  if(savedSibling(best,saved,decisions,preferred))return {choice:preferred,decisions:saved.decisions};
 }
 // Some source files contain a predicate with no matching decision.
 return best?{choice:best.choice,decisions:best.decisions}:{choice:choiceForStep(steps[index],preferred),decisions};
}

export function readerTranscript(steps,index,decisions){
 let route=null;
 const rows=[];
 for(let i=0;i<=index&&i<steps.length;i++){
  const step=steps[i];
  if(i!==index&&step.route&&!step.route.includes(route))continue;
  if(step.type==="line")rows.push({index:i,step});
  if(step.type==="choice")route=decisions[step.id]??route;
 }
 return rows;
}
