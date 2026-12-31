'use strict';
let code=(new URLSearchParams(location.search).get('k')||'').toUpperCase().replace(/[^A-Z]/g,'');
let me=code?store.get('m26:'+code):null, st=null, key='', editing=true, step=0, fails=0, emoji=EMOJI[Math.random()*EMOJI.length|0], draft=[];
const app=$('#app');
const ERR={NO_GAME:'Tokio žaidimo nėra. Patikrink kodą.',NAME_TAKEN:'Toks vardas jau yra. Pridėk pavardės raidę.',NO_NAME:'Įrašyk savo vardą.',FULL:'Žaidime jau per daug žmonių.',STARTED:'Žaidimas jau prasidėjo, atsakymų keisti nebegalima.'};
const errText=e=>ERR[e.message]||'Nepavyko. Patikrink internetą ir bandyk dar kartą.';
const paint=c=>{document.body.style.setProperty('--bg',c||'var(--plum)');document.body.classList.toggle('lit',!!c)};
const show=(html,color)=>{paint(color);app.innerHTML=burst()+html;scrollTo(0,0)};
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
      code=me.code;store.set('m26:'+code,me);history.replaceState(null,'','?k='+code);loadDraft();step=0;editing=true;key='';await poll()}
    catch(x){me=null;showErr(errText(x));b.disabled=false}};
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

const fold=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function mix(a){a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}
const ALL=mix(PICSUM.map(i=>'p:'+i)).concat(mix(THEMES.flatMap(t=>t[2].map(x=>'w:'+x))));
function findPhotos(q){
  // lietuviškos galūnės skiriasi, todėl lyginame žodžio pradžią
  const stem=w=>w.length>5?w.slice(0,-2):w.length>4?w.slice(0,-1):w, ws=fold(q).split(/\s+/).filter(w=>w.length>1).map(stem);
  if(!ws.length)return ALL;
  const hit=[],title=[];
  for(const [n,k,ps] of THEMES){const words=fold(n+' '+k).split(' '),ok=ws.some(w=>words.some(x=>x.startsWith(w)));
    for(const p of ps){if(ok)hit.push('w:'+p);else{const t=fold(p.slice(5)).split(/[^a-z]+/);if(ws.some(w=>t.some(x=>x.startsWith(w))))title.push('w:'+p)}}}
  return hit.concat(title);
}
function photoPicker(label){
  const box=$('#pick'),d=draft[step];
  if(d.song?.photo){
    box.innerHTML=photoImg(d.song.photo,960,'shot')+`<input class="field" id="cap" maxlength="120" aria-label="Prierašas" placeholder="Prierašas (nebūtinas)" value="${esc(d.text===NOCAP?'':d.text)}"><button class="link" id="other">Pasirinkti kitą nuotrauką</button>`;
    $('#cap').oninput=e=>{d.text=e.target.value.trim()||NOCAP;saveDraft()};
    $('#other').onclick=()=>{d.song=null;d.text='';saveDraft();label();photoPicker(label)};return}
  box.innerHTML=`<input class="field" id="s" type="search" maxlength="60" autocomplete="off" aria-label="Nuotraukų paieška" placeholder="${QUESTIONS[step].hint}"><div class="chips"><button aria-pressed="true">Visos</button>${THEMES.map(t=>`<button aria-pressed="false">${t[0]}</button>`).join('')}</div><p id="msg" hidden>Tokių neradau. Pabandyk kitą žodį arba temą.</p><div class="grid" id="res"></div><button class="btn line" id="more">Rodyti daugiau</button>`;
  let list=ALL,n=0,timer;
  const more=()=>{const part=list.slice(n,n+18);n+=18;$('#res').insertAdjacentHTML('beforeend',part.map(p=>`<button data-p="${esc(p)}" aria-label="Rinktis nuotrauką"><img loading="lazy" src="${esc(photoUrl(p,330))}" alt=""></button>`).join(''));$('#more').hidden=n>=list.length};
  const set=(l,chip)=>{list=l;n=0;$('#res').innerHTML='';$('#msg').hidden=!!l.length;box.querySelectorAll('.chips button').forEach(b=>b.setAttribute('aria-pressed',b===chip));more()};
  $('#more').onclick=more;
  $('#s').oninput=e=>{clearTimeout(timer);const v=e.target.value;timer=setTimeout(()=>{if($('#s'))set(findPhotos(v),v.trim()?null:box.querySelector('.chips button'))},300)};
  box.querySelectorAll('.chips button').forEach((b,i)=>b.onclick=()=>{$('#s').value='';set(i?THEMES[i-1][2].map(x=>'w:'+x):ALL,b)});
  $('#res').onclick=e=>{const b=e.target.closest('button');if(!b)return;d.song={photo:b.dataset.p};d.text=NOCAP;saveDraft();label();photoPicker(label);scrollTo(0,0)};
  more();
}

const meP=()=>st.players.find(p=>p.id===st.me);
function answerHtml(r){return r.song?.photo?photoImg(r.song.photo,960,'shot')+(r.text===NOCAP?'':`<p class="quote">„${esc(r.text)}“</p>`):r.song?songCard(r.song,'div'):`<p class="quote">„${esc(r.text)}“</p>`}
const center=(h,c)=>show(`<div class="center up">${h}</div>`,c);

function render(){
  const s=st.status,p=meP(),r=st.round,col=r&&QUESTIONS[r.q].color;
  if(s==='collect'){
    if(editing)return stepView();
    const ok=st.players.filter(x=>x.done).length;
    center(`<div class="huge">${esc(p.emoji)}</div><h1>Priimta, ${esc(p.name)}!</h1><p>Atsakė ${ok} iš ${st.players.length}. Žaidimas prasidės, kai visi bus pasiruošę. Laikyk telefoną po ranka.</p><button class="btn line" id="edit">Keisti atsakymus</button>`);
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
    const k=JSON.stringify(c?(editing?'edit':[s.players.length,s.players.filter(p=>p.done).length]):[s.status,s.cur,s.round?.myVote]);
    if(k!==key){key=k;render()}
  }catch{if(++fails>2)$('#net').hidden=false}
}
if(me){loadDraft();app.innerHTML='<p class="center">Jungiamasi…</p>'}else joinView();
(async function loop(){if(!document.hidden)await poll();setTimeout(loop,1500)})();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll()});
