'use strict';
let code=(new URLSearchParams(location.search).get('k')||'').toUpperCase().replace(/[^A-Z]/g,'');
let me=code?store.get('m26:'+code):null, st=null, key='', editing=true, step=0, fails=0, cam=false, emoji=EMOJI[Math.random()*EMOJI.length|0], draft=[];
const app=$('#app');
const ERR={NO_GAME:'Tokio žaidimo nėra. Patikrink kodą.',NAME_TAKEN:'Toks vardas jau yra. Pridėk pavardės raidę.',NO_NAME:'Įrašyk savo vardą.',FULL:'Žaidime jau per daug žmonių.',STARTED:'Žaidimas jau prasidėjo, atsakymų keisti nebegalima.'};
const errText=e=>ERR[e.message]||'Nepavyko. Patikrink internetą ir bandyk dar kartą.';
const paint=c=>{document.body.style.setProperty('--bg',c||'var(--plum)');document.body.classList.toggle('lit',!!c)};
const show=(html,color)=>{stopCam();paint(color);app.innerHTML=burst()+html;scrollTo(0,0)};
const showErr=t=>{const e=$('#err');if(e){e.textContent=t;e.hidden=false}};
const saveDraft=()=>store.set('m26:d:'+code,draft);
function loadDraft(){draft=store.get('m26:d:'+code)||[];QUESTIONS.forEach((_,i)=>draft[i]=draft[i]||{text:'',song:null})}

function joinView(){
  show(`<form class="center up" id="f"><h1>Kieno čia metai?</h1><p>Atsakyk į ${QUESTIONS.length} klausimus apie savo 2026‑uosius. Vėliau visi spės, kur kieno atsakymas.</p>
    ${code?'':'<input class="field" id="code" placeholder="Žaidimo kodas (4 raidės)" aria-label="Žaidimo kodas" maxlength="4" autocapitalize="characters" autocomplete="off">'}
    <input class="field" id="name" placeholder="Tavo vardas" aria-label="Tavo vardas" maxlength="18" autocomplete="given-name">
    <div class="emojis">${EMOJI.map(e=>`<button type="button" aria-pressed="${e===emoji}" aria-label="Ženkliukas ${e}">${e}</button>`).join('')}</div>
    <p class="err" id="err" role="alert" hidden></p><button class="btn">Prisijungti</button><p class="muted">Tavo atsakymus matys visi žaidėjai.</p></form>`);
  app.querySelectorAll('.emojis button').forEach(b=>b.onclick=()=>{emoji=b.textContent;app.querySelectorAll('.emojis button').forEach(x=>x.setAttribute('aria-pressed',x===b))});
  $('#f').onsubmit=async e=>{e.preventDefault();const b=$('#f .btn');b.disabled=true;
    try{const c=(code||$('#code').value).toUpperCase().trim();me=await rpc('join_game',{p_code:c,p_name:$('#name').value,p_emoji:emoji});
      code=me.code;store.set('m26:'+code,me);history.replaceState(null,'','?k='+code);loadDraft();step=0;editing=true;cam=true;key='';await poll()}
    catch(x){me=null;showErr(errText(x));b.disabled=false}};
}

