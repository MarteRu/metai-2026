'use strict';
const API='https://isvkwwbqhxffkblqomgh.supabase.co';
// Viešas raktas: duomenys pasiekiami tik per žaidimo funkcijas, ne tiesiogiai.
const KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imlzdmt3d2JxaHhmZmtibHFvbWdoIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg3MTQwNDYsImV4cCI6MjExNDI5MDA0Nn0.rQfDz3OJohaYjL3eLXanuvhBUTkh7UeQqu-T5xrPKeg';
const HEAD={apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json'};

const QUESTIONS=[
  {short:'Metų daina',text:'Kokia daina geriausiai apibūdina tavo 2026-uosius?',hint:'Atlikėjas arba dainos pavadinimas',color:'#c5a3ff',song:true},
  {short:'Metų nuotrauka',text:'Kuri nuotrauka geriausiai atspindi tavo metus?',hint:'Ieškoti, pvz., roller coaster',color:'#ffb13d',photo:true},
  {short:'Metų filmas',text:'Jei tavo metai būtų filmas ar serialas, koks?',hint:'Pvz., „Mission: Impossible“, nes…',color:'#ff7a5c'},
  {short:'Metų gėda',text:'Koks buvo absurdiškiausias ar gėdingiausias metų momentas?',hint:'Kuo keisčiau, tuo geriau',color:'#dcff4f'},
  {short:'Pirmas kartas',text:'Ką šiemet padarei pirmą kartą gyvenime?',hint:'Didelis ar mažas, svarbu – pirmas',color:'#ff9bd2'},
  {short:'2027-ųjų pažadas',text:'Ką 2027-aisiais padarysi, nors niekas tuo netiki?',hint:'Užrašyta – vadinasi, pažadėta',color:'#6fd6ff'}
];
const EMOJI=['🥂','🪩','🦊','🐙','🦄','🐸','🦖','🐝','🦩','🐼','🦉','🐳','🍕','🌶️','🥑','🍩','👽','🤖','👑','🔥'];

const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const https=u=>/^https:\/\//.test(u||'')?esc(u):'';
const pl=(n,one,few,many)=>n%10===1&&n%100!==11?one:(n%10>=2&&(n%100<10||n%100>=20)?few:many);
const points=p=>p.correct*100+p.fooled*50;
const ranked=ps=>[...ps].sort((a,b)=>points(b)-points(a));
const place=(ps,p)=>1+ps.filter(x=>points(x)>points(p)).length;
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};

async function rpc(fn,args={}){
  const r=await fetch(API+'/rest/v1/rpc/'+fn,{method:'POST',headers:HEAD,body:JSON.stringify(args),signal:AbortSignal.timeout(9000)});
  const t=await r.text(),d=t?JSON.parse(t):null;
  if(!r.ok)throw new Error(d?.message||'ERR');
  return d;
}
async function songApi(params){
  const r=await fetch(API+'/functions/v1/songs?'+new URLSearchParams(params),{headers:HEAD,signal:AbortSignal.timeout(8000)});
  if(!r.ok)throw new Error('SONG');
  return r.json();
}
async function findSongs(q){
  const m=q.match(/open\.spotify\.com\/(?:intl-\w+\/)?track\/([A-Za-z0-9]+)/);
  if(m)return [await songApi({spotify:m[1]})];
  try{return await songApi({q})}catch{
    const r=await fetch('https://itunes.apple.com/search?'+new URLSearchParams({term:q,entity:'song',limit:6,country:'LT'}));
    return (await r.json()).results.map(t=>({title:t.trackName,artist:t.artistName,cover:(t.artworkUrl100||'').replace('100x100','400x400'),preview:t.previewUrl||''}));
  }
}
const spotifyUrl=(song,text)=>/^[A-Za-z0-9]+$/.test(song?.spotify||'')?'https://open.spotify.com/track/'+song.spotify
  :'https://open.spotify.com/search/'+encodeURIComponent(song?song.artist+' '+song.title:text);

