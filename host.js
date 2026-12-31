'use strict';
let game=store.get('m26:host'),st=null,key='',busy=false,per=2,fails=0,audio=new Audio();
const app=$('#app');
const by=id=>st.players.find(p=>p.id===id);
// mažas veidelis rodomas tik tada, kai žmogaus selfis jau buvo iššokęs (arba finale)
const seenKey=()=>'m26:seen:'+game?.code, seen=id=>st.status==='finale'||(store.get(seenKey())||[]).includes(id);
const tag=p=>(p.face&&seen(p.id)?photoImg('u:'+p.face,330,'face'):esc(p.emoji)+'&ensp;')+esc(p.name);
// kad ilgi vardai nelūžtų: didžiausias dydis (vw), telpantis į w vw pločio stulpelį
const fit=(ps,w,max)=>`style="font-size:${Math.min(max,w/(.8*Math.max(...ps.map(p=>p.name.length+(p.face?0:2))))).toFixed(2)}vw"`;
const chip=(p,ok,x='')=>`<span class="person ${ok?'ok':''}"><i>${esc(p.emoji)}</i><span>${esc(p.name)}${x}</span></span>`;
function ask(title,text,yes){return new Promise(r=>{const d=$('#dlg');d.querySelector('h2').textContent=title;d.querySelector('p').textContent=text;$('#yes').textContent=yes;
  let v=false;$('#yes').onclick=()=>{v=true;d.close()};$('#no').onclick=()=>d.close();d.onclose=()=>r(v);d.showModal()})}
function show(html,color){document.querySelectorAll('.confetti,.boo').forEach(c=>c.remove());document.body.style.setProperty('--bg',color||'var(--plum)');document.body.classList.toggle('lit',!!color);app.className='';app.innerHTML=burst()+html}

function startView(){
  show('<h1>Kieno čia metai?</h1><p class="ask">Vakarėlio žaidimas apie mūsų 2026-uosius</p><button class="btn" id="new">Sukurti žaidimą</button>');app.className='start';
  $('#new').onclick=async()=>{$('#new').disabled=true;try{game=await rpc('create_game');store.set('m26:host',game);key='';poll()}catch{$('#new').disabled=false;$('#net').hidden=false}};
}
async function act(action,arg=null){
  if(busy)return;busy=true;const b=$('#next');if(b)b.disabled=true;
  try{await rpc('host_action',{p_code:game.code,p_secret:game.secret,p_action:action,p_status:st.status,p_cur:st.cur,p_arg:arg===null?null:String(arg)});$('#net').hidden=true;if(action!=='delete')await poll()}
  catch{$('#net').hidden=false}
  busy=false;const n=$('#next');if(n&&st?.status!=='collect')n.disabled=false;
}
async function reset(){
  if(await ask('Baigti ir ištrinti žaidimą?','Visi atsakymai, spėjimai ir taškai bus ištrinti visam laikui. To atšaukti nebus galima.','Ištrinti')){
    await act('delete');store.del(seenKey());store.del('m26:host');game=null;st=null;key='';audio.pause();startView()}
}
const foot=(label,extra='<span></span>')=>`<footer>${extra}<button class="btn" id="next">${label}</button></footer>`;