function selfieView(){
  show('<div id="sf" class="sf"></div>');
  selfie($('#sf'),Math.max(0,st.players.findIndex(p=>p.id===st.me))%PLAIN,async data=>{if(data)await rpc('set_face',{p_token:me.token,p_data:data});cam=false;key='';if(editing)render();else await poll()});
}
const songCard=(s,tag='button',extra='')=>`<${tag} class="song" ${extra}>${https(s.cover)?`<img class="cover" src="${https(s.cover)}" alt="">`:''}<span><b>${esc(s.title)}</b>${esc(s.artist)}</span></${tag}>`;
function stepView(){
  const q=QUESTIONS[step],d=draft[step],last=step===QUESTIONS.length-1;
  show(`<div class="steps" aria-label="Klausimas ${step+1} iš ${QUESTIONS.length}">${QUESTIONS.map((_,i)=>`<i class="${i<=step?'on':''}"></i>`).join('')}</div>
    <h1 class="up">${q.text}</h1>
    ${q.song||q.photo?`<div id="pick" class="list"></div>`:`<textarea class="field" id="t" maxlength="280" aria-label="Tavo atsakymas" placeholder="${q.hint}">${esc(d.text)}</textarea>`}
    <p class="err" id="err" role="alert" hidden></p>
    <div class="foot">${step?'<button class="btn line" id="back">Atgal</button>':''}<button class="btn" id="next"></button></div>`,q.color);
  const label=()=>$('#next').textContent=last?'Pateikti':(draft[step].text.trim()?'Toliau':'Praleisti');
  if(q.song)songPicker(label);else if(q.photo)photoPicker(label);else $('#t').oninput=e=>{d.text=e.target.value;saveDraft();label()};
  label();
  if(step)$('#back').onclick=()=>{step--;stepView()};
  $('#next').onclick=async()=>{
    if(!last){step++;return stepView()}
    if(!draft.some(a=>a.text.trim()))return showErr('Atsakyk bent į vieną klausimą.');
    $('#next').disabled=true;
    try{await rpc('save_answers',{p_token:me.token,p_answers:draft.map((a,q)=>({q,text:a.text,song:a.song}))});editing=false;key='';await poll()}
    catch(x){showErr(errText(x));if($('#next'))$('#next').disabled=false}};
}
function songPicker(label){
  const box=$('#pick'),d=draft[step];
  if(d.song){
    box.innerHTML=songCard(d.song,'div')+'<button class="link" id="other">Pasirinkti kitą dainą</button>';
    $('#other').onclick=()=>{d.song=null;d.text='';saveDraft();label();songPicker(label);$('#s').focus()};return}
  box.innerHTML=`<input class="field" id="s" type="search" maxlength="200" autocomplete="off" aria-label="Dainos paieška" placeholder="${QUESTIONS[step].hint}" value="${esc(d.text)}"><p id="msg">Pradėk rašyti ir pasirink iš sąrašo. Tinka ir Spotify dainos nuoroda.</p><div class="list" id="res"></div>`;
  let timer,seq=0;
  $('#s').oninput=e=>{
    const v=e.target.value.trim(),my=++seq;d.text=v;saveDraft();label();clearTimeout(timer);
    if(v.length<3){$('#res').innerHTML='';return}
    timer=setTimeout(async()=>{
      let list=null;$('#msg').textContent='Ieškoma…';
      try{list=await findSongs(v)}catch{}
      if(my!==seq||!$('#res'))return;
      $('#msg').textContent=list?.length?'Pasirink savo dainą:':'Neradau. Gali palikti taip, kaip parašei.';
      $('#res').innerHTML=(list||[]).map(s=>songCard(s)).join('');
      $('#res').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
        const {id,title,artist,cover,preview,spotify}=list[i];
        d.song={id,title,artist,cover,preview:id?undefined:preview,spotify};d.text=(artist?artist+' – ':'')+title;saveDraft();label();songPicker(label)});
    },450)};
}

