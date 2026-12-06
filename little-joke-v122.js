(()=>{
'use strict';
const $=s=>document.querySelector(s);
const COLORS={C:'#ff6fae',D:'#ff9a5f',E:'#ffd65a',F:'#56d7a3',G:'#4ecde0',A:'#6fa6ff',B:'#a77bff'};
const N=(note,hand,finger)=>({note,hand,finger});
const E=(rh,lh,beats=.5)=>({notes:[N(rh[0],'R',rh[1]),N(lh[0],'L',lh[1])],beats});
const events=[
  // m1
  E(['C5',1],['G4',5]),E(['E5',3],['B4',3]),E(['G5',5],['D5',1]),E(['F5',4],['C5',2]),
  // m2
  E(['E5',3],['B4',3]),E(['G5',5],['D5',1]),E(['F5',4],['C5',2]),E(['E5',3],['B4',3]),
  // m3
  E(['D5',2],['A4',5]),E(['F5',4],['C5',3]),E(['E5',3],['B4',4]),E(['D5',2],['A4',5]),
  // m4
  E(['C5',1],['G4',5]),E(['E5',3],['B4',3]),E(['D5',2],['A4',4]),E(['E5',3],['B4',3]),
  // m5
  E(['C5',1],['E4',5]),E(['E5',3],['G4',3]),E(['G5',5],['B4',1]),E(['F5',4],['A4',2]),
  // m6
  E(['E5',3],['G4',5]),E(['G5',5],['B4',3]),E(['F5',4],['A4',4]),E(['E5',3],['G4',5]),
  // m7
  E(['D5',2],['F4',5]),E(['F5',4],['A4',3]),E(['E5',3],['G4',4]),E(['D5',2],['F4',5]),
  // m8
  E(['C5',1],['E4',5],1),E(['E5',3],['G4',3],1),
  // m9
  E(['B4',1],['D4',5]),E(['D5',3],['F4',3]),E(['F5',5],['A4',1]),E(['D5',3],['F4',3]),
  // m10
  E(['B4',1],['D4',5]),E(['D5',3],['F4',3]),E(['F5',5],['A4',1]),E(['D5',3],['F4',3]),
  // m11
  E(['A4',1],['C4',5]),E(['C5',3],['E4',3]),E(['E5',5],['G4',1]),E(['C5',3],['E4',3]),
  // m12
  E(['A4',1],['C4',5]),E(['C5',3],['E4',3]),E(['E5',5],['G4',1]),E(['C5',3],['E4',3]),
  // m13
  E(['G4',1],['B3',5]),E(['B4',3],['D4',3]),E(['D5',5],['F4',1]),E(['B4',3],['D4',3]),
  // m14
  E(['G4',1],['B3',5]),E(['B4',3],['D4',3]),E(['D5',5],['F4',1]),E(['B4',3],['D4',3]),
  // m15
  E(['C5',4],['E4',2],1),E(['C5',4],['D4',3],1),
  // m16
  E(['C5',4],['C4',4],2)
];
const score={
  name:'A Little Joke',
  source:'Photo transcription • Kabalevsky Op. 39 No. 6 • ♩ = 70',
  events,
  unsupported:0
};
const SELECT_VALUE='little-joke-v122';
function loadLittleJoke(){
  if(!window.AWPianoImport?.loadParsedSong){alert('AWPiano score player is still loading. Please try again.');return;}
  window.AWPianoImport.loadParsedSong(score);
  const tempo=$('#tempo'),label=$('#tempoLabel'); if(tempo){tempo.value='70'; if(label)label.textContent='70'; tempo.dispatchEvent(new Event('input',{bubbles:true}));}
  setTimeout(()=>{
    const imported=$('#songSelect')?.querySelector('option[value="imported-v120"]'); if(imported)imported.textContent='A Little Joke';
    const card=document.querySelector('[data-imported-v120]');
    if(card){card.innerHTML='<span class="song-icon">🎼</span><span><b>A Little Joke</b><small>16 measures • two hands • ♩ = 70</small></span><span class="level">Loaded</span>';}
    const subtitle=$('#songSubtitle'); if(subtitle)subtitle.textContent='Kabalevsky Op. 39 No. 6 • ingested from your supplied score • two hands • ♩ = 70';
    const feedback=$('#feedback'); if(feedback)feedback.textContent='A Little Joke is loaded — press Watch Song to hear it and see both hands, fingers and keys.';
  },0);
}
function ensureDropdownOption(){
  const sel=$('#songSelect'); if(!sel)return;
  if(!sel.querySelector('option[value="'+SELECT_VALUE+'"]')){
    const o=document.createElement('option');o.value=SELECT_VALUE;o.textContent='A Little Joke';sel.appendChild(o);
  }
}
function addCard(){
  const list=$('#songList'); if(!list||list.querySelector('[data-little-joke-v122]')){ensureDropdownOption();return;}
  const b=document.createElement('button');
  b.type='button'; b.className='song-item'; b.dataset.littleJokeV122='1';
  b.innerHTML='<span class="song-icon">🎼</span><span><b>A Little Joke</b><small>16 measures • ingested from your score image</small></span><span class="level">Two hands</span>';
  b.addEventListener('click',loadLittleJoke);
  list.appendChild(b);ensureDropdownOption();
}
const obs=new MutationObserver(addCard);
const list=$('#songList'); if(list){obs.observe(list,{childList:true}); addCard();}
const sel=$('#songSelect');
if(sel){
  new MutationObserver(()=>queueMicrotask(ensureDropdownOption)).observe(sel,{childList:true});
  document.addEventListener('change',e=>{
    if(e.target!==sel||sel.value!==SELECT_VALUE)return;
    e.preventDefault();e.stopImmediatePropagation();loadLittleJoke();
  },true);
  ensureDropdownOption();
}
window.addEventListener('load',()=>{addCard();ensureDropdownOption();},{once:true});
window.AWPianoLittleJoke=score;
})();