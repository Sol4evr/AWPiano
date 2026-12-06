(()=>{
'use strict';
const $=s=>document.querySelector(s);
const input=$('#scoreFile');
if(!input)return;
input.accept='.musicxml,.xml,.mid,.midi,image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
const status=$('#importStatus');
const drop=$('.import-drop small');
if(drop)drop.textContent='.musicxml / .xml / .mid / .midi / .png / .jpg / .webp';
let pendingFile=null,pendingParsed=null,cvPromise=null;

const panel=document.createElement('div');
panel.id='photoOmrReview';
panel.className='photo-omr-review';
panel.hidden=true;
panel.innerHTML='<div class="photo-omr-card" role="dialog" aria-modal="false" aria-labelledby="photoOmrTitle"><div class="photo-omr-head"><div><strong id="photoOmrTitle">Photo score recognition</strong><small>Runs locally on this device</small></div><button type="button" class="photo-omr-close" aria-label="Close">×</button></div><div class="photo-omr-preview-wrap"><img id="photoOmrPreview" alt="Uploaded sheet music preview"></div><div id="photoOmrProgress" class="photo-omr-progress">Ready to recognise this score.</div><div id="photoOmrSummary" class="photo-omr-summary" hidden></div><div class="photo-omr-actions"><button type="button" id="photoOmrCancel" class="secondary">Cancel</button><button type="button" id="photoOmrRun" class="primary">Recognise score</button><button type="button" id="photoOmrUse" class="primary" hidden>Use recognised score</button></div><p class="photo-omr-note">Best with clean, straight-on printed piano scores. Beta recognition may miss accidentals, ornaments, ties or unusual notation, so check the highlighted notes before relying on it.</p></div>';
document.body.appendChild(panel);

function setImportStatus(t,k='info'){if(status){status.textContent=t;status.dataset.kind=k;}}
function setProgress(t,k='info'){const el=$('#photoOmrProgress');if(el){el.textContent=t;el.dataset.kind=k;}}
function close(){panel.hidden=true;pendingFile=null;pendingParsed=null;const use=$('#photoOmrUse');if(use)use.hidden=true;}
panel.querySelector('.photo-omr-close').addEventListener('click',close);
$('#photoOmrCancel').addEventListener('click',close);

function loadImage(file){
  return new Promise((resolve,reject)=>{
    const img=new Image(),url=URL.createObjectURL(file);
    img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};
    img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('Could not open this image.'))};
    img.src=url;
  });
}
function loadOpenCV(){
  if(window.cv&&window.cv.Mat)return Promise.resolve(window.cv);
  if(cvPromise)return cvPromise;
  cvPromise=new Promise((resolve,reject)=>{
    const s=document.createElement('script');
    s.src='https://docs.opencv.org/4.10.0/opencv.js';
    s.async=true;
    s.onerror=()=>reject(new Error('Unable to load the on-device recognition engine.'));
    s.onload=()=>{
      const wait=()=>{
        if(window.cv&&window.cv.Mat){resolve(window.cv);return}
        if(window.cv&&typeof window.cv.then==='function'){window.cv.then(resolve).catch(reject);return}
        setTimeout(wait,80);
      };
      wait();
    };
    document.head.appendChild(s);
  });
  return cvPromise;
}
function longestRun(arr,minLen=80){
  let best=[0,arr.length-1],bs=-1,s=null;
  for(let i=0;i<=arr.length;i++){
    const v=i<arr.length&&arr[i];
    if(v&&s===null)s=i;
    if((!v||i===arr.length)&&s!==null){const e=i-1,l=e-s+1;if(l>=minLen&&l>bs){best=[s,e];bs=l}s=null}
  }
  return best;
}
function pageCanvas(img){
  const maxW=1400,scale=Math.min(1,maxW/img.naturalWidth),w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
  const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(img,0,0,w,h);
  const d=x.getImageData(0,0,w,h).data,rows=new Array(h).fill(false);
  for(let y=0;y<h;y++){let light=0;for(let xx=0;xx<w;xx+=4){const i=(y*w+xx)*4,l=(d[i]+d[i+1]+d[i+2])/3;if(l>205)light++}rows[y]=light/Math.ceil(w/4)>.62}
  const [y0,y1]=longestRun(rows,Math.max(120,Math.round(h*.18)));
  const pad=Math.max(0,Math.round((y1-y0)*.01)),top=Math.max(0,y0-pad),bottom=Math.min(h-1,y1+pad);
  const out=document.createElement('canvas');out.width=w;out.height=bottom-top+1;out.getContext('2d').drawImage(c,0,top,w,bottom-top+1,0,0,w,bottom-top+1);
  return out;
}
function rowStrength(bin,w,h){
  const a=new Float32Array(h),data=bin.data;
  const x0=Math.round(w*.06),x1=Math.round(w*.94);
  for(let y=0;y<h;y++){let n=0;for(let x=x0;x<x1;x++)if(data[y*w+x])n++;a[y]=n/Math.max(1,x1-x0)}
  return a;
}
function findStaffs(strength,w,h){
  const candidates=[];
  for(let d=5;d<=Math.min(24,Math.floor(h/30));d++){
    for(let y=4;y<h-4*d-4;y++){
      let score=0;
      for(let k=0;k<5;k++){let m=0;for(let q=-2;q<=2;q++)m=Math.max(m,strength[y+k*d+q]||0);score+=m}
      if(score>2.55)candidates.push({top:y,d,score});
    }
  }
  candidates.sort((a,b)=>b.score-a.score);
  const chosen=[];
  for(const c of candidates){
    const center=c.top+2*c.d;
    if(chosen.some(s=>Math.abs((s.top+2*s.d)-center)<Math.max(18,3.8*Math.min(s.d,c.d))))continue;
    chosen.push(c);
    if(chosen.length>=12)break;
  }
  chosen.sort((a,b)=>a.top-b.top);
  return chosen;
}
const LETTERS=['C','D','E','F','G','A','B'];
function diatonicName(n){const oct=Math.floor(n/7),i=((n%7)+7)%7;return LETTERS[i]+oct}
function pitchFor(cy,staff,bass){
  const bottom=staff.top+4*staff.d,steps=Math.round((bottom-cy)/(staff.d/2));
  return diatonicName((bass?(2*7+4):(4*7+2))+steps);
}
function noteheads(cv,bin,staff,bass){
  const y0=Math.max(0,Math.round(staff.top-2.5*staff.d)),y1=Math.min(bin.rows-1,Math.round(staff.top+6.5*staff.d));
  const roi=bin.roi(new cv.Rect(0,y0,bin.cols,y1-y0+1)),clean=roi.clone();
  for(let k=0;k<5;k++){const yy=Math.round(staff.top+k*staff.d-y0);if(yy>=0&&yy<clean.rows)cv.line(clean,new cv.Point(0,yy),new cv.Point(clean.cols-1,yy),new cv.Scalar(0),Math.max(1,Math.round(staff.d*.18)))}
  const opened=new cv.Mat(),kw=Math.max(3,Math.round(staff.d*.52)),kh=Math.max(2,Math.round(staff.d*.32)),kernel=cv.getStructuringElement(cv.MORPH_ELLIPSE,new cv.Size(kw,kh));
  cv.morphologyEx(clean,opened,cv.MORPH_OPEN,kernel);
  const contours=new cv.MatVector(),hier=new cv.Mat();cv.findContours(opened,contours,hier,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE);
  const found=[];
  for(let i=0;i<contours.size();i++){
    const cnt=contours.get(i),r=cv.boundingRect(cnt);cnt.delete();
    const ww=r.width,hh=r.height,area=ww*hh;
    if(ww<staff.d*.48||ww>staff.d*2.2||hh<staff.d*.28||hh>staff.d*1.55||area<staff.d*staff.d*.18)continue;
    const cx=r.x+ww/2,cy=y0+r.y+hh/2;
    if(cx<bin.cols*.09||cx>bin.cols*.97)continue;
    found.push({x:cx,y:cy,note:pitchFor(cy,staff,bass),hand:bass?'L':'R'});
  }
  kernel.delete();opened.delete();clean.delete();roi.delete();contours.delete();hier.delete();
  found.sort((a,b)=>a.x-b.x);
  const out=[];
  for(const n of found){if(out.some(o=>Math.hypot(o.x-n.x,o.y-n.y)<staff.d*.72))continue;out.push(n)}
  return out;
}
function quantBeat(r){if(r<1.55)return .5;if(r<2.55)return 1;if(r<4)return 1.5;return 2}
function buildEvents(staffs,allNotes,name){
  const events=[];
  for(let p=0;p+1<staffs.length;p+=2){
    const a=staffs[p],b=staffs[p+1],notes=allNotes[p].concat(allNotes[p+1]).sort((x,y)=>x.x-y.x),tol=Math.max(a.d,b.d)*1.35,groups=[];
    for(const n of notes){let g=groups[groups.length-1];if(!g||Math.abs(g.x-n.x)>tol){g={x:n.x,notes:[]};groups.push(g)}g.notes.push(n);g.x=g.notes.reduce((s,z)=>s+z.x,0)/g.notes.length}
    const gaps=groups.slice(0,-1).map((g,i)=>groups[i+1].x-g.x).filter(x=>x>tol*.8).sort((x,y)=>x-y),med=gaps.length?gaps[Math.floor(gaps.length/2)]:Math.max(a.d,b.d)*6;
    groups.forEach((g,i)=>{const gap=i<groups.length-1?groups[i+1].x-g.x:med*2;const beats=quantBeat(gap/Math.max(1,med));const notes2=g.notes.map(n=>({note:n.note,hand:n.hand,finger:null}));if(notes2.length)events.push({notes:notes2,beats})});
  }
  return {name:name.replace(/\.[^.]+$/,'')||'Photo score',source:'Photo OMR (Beta)',events,unsupported:0};
}
async function recognise(file){
  setProgress('Loading on-device recognition engine… The first use can take a little longer.');
  const [img,cv]=await Promise.all([loadImage(file),loadOpenCV()]);
  setProgress('Detecting page and piano staves…');
  const canvas=pageCanvas(img),src=cv.imread(canvas),gray=new cv.Mat(),bin=new cv.Mat();
  cv.cvtColor(src,gray,cv.COLOR_RGBA2GRAY);cv.threshold(gray,bin,185,255,cv.THRESH_BINARY_INV);
  const strength=rowStrength(bin,bin.cols,bin.rows),staffs=findStaffs(strength,bin.cols,bin.rows);
  if(staffs.length<2)throw new Error('I could not find a clear piano grand staff. Try a straighter, higher-contrast photo.');
  if(staffs.length%2)staffs.pop();
  setProgress('Reading noteheads and mapping pitches…');
  const all=staffs.map((s,i)=>noteheads(cv,bin,s,i%2===1));
  const parsed=buildEvents(staffs,all,file.name);
  src.delete();gray.delete();bin.delete();
  const noteCount=parsed.events.reduce((sum,e)=>sum+e.notes.length,0),systems=Math.floor(staffs.length/2);
  if(noteCount<4||parsed.events.length<3)throw new Error('Too few notes were recognised reliably. Try cropping to the white score page and retaking the photo straight-on.');
  const avg=noteCount/Math.max(1,staffs.length),confidence=systems>=1&&avg>=3?'Good first pass':'Needs review';
  return {parsed,summary:{systems,staves:staffs.length,notes:noteCount,events:parsed.events.length,confidence}};
}
function openPhoto(file){
  pendingFile=file;pendingParsed=null;panel.hidden=false;
  const img=$('#photoOmrPreview'),url=URL.createObjectURL(file);img.onload=()=>URL.revokeObjectURL(url);img.src=url;
  $('#photoOmrUse').hidden=true;$('#photoOmrSummary').hidden=true;setProgress('Ready to recognise this score.');
}
input.addEventListener('change',e=>{
  const f=e.target.files?.[0];if(!f)return;
  if(/^image\/(png|jpeg|webp)$/i.test(f.type)||/\.(png|jpe?g|webp)$/i.test(f.name)){
    e.stopImmediatePropagation();e.preventDefault();openPhoto(f);
  }
},true);
$('#photoOmrRun').addEventListener('click',async()=>{
  if(!pendingFile)return;
  const run=$('#photoOmrRun');run.disabled=true;
  try{
    const out=await recognise(pendingFile);pendingParsed=out.parsed;
    const s=$('#photoOmrSummary');s.hidden=false;s.innerHTML='<b>'+out.summary.confidence+'</b><span>'+out.summary.systems+' systems • '+out.summary.staves+' staves • '+out.summary.notes+' notes • '+out.summary.events+' playable events</span><small>AWPiano will suggest fingering automatically. Review playback carefully, especially accidentals and rhythm.</small>';
    $('#photoOmrUse').hidden=false;setProgress('Recognition complete. Review the summary, then load it into AWPiano.','ok');
  }catch(err){setProgress(err?.message||'Unable to recognise this score.','error')}
  finally{run.disabled=false}
});
$('#photoOmrUse').addEventListener('click',()=>{
  if(!pendingParsed)return;
  try{
    if(!window.AWPianoImport?.loadParsedSong)throw new Error('The score player is not ready. Reload AWPiano and try again.');
    window.AWPianoImport.loadParsedSong(pendingParsed);setImportStatus('Photo score recognised and loaded. Press Watch Song to hear it and see the hands/keys.','ok');close();$('#importPanel').hidden=true;
  }catch(err){setProgress(err?.message||'Unable to load recognised score.','error')}
});
window.AWPianoPhotoOMR={openPhoto};
})();