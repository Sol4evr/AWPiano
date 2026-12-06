(()=>{
'use strict';
const VALUE='imported-v120';
const COLORS={C:'#ff6fae',D:'#ff9a5f',E:'#ffd65a',F:'#56d7a3',G:'#4ecde0',A:'#6fa6ff',B:'#a77bff'};
const SEMI={C:0,'C#':1,D:2,'D#':3,E:4,'F':5,'F#':6,G:7,'G#':8,A:9,'A#':10,B:11};
const LI={C:0,D:1,E:2,F:3,G:4,A:5,B:6};
const $=s=>document.querySelector(s);
const select=$('#songSelect'),sheet=$('#sheetSvg'),viewport=$('#sheetViewport'),track=$('#sheetTrack'),keyboard=$('#keyboard');
if(!select||!sheet||!viewport||!track||!keyboard)return;
let song=null,active=false,mode='idle',index=0,timer=null,paused=false,audio=null,attempts=0,correct=0,importBpm=82;

function midiOf(note){const m=String(note).match(/^([A-G]#?)(-?\d)$/);if(!m)return null;return 12*(Number(m[2])+1)+SEMI[m[1]];}
function noteFromMidi(n){const names=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];return `${names[((n%12)+12)%12]}${Math.floor(n/12)-1}`;}
function inRange(note){const m=midiOf(note);return m!==null&&m>=48&&m<=83;}
function tempo(){return Math.max(55,Math.min(125,Number($('#tempo')?.value)||importBpm||82));}
function tone(note,beats=1){try{if(!audio)audio=new (window.AudioContext||window.webkitAudioContext)();if(audio.state==='suspended')audio.resume();const m=midiOf(note);if(m===null)return;const o=audio.createOscillator(),g=audio.createGain(),now=audio.currentTime,dur=Math.max(.14,60/tempo()*Math.max(.15,beats)*.82);o.type='triangle';o.frequency.value=440*Math.pow(2,(m-69)/12);g.gain.setValueAtTime(.0001,now);g.gain.exponentialRampToValueAtTime(.10,now+.012);g.gain.exponentialRampToValueAtTime(.0001,now+dur);o.connect(g).connect(audio.destination);o.start(now);o.stop(now+dur+.03);}catch(_){}}
function playChord(ev){ev.notes.forEach(n=>tone(n.note,ev.beats));}
function diatonic(note){const m=note.match(/^([A-G])#?(\d)$/);return +m[2]*7+LI[m[1]];}
function yFor(note){return 128-(diatonic(note)-diatonic('C4'))*8;}
function primary(ev){const right=ev.notes.filter(n=>n.hand==='R').sort((a,b)=>midiOf(a.note)-midiOf(b.note));if(right.length)return right[right.length-1].note;const all=[...ev.notes].sort((a,b)=>midiOf(a.note)-midiOf(b.note));return all[Math.floor((all.length-1)/2)]?.note||'C4';}
function labelFor(ev){return ev.notes.map(n=>n.note.replace(/\d/,'')).join('/');}
function fingerLabel(ev){return ev.notes.map(n=>n.finger).join('+');}

function createImportUI(){
  if($('#importScoreBtn'))return;
  const btn=document.createElement('button');btn.type='button';btn.id='importScoreBtn';btn.className='iconbtn import-score-btn';btn.title='Import sheet music';btn.setAttribute('aria-label','Import sheet music');btn.textContent='＋♫';
  $('#soundBtn')?.before(btn);
  const panel=document.createElement('section');panel.id='importPanel';panel.className='import-panel';panel.hidden=true;panel.innerHTML=`<div class="import-card" role="dialog" aria-modal="false" aria-labelledby="importTitle"><div class="import-head"><div><strong id="importTitle">Import your sheet music</strong><small>MusicXML or MIDI • processed only on this device</small></div><button type="button" id="closeImport" class="import-close" aria-label="Close">×</button></div><label class="import-drop"><input id="scoreFile" type="file" accept=".musicxml,.xml,.mid,.midi,application/xml,audio/midi,audio/x-midi"><span><b>Choose a score</b><small>.musicxml / .xml / .mid / .midi</small></span></label><div id="importStatus" class="import-status" aria-live="polite">For scanned PDF or photo sheet music, export it to MusicXML or MIDI first (for example from MuseScore) so AWPiano can read notes accurately.</div></div>`;
  document.body.appendChild(panel);
  btn.addEventListener('click',()=>{panel.hidden=false;$('#scoreFile')?.focus();});
  $('#closeImport').addEventListener('click',()=>panel.hidden=true);
  $('#scoreFile').addEventListener('change',handleFile);
}
function setStatus(text,kind='info'){const el=$('#importStatus');if(el){el.textContent=text;el.dataset.kind=kind;}}

function xmlText(el,name){return el?.querySelector(name)?.textContent?.trim()||'';}
function xmlPitch(noteEl){const p=noteEl.querySelector('pitch');if(!p)return null;const step=xmlText(p,'step');const octave=xmlText(p,'octave');if(!step||octave==='')return null;const alter=Number(xmlText(p,'alter')||0);let accidental=alter===1?'#':alter===-1?'b':'';if(accidental==='b'){
  const base=midiOf(`${step}${octave}`);return base===null?null:noteFromMidi(base-1);
}return `${step}${accidental}${octave}`;}
function xmlFingering(noteEl){const raw=noteEl.querySelector('notations technical fingering')?.textContent?.trim();const f=Number(raw);return f>=1&&f<=5?f:null;}
function parseMusicXML(text,name){
  const doc=new DOMParser().parseFromString(text,'application/xml');if(doc.querySelector('parsererror'))throw new Error('This MusicXML file could not be parsed.');
  const title=xmlText(doc,'work > work-title')||xmlText(doc,'movement-title')||name.replace(/\.[^.]+$/,'')||'Imported score';
  const tempoNode=doc.querySelector('sound[tempo]');const metro=doc.querySelector('direction-type metronome per-minute');const bpm=Number(tempoNode?.getAttribute('tempo')||metro?.textContent||82);if(Number.isFinite(bpm))importBpm=Math.max(55,Math.min(125,Math.round(bpm)));
  const raw=[];let absolute=0;
  const parts=[...doc.querySelectorAll('score-partwise > part')];
  const targetParts=parts.length?parts:[doc.documentElement];
  targetParts.forEach((part,partIndex)=>{
    let partTime=0,divisions=1;
    [...part.querySelectorAll(':scope > measure')].forEach(measure=>{
      const div=Number(xmlText(measure,'attributes divisions'));if(div>0)divisions=div;
      let cursor=partTime,lastStart=partTime,maxEnd=partTime;
      [...measure.children].forEach(node=>{
        const tag=node.localName;
        if(tag==='backup'){cursor-=Number(xmlText(node,'duration')||0)/divisions;return;}
        if(tag==='forward'){cursor+=Number(xmlText(node,'duration')||0)/divisions;maxEnd=Math.max(maxEnd,cursor);return;}
        if(tag!=='note')return;
        const duration=Math.max(.125,Number(xmlText(node,'duration')||divisions)/divisions);
        const chord=!!node.querySelector(':scope > chord');const start=chord?lastStart:cursor;if(!chord){lastStart=start;cursor+=duration;maxEnd=Math.max(maxEnd,cursor);}
        if(node.querySelector(':scope > rest'))return;
        const pitch=xmlPitch(node);if(!pitch)return;
        const staff=Number(xmlText(node,'staff')||1);const hand=staff>=2?'L':'R';
        raw.push({start,pitch,hand,finger:xmlFingering(node),duration,partIndex});
      });
      partTime=Math.max(partTime,maxEnd);
    });
    absolute=Math.max(absolute,partTime);
  });
  if(!raw.length)throw new Error('No pitched notes were found in this MusicXML score.');
  return buildEvents(raw,title,'MusicXML');
}

function readVar(data,pos){let v=0,b;do{if(pos.i>=data.length)throw new Error('Unexpected end of MIDI file.');b=data[pos.i++];v=(v<<7)|(b&0x7f);}while(b&0x80);return v;}
function parseMIDI(buffer,name){
  const d=new Uint8Array(buffer),dv=new DataView(buffer);const str=(i,n)=>String.fromCharCode(...d.slice(i,i+n));if(str(0,4)!=='MThd')throw new Error('Not a valid MIDI file.');
  const headerLen=dv.getUint32(4),format=dv.getUint16(8),tracks=dv.getUint16(10),division=dv.getUint16(12);if(division&0x8000)throw new Error('SMPTE-time MIDI files are not supported yet.');
  let off=8+headerLen;const raw=[];let firstTempo=null;
  for(let t=0;t<tracks;t++){
    if(str(off,4)!=='MTrk')throw new Error('Invalid MIDI track data.');const len=dv.getUint32(off+4),end=off+8+len;let i=off+8,tick=0,status=0;const on=new Map();
    while(i<end){const p={i};tick+=readVar(d,p);i=p.i;let b=d[i++];if(b<0x80){i--;b=status;}else status=b;
      if(b===0xff){const type=d[i++],pp={i},l=readVar(d,pp);i=pp.i;if(type===0x51&&l===3&&!firstTempo){const us=(d[i]<<16)|(d[i+1]<<8)|d[i+2];firstTempo=Math.round(60000000/us);}i+=l;continue;}
      if(b===0xf0||b===0xf7){const pp={i},l=readVar(d,pp);i=pp.i+l;continue;}
      const cmd=b&0xf0,ch=b&0x0f;if(cmd===0x80||cmd===0x90){const note=d[i++],vel=d[i++],key=`${ch}:${note}`;if(cmd===0x90&&vel>0){on.set(key,{tick,note});}else{const st=on.get(key);if(st){raw.push({start:st.tick/division,pitch:noteFromMidi(st.note),hand:st.note<60?'L':'R',finger:null,duration:Math.max(.125,(tick-st.tick)/division)});on.delete(key);}}continue;}
      const bytes=(cmd===0xc0||cmd===0xd0)?1:2;i+=bytes;
    }off=end;
  }
  if(firstTempo)importBpm=Math.max(55,Math.min(125,firstTempo));if(!raw.length)throw new Error('No note events were found in this MIDI file.');
  return buildEvents(raw,name.replace(/\.[^.]+$/,'')||'Imported MIDI',`MIDI format ${format}`);
}