function mix(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}
const ALL=mix(PICSUM.map(i=>'p:'+i));
// Tiesioginė paieška visame Wikimedia Commons; kai serveris užimtas, bandome dar kelis kartus
async function searchPhotos(q,offset){
  const u='https://commons.wikimedia.org/w/api.php?'+new URLSearchParams({action:'query',format:'json',origin:'*',generator:'search',gsrnamespace:6,gsrlimit:30,gsroffset:offset,gsrsearch:'filemime:image/jpeg '+q,prop:'imageinfo',iiprop:'url'});
  for(let t=0;t<4;t++){
    if(t)await new Promise(r=>setTimeout(r,1200*t));
    try{const r=await fetch(u,{signal:AbortSignal.timeout(8000)}),d=await r.json();if(d.error)continue;
      const list=Object.values(d.query?.pages||{}).sort((a,b)=>a.index-b.index).map(p=>/\/commons\/([0-9a-f]\/[0-9a-f]{2}\/[^\/?#]+)/.exec(p.imageinfo?.[0]?.url||'')?.[1]).filter(Boolean).map(p=>'w:'+decodeURIComponent(p));
      return {list,next:d.continue?.gsroffset||0}}catch{}
  }
  throw new Error('BUSY');
}
async function shrink(file){
  const url=URL.createObjectURL(file);
  try{const i=new Image();i.src=url;await i.decode();
    const c=document.createElement('canvas');let max=1400,out='';
    do{const k=Math.min(1,max/Math.max(i.naturalWidth,i.naturalHeight));c.width=Math.round(i.naturalWidth*k);c.height=Math.round(i.naturalHeight*k);
      const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);out=c.toDataURL('image/jpeg',.8);max*=.75}while(out.length>900000);
    return out}finally{URL.revokeObjectURL(url)}
}
function photoPicker(label){
  const box=$('#pick'),d=draft[step],mine=step;
  const choose=p=>{d.song={photo:p};d.text=NOCAP;saveDraft();if(step===mine&&$('#pick')===box){label();photoPicker(label);scrollTo(0,0)}};
  if(d.song?.photo){
    box.innerHTML=photoImg(d.song.photo,960,'shot')+`<input class="field" id="cap" maxlength="120" aria-label="Prierašas" placeholder="Prierašas (nebūtinas)" value="${esc(d.text===NOCAP?'':d.text)}"><button class="link" id="other">Pasirinkti kitą nuotrauką</button>`;
    $('#cap').oninput=e=>{d.text=e.target.value.trim()||NOCAP;saveDraft()};
    $('#other').onclick=()=>{d.song=null;d.text='';saveDraft();label();photoPicker(label)};return}
  box.innerHTML=`<label class="btn up-btn"><input type="file" id="file" accept="image/*">Įkelti savo nuotrauką</label><p class="or">arba ieškok internete</p>
    <input class="field" id="s" type="search" enterkeyhint="search" maxlength="80" autocomplete="off" aria-label="Nuotraukų paieška" placeholder="${QUESTIONS[step].hint}"><p id="msg">Rašyk angliškai ir konkrečiai: burning car, sleeping cat.</p><div class="grid" id="res"></div><button class="btn line" id="more">Rodyti daugiau</button>`;
  const msg=t=>{$('#msg').textContent=t};
  $('#file').onchange=async e=>{
    const f=e.target.files[0];if(!f)return;const b=box.querySelector('.up-btn');b.classList.add('busy');b.lastChild.textContent='Įkeliama…';
    try{const data=await shrink(f),id=await rpc('upload_photo',{p_token:me.token,p_data:data});own.set(id,Promise.resolve(data));choose('u:'+id)}
    catch(x){if(!box.isConnected)return;b.classList.remove('busy');b.lastChild.textContent='Įkelti savo nuotrauką';e.target.value='';showErr(x.message==='MANY'?'Per daug įkeltų nuotraukų.':x.message==='STARTED'?ERR.STARTED:'Nepavyko įkelti. Pabandyk kitą nuotrauką.')}};
  let seq=0,timer,q='',next=0;
  const add=l=>$('#res').insertAdjacentHTML('beforeend',l.map(p=>`<button data-p="${esc(p)}" aria-label="Rinktis nuotrauką"><img loading="lazy" src="${esc(photoUrl(p,330))}" alt=""></button>`).join(''));
  const load=async()=>{
    const my=seq;$('#more').hidden=true;
    if(!q){add(ALL.slice(next,next+18));next+=18;$('#more').hidden=next>=ALL.length;return}
    msg('Ieškoma…');
    try{const r=await searchPhotos(q,next);if(my!==seq||!box.isConnected)return;
      add(r.list);next=r.next;$('#more').hidden=!next;msg($('#res').children.length?'Paliesk nuotrauką, kad pasirinktum.':'Nieko neradau. Pabandyk kitą, geriausia anglišką, žodį.')}
    catch{if(my===seq&&box.isConnected){msg('Paieška dabar perkrauta. Bandyk dar kartą arba įkelk savo nuotrauką.');$('#more').hidden=false}}};
  $('#more').onclick=load;
  $('#s').oninput=e=>{clearTimeout(timer);const v=e.target.value.trim();timer=setTimeout(()=>{if(!box.isConnected||v===q||v.length===1||v.length===2)return;q=v;seq++;next=0;$('#res').innerHTML='';if(!q)msg('Rašyk angliškai ir konkrečiai: burning car, sleeping cat.');load()},600)};
  $('#res').onclick=e=>{const b=e.target.closest('button');if(b)choose(b.dataset.p)};
  load();
}

const meP=()=>st.players.find(p=>p.id===st.me);
function answerHtml(r){return r.song?.photo?photoImg(r.song.photo,960,'shot')+(r.text===NOCAP?'':`<p class="quote">„${esc(r.text)}“</p>`):r.song?songCard(r.song,'div'):`<p class="quote">„${esc(r.text)}“</p>`}
const center=(h,c)=>show(`<div class="center up">${h}</div>`,c);

function render(){
  const s=st.status,p=meP(),r=st.round,col=r&&QUESTIONS[r.q].color;
  if(s==='collect'){
    if(cam)return selfieView();
    if(editing)return stepView();
    const ok=st.players.filter(x=>x.done).length;
    center(`<div class="huge">${esc(p.emoji)}</div><h1>Priimta, ${esc(p.name)}!</h1><p>Atsakė ${ok} iš ${st.players.length}. Žaidimas prasidės, kai visi bus pasiruošę. Laikyk telefoną po ranka.</p><button class="btn line" id="edit">Keisti atsakymus</button><button class="btn line" id="face">${p.hasface?'Perfotografuoti selfį':'Pridėti selfį'}</button>`);
    $('#face').onclick=()=>{cam=true;selfieView()};
    $('#edit').onclick=()=>{editing=true;step=0;stepView()};return}
  if(s==='guess'){
    const opts=st.players.filter(x=>x.done&&x.id!==st.me);
    show(`<p><b>${QUESTIONS[r.q].short}</b> · ${st.cur+1} iš ${st.total}</p>${answerHtml(r)}
      ${r.mine?'<p class="note">Tai tavo atsakymas! Pasirink bet ką ir apsimesk, kad spėji.</p>':'<h2>Kieno tai atsakymas?</h2>'}
      <div class="names">${opts.map(o=>`<button data-id="${o.id}" aria-pressed="${o.id===r.myVote}"><em>${esc(o.emoji)}</em>${esc(o.name)}</button>`).join('')}</div>
      <p class="err" id="err" role="alert" hidden></p><p class="muted">${r.myVote?'Spėjimas įrašytas. Dar gali persigalvoti.':'Paliesk vardą.'}</p>`,col);
    app.querySelectorAll('.names button').forEach(b=>b.onclick=async()=>{
      app.querySelectorAll('.names button').forEach(x=>x.setAttribute('aria-pressed',x===b));
      try{await rpc('cast_vote',{p_token:me.token,p_idx:st.cur,p_guess:b.dataset.id});await poll()}
      catch(x){key='';if(x.message!=='CLOSED')showErr(errText(x));else poll()}});
    return}
  if(s==='votes')return center('<div class="huge">👀</div><h1>Žiūrėk į ekraną</h1><p>Tuoj paaiškės, kieno tai atsakymas.</p>',col);
  if(s==='reveal'){
    const a=st.players.find(x=>x.id===r.author),votes=r.votes.filter(v=>v.voter!==r.author);
    if(r.mine){const f=votes.filter(v=>v.guess!==r.author).length;
      return center(`<div class="huge">🎤</div><h1>Tavo eilė pasakoti!</h1><p>${f?`Apgavai ${f} ${pl(f,'žmogų','žmones','žmonių')}: +${f*50} taškų.`:'Šįkart nieko neapgavai.'}</p>`,col)}
    const hit=r.myVote===r.author;
    return center(`<div class="huge">${hit?'🎯':r.myVote?'🙈':'😴'}</div><h1>${hit?'Atspėjai!':r.myVote?'Ne šįkart':'Nespėjai'}</h1><p>Tai ${esc(a.emoji)} <b>${esc(a.name)}</b>. ${hit?'+100 taškų.':''}</p>`,col)}
  if(s==='scores')return center(`<div class="huge">${esc(p.emoji)}</div><h1>${place(st.players,p)} vieta</h1><p>${points(p)} taškų. Atspėjai ${p.correct}, apgavai ${p.fooled}.</p>`);
  if(s==='finale'){
    const pos=place(st.players,p),mine=awards(st.players).filter(a=>a.who.some(w=>w.id===p.id));
    show(`<div class="up"><div class="huge">${pos===1?'👑':esc(p.emoji)}</div><br><h1>${pos===1?'Laimėjai!':pos+' vieta'}</h1><br><p>${points(p)} taškų${mine.length?'. '+mine.map(a=>a.title).join(', '):''}.</p></div>
      ${st.songs.length?`<h2>Mūsų 2026-ųjų dainos</h2><div>${st.songs.map(x=>{const w=st.players.find(y=>y.id===x.player);return `<div class="row"><span>${esc(w.emoji)} <b>${esc(w.name)}</b><br>${esc(x.text)}</span><a href="${esc(spotifyUrl(x.song,x.text))}" target="_blank" rel="noopener">Spotify</a></div>`}).join('')}</div>`:''}<h2>Laimingų 2027-ųjų!</h2>`);
    if(pos===1)confetti()}
}
async function poll(){
  if(!me)return;
  try{
    const s=await rpc('get_state',{p_code:code,p_token:me.token});fails=0;$('#net').hidden=true;
    if(s.status==='gone'||!s.me){store.del('m26:'+code);me=null;st=null;if(s.status==='gone'){code='';history.replaceState(null,'',location.pathname)}return joinView()}
    if(!st&&s.players.find(p=>p.id===s.me).done)editing=false;
    st=s;const c=s.status==='collect';
    const k=JSON.stringify(c?(cam?'cam':editing?'edit':[s.players.length,s.players.filter(p=>p.done).length]):[s.status,s.cur,s.round?.myVote]);
    if(k!==key){key=k;render()}
  }catch{if(++fails>2)$('#net').hidden=false}
}
if(me){loadDraft();app.innerHTML='<p class="center">Jungiamasi…</p>'}else joinView();
(async function loop(){if(!document.hidden)await poll();setTimeout(loop,1500)})();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
