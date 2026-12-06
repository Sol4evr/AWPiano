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
  const panel=document.createElement('section');panel.id='importPanel';panel.className='import-panel';panel.hidden=true;panel.innerHTML=`<div class="import-card" role="dialog" aria-modal="false" aria-labelledby="importTitle"><div class="import-head"><div><strong id="importTitle">Import your sheet music</strong><small>MusicXML, MIDI or photo • processed only on this device</small></div><button type="button" id="closeImport" class="import-close" aria-label="Close">×</button></div><label class="import-drop"><input id="scoreFile" type="file" accept=".musicxml,.xml,.mid,.midi,.png,.jpg,.jpeg,.webp,application/xml,audio/midi,audio/x-midi,image/png,image/jpeg,image/webp"><span><b>Choose a score</b><small>.musicxml / .xml / .mid / .midi / photo</small></span></label><div id="importStatus" class="import-status" aria-live="polite">Choose MusicXML/MIDI for the most accurate import, or select a clean JPG/PNG/WebP photo for on-device Photo OMR (Beta).</div></div>`;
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

function suggestSequential(events){
  const prev={L:null,R:null};
  events.forEach(ev=>{
    for(const hand of ['L','R']){
      const ns=ev.notes.filter(n=>n.hand===hand).sort((a,b)=>midiOf(a.note)-midiOf(b.note));if(!ns.length)continue;
      if(ns.length>1){const count=Math.min(5,ns.length);ns.forEach((n,j)=>{if(!n.finger)n.finger=hand==='R'?Math.min(5,j+1):Math.max(1,5-j);});prev[hand]={m:midiOf(ns[Math.floor(ns.length/2)].note),f:ns[Math.floor(ns.length/2)].finger};continue;}
      const n=ns[0],m=midiOf(n.note);if(n.finger){prev[hand]={m,f:n.finger};continue;}
      const p=prev[hand];if(!p){n.finger=3;}else{const delta=m-p.m;if(delta===0)n.finger=p.f;else{const step=Math.min(2,Math.max(1,Math.round(Math.abs(delta)/2)));let f=p.f+(delta>0?step:-step)*(hand==='R'?1:-1);if(f<1||f>5)f=hand==='R'?(delta>0?1:5):(delta>0?5:1);n.finger=Math.max(1,Math.min(5,f));}}prev[hand]={m,f:n.finger};
    }
  });
}
function buildEvents(raw,title,source){
  raw.sort((a,b)=>a.start-b.start||midiOf(a.pitch)-midiOf(b.pitch));const groups=[];const eps=.015;
  raw.forEach(n=>{let g=groups[groups.length-1];if(!g||Math.abs(g.start-n.start)>eps){g={start:n.start,notes:[],duration:n.duration};groups.push(g);}g.notes.push({note:n.pitch,hand:n.hand,finger:n.finger});g.duration=Math.max(g.duration,n.duration);});
  const events=groups.map((g,i)=>{const next=groups[i+1];const gap=next?Math.max(.125,next.start-g.start):g.duration;return {notes:g.notes,beats:Math.max(.125,Math.min(8,gap))};});
  const unsupported=events.flatMap(e=>e.notes).filter(n=>!inRange(n.note));const kept=events.map(e=>({...e,notes:e.notes.filter(n=>inRange(n.note))})).filter(e=>e.notes.length);
  if(!kept.length)throw new Error('The score is outside AWPiano’s current C3–B5 keyboard range.');suggestSequential(kept);
  return {name:title,source,events:kept,unsupported:unsupported.length};
}

