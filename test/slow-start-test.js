/* The failure seen in the real browser: the engine accepts the utterance and
   reports speaking/pending, but takes a long time to actually start (a macOS
   voice loading for the first time). A watchdog that cancels on a timer alone
   destroys this speech and produces permanent silence. */
const fs = require('fs'), path = require('path');
const SRC = path.join(process.env.HOME, 'Desktop/Neo/js/core.js');
const START_DELAY = Number(process.env.START_DELAY || 1800);

let spoken = [], cancels = 0;
class Utt { constructor(t){ this.text=t; } }
class Synth {
  constructor(){ this.speaking=false; this.pending=false; this.paused=false; this.current=null; }
  getVoices(){ return [{name:'Samantha',lang:'en-US',localService:true}]; }
  addEventListener(){}
  cancel(){ cancels++; this.speaking=false; this.pending=false; this.current=null; }
  resume(){}
  speak(u){
    this.current=u; this.pending=true; this.speaking=true;   // engine says it is working
    setTimeout(()=>{                                          // ...but starts late
      if(this.current!==u) return;
      this.pending=false; spoken.push(u.text);
      if(u.onstart) u.onstart();
      setTimeout(()=>{ if(this.current!==u) return; this.speaking=false; this.current=null;
        if(u.onend) u.onend(); }, 250);
    }, START_DELAY);
  }
}
const synth = new Synth();
global.window={speechSynthesis:synth,SpeechSynthesisUtterance:Utt};
global.speechSynthesis=synth; global.SpeechSynthesisUtterance=Utt;
global.document={hidden:false,addEventListener(){},dispatchEvent(){},body:{appendChild(){}},
  createElement:()=>({style:{},classList:{add(){}},appendChild(){},remove(){},addEventListener(){},setAttribute(){}}),
  getElementById:()=>null};
global.localStorage={getItem:()=>null,setItem(){}};
global.CustomEvent=class{constructor(n){this.type=n}};
const Voice=(0,eval)(fs.readFileSync(SRC,'utf8')+';Voice');
(async()=>{
  Voice.init(); Voice._activated=true;
  console.log(`engine takes ${START_DELAY}ms to start speaking\n`);
  await Voice.say('climb');
  const ok = spoken.includes('climb');
  console.log((ok?'  PASS  ':'  FAIL  ')+'slow-starting speech is left alone   -> spoken='+JSON.stringify(spoken)+', cancels='+cancels);
  process.exit(ok?0:1);
})();