// Nuotrauka saugoma kaip „w:a/ab/Failas.jpg“ (Wikimedia Commons), „p:123“ (Picsum) arba „u:<id>“ (įkelta žaidėjo); adresą visada sudarome patys.
const NOCAP='Nuotrauka';
function photoUrl(p,w){
  let m=/^p:(\d{1,5})$/.exec(p||'');if(m)return `https://picsum.photos/id/${m[1]}/${w}/${Math.round(w*2/3)}`;
  m=/^w:([0-9a-f]\/[0-9a-f]{2})\/([^\/]+)$/.exec(p||'');if(!m)return '';
  const n=encodeURIComponent(m[2]).replace(/'/g,'%27');return `https://upload.wikimedia.org/wikipedia/commons/thumb/${m[1]}/${n}/${w}px-${n}`;
}
const ownId=p=>/^u:([0-9a-f-]{36})$/.exec(p||'')?.[1],own=new Map();
function loadOwn(id){if(!own.has(id))own.set(id,rpc('get_photo',{p_id:id}).catch(()=>rpc('get_photo',{p_id:id})));return own.get(id)}
async function fillOwn(){
  for(const i of document.querySelectorAll('img[data-u]')){
    const id=i.dataset.u;i.removeAttribute('data-u');
    loadOwn(id).then(d=>{if(/^data:image\/jpeg;base64,/.test(d||''))i.src=d}).catch(()=>own.delete(id));
  }
}
const photoSrc=p=>{const m=/^w:.{4}\/(.+)$/.exec(p||'');return m?'https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(m[1]):'https://picsum.photos/'};
const photoImg=(p,w,cls)=>ownId(p)?(queueMicrotask(fillOwn),`<img class="${cls}" data-u="${ownId(p)}" alt="Žaidėjo nuotrauka">`):`<img class="${cls}" src="${esc(photoUrl(p,w))}" data-fb="${esc(photoUrl(p,330))}" alt="Pasirinkta nuotrauka">`;
addEventListener('error',e=>{const i=e.target;if(i.tagName!=='IMG')return;const b=i.closest('.grid button');
  if(i.dataset.fb&&i.src!==i.dataset.fb)i.src=i.dataset.fb;else if(b)b.remove()},true);

function burst(n=14,depth=.16){
  let d='';const N=n*12;
  for(let i=0;i<=N;i++){const a=i/N*Math.PI*2,r=100*(1-depth+depth*Math.cos(a*n));d+=(i?'L':'M')+(r*Math.cos(a)).toFixed(1)+' '+(r*Math.sin(a)).toFixed(1)}
  return `<svg class="burst" viewBox="-100 -100 200 200" aria-hidden="true"><path d="${d}Z"/></svg>`;
}
function awards(ps){
  const top=(f,min=0)=>{const v=Math.max(...ps.map(f));return v>min?{v,who:ps.filter(p=>f(p)===v)}:null};
  const rate=p=>p.caught+p.fooled?p.caught/(p.caught+p.fooled):0;
  const list=[
    ['Didžiausias apgavikas',top(p=>p.fooled),v=>`apgavo ${v} ${pl(v,'kartą','kartus','kartų')}`],
    ['Labiausiai nuspėjamas',top(rate),v=>`atpažintas ${Math.round(v*100)} % spėjimų`],
    ['Geriausias detektyvas',top(p=>p.correct),v=>`atspėjo ${v} ${pl(v,'kartą','kartus','kartų')}`]];
  return list.filter(a=>a[1]).map(([title,t,f])=>({title,who:t.who,note:f(t.v)}));
}
function confetti(ms=3500){
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const c=document.createElement('canvas'),x=c.getContext('2d');c.className='confetti';document.body.append(c);
  c.width=innerWidth;c.height=innerHeight;
  const cols=QUESTIONS.map(q=>q.color).concat('#fff'),end=performance.now()+ms;
  const ps=Array.from({length:150},()=>({x:Math.random()*c.width,y:-Math.random()*c.height,w:6+Math.random()*9,v:3+Math.random()*4,a:Math.random()*6,s:Math.random()*.2-.1,c:cols[Math.random()*cols.length|0]}));
  (function f(t){x.clearRect(0,0,c.width,c.height);
    for(const p of ps){p.y+=p.v;p.a+=p.s;if(p.y>c.height&&t<end)p.y=-20;x.save();x.translate(p.x+Math.sin(p.a)*12,p.y);x.rotate(p.a);x.fillStyle=p.c;x.fillRect(-p.w/2,-p.w/4,p.w,p.w/2);x.restore()}
    if(t<end+2500)requestAnimationFrame(f);else c.remove()})(performance.now());
}