async function handleFile(e){
  const file=e.target.files?.[0];if(!file)return;setStatus('Reading score…');
  try{
    const lower=file.name.toLowerCase();let parsed;
    if(lower.endsWith('.mid')||lower.endsWith('.midi'))parsed=parseMIDI(await file.arrayBuffer(),file.name);
    else if(lower.endsWith('.musicxml')||lower.endsWith('.xml'))parsed=parseMusicXML(await file.text(),file.name);
    else throw new Error('Please choose a MusicXML (.musicxml/.xml) or MIDI (.mid/.midi) file.');
    song=parsed;activateImportedSong();const extra=parsed.unsupported?` ${parsed.unsupported} note${parsed.unsupported===1?' was':'s were'} outside C3–B5 and omitted.`:'';setStatus(`Loaded “${parsed.name}” — ${parsed.events.length} playable events.${extra} Fingering is ${parsed.source==='MusicXML'?'preserved where supplied; otherwise suggested':'suggested automatically'}.`,'ok');
    $('#importPanel').hidden=true;
  }catch(err){setStatus(err?.message||'Unable to read this score.','error');}
}
function addImportedOption(){let o=select.querySelector(`option[value="${VALUE}"]`);if(!o){o=document.createElement('option');o.value=VALUE;select.appendChild(o);}o.textContent=song?`My score: ${song.name}`:'My imported score';}
function activateImportedSong(){addImportedOption();select.value=VALUE;active=true;index=0;mode='idle';attempts=0;correct=0;clearTimeout(timer);renderSongCard();updateUI();const tempoEl=$('#tempo');if(tempoEl){tempoEl.value=String(importBpm);$('#tempoLabel').textContent=String(importBpm);}select.dispatchEvent(new Event('change',{bubbles:true}));}
function renderSongCard(){const list=$('#songList');if(!list||!song)return;let b=list.querySelector('[data-imported-v120]');if(!b){b=document.createElement('button');b.type='button';b.dataset.importedV120='1';list.appendChild(b);}b.className='song-item active';b.innerHTML=`<span class="song-icon">📄</span><span><b>${escapeHtml(song.name)}</b><small>${song.events.length} events • imported</small></span><span class="level">My score</span>`;b.onclick=()=>activateImportedSong();}
function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function current(){return song?.events||[];}
function renderSheet(){if(!song)return;const events=current(),spacing=68,start=110,w=Math.max(viewport.clientWidth||900,start+events.length*spacing+180),h=230;sheet.setAttribute('viewBox',`0 0 ${w} ${h}`);sheet.setAttribute('width',w);sheet.setAttribute('height',h);let s='';[62,78,94,110,126].forEach(y=>s+=`<line class="staff-line" x1="32" y1="${y}" x2="${w-20}" y2="${y}"/>`);s+=`<text class="clef" x="42" y="111">𝄞</text>`;events.forEach((ev,i)=>{const note=primary(ev),x=start+i*spacing,y=yFor(note),state=i<index?'played':i===index&&mode!=='idle'?'current':'upcoming';if(i%4===0&&i>0)s+=`<line class="bar-line" x1="${x-34}" y1="62" x2="${x-34}" y2="126"/>`;if(state==='current')s+=`<circle class="current-halo" cx="${x}" cy="${y}" r="22"/>`;if(state==='played')s+=`<circle class="played-ring" cx="${x}" cy="${y}" r="17"/>`;const cls=state==='played'?'note-played':state==='current'?'note-current':'note-upcoming';s+=`<ellipse data-i="${i}" class="${cls}" cx="${x}" cy="${y}" rx="11" ry="8" transform="rotate(-18 ${x} ${y})" fill="${COLORS[note[0]]}"/>`;s+=`<line class="stem" x1="${x+8}" y1="${y}" x2="${x+8}" y2="${y-34}"/>`;s+=`<circle class="finger-badge-svg" cx="${x}" cy="${y-48}" r="10"/><text class="finger-text-svg imported-finger" x="${x}" y="${y-44}" text-anchor="middle">${fingerLabel(ev)}</text>`;s+=`<text class="note-name-svg" x="${x}" y="190" text-anchor="middle">${labelFor(ev)}</text>`;});sheet.innerHTML=s;}
function clearKeys(){keyboard.querySelectorAll('.active,.keypulse,.repeat-strike').forEach(k=>k.classList.remove('active','keypulse','repeat-strike'));}
function pulseKeys(ev,hold=210){clearKeys();ev.notes.forEach(n=>{const k=keyboard.querySelector(`[data-note="${CSS.escape(n.note)}"]`);if(!k)return;k.classList.remove('keypulse');void k.offsetWidth;k.classList.add('active','keypulse');setTimeout(()=>{k.classList.remove('keypulse');if(mode!=='practice')k.classList.remove('active');},hold);});}
function showHands(ev){const hands={L:$('#leftHand'),R:$('#rightHand')};Object.values(hands).forEach(h=>{if(!h)return;h.classList.remove('press','repeat-cue');h.classList.add('dim');h.querySelectorAll('.finger').forEach(f=>f.classList.remove('active'));});for(const hand of ['L','R']){const notes=ev.notes.filter(n=>n.hand===hand);if(!notes.length)continue;const h=hands[hand];if(!h)continue;h.classList.remove('dim');h.style.setProperty('--activeNoteColor',COLORS[notes[0].note[0]]||'#7c4dff');notes.forEach(n=>{const f=h.querySelector(`.f${n.finger}`);if(f){f.classList.add('active');f.style.setProperty('--activeNoteColor',COLORS[n.note[0]]||'#7c4dff');}});void h.offsetWidth;h.classList.add('press');}}
function updateUI(){if(!song)return;$('#songTitle').textContent=song.name;$('#songSubtitle').textContent=`Imported ${song.source} • ${song.events.length} events • suggested fingering where needed`;$('#progressText').textContent=`${Math.min(index,current().length)} / ${current().length}`;$('#progressFill').style.width=`${current().length?Math.min(100,index/current().length*100):0}%`;const acc=attempts?Math.round(correct/attempts*100):0;$('#scoreNum').textContent=String(correct*100);$('#accuracy').textContent=attempts?`${acc}%`:'—';renderSheet();}
function cueText(ev){return ev.notes.map(n=>`${n.note.replace(/\d/,'')} ${n.hand==='L'?'LH':'RH'} finger ${n.finger}`).join(' + ');}
function playCurrent(){if(index>=current().length){finish();return;}const ev=current()[index];renderSheet();pulseKeys(ev);showHands(ev);playChord(ev);$('#feedback').textContent=cueText(ev);const delay=Math.max(150,60000/tempo()*ev.beats);timer=setTimeout(()=>{if(paused)return;index++;updateUI();playCurrent();},delay);}
function startWatch(){clearTimeout(timer);mode='watch';paused=false;index=0;attempts=0;correct=0;$('#pauseBtn').disabled=false;updateUI();playCurrent();}
function startPractice(){clearTimeout(timer);mode='practice';paused=false;index=0;attempts=0;correct=0;$('#pauseBtn').disabled=true;updateUI();const ev=current()[0];if(ev){pulseKeys(ev,9999);showHands(ev);$('#feedback').textContent=`Play: ${cueText(ev)}`;}}
function finish(){clearTimeout(timer);mode='idle';paused=false;index=current().length;clearKeys();updateUI();$('#feedback').textContent='Imported song complete! 🎉';$('#pauseBtn').disabled=true;}
function reset(){clearTimeout(timer);mode='idle';paused=false;index=0;attempts=0;correct=0;clearKeys();updateUI();$('#pauseBtn').disabled=true;$('#feedback').textContent='Imported score ready — press Watch Song or Start Practice.';}
function practicePress(note){if(mode!=='practice'||index>=current().length)return;attempts++;const ev=current()[index],wanted=ev.notes.map(n=>n.note);if(wanted.includes(note)){correct++;tone(note,.35);const k=keyboard.querySelector(`[data-note="${CSS.escape(note)}"]`);k?.classList.add('active');const remaining=wanted.filter(n=>!keyboard.querySelector(`[data-note="${CSS.escape(n)}"]`)?.dataset.hit);k&&(k.dataset.hit='1');const all=wanted.every(n=>keyboard.querySelector(`[data-note="${CSS.escape(n)}"]`)?.dataset.hit==='1');if(all){wanted.forEach(n=>{const x=keyboard.querySelector(`[data-note="${CSS.escape(n)}"]`);if(x)delete x.dataset.hit;});index++;if(index>=current().length){finish();return;}updateUI();const next=current()[index];pulseKeys(next,9999);showHands(next);$('#feedback').textContent=`Play: ${cueText(next)}`;}}else{$('#feedback').textContent=`Try again — ${cueText(ev)}`;}$('#scoreNum').textContent=String(correct*100);$('#accuracy').textContent=`${Math.round(correct/attempts*100)}%`;}

