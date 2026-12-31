'use strict';
// Kreivų veidrodžių filtrai: kiekvienam taškui (x,y nuo -1 iki 1) pasakome, iš kur imti spalvą
const bump=(cx,cy,R,k)=>(x,y)=>{const dx=x-cx,dy=y-cy,r=Math.hypot(dx,dy);if(r>=R||!r)return [x,y];const f=Math.pow(r/R,k);return [cx+dx*f,cy+dy*f]};
const FILTERS=[
  ['Balionas',bump(0,0,.95,.9)],
  ['Vabalo akys',(x,y)=>bump(x<0?-.24:.24,-.14,.26,1)(x,y)],
  ['Genijaus kakta',bump(0,-.42,.75,.9)],
  ['Superherojaus smakras',bump(0,.42,.62,.9)],
  ['Citrina',(x,y)=>{const r=Math.hypot(x,y),R=1;if(r>=R||!r)return [x,y];const f=Math.pow(r/R,-.42);return [x*f,y*f]}],
  ['Sūkurys',(x,y)=>{const r=Math.hypot(x,y),R=.95;if(r>=R)return [x,y];const a=2.1*(1-r/R)**2;return [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)]}],
  ['Bangos',(x,y)=>[x+.09*Math.sin(y*11),y+.03*Math.sin(x*9)]],
  ['Be filtro',(x,y)=>[x,y]]
];
const PLAIN=FILTERS.length-1;
const OUT=480,RAW=720,maps={};
function mapFor(i){
  if(maps[i])return maps[i];
  const m=new Int32Array(OUT*OUT),f=FILTERS[i][1],c=v=>Math.max(0,Math.min(RAW-1,Math.round((v+1)/2*(RAW-1))));
  for(let y=0,n=0;y<OUT;y++)for(let x=0;x<OUT;x++,n++){const [u,v]=f(x/(OUT-1)*2-1,y/(OUT-1)*2-1);m[n]=c(v)*RAW+c(u)}
  return maps[i]=m;
}
let camStream=null,camRun=0;
function stopCam(){camRun++;camStream?.getTracks().forEach(t=>t.stop());camStream=null}

// root – kur piešti; done(dataUrl arba null) – kai žmogus patvirtina arba praleidžia.
// Telefone rodomas paprastas selfis, o filtras „secret“ uždedamas tik siunčiant: jį pirmą kartą parodo didysis ekranas.
function selfie(root,secret,done){
  let live=false,shot=false;
  root.innerHTML=`<h1>Parodyk savo 2026-ųjų veidą</h1>
    <div class="mirror"><canvas id="cam" width="${OUT}" height="${OUT}" role="img" aria-label="Tavo selfis"></canvas><div class="oval" hidden></div><b class="count" aria-live="assertive"></b><div class="ask-cam"><span class="huge">🤳</span><button class="btn" id="on">Įjungti kamerą</button></div></div>
    <p id="cmsg">Selfį su maža staigmena visi pamatys dideliame ekrane.</p>
    <p class="err" id="err" role="alert" hidden></p>
    <div class="foot"><button class="btn line" id="skip">Be selfio</button><button class="btn" id="go" disabled>Fotografuoti</button></div>`;
  const el=s=>root.querySelector(s),out=el('#cam').getContext('2d'),raw=document.createElement('canvas');raw.width=raw.height=RAW;
  const rx=raw.getContext('2d',{willReadFrequently:true}),img=out.createImageData(OUT,OUT),dst=new Uint32Array(img.data.buffer);
  const grab=(src,w,h,flip)=>{const s=Math.min(w,h);rx.save();if(flip){rx.translate(RAW,0);rx.scale(-1,1)}rx.drawImage(src,(w-s)/2,(h-s)/2,s,s,0,0,RAW,RAW);rx.restore()};
  const warp=(filter=PLAIN)=>{const s=new Uint32Array(rx.getImageData(0,0,RAW,RAW).data.buffer),m=mapFor(filter);for(let i=0;i<m.length;i++)dst[i]=s[m[i]];out.putImageData(img,0,0)};
  const ready=()=>{el('.ask-cam').hidden=true;el('#go').disabled=false};
  const setShot=v=>{shot=v;el('.oval').hidden=v;el('#go').textContent=v?'Tinka!':'Fotografuoti';el('#skip').textContent=v?'Iš naujo':'Be selfio';el('#cmsg').textContent=v?'Selfį su maža staigmena visi pamatys dideliame ekrane.':'Įkišk veidą į ovalą ir šypsokis.'};
  const start=async()=>{
    stopCam();const my=camRun;el('#on').disabled=true;el('#err').hidden=true;
    try{
      const st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:960},height:{ideal:960}},audio:false});
      if(my!==camRun||!root.isConnected){st.getTracks().forEach(t=>t.stop());return}
      camStream=st;const v=document.createElement('video');v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.srcObject=st;await v.play();
      live=true;ready();setShot(false);let last=0;
      (function frame(t){if(my!==camRun||!root.isConnected){v.srcObject=null;return}if(live&&v.videoWidth&&t-last>40){last=t;grab(v,v.videoWidth,v.videoHeight,true);warp()}requestAnimationFrame(frame)})(performance.now());
    }catch{
      if(my!==camRun||!root.isConnected)return;
      el('.ask-cam').innerHTML='<label class="btn up-btn"><input type="file" id="cf" accept="image/*" capture="user">Fotografuoti kitu būdu</label>';el('.ask-cam').hidden=false;
      el('#err').textContent='Kameros įjungti nepavyko. Bandyk šiuo mygtuku arba tęsk be selfio.';el('#err').hidden=false;
      el('#cf').onchange=async e=>{const f=e.target.files[0];if(!f)return;const u=URL.createObjectURL(f);
        try{const i=new Image();i.src=u;await i.decode();grab(i,i.naturalWidth,i.naturalHeight,false);warp();el('#err').hidden=true;ready();setShot(true)}catch{el('#err').textContent='Šios nuotraukos atidaryti nepavyko.';el('#err').hidden=false}finally{URL.revokeObjectURL(u)}};
    }};
  el('#on').onclick=start;
  el('#skip').onclick=()=>{if(!shot){stopCam();return done(null)}
    if(camStream){live=true;setShot(false)}else{setShot(false);el('.ask-cam').hidden=false;el('#go').disabled=true}};
  el('#go').onclick=async()=>{
    const go=el('#go');go.disabled=true;
    if(shot){el('#skip').disabled=true;go.textContent='Įkeliama…';
      try{warp(secret);const data=el('#cam').toDataURL('image/jpeg',.85);warp();await done(data);stopCam()}
      catch(x){if(!root.isConnected)return;el('#err').textContent=x.message==='STARTED'?'Žaidimas jau prasidėjo.':'Nepavyko įkelti. Bandyk dar kartą.';el('#err').hidden=false;go.disabled=el('#skip').disabled=false;go.textContent='Tinka!'}
      return}
    for(const n of [3,2,1]){el('.count').textContent=n;await new Promise(r=>setTimeout(r,800));if(!root.isConnected)return}
    el('.count').textContent='';live=false;warp();go.disabled=false;setShot(true)};
}
