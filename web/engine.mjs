export const pitchName = p => ['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][p%12]+(Math.floor(p/12)-1);
export class WaitEngine {
 constructor(lesson,onAdvance=()=>{}) { this.lesson=lesson; this.onAdvance=onAdvance; this.reset(); }
 reset(){this.index=0;this.held=new Set();this.newNotes=new Set();this.clicked=new Set();this.correct=0;this.errors=0;this.done=false;this.skipRests();this.visibleIndex=this.index;}
 get event(){return this.lesson.events[this.index];}
 skipRests(){while(this.event && !this.event.pitches.length)this.index++;if(!this.event)this.done=true;}
 // Scoring can accept the next strike while the current key is still down.
 showTarget(){
  if(this.done||this.visibleIndex===this.index)return;
  this.visibleIndex=this.index;
  this.onAdvance(this.visibleIndex);
 }
 input(p,down,mouse=false){
  if(this.done)return;
  if(!down){
   this.held.delete(p);
   this.newNotes.delete(p);
   const shown=this.lesson.events[this.visibleIndex];
   if(!shown.pitches.some(n=>this.held.has(n)))this.showTarget();
   return;
  }
  if(this.held.has(p))return;
  this.held.add(p);
  const target=this.event.pitches;
  if(!target.includes(p)){this.errors++;return 'wrong';}
  this.showTarget(); // Legato: a new correct attack takes focus immediately.
  // Only a mouse can accumulate separate clicks within this one event.
  (mouse ? this.clicked : this.newNotes).add(p);
  if(!target.every(n=>this.clicked.has(n)||this.newNotes.has(n)))return 'partial';
  this.correct+=target.length;
  this.index++;
  this.newNotes.clear();
  this.clicked.clear();
  this.skipRests();
  return 'correct';
 }
 result(){return {pitch:Math.round(100*this.correct/Math.max(1,this.correct+this.errors)),correct:this.correct,errors:this.errors,complete:this.done};}
}
// Two staves may share a key. Hold the longer voice until the next strike.
export function playableNotes(notes){
 const result=[], last=new Map();
 for(const note of notes.filter(n=>n.pitch!==null).sort((a,b)=>a.tick-b.tick)){
  const prior=last.get(note.pitch);
  if(prior?.tick===note.tick){
   prior.duration=Math.max(prior.duration,note.duration);
   continue;
  }
  if(prior)prior.duration=Math.min(prior.duration,note.tick-prior.tick);
  const copy={...note};
  last.set(note.pitch,copy);
  result.push(copy);
 }
 return result;
}

export class RealEngine {
 constructor(lesson,bpm){this.lesson=lesson;this.bpm=bpm;this.targets=playableNotes(lesson.notes).map(n=>({...n,hit:false,release:null,onset:null}));this.active=new Map();this.extra=0;this.duration=60000/bpm/4;this.tolerance=Math.max(100,Math.min(250,60000/bpm*(lesson.stage<5?.32:.22)));}
 input(p,down,ms){if(down){if(this.active.has(p))return;let candidates=this.targets.filter(n=>!n.hit&&n.pitch===p&&Math.abs(n.tick*this.duration-ms)<=this.tolerance).sort((a,b)=>Math.abs(a.tick*this.duration-ms)-Math.abs(b.tick*this.duration-ms));let target=candidates[0];if(target){target.hit=true;target.onset=ms;this.active.set(p,target);}else{this.extra++;this.active.set(p,null);}}else if(this.active.has(p)){let t=this.active.get(p);if(t)t.release=ms;this.active.delete(p);}}
 index(ms){let tick=Math.max(0,ms/this.duration),idx=0;while(idx+1<this.lesson.events.length&&this.lesson.events[idx+1].tick<=tick)idx++;return idx;}
 finish(ms){for(let t of this.active.values())if(t)t.release=ms;this.active.clear();let hits=this.targets.filter(n=>n.hit),timing=hits.reduce((sum,n)=>sum+Math.max(0,1-Math.abs(n.onset-n.tick*this.duration)/this.tolerance),0),durations=hits.filter(n=>n.release!==null).reduce((sum,n)=>sum+Math.max(0,1-Math.abs(n.release-n.onset-n.duration*this.duration)/(n.duration*this.duration)),0);let groups=this.lesson.events.filter(e=>e.pitches.length>1);let chords=groups.filter(e=>e.pitches.every(p=>this.targets.some(n=>n.tick===e.tick&&n.pitch===p&&n.hit))).length;return {pitch:Math.round(100*hits.length/Math.max(1,this.targets.length+this.extra)),timing:Math.round(100*timing/Math.max(1,this.targets.length)),rhythm:Math.round(100*durations/Math.max(1,this.targets.length)),chords:groups.length?Math.round(100*chords/groups.length):null,correct:hits.length,errors:this.targets.length-hits.length+this.extra,complete:true};}
}
export function midiMessage(bytes){let [status,p,v]=bytes;let type=status&240;if(type===144)return {kind:v?'on':'off',pitch:p,velocity:v};if(type===128)return {kind:'off',pitch:p,velocity:v};if(type===176&&p===64)return {kind:'pedal',down:v>=64};return null;}
