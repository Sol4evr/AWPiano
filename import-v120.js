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