createImportUI();
document.addEventListener('change',e=>{if(e.target!==select)return;if(select.value===VALUE&&song){e.stopImmediatePropagation();active=true;renderSongCard();updateUI();}else if(active){active=false;clearTimeout(timer);document.querySelector('[data-imported-v120]')?.classList.remove('active');}},true);
document.addEventListener('click',e=>{if(!active)return;const id=e.target?.id;if(!['watchBtn','practiceBtn','pauseBtn','resetBtn'].includes(id))return;e.preventDefault();e.stopImmediatePropagation();if(id==='watchBtn')startWatch();else if(id==='practiceBtn')startPractice();else if(id==='resetBtn')reset();else if(id==='pauseBtn'&&mode==='watch'){paused=!paused;clearTimeout(timer);e.target.textContent=paused?'▶ Resume':'⏸ Pause';if(!paused)playCurrent();}},true);
document.addEventListener('pointerdown',e=>{if(!active||mode!=='practice')return;const k=e.target.closest?.('[data-note]');if(!k)return;e.preventDefault();e.stopImmediatePropagation();practicePress(k.dataset.note);},true);
window.AWPianoImport={loadParsedSong(parsed){if(!parsed||!Array.isArray(parsed.events)||!parsed.events.length)throw new Error('Recognized score has no playable events.');song=parsed;activateImportedSong();setStatus(`Loaded “${parsed.name}” — ${parsed.events.length} playable events. Fingering is suggested automatically where needed.`,'ok');return {events:parsed.events.length};}};
})();
