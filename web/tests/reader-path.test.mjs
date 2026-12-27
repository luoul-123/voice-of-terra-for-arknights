import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {nextIndex,parseReaderStory,resolveScene} from "../lib/story.mjs";
import {automaticChoice,readerTranscript,routeToStep} from "../pages/reader-path.mjs";

function chapter(part,name){
 const raw=fs.readFileSync(new URL('../pages/public/story/main_'+part+'/'+name+'.txt',import.meta.url),'utf8');
 return parseReaderStory(raw,"obt/main/"+name).steps;
}

test("2-2 seeking across a single answer restores both the scene and the complete backlog",()=>{
 const steps=chapter(2,"level_main_02-02_beg");
 const {choice,decisions}=routeToStep(steps,6);
 assert.equal(choice,"1");
 assert.deepEqual(decisions,{[steps[5].id]:"1"});
 assert.equal(resolveScene(steps,6,decisions).actors[0].key,"char_010_chen_1");
 assert.equal(readerTranscript(steps,7,decisions).at(-2).index,6);
 assert.equal(readerTranscript(steps,55,decisions).length,55);
 assert.deepEqual(routeToStep(steps,55,decisions,choice),{choice,decisions});
});

test("a merged branch keeps a saved answer and an old snapshot can recover the answer from choice",()=>{
 const steps=chapter(7,"level_main_07-01_beg");
 const selected=Object.freeze({[steps[4].id]:"3"});
 assert.equal(routeToStep(steps,17,selected,"1").choice,"3");
 assert.equal(routeToStep(steps,17,{},"3").decisions[steps[4].id],"3");
 // A direct seek to an exclusive line is an explicit change of route.
 const sought=routeToStep(steps,7,selected);
 assert.equal(sought.choice,"2");
 assert.equal(sought.decisions[steps[4].id],"2");
 assert.deepEqual(readerTranscript(steps,17,sought.decisions).map(r=>r.index),[0,1,2,3,7,8,9,17]);
 assert.equal(selected[steps[4].id],"3");
 assert.deepEqual(routeToStep(steps,4).decisions,{});
});

test("7-2 nested answers must come from the selected parent, never the other branch",()=>{
 const steps=chapter(7,"level_main_07-01_beg");
 const {decisions,choice}=routeToStep(steps,59);
 assert.equal(decisions[steps[39].id],"2");
 assert.equal(decisions[steps[46].id],undefined);
 assert.equal(decisions[steps[57].id],"8");
 assert.equal(choice,"8");
 assert.equal(nextIndex(steps,60,choice),63);
 assert.deepEqual(readerTranscript(steps,63,decisions).slice(-6).map(r=>r.index),[54,55,56,59,60,63]);
 assert.equal(routeToStep(steps,63,decisions).choice,"8");
 assert.equal(routeToStep(steps,47,decisions).choice,"4");
});

test("7-2 keeps a saved nested answer even when a legacy seek left its parent undecided",()=>{
 const steps=chapter(7,"level_main_07-01_beg");
 const saved=Object.freeze({[steps[57].id]:"8",[steps[64].id]:"1"});
 const {decisions}=routeToStep(steps,65,saved,"1");
 assert.equal(decisions[steps[39].id],"2");
 assert.deepEqual(readerTranscript(steps,65,decisions).slice(-7).map(r=>r.index),[54,55,56,59,60,63,65]);
 // Explicitly saved parent choices still win over dormant child answers.
 const changed=routeToStep(steps,65,{...saved,[steps[39].id]:"1"});
 assert.equal(changed.decisions[steps[39].id],"1");
});

test("7-2 resumes a legacy cross-branch answer at 064 without inventing the other child",()=>{
 const steps=chapter(7,"level_main_07-01_beg");
 const prefix=routeToStep(steps,39).decisions;
 for(const [answer,lines] of [
  ["4",[48,49]],["5",[50,51,52]],["6",[53,54]],
  ["7",[59]],["8",[60,61]],["9",[62,63]]
 ]){
  const left=answer<"7",child=steps[left?46:57].id;
  const saved=Object.freeze({...prefix,[steps[39].id]:left?"2":"1",[child]:answer});
  const restored=routeToStep(steps,63,saved,answer);
  assert.equal(restored.choice,answer);
  assert.deepEqual(restored.decisions,{...saved,[steps[39].id]:left?"1":"2"});
  const approach=left?[41,42,43,44,45,46]:[55,56,57];
  assert.deepEqual(readerTranscript(steps,63,restored.decisions).filter(r=>r.index>39).map(r=>r.index+1),
   [...approach,...lines,64]);
  assert.deepEqual(routeToStep(steps,63,restored.decisions,answer),restored);
 }
});

test("7-2 only repairs a parent when the active child answer corroborates the snapshot",()=>{
 const steps=chapter(7,"level_main_07-01_beg");
 const saved={[steps[39].id]:"1",[steps[57].id]:"8"};
 assert.equal(routeToStep(steps,63,saved).choice,"4"); // plain seek
 assert.equal(routeToStep(steps,63,saved,"9").choice,"4");
 assert.equal(routeToStep(steps,63,{[steps[39].id]:"1"},"8").choice,"4");
 assert.equal(routeToStep(steps,47,saved,"8").choice,"4"); // exclusive destination
 const later=routeToStep(steps,65,{...saved,[steps[64].id]:"1"},"1");
 assert.equal(later.decisions[steps[39].id],"1");
});

test("reused option numbers cannot identify a sibling branch",()=>{
 const steps=parseReaderStory(`[Decision(options="A;B",values="1;2")]
[Predicate(references="1")]
[Decision(options="C;D",values="3;4")]
[Predicate(references="2")]
[Decision(options="E;F",values="4;5")]
[Predicate(references="3;4;5")]
end`,"reuse").steps;
 const saved={[steps[0].id]:"2",[steps[1].id]:"4",[steps[2].id]:"5"};
 assert.deepEqual(routeToStep(steps,3,saved,"4"),{choice:"5",decisions:saved});
});

test("countdowns reuse valid answers after seeking back, otherwise use the first option",()=>{
 const step=chapter(7,"level_main_07-01_beg")[4];
 assert.equal(automaticChoice(step,{[step.id]:"3"}),"3");
 assert.equal(automaticChoice(step,{[step.id]:"4"}),"1");
 assert.equal(automaticChoice(step,{}),"1");
});