function lobby(){
  const url=new URL('./?k='+game.code,location.href).href,q=qrcode(0,'M');q.addData(url);q.make();
  show(`<header><span>Kieno čia metai?</span><button class="link" id="reset">Naujas žaidimas</button></header>
    <section class="lobby"><div class="qr" role="img" aria-label="QR kodas prisijungti">${q.createSvgTag({cellSize:8,margin:0,scalable:true})}</div>
    <div><h1>Skenuok ir prisijunk</h1><p class="url">${esc(url.replace(/^https?:\/\//,'').split('?')[0])}<br>Kodas <b class="big">${esc(game.code)}</b></p><div class="people" id="ppl"></div></div></section>
    ${foot('Pradėti žaidimą',`<div><span class="seg">Atsakymų iš žmogaus: ${[1,2,3,4,5,6].map(n=>`<button data-n="${n}" aria-pressed="${n===per}">${n}</button>`).join('')}</span><p class="muted" id="est"></p></div>`)}`);
  $('#reset').onclick=reset;
  app.querySelectorAll('.seg button').forEach(b=>b.onclick=()=>{per=+b.dataset.n;app.querySelectorAll('.seg button').forEach(x=>x.setAttribute('aria-pressed',x===b));lobbyPatch()});
  $('#next').onclick=async()=>{const w=st.players.filter(p=>!p.done);
    if(w.length&&!await ask('Dar ne visi atsakė','Laukiama: '+w.map(p=>p.name).join(', ')+'. Pradėjus jie galės spėti, bet jų atsakymų žaidime nebus.','Pradėti'))return;act('next',per)};
}
function lobbyPatch(){
  const ok=st.players.filter(p=>p.done).length,n=ok*per,k=JSON.stringify(st.players);
  if($('#ppl').dataset.k!==k){$('#ppl').dataset.k=k;
    $('#ppl').innerHTML=st.players.length?st.players.map(p=>chip(p,p.done,`${p.done?' ✓':' …'}<button data-id="${p.id}" aria-label="Pašalinti ${esc(p.name)}">×</button>`)).join(''):'<span class="muted">Laukiame pirmojo drąsuolio…</span>';
    $('#ppl').querySelectorAll('button').forEach(b=>b.onclick=async()=>{const p=by(b.dataset.id);if(p&&await ask(`Pašalinti: ${p.name}?`,'Šio žaidėjo atsakymai bus ištrinti.','Pašalinti'))act('kick',p.id)})}
  $('#est').textContent=ok<2?'Pradėti galima, kai atsako bent 2 žmonės.':`Atsakė ${ok} iš ${st.players.length}. Iki ${n} ${pl(n,'spėjimo','spėjimų','spėjimų')}, apie ${Math.max(1,Math.round(n*1.1))} min.`;
  $('#next').disabled=ok<2||busy;
}
function guess(){
  const r=st.round,q=QUESTIONS[r.q],ph=r.song?.photo,s=ph?null:r.song,len=r.text.length,size=ph?2.3:s?3.4:len<40?6.4:len<100?4.6:len<180?3.5:2.8;
  const embed=/^[A-Za-z0-9]+$/.test(s?.spotify||'');
  show(`<header><span>${q.short}</span><span>${st.cur+1} iš ${st.total}</span></header>
    <section class="stage up">${ph?photoImg(ph,1280,'cover photo'):''}${s&&https(s.cover)?`<img class="cover" src="${https(s.cover)}" alt="">`:''}<div style="flex:1"><p class="ask">${q.text}</p><br>
      <div class="big" style="font-size:clamp(28px,${size}vw,${size*22}px)">${s?`${esc(s.title)}<br><span class="muted" style="font-size:.6em">${esc(s.artist)}</span>`:ph&&r.text===NOCAP?'':`„${esc(r.text)}“`}</div>${ph&&!ownId(ph)?`<br><a class="muted" style="color:inherit" target="_blank" rel="noopener" href="${esc(photoSrc(ph))}">Nuotraukos šaltinis</a>`:''}
      ${q.song?`${embed?`<iframe src="https://open.spotify.com/embed/track/${s.spotify}" allow="autoplay; encrypted-media" title="Spotify grotuvas"></iframe>`:''}<div class="player">${s&&!embed?'<button class="btn" id="play">▶ Leisti ištrauką</button>':''}<a class="btn line" target="_blank" rel="noopener" href="${esc(spotifyUrl(s,r.text))}">Atidaryti Spotify</a></div>`:''}</div></section>
    ${foot('Rodyti spėjimus','<div class="people" id="voted"></div>')}`,q.color);
  $('#next').onclick=()=>act('next');
  if($('#play'))$('#play').onclick=async()=>{const b=$('#play');
    if(!audio.paused){audio.pause();return}
    b.disabled=true;
    try{if(b.dataset.src!=='1'){let u=s.preview;if(s.id)u=(await songApi({id:s.id})).preview;if(!/^https:/.test(u||''))throw 0;audio.src=u;b.dataset.src='1'}await audio.play()}
    catch{b.textContent='Ištraukos nėra, bandyk Spotify';return}
    b.disabled=false};
}
audio.onplay=()=>{if($('#play'))$('#play').textContent='❚❚ Sustabdyti'};
audio.onpause=audio.onended=()=>{if($('#play'))$('#play').textContent='▶ Leisti ištrauką'};
function guessPatch(){
  const v=st.round.voted,k=v.join()+st.players.length;if($('#voted').dataset.k===k)return;$('#voted').dataset.k=k;
  $('#voted').innerHTML=st.players.map(p=>chip(p,v.includes(p.id))).join('');
  if(v.length===st.players.length)$('#next').textContent='Visi spėjo! Rodyti';
}
function groups(hit){
  const r=st.round,m=new Map();r.votes.forEach(v=>m.set(v.guess,[...(m.get(v.guess)||[]),v.voter]));
  return [...m].sort((a,b)=>b[1].length-a[1].length).map(([g,vs],i)=>`<div class="guess up ${g===hit?'hit':''}" style="animation-delay:${hit?0:i*.25}s"><h2>${tag(by(g))}</h2><div class="people">${vs.map(x=>chip(by(x))).join('')}</div></div>`).join('')||'<p class="ask">Niekas nespėjo.</p>';
}
const said=()=>{const r=st.round;return (r.song?.photo?photoImg(r.song.photo,960,'shot'):'')+(r.song?.photo&&r.text===NOCAP?'':`<p class="ask">„${esc(r.text)}“</p>`)};
function votes(){
  const q=QUESTIONS[st.round.q];
  show(`<header><span>${q.short}</span><span>${st.cur+1} iš ${st.total}</span></header><section style="display:grid;align-content:center;gap:3vh">${said()}<h1 style="font-size:clamp(32px,4vw,80px)">Jūs manote, kad tai…</h1><div class="guesses">${groups()}</div></section>${foot('Kas autorius?')}`,q.color);
  $('#next').onclick=()=>act('next');
}
// Selfis iššoka per visą ekraną, pakybo ir nukrenta į savo vietą prie autoriaus vardo
async function boo(id,landed){
  const spot=$('.author .face'),bar=$('.timer i');
  if(!spot||matchMedia('(prefers-reduced-motion:reduce)').matches)return landed();
  const box=document.createElement('div');box.className='boo';box.innerHTML='<div class="veil"></div><img alt="">';document.body.append(box);
  spot.style.visibility='hidden';bar.style.animationPlayState='paused';
  const end=()=>{spot.style.visibility='';bar.style.animationPlayState='';box.remove()};
  try{
    const img=box.querySelector('img'),d=await Promise.race([loadOwn(id),new Promise((_,no)=>setTimeout(no,4000))]);
    if(!/^data:image\/jpeg;base64,/.test(d||''))throw 0;
    img.src=d;await img.decode();
    await img.animate([{transform:'scale(0) rotate(-25deg)'},{transform:'scale(1.12) rotate(5deg)',offset:.45},{transform:'scale(.95) rotate(-3deg)',offset:.65},{transform:'scale(1.03) rotate(1deg)',offset:.82},{transform:'none'}],{duration:850,easing:'ease-out',fill:'both'}).finished;
    await img.animate([{transform:'none'},{transform:'scale(1.05) rotate(2deg)'},{transform:'none'}],{duration:2000,easing:'ease-in-out'}).finished;
    if(!box.isConnected)return;
    const f=img.getBoundingClientRect(),t=spot.getBoundingClientRect(),k=t.width/f.width,x=t.left+t.width/2-f.left-f.width/2,y=t.top+t.height/2-f.top-f.height/2;
    box.querySelector('.veil').animate([{opacity:1},{opacity:0}],{duration:450,fill:'both'});
    await img.animate([
      {transform:'none',borderRadius:'12%',easing:'cubic-bezier(.5,0,.8,.4)'},
      {transform:`translate(${x}px,${y}px) scale(${k})`,borderRadius:'50%',offset:.6,easing:'ease-out'},
      {transform:`translate(${x}px,${y-t.height*.22}px) scale(${k})`,borderRadius:'50%',offset:.76,easing:'ease-in'},
      {transform:`translate(${x}px,${y}px) scale(${k})`,borderRadius:'50%'}],{duration:950,fill:'both'}).finished;
  }catch{}
  if(!box.isConnected)return;
  end();landed();
}
function reveal(){
  const r=st.round,q=QUESTIONS[r.q],a=by(r.author);if(a.face&&!seen(a.id))store.set(seenKey(),[...(store.get(seenKey())||[]),a.id]);
  const vs=r.votes.filter(v=>v.voter!==a.id),hit=vs.filter(v=>v.guess===a.id).length;
  show(`<header><span>${q.short}</span><span>${st.cur+1} iš ${st.total}</span></header>
    <section class="split ${r.song?.photo?'withphoto':''}"><div>${said()}<br><h1 class="author pop" ${fit([a],44,r.song?.photo?5:7.4)}>${tag(a)}</h1><br><p class="ask">${hit?`Atspėjo ${hit} iš ${vs.length}.`:vs.length?'Neatspėjo niekas!':''} Dabar papasakok istoriją!</p><div class="timer"><i></i></div></div><div class="guesses">${groups(a.id)}</div></section>${foot('Toliau')}`,q.color);
  $('#next').onclick=()=>act('next');
  const party=()=>{if(!hit&&vs.length)confetti(1500)};
  if(a.face)boo(a.face,party);else party();
}
function board(top=99){
  const ps=ranked(st.players).slice(0,top),max=Math.max(1,points(ps[0])),rows=ps.length>8?Math.ceil(ps.length/2):ps.length;
  return `<div class="scores" style="grid-template-rows:repeat(${rows},auto);grid-auto-columns:minmax(0,1fr)">${ps.map((p,i)=>`<div class="score up" style="animation-delay:${(ps.length-i)*.08}s"><span>${place(ps,p)}</span><span class="bar" style="--w:${points(p)/max*100}%">${tag(p)}</span><span>${points(p)}</span></div>`).join('')}</div>`;
}
function scores(){
  show(`<header><h1 style="font-size:clamp(32px,4.4vw,90px)">Taškai</h1><span>100 už atspėtą, 50 už apgautą</span></header>${board()}${foot('Kitas klausimas')}`);
  $('#next').onclick=()=>act('next');
}
function finale(){
  const ps=ranked(st.players),win=ps.filter(p=>points(p)===points(ps[0])),aw=awards(ps);
  show(`<header><span>Kieno čia metai?</span><span>Laimingų 2027-ųjų!</span></header>
    <section class="final"><div><p class="ask">${win.length>1?'Laimėjo':'Vakaro nugalėtojas (-a)'}</p><h1 class="author pop ${win.length>1?'many':'crown'}" ${fit(win,win.length>1?23:29,win.length>1?3:5)}>${win.map(p=>tag(p)).join('<br>')}</h1><br>${board(5)}</div>
    <div>${aw.map((a,i)=>`<div class="award up" style="background:${QUESTIONS[i+1].color};animation-delay:${.6+i*.5}s">${a.title}<h2>${a.who.slice(0,3).map(p=>tag(p)).join(', ')}${a.who.length>3?' ir kiti':''}</h2>${a.note}</div>`).join('')}</div>
    <div><p class="ask">Mūsų metų dainos</p><br><div class="songs">${st.songs.map(x=>`<a class="song" target="_blank" rel="noopener" href="${esc(spotifyUrl(x.song,x.text))}">${https(x.song?.cover)?`<img class="cover" src="${https(x.song.cover)}" alt="">`:''}<span><b>${esc(x.text)}</b>${esc(by(x.player).name)}</span></a>`).join('')}</div></div></section>
    <footer><span class="muted">Dainą spausk ir atsidarys Spotify.</span><button class="btn line" id="reset">Baigti ir ištrinti duomenis</button></footer>`);
  $('#reset').onclick=reset;confetti(6000);
}
const VIEWS={collect:lobby,guess,votes,reveal,scores,finale};
async function poll(){
  if(!game)return;
  try{
    const s=await rpc('get_state',{p_code:game.code});fails=0;$('#net').hidden=true;
    if(!game)return;
    if(s.status==='gone'){store.del('m26:host');game=null;st=null;return startView()}
    st=s;const k=s.status+s.cur;
    if(k!==key){key=k;audio.pause();VIEWS[s.status]()}
    if(s.status==='collect')lobbyPatch();if(s.status==='guess'){guessPatch();s.players.forEach(p=>{if(p.face)loadOwn(p.face).catch(()=>own.delete(p.face))})}
  }catch(e){console.error(e);if(++fails>2)$('#net').hidden=false}
}
addEventListener('keydown',e=>{if((e.key===' '||e.key==='ArrowRight')&&!e.repeat&&!$('#dlg').open&&!e.target.closest('button,a')&&st&&st.status!=='collect'){e.preventDefault();$('#next')?.click()}});
const awake=()=>{if(!document.hidden)navigator.wakeLock?.request('screen').catch(()=>{})};
awake();document.addEventListener('visibilitychange',awake);
if(!game)startView();
(async function loop(){await poll();setTimeout(loop,1200)})();
