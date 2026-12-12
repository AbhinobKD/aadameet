(()=>{
const $=s=>document.querySelector(s);
const CFG={broker:'wss://a8e22050b9054b32ab8a6ab0c505d814.s1.eu.hivemq.cloud:8884/mqtt',chat:'hall/msg1',typ:'hall/typing',pres:'hall/presence/',dm:'hall/dm/',api:'https://pybackend-aadameet1.onrender.com/check-url',max:8000,keep:5,file:'hall/file/',ev:'hall/ev',pin:'hall/pin',fmax:67108864,fchunk:2097152,slots:64,fttl:86400,pmax:4294967296,auto:2097152,rtc:'hall/rtc/',ice:[],stun:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:stun.cloudflare.com:3478'}],turn:[],turnApi:'',vlt:'hall/vault/',vmax:31457280,vchunk:1048576,vslots:64,vfiles:20,grp:'hall/g/',gk:'hall/gk/',gq:'hall/gq/',gmax:32};
const S={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
const esc=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const HUES=[18,48,95,150,178,205,238,272,308,342],hueOf=n=>{let h=0;for(const c of n)h=(h*31+c.codePointAt(0))>>>0;return HUES[h%HUES.length]};
const color=n=>`oklch(.54 .13 ${hueOf(n)})`,nameColor=n=>`oklch(var(--nl,.46) .14 ${hueOf(n)})`;   /* avatars: one lightness for every hue; sender names follow the theme */
const ini=n=>(Array.from(n.trim())[0]||'?').toUpperCase();
const el=(c,t)=>{const d=document.createElement('div');if(c)d.className=c;if(t)d.textContent=t;return d};
const myId=S.get('id')||(()=>{const i='u_'+Math.random().toString(36).slice(2,10);S.set('id',i);return i})();
let client,me,cur='lab',seq=0,backlog=[],skipped=0,fx={},ctx=null,curTs=0,unr={},rkey,kp,myPub,tmo,lastCred,entered=false,ready=false,users=new Map,seen=new Set,typers=new Map,lastDay='',last=null,unread=0,fabN=0,typingOn=false,typeTimer,actx,hist=S.get('hist',[]),typText='',gseq={},pinMap={},G={},ST={},HM={};
const list=$('#msgs'),input=$('#in');
/* what kind of conversation an id is: the open Lab room, a created group (g_...), or a private chat (a person's id) */
const kindOf=id=>id==='lab'?'lab':String(id).startsWith('g_')?'grp':'dm';
const shapeOf=s=>{let h=0;for(const c of String(s))h=(h*31+c.codePointAt(0))>>>0;return h%6};
const mkAv=(name,id,ghost)=>{const a=el('av'+(ghost?' ghost':''),ghost?'':ini(name));a.dataset.s=shapeOf(id||name);a.style.background=color(name);return a};
const thrName=id=>id==='lab'?'Discussion Lab':kindOf(id)==='grp'?(G.get?.(id)?.name||'Group'):(users.get(id)?.name||'Private chat');
const pinsOf=th=>pinMap[th]||(pinMap[th]=[]);
let hT=0;const saveHist=()=>{clearTimeout(hT);hT=setTimeout(()=>S.set('hist',hist),350)},flushHist=()=>{if(hT){clearTimeout(hT);hT=0;S.set('hist',hist)}};
addEventListener('pagehide',flushHist);document.addEventListener('visibilitychange',()=>{if(document.hidden)flushHist()});

/* theme: Prefs (js/prefs.js) owns light/dark/accent. This keeps the browser/status bar the same colour as the screen. */
const resolveColor=(()=>{let c=null;return v=>{try{c=c||document.createElement('canvas').getContext('2d',{willReadFrequently:true});const t=document.createElement('i');t.style.cssText='position:fixed;visibility:hidden;color:var('+v+')';document.body.append(t);const col=getComputedStyle(t).color;t.remove();c.clearRect(0,0,1,1);c.fillStyle='#000';c.fillStyle=col;c.fillRect(0,0,1,1);const d=c.getImageData(0,0,1,1).data;return'#'+[d[0],d[1],d[2]].map(x=>x.toString(16).padStart(2,'0')).join('')}catch{return''}}})();
const chrome=()=>{const col=resolveColor($('#app').classList.contains('on')?'--surf':'--bg');if(col)document.querySelectorAll('meta[name=theme-color]').forEach(m=>{m.removeAttribute('media');m.content=col})};
Prefs.on(k=>{if(k==='theme'||k==='accent'||k==='system')requestAnimationFrame(chrome)});requestAnimationFrame(chrome);

function toast(t,ms){document.querySelector('.toast')?.remove();const d=el('toast',t);document.body.append(d);setTimeout(()=>d.remove(),ms||2400)}
function sheet(t,node,back){$('#sht').textContent=t;const b=$('#shb');b.replaceChildren(node);
 const h=$('#sht').parentElement;h.querySelector('.shb')?.remove();
 if(back){const k=document.createElement('button');k.type='button';k.className='ib shb';k.setAttribute('aria-label','Back');k.title='Back';k.innerHTML='<span class="mi">arrow_back</span>';k.onclick=()=>back();h.prepend(k)}
 $('#bg').classList.add('on')}
const closeSheet=()=>{$('#bg').classList.remove('on');$('#shb').replaceChildren()};
$('#shx').onclick=closeSheet;$('#bg').onclick=e=>{if(e.target.id==='bg')closeSheet()};
addEventListener('keydown',e=>{if(e.key==='Escape')closeSheet()});

/* login (password is never stored) */
const saved=S.get('who');if(saved){$('#dn').value=saved.n;$('#un').value=saved.u;$('#rm').checked=true}
$('#eye').onmousedown=e=>e.preventDefault();
$('#eye').onclick=()=>{const p=$('#pw'),s=p.type==='password';p.type=s?'text':'password';$('#eye .mi').textContent=s?'visibility_off':'visibility';$('#eye').setAttribute('aria-label',s?'Hide password':'Show password')};
if(saved&&!saved.k&&window.PasswordCredential)navigator.credentials.get({password:true,mediation:'silent'}).then(c=>{if(c?.password){$('#un').value=c.id;$('#pw').value=c.password;$('#form').requestSubmit()}}).catch(()=>{});
$('#form').onsubmit=e=>{e.preventDefault();const n=$('#dn').value.trim(),u=$('#un').value.trim(),p=$('#pw').value;if(!n||!u||!p)return;
 if($('#rm').checked)S.set('who',{n,u,k:!!$('#rk').value});else S.del('who');lastCred=$('#rm').checked?{n,u,p}:null;connect(n,u,p)};
const fail=m=>{clearTimeout(tmo);$('#err').textContent=m;$('#go').disabled=false;$('#go').textContent='Enter the lab';try{client?.end(true)}catch{}client=null};
async function connect(name,user,pass){
 if(typeof mqtt==='undefined')return fail('Could not load the chat library. Check your connection and refresh.');
 me={name};$('#err').textContent='';$('#go').disabled=true;$('#go').textContent='Connecting…';
 try{if(crypto.subtle){await initKeys();const rk=$('#rk').value;rkey=rk?await roomKey(rk):null}}catch{}
 try{await G.load?.()}catch{}
 const c=client=mqtt.connect(CFG.broker,{clientId:'aada_'+myId+'_'+Math.random().toString(16).slice(2,6),username:user,password:pass,protocolVersion:5,keepalive:60,clean:true,reconnectPeriod:3000,connectTimeout:15000,
  will:{topic:CFG.pres+myId,payload:JSON.stringify({userId:myId,name,status:'offline',k:myPub,timestamp:Date.now()}),qos:1,retain:true}});
 c.on('connect',()=>c===client&&onConnect());c.on('message',onMsg);
 c.on('error',e=>{if(entered||c!==client)return;const k=e.code,m=e.message||'';fail([4,5,134,135].includes(k)||/not authorized|bad user/i.test(m)?'The broker rejected this username or password.':'Could not connect: '+(m||'network error')+'.')});
 c.on('reconnect',()=>setConn(false));c.on('close',()=>setConn(false));
 clearTimeout(tmo);tmo=setTimeout(()=>{if(!entered&&c===client)fail('Connection timed out. Try again.')},16000);
}
function setConn(ok){$('#dot').classList.toggle('ok',ok);ok?updSub():$('#sub').textContent=entered?'Reconnecting…':'Connecting…'}
function onConnect(){
 setConn(true);loadTurn();client.subscribe([CFG.chat,CFG.typ,CFG.pres+'+',CFG.dm+myId+'/+/+',CFG.chat+'/r/+',CFG.ev,CFG.pin,CFG.rtc+myId+'/+',CFG.vlt+'i/+/g',CFG.vlt+'i/+/'+myId,CFG.vlt+'i/'+myId+'/+',CFG.gk+myId+'/+',CFG.gq+myId+'/+/+',...(G.subs?.()||[])],{qos:1});pub('online');fqSweep();
 if(entered)return;entered=true;clearTimeout(tmo);saveCred();
 $('#login').style.display='none';$('#app').classList.add('on');
 hist.forEach(m=>seen.add(m.id));showHome();
 setTimeout(flush,1800);renderMembers();setTimeout(()=>G.checkInvite?.(),900);
}
/* navigation: two panes. The conversation list ("home") is always there; on a phone the chat slides over it. UI.nav makes the back
   gesture / back button close the top-most thing (a page, then the chat) instead of leaving the app. */
let joinedShown=false;const LIVE=new Map;
function showHome(){
 popClose?.();stopTyping();setCtx(null);ST.close?.(true);cur='';
 $('#app').classList.remove('chatting');chrome();renderMembers()}
function enterThread(id){
 $('#app').classList.add('chatting');chrome();openThread(id);
 UI.nav.push(()=>showHome(),'chat');
 if(id==='lab'&&!joinedShown){joinedShown=true;sys('You joined the lab')}}
function leaveThread(){if(UI.nav.s.some(e=>e.key==='chat'))UI.nav.back();else showHome()}
$('#back').onclick=()=>{Haptics.select();leaveThread()};
const empty=()=>{const d=el('empty'),k=kindOf(cur),t=k==='lab'?['science','The lab is quiet','Start a thread, share a mockup idea or drop a code snippet.']:k==='grp'?['waving_hand','Say hello','This is the start of '+thrName(cur)+'. Messages here are end-to-end encrypted for members only.']:['lock','Just the two of you','Private messages are end-to-end encrypted. They are delivered when the other person is back online.'];
 d.id='empty';const i=el('mi',t[0]),b=document.createElement('b');b.textContent=t[1];d.append(i,b,document.createElement('br'),document.createTextNode(t[2]));list.append(d)};
const pub=s=>client?.connected&&client.publish(CFG.pres+myId,JSON.stringify({userId:myId,name:me.name,status:s,k:myPub,timestamp:Date.now()}),{qos:1,retain:true});

/* incoming */
const cleanR=r=>r&&typeof r.n==='string'?{id:String(r.id||'').replace(/[^\w-]/g,'_').slice(0,60),n:r.n.slice(0,24),t:String(r.t||'').slice(0,100)}:undefined;
async function unpack(d,key){
 if(!d||typeof d.name!=='string'||typeof d.userId!=='string')return null;let t=d.message,bad=false,r;
 if(typeof d.e==='string'){try{t=await dec(key,d.e)}catch{t='Encrypted message. Your room key is missing or different.';bad=true}}
 if(typeof t!=='string')return null;
 if(t.startsWith('::rp::')){try{const o=JSON.parse(t.slice(6));t=String(o.m);r=cleanR(o.r)}catch{}}
 if(t.startsWith('::stk::')){t=await ST.accept?.(t);if(typeof t!=='string')return null}
 return{id:String(d.id||d.userId+d.timestamp).replace(/[^\w-]/g,'_').slice(0,60),userId:d.userId.slice(0,40),name:d.name.slice(0,24)||'Guest',message:t.slice(0,CFG.max),timestamp:Number(d.timestamp)||Date.now(),q:Number(d.q)||0,bad,ed:d.ed?1:0,r}}
/* private mailbox: hall/dm/<to>/<from>/<slot>, retained (last 5 per sender) so offline people get messages on return; cleared once delivered */
let pendingDm=[];
/* who is who: presence messages carry each person's public key, and anyone with the broker login can publish on any presence topic, so a key is
   trusted only when (1) the message sits on the topic of the id it claims, (2) it is a well-formed P-256 key, and (3) it matches the key first seen for
   that id on this device (pinned). A different key is held back, and the old one keeps being used, until the user compares safety codes and accepts it. */
/*KEY-START*/
const validJwk=k=>!!k&&k.kty==='EC'&&k.crv==='P-256'&&/^[\w-]{43}$/.test(k.x||'')&&/^[\w-]{43}$/.test(k.y||'');
let keyPins=S.get('kpin',{});
function trustKey(id,name,k,prev){
 if(!validJwk(k))return{k:prev?.k,alt:prev?.alt};
 const pin=keyPins[id];
 if(!pin){keyPins[id]={x:k.x,y:k.y};const ids=Object.keys(keyPins);if(ids.length>500)delete keyPins[ids[0]];S.set('kpin',keyPins);return{k:{kty:'EC',crv:'P-256',x:k.x,y:k.y},alt:null}}
 const old={kty:'EC',crv:'P-256',x:pin.x,y:pin.y};
 if(pin.x===k.x&&pin.y===k.y)return{k:old,alt:null};
 if(prev?.alt?.k.x!==k.x||prev?.alt?.k.y!==k.y)sys('⚠ '+name+'’s encryption key changed. Private messages keep using the old key until you compare safety codes (tap the line under their name) and accept the new one.');
 return{k:old,alt:{k:{kty:'EC',crv:'P-256',x:k.x,y:k.y}}}}
async function safetyCode(a,b){const d=new Uint8Array(await crypto.subtle.digest('SHA-256',te.encode([a.x+a.y,b.x+b.y].sort().join('|')))),g=[];for(let i=0;i<6;i++)g.push(String((d[2*i]<<8|d[2*i+1])%10000).padStart(4,'0'));return g.join(' ')}
/*KEY-END*/
async function verifyKey(id){
 const u=users.get(id);if(!u?.k||!myPub)return;
 const mine={x:myPub.x,y:myPub.y};
 if(u.alt){
  const o=await safetyCode(mine,u.k),n=await safetyCode(mine,u.alt.k);
  if(confirm(u.name+'’s encryption key changed.\n\nCode with the old key:\n'+o+'\n\nCode with the new key:\n'+n+'\n\nAsk '+u.name+' to read you their new code (in person or by phone). Accept the new key only if it matches.')){
   keyPins[id]={x:u.alt.k.x,y:u.alt.k.y};S.set('kpin',keyPins);users.set(id,{...u,k:u.alt.k,alt:null});retryDm(id);renderMembers();toast('New key accepted.')}}
 else alert('Safety code with '+u.name+':\n\n'+await safetyCode(mine,u.k)+'\n\nAsk '+u.name+' to open this same screen. If you both see the same code, nobody is intercepting your private messages.')}
$('#ttl').onclick=$('#tav').onclick=$('#info').onclick=()=>{if(cur)HM.info?.(cur)};
[$('#ttl'),$('#tav')].forEach(n=>n.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();n.click()}}));
const clearSlot=t=>{if(client?.connected)client.publish(t,'',{qos:1,retain:true})};
function retryDm(id){G.retry?.(id);if(!pendingDm.length)return;const q=pendingDm.filter(x=>x.from===id);pendingDm=pendingDm.filter(x=>x.from!==id);q.forEach(x=>onMsg(x.topic,x.buf))}
async function onMsg(topic,buf){
 if(topic.startsWith(CFG.rtc+myId+'/'))return onRtc(topic,buf.toString());
 if(topic.startsWith(CFG.gk))return G.onKey?.(topic,buf);
 if(topic.startsWith(CFG.gq))return G.onReq?.(topic,buf);
 if(topic.startsWith(CFG.grp))return onGrp(topic,buf);
 if(topic.startsWith(CFG.vlt+'h/'))return buf.length&&vst.hid[topic]?.(buf);
 if(topic.startsWith(CFG.vlt+'d/'))return onVChunk(topic,buf);
 if(topic.startsWith(CFG.vlt+'i/'))return onVIdx(topic,buf);
 if(topic.startsWith(CFG.file))return onChunk(topic,buf);
 let d;try{d=JSON.parse(buf.toString())}catch{return}
 if(topic===CFG.ev)return onEv(d);if(topic===CFG.pin)return onPin(d);
 const dmT=topic.startsWith(CFG.dm+myId+'/');
 if(topic.startsWith(CFG.chat)||dmT){const dm=dmT;if(!d)return;if(seen.has(String(d.id))){if(dm)clearSlot(topic);return}
  const k=dm?await peerKey(d.userId):rkey;
  if(dm&&!k){if(typeof d.userId==='string'&&pendingDm.length<50)pendingDm.push({from:d.userId,topic,buf});return}
  const m=await unpack(d,k);
  if(dm&&(!m||m.bad)){clearSlot(topic);return}
  if(!m||seen.has(m.id))return;
  if(m.q>seq)seq=m.q;
  m.th=dm?m.userId:'lab';
  if(!ready){if(m.bad)skipped++;else{seen.add(m.id);backlog.push(m);if(dm)clearSlot(topic)}return}
  seen.add(m.id);if(!m.bad)store(m);liveNote(m);if(dm)clearSlot(topic);
  if(m.th===cur)add(m,m.userId===myId);else{unr[m.th]=(unr[m.th]||0)+1;renderMembers()}
  if(m.userId!==myId)notify(m)}
 else if(topic.startsWith(CFG.pres)){if(!d||typeof d.userId!=='string'||typeof d.name!=='string'||topic.slice(CFG.pres.length)!==d.userId)return;
  const id=d.userId.slice(0,40),on=d.status==='online',prev=users.get(id);
  if(id!==myId){const tk=trustKey(id,d.name.slice(0,24),d.k,prev);users.set(id,{name:d.name.slice(0,24),online:on,k:tk.k,alt:tk.alt});if(tk.k)retryDm(id);if(ready&&(!prev||prev.online!==on))sys(`${d.name.slice(0,24)} ${on?'joined':'left'}`)}
  renderMembers()}
 else if(topic===CFG.typ){if(!d||d.userId===myId||typeof d.name!=='string')return;typingEv('lab',d)}
}
/* group traffic: hall/g/<id>/{m|r/<slot>|ev|typ|pin}. Everything except typing is AES-GCM under the group key of the epoch named in the message. */
async function onGrp(topic,buf){
 const q=topic.slice(CFG.grp.length).split('/'),gid=q[0],kind=q[1];if(!G.has?.(gid))return;
 let d;try{d=JSON.parse(buf.toString())}catch{return}if(!d||typeof d!=='object')return;
 if(kind==='typ'){if(d.userId===myId||typeof d.name!=='string'||!G.isMember(gid,d.userId))return;return typingEv(gid,d)}
 if(kind==='ev')return onEv(d,gid);if(kind==='pin')return onPin(d,gid);
 if(kind!=='m'&&kind!=='r')return;
 if(seen.has(String(d.id))||typeof d.e!=='string')return;
 const ep=Number(d.ep)||0,k=G.keyAt(gid,ep);
 if(!k){G.hold?.(gid,topic,buf);return}
 if(!G.accepts(gid,d.userId,ep))return;
 const m=await unpack(d,k);if(!m||m.bad||seen.has(m.id))return;
 if(m.q>(gseq[gid]||0))gseq[gid]=m.q;
 m.th=gid;
 if(!ready){seen.add(m.id);backlog.push(m);return}
 seen.add(m.id);store(m);liveNote(m);
 if(m.th===cur)add(m,m.userId===myId);else{unr[m.th]=(unr[m.th]||0)+1;renderMembers()}
 if(m.userId!==myId)notify(m)}
function showTyping(){const n=[...typers.values()].filter(v=>v.th===cur).map(v=>v.n);typText=!n.length?'':n.length>2?'Several people are typing…':n.join(' and ')+(n.length>1?' are':' is')+' typing…';updSub()}
function typingEv(th,d){const key=th+'|'+d.userId;clearTimeout(typers.get(key)?.t);
 if(d.typing)typers.set(key,{n:d.name.slice(0,24),th,t:setTimeout(()=>{typers.delete(key);showTyping()},4500)});else typers.delete(key);showTyping()}
function renderMembers(){HM.render?.();updSub()}
function updSub(){
 const k=kindOf(cur),u=users.get(cur),on=[...users.values()].filter(x=>x.online).length+1;
 $('#subw').classList.toggle('typing-on',!!typText);$('#ttl').style.cursor='pointer';
 if(!client?.connected||!cur)return;
 $('#sub').textContent=typText||(k==='dm'?(u?.alt?'⚠ Key changed · tap to review':(u?.online?'Online':'Away')+' · encrypted')+(u?.online===false?' · delivered when they return':''):k==='lab'?on+' in the lab'+(rkey?' · encrypted':''):(G.get?.(cur)?G.get(cur).members.length+' members · '+G.get(cur).members.filter(x=>x.id===myId||users.get(x.id)?.online).length+' online':''))}

/* render */
function fmt(s){return esc(s).replace(/`([^`\n]+)`/g,'<code>$1</code>').replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/(^|\s)_(.+?)_(?=\s|$)/g,'$1<i>$2</i>').replace(/(^|\s)@([\p{L}\p{N}_][\p{L}\p{N}_.-]*)/gu,(a,sp,n)=>sp+'<span class="mn'+(isMe(n)?' me':'')+'">@'+n+'</span>').replace(/https?:\/\/[^\s<]+/g,u=>`<a href="${u}" data-u="${u}" rel="noopener noreferrer">${u}</a>`)}
function codeBlock(lang,code){
 const d=el('code'),run=/^(html|css|js|javascript|markup)$/i.test(lang);
 d.innerHTML=`<div class="ch"><span>${esc(lang||'text')}</span><span><button data-a="copy">Copy</button>${run?'<button data-a="run">Run</button>':''}</span></div><pre></pre>`;
 d.querySelector('pre').textContent=code;
 d.onclick=e=>{const a=e.target.dataset.a;if(a==='copy')navigator.clipboard?.writeText(code).then(()=>toast('Copied'),()=>toast('Copy failed'));if(a==='run')preview(lang,code)};
 return d}
function body(text){
 if(text.startsWith('::stk::')){const n=ST.node?.(text);if(n){const x=document.createDocumentFragment();x.append(n);return x}}
 if(text.startsWith('::file::')){const c=fileCard(text);if(c){const x=document.createDocumentFragment();x.append(c);return x}}
 const f=document.createDocumentFragment(),re=/```(\w*)\n?([\s\S]*?)```/g;let i=0,m;
 const tx=s=>{s=s.replace(/^\n+|\n+$/g,'');if(!s.trim())return;const d=el('tx');d.innerHTML=fmt(s);f.append(d)};
 while((m=re.exec(text))){tx(text.slice(i,m.index));f.append(codeBlock(m[1]||'html',m[2].trim()));i=re.lastIndex}
 tx(text.slice(i));return f}
function sys(t){document.getElementById('empty')?.remove();list.append(el('sys',t));last=null;toBottom()}
function build(m,own,g){
 const row=el('row'+(own?' me':'')+(g?'':' first'));row.dataset.id=m.id;
 if(!own)row.append(mkAv(m.name,m.userId,g));
 const b=el('b'+(!m.del&&m.message.startsWith('::stk::')?' stk':''));
 if(!own&&!g){const n=el('nm',m.name);n.style.color=nameColor(m.name);b.append(n)}
 if(m.del)b.append(el('tx del','This message was deleted'));
 else{
  if(m.r){const q=el('rq'),n=document.createElement('b'),t=document.createElement('span');q.dataset.r=m.r.id;n.textContent=m.r.n;t.textContent=m.r.t;q.append(n,t);b.append(q)}
  curTs=m.timestamp;b.append(body(m.message));
  if(m.rx){const x=el('rx');for(const[e,u]of Object.entries(m.rx)){const sp=document.createElement('span');sp.textContent=e+' '+u.length;sp.dataset.em=e;if(u.includes(myId))sp.className='mine';x.append(sp)}b.append(x)}}
 b.append(el('t',(m.ed&&!m.del?'edited · ':'')+new Date(m.timestamp).toLocaleTimeString([], {hour:'numeric',minute:'2-digit'})));
 row.append(b);return row}
function add(m,own,quiet){
 document.getElementById('empty')?.remove();
 const day=new Date(m.timestamp).toDateString();
 if(day!==lastDay){lastDay=day;list.append(el('day',new Date(m.timestamp).toLocaleDateString([], {weekday:'short',month:'short',day:'numeric'})));last=null}
 const g=last&&last.u===m.userId&&m.timestamp-last.t<3e5;last={u:m.userId,t:m.timestamp};
 const near=list.scrollHeight-list.scrollTop-list.clientHeight<160;
 const r=build(m,own,g);if(!quiet)r.classList.add('new');list.append(r);
 if(quiet)return;if(own||near)toBottom();else{fabN++;fab()}
}
const toBottom=()=>{list.scrollTop=list.scrollHeight;fabN=0;fab()};
function fab(){const f=$('#fab'),far=list.scrollHeight-list.scrollTop-list.clientHeight>240;f.classList.toggle('on',far||fabN>0);f.querySelector('i')?.remove();if(fabN){const i=document.createElement('i');i.textContent=fabN;f.append(i)}}
list.addEventListener('scroll',()=>{if(list.scrollHeight-list.scrollTop-list.clientHeight<60)fabN=0;fab()},{passive:true});
$('#fab').onclick=toBottom;
list.addEventListener('click',e=>{const a=e.target.closest('a[data-u]');if(a){e.preventDefault();linkSheet(a.dataset.u)}});
function store(m){hist.push(m);const c={};for(let i=hist.length-1;i>=0;i--){const t=hist[i].th||'lab';c[t]=(c[t]||0)+1;if(c[t]>200)hist[i]=null}hist=hist.filter(Boolean).slice(-900);saveHist()}

/* send */
async function send(txt,opt){
 const v=(txt??input.value).trim();if(!v)return;if(txt==null&&v.length>CFG.max)return longAsFile(v);
 if(!client?.connected)return toast('Offline. Reconnecting…');
 if(txt==null&&ctx?.k==='edit'){const t=ctx.m;setCtx(null);return editMsg(t,v)}
 const k=kindOf(cur),dm=k==='dm',useRp=(txt==null||opt?.wire)&&ctx?.k==='reply',
  rp=useRp?{id:ctx.m.id,n:ctx.m.name,t:snip(ctx.m.message)}:undefined,
  m={id:myId+'_'+Date.now().toString(36),userId:myId,name:me.name,message:v.slice(0,CFG.max),timestamp:Date.now(),th:cur,r:rp},
  inner=opt?.wire||m.message,wire=rp?'::rp::'+JSON.stringify({r:rp,m:inner}):inner;
 try{const p={id:m.id,userId:myId,name:me.name,timestamp:m.timestamp};let t=CFG.chat,ret=false;
  if(dm){const k=await peerKey(cur);if(!k){Haptics.error();return toast('They have not opened the updated app yet, so there is no key to encrypt with.')}p.e=await enc(k,wire);
   const dq=S.get('dmq',{});dq[cur]=((dq[cur]||0)+1)%1e6;S.set('dmq',dq);t=CFG.dm+cur+'/'+myId+'/'+dq[cur]%CFG.keep;ret=true}
  else if(k==='grp'){const gk=G.keyNow?.(cur);if(!gk){Haptics.error();return toast('This group has no key on this device yet.')}p.e=await enc(gk,wire);p.ep=G.epoch(cur);p.q=m.q=(gseq[cur]=(gseq[cur]||0)+1);t=CFG.grp+cur+'/r/'+p.q%CFG.keep;ret=true}
  else{if(rkey)p.e=await enc(rkey,wire);else p.message=wire;p.q=++seq;m.q=p.q;t=CFG.chat+'/r/'+p.q%CFG.keep;ret=true}
  client.publish(t,JSON.stringify(p),{qos:1,retain:ret})}catch{Haptics.error();return toast('Could not send. Try again.')}
 seen.add(m.id);store(m);add(m,true);Haptics.tap();
 if(txt==null){input.value='';fit();stopTyping();setCtx(null);$('#comp').classList.remove('has')}else if(rp)setCtx(null);return true}
$('#send').onclick=()=>{send();input.focus()};
const touch=matchMedia('(pointer:coarse)').matches;
input.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&((!e.shiftKey&&!touch&&Prefs.get('enter'))||e.ctrlKey||e.metaKey)){e.preventDefault();send()}
 if((e.ctrlKey||e.metaKey)&&/^[bi]$/i.test(e.key)){e.preventDefault();wrap(e.key.toLowerCase()==='b'?'**':'_')}});
function wrap(w){const s=input.selectionStart,e=input.selectionEnd,t=input.value.slice(s,e)||'text';input.setRangeText(w+t+w,s,e,'select');input.focus()}
function fit(){input.style.height='auto';input.style.height=Math.min(input.scrollHeight,140)+'px'}
input.addEventListener('input',()=>{fit();$('#comp').classList.toggle('has',!!input.value.trim());if(!client?.connected||kindOf(cur)==='dm')return;if(!typingOn){typingOn=true;tp(true)}clearTimeout(typeTimer);typeTimer=setTimeout(stopTyping,2500)});
const tp=v=>{const k=kindOf(cur);if(!client?.connected||k==='dm')return;client.publish(k==='grp'?CFG.grp+cur+'/typ':CFG.typ,JSON.stringify({userId:myId,name:me.name,typing:v,timestamp:Date.now()}),{qos:0})};
function stopTyping(){clearTimeout(typeTimer);if(typingOn){typingOn=false;tp(false)}}
const insertCode=()=>{const s=input.selectionStart;input.setRangeText('```html\n\n```',s,input.selectionEnd,'end');input.setSelectionRange(s+8,s+8);input.focus();fit();$('#comp').classList.add('has')};
const clearView=()=>{if(!confirm('Clear this conversation on this device? Others keep their copy.'))return;hist=hist.filter(m=>(m.th||'lab')!==cur);saveHist();list.replaceChildren();lastDay='';last=null;empty()};

/* privacy: end-to-end keys (Web Crypto) */
const b64=b=>{const u=b instanceof Uint8Array?b:new Uint8Array(b);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)},
unb=s=>{const t=atob(s),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);return u},te=new TextEncoder,dmKeys={};
const idb=(mode,fn)=>new Promise((ok,no)=>{const r=indexedDB.open('aadameet',1);r.onupgradeneeded=()=>r.result.createObjectStore('k');r.onerror=()=>no(r.error);
 r.onsuccess=()=>{const q=fn(r.result.transaction('k',mode).objectStore('k'));q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)}});
async function initKeys(){
 try{kp=await idb('readonly',s=>s.get('kp'))}catch{}
 if(!kp?.privateKey||!kp?.publicKey){kp=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveKey']);try{await idb('readwrite',s=>s.put(kp,'kp'))}catch{}}
 myPub=await crypto.subtle.exportKey('jwk',kp.publicKey)}
async function roomKey(p){const m=await crypto.subtle.importKey('raw',te.encode(p),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt:te.encode('aadameet-lab-v1'),iterations:150000,hash:'SHA-256'},m,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function dmKey(j){const id=j.x+j.y;return dmKeys[id]||(dmKeys[id]=await crypto.subtle.deriveKey({name:'ECDH',public:await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:j.x,y:j.y},{name:'ECDH',namedCurve:'P-256'},false,[])},kp.privateKey,{name:'AES-GCM',length:256},false,['encrypt','decrypt']))}
const peerKey=async id=>{try{const k=users.get(id)?.k;return k?await dmKey(k):null}catch{return null}};
async function enc(k,t){const iv=crypto.getRandomValues(new Uint8Array(12));return b64(iv)+'.'+b64(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,te.encode(t)))}
async function dec(k,s){const[a,b]=s.split('.');return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb(a)},k,unb(b)))}
/* which key(s) protect something in a given scope. Groups keep every key epoch you were a member for, newest first. */
const keysOfG=async(g,peer)=>!g?[await peerKey(peer)]:g===1?[rkey]:(G.keysFor?.(g)||[]);
const sigKey=async(g,peer)=>!g?await peerKey(peer):g===1?rkey:(G.keyNow?.(g)||null);
const gOf=g=>!g?0:(typeof g==='string'&&/^g_\w{1,24}$/.test(g)?g:1);
/* group features: replies, reactions, edit/delete, mentions, pins */
const EMO=['👍','❤️','😂','🎉','🤔','👀'];
const snip=t=>t.startsWith('::file::')?'File':t.startsWith('::stk::')?'Sticker':t.replace(/\s+/g,' ').slice(0,100);
const isMe=n=>!!me&&me.name.split(/\s+/)[0].toLowerCase()===n.toLowerCase();
const mentioned=t=>[...t.matchAll(/(^|\s)@([\p{L}\p{N}_][\p{L}\p{N}_.-]*)/gu)].some(x=>isMe(x[2]));
function setCtx(k,m){const pv=ctx;ctx=k?{k,m}:null;$('#ctx').classList.toggle('on',!!k);
 if(!k){if(pv?.k==='edit'){input.value='';fit()}return}
 $('#ctxt').textContent=(k==='edit'?'Editing: ':'Replying to '+m.name+': ')+snip(m.message);
 if(k==='edit'){input.value=m.message;fit()}input.focus()}
$('#ctxx').onclick=()=>setCtx(null);
function redraw(id){const m=hist.find(x=>x.id===id),old=list.querySelector('[data-id="'+id+'"]');
 if(m&&old)old.replaceWith(build(m,m.userId===myId,!old.classList.contains('first')))}
const evT=th=>th==='lab'?CFG.ev:CFG.grp+th+'/ev',keyFor=(th,ep)=>th==='lab'?rkey:G.keyAt?.(th,ep);
async function pubEv(ev,th=cur){
 if(!client?.connected)return toast('Offline. Reconnecting…');
 const p={userId:myId},k=th==='lab'?rkey:G.keyNow?.(th);
 if(th!=='lab'){if(!k)return toast('This group has no key on this device yet.');p.ep=G.epoch(th)}
 if(k)p.e=await enc(k,JSON.stringify(ev));else p.ev=ev;
 client.publish(evT(th),JSON.stringify(p),{qos:1});await onEv(p,th)}
async function onEv(d,th='lab'){
 if(!d||typeof d.userId!=='string')return;let ev=d.ev;
 if(typeof d.e==='string'){try{ev=JSON.parse(await dec(keyFor(th,Number(d.ep)||0),d.e))}catch{return}}
 else if(th!=='lab')return;
 if(!ev||typeof ev.id!=='string')return;
 const m=hist.find(x=>x.id===ev.id),u=d.userId.slice(0,40);if(!m||(m.th||'lab')!==th)return;
 if(th!=='lab'&&!G.isMember(th,u))return;
 if(ev.t==='rx'&&EMO.includes(ev.em)){m.rx=m.rx||{};const a=(m.rx[ev.em]||[]).filter(x=>x!==u);if(ev.on)a.push(u);if(a.length)m.rx[ev.em]=a;else delete m.rx[ev.em];if(!Object.keys(m.rx).length)m.rx=undefined}
 else if(m.userId!==u)return;
 else if(ev.t==='ed'&&typeof ev.text==='string'&&!m.del){m.message=ev.text.slice(0,CFG.max);m.ed=1}
 else if(ev.t==='dl'){m.del=1;m.message='';m.rx=undefined;m.r=undefined;if(pinsOf(th).some(x=>x.id===m.id)){pinMap[th]=pinsOf(th).filter(x=>x.id!==m.id);if(th===cur)showPins()}}
 else return;
 saveHist();redraw(m.id)}
const react=(m,em)=>{Haptics.select();return pubEv({t:'rx',id:m.id,em,on:(m.rx?.[em]||[]).includes(myId)?0:1},m.th||'lab')};
const ringSeq=th=>th==='lab'?seq:(gseq[th]||0),ringTopic=m=>(m.th||'lab')==='lab'?CFG.chat+'/r/'+m.q%CFG.keep:CFG.grp+m.th+'/r/'+m.q%CFG.keep;
const inWindow=m=>m.q>0&&m.q>ringSeq(m.th||'lab')-CFG.keep;
async function editMsg(m,v){
 const th=m.th||'lab',text=v.slice(0,CFG.max);await pubEv({t:'ed',id:m.id,text},th);
 if(inWindow(m)&&client?.connected){const wire=m.r?'::rp::'+JSON.stringify({r:m.r,m:text}):text,p={id:m.id,userId:myId,name:me.name,timestamp:m.timestamp,q:m.q,ed:1},k=th==='lab'?rkey:G.keyNow?.(th);
  if(th!=='lab'&&!k)return;
  if(k){p.e=await enc(k,wire);if(th!=='lab')p.ep=G.epoch(th)}else p.message=wire;
  client.publish(ringTopic(m),JSON.stringify(p),{qos:1,retain:true})}}
async function delMsg(m){
 let fm;if(m.message.startsWith('::file::')){try{fm=JSON.parse(m.message.slice(8))}catch{}}
 const inw=inWindow(m),t=ringTopic(m);Haptics.warning();await pubEv({t:'dl',id:m.id},m.th||'lab');
 if(inw&&client?.connected)client.publish(t,'',{qos:1,retain:true});
 if(fm&&/^[\w-]+$/.test(fm.id||'')){clearSlots(fm);if(fm.m==='p'&&fx[fm.id])fx[fm.id].blob=null}}
function showPins(){const b=$('#pinbar'),a=pinsOf(cur),l=a[a.length-1];b.style.display=l&&kindOf(cur)!=='dm'?'':'none';if(l)$('#pint').textContent=(a.length>1?a.length+' pinned · ':'')+l.n+': '+l.t}
async function savePins(th=cur){if(!client?.connected)return;const a=pinsOf(th),p={by:myId},k=th==='lab'?rkey:G.keyNow?.(th);
 if(th!=='lab'){if(!k)return;p.ep=G.epoch(th)}
 if(k)p.e=await enc(k,JSON.stringify(a));else p.pins=a;
 client.publish(th==='lab'?CFG.pin:CFG.grp+th+'/pin',JSON.stringify(p),{qos:1,retain:true});showPins()}
const togglePin=(m,was)=>{const th=m.th||'lab',a=pinsOf(th);pinMap[th]=was?a.filter(x=>x.id!==m.id):[...a,{id:m.id,n:m.name,t:snip(m.message)}].slice(-3);savePins(th)};
async function onPin(d,th='lab'){let a=d?.pins;if(typeof d?.e==='string'){try{a=JSON.parse(await dec(keyFor(th,Number(d.ep)||0),d.e))}catch{a=[]}}else if(th!=='lab')return;
 pinMap[th]=Array.isArray(a)?a.slice(-3).map(cleanR).filter(Boolean):[];showPins()}
const jump=id=>{const o=list.querySelector('[data-id="'+id+'"]');o?o.scrollIntoView({block:'center',behavior:'smooth'}):toast('That message is not on this device')};
$('#pinbar').onclick=()=>{const w=el('opts');pinsOf(cur).slice().reverse().forEach(p=>{const b=document.createElement('button'),t=document.createElement('span');b.innerHTML='<span class="mi">push_pin</span>';t.textContent=p.n+': '+p.t;b.append(t);b.onclick=()=>{closeSheet();jump(p.id)};w.append(b)});sheet('Pinned messages',w)};
let popClose=null,closedAt=0,lastTouch=0,lpAt=0;
function msgPop(m,row){
 if(m.del)return;popClose?.();
 const own=m.userId===myId,grp=kindOf(cur)!=='dm',f=m.message.startsWith('::file::'),sk=m.message.startsWith('::stk::'),bg=el('pbg'),pill=el('ppill'),menu=el('pmenu');
 row.scrollIntoView({block:'nearest'});
 const close=()=>{bg.remove();pill.remove();menu.remove();row.classList.remove('lift');popClose=null;closedAt=Date.now()};popClose=close;bg.onclick=close;
 const opt=(ic,tx,fn,cls)=>{const b=document.createElement('button'),t=document.createElement('span');b.innerHTML='<span class="mi">'+ic+'</span>';t.textContent=tx;b.append(t);if(cls)b.className=cls;b.onclick=()=>{close();fn()};menu.append(b)};
 if(grp)EMO.forEach(e=>{const b=document.createElement('button');b.textContent=e;if((m.rx?.[e]||[]).includes(myId))b.className='mine';b.onclick=()=>{close();react(m,e)};pill.append(b)});
 opt('reply','Reply',()=>setCtx('reply',m));
 if(sk)opt('bookmark_add','Save sticker',()=>ST.saveFrom?.(m.message));
 if(!f&&!sk)opt('content_copy','Copy text',()=>navigator.clipboard?.writeText(m.message).then(()=>toast('Copied'),()=>{}));
 if(grp){const was=pinsOf(cur).some(x=>x.id===m.id);opt('push_pin',was?'Unpin':'Pin to top',()=>togglePin(m,was))}
 if(grp&&own&&!f&&!sk)opt('edit','Edit',()=>setCtx('edit',m));
 if(grp&&own)opt('delete','Delete for everyone',()=>delMsg(m),'danger');
 document.body.append(bg);if(grp)document.body.append(pill);document.body.append(menu);row.classList.add('lift');
 const r=row.getBoundingClientRect(),bb=row.querySelector('.b').getBoundingClientRect(),W=innerWidth,H=innerHeight,lo=72,g=8,ph=grp?pill.offsetHeight:0,mh=menu.offsetHeight;
 let pt,mt;
 if(r.top-ph-g>=lo){pt=r.top-ph-g;mt=r.bottom+g;if(mt+mh>H-12)mt=Math.max(lo,pt-mh-g)}
 else{pt=r.bottom+g;mt=pt+ph+g;if(mt+mh>H-12)mt=Math.max(lo,r.top-mh-g)}
 const put=(n,y)=>{const w=n.offsetWidth;n.style.top=Math.min(Math.max(y,8),H-n.offsetHeight-8)+'px';n.style.left=Math.min(Math.max(own?bb.right-w:bb.left,12),W-w-12)+'px'};
 if(grp)put(pill,pt);put(menu,mt)}
addEventListener('keydown',e=>{if(e.key==='Escape')popClose?.()});addEventListener('resize',()=>popClose?.());
/* opening the menu: hold on touch screens, double-click with a mouse (a single tap/click does nothing) */
const rowMsg=row=>row&&hist.find(x=>x.id===row.dataset.id);
list.addEventListener('click',e=>{
 const t=e.target,row=t.closest('.row');if(!row)return;
 const rq=t.closest('.rq');if(rq)return jump(rq.dataset.r);
 const rx=t.closest('.rx span'),m=rowMsg(row);if(rx&&m&&kindOf(cur)!=='dm')react(m,rx.dataset.em)});
list.addEventListener('dblclick',e=>{
 if(Date.now()-lastTouch<800||Date.now()-closedAt<500)return;
 const t=e.target,row=t.closest('.row'),m=rowMsg(row);if(!m||t.closest('a,button,pre,.rq,.rx'))return;
 getSelection().removeAllRanges();msgPop(m,row)});
list.addEventListener('mousedown',e=>{if(e.detail>1&&e.target.closest('.row')&&!e.target.closest('pre'))e.preventDefault()});
let lp=0,lpX=0,lpY=0;const lpStop=()=>{clearTimeout(lp);lp=0};
list.addEventListener('touchstart',e=>{
 lastTouch=Date.now();if(popClose||e.touches.length!==1)return;
 const t=e.target,row=t.closest('.row'),m=rowMsg(row);if(!m||t.closest('a,pre,.rq,.rx'))return;
 lpX=e.touches[0].clientX;lpY=e.touches[0].clientY;
 lp=setTimeout(()=>{lp=0;lpAt=Date.now();Haptics.medium();msgPop(m,row)},450)},{passive:true});
list.addEventListener('touchmove',e=>{const p=e.touches[0];if(lp&&Math.hypot(p.clientX-lpX,p.clientY-lpY)>10)lpStop()},{passive:true});
['touchend','touchcancel','scroll'].forEach(n=>list.addEventListener(n,lpStop,{passive:true}));
list.addEventListener('contextmenu',e=>{if(Date.now()-lastTouch<1500)e.preventDefault()});
/* while the menu is open, the next click/tap anywhere (message, file, empty space) only closes it */
document.addEventListener('click',e=>{
 if(!popClose)return;
 if(Date.now()-lpAt<600){e.preventDefault();e.stopPropagation();return}
 if(e.target.closest('.ppill,.pmenu'))return;
 e.preventDefault();e.stopPropagation();popClose()},true);
input.addEventListener('input',()=>{
 const box=$('#mnb'),q=/(?:^|\s)@([\p{L}\p{N}_.-]*)$/u.exec(input.value.slice(0,input.selectionStart));
 const pool=kindOf(cur)==='grp'?(G.members?.(cur)||[]).filter(x=>x.id!==myId):kindOf(cur)==='lab'?[...users.values()]:[];
 const names=q&&pool.length?pool.map(u=>u.name.split(/\s+/)[0]).filter((n,i,a)=>a.indexOf(n)===i&&n.toLowerCase().startsWith(q[1].toLowerCase())).slice(0,6):[];
 box.replaceChildren();box.style.display=names.length?'':'none';
 names.forEach(n=>{const b=document.createElement('button');b.textContent='@'+n;b.onmousedown=e=>e.preventDefault();
  b.onclick=()=>{const p=input.selectionStart,pre=input.value.slice(0,p).replace(/@[\p{L}\p{N}_.-]*$/u,'@'+n+' ');input.value=pre+input.value.slice(p);input.setSelectionRange(pre.length,pre.length);box.style.display='none';input.focus();fit()};box.append(b)})});

/* files, two modes (picked by size):
   STORED  up to CFG.fmax -> cut into CFG.fchunk binary pieces, each encrypted on its own (AES-GCM) and published retained on a fixed ring of CFG.slots topics
           owned by the sender (hall/file/<sender>/<slot>). The topic count never grows, newer files overwrite older pieces, and MQTT 5 expiry removes anything
           left over after CFG.fttl even if the sender never comes back. The receiver can be offline, and a broken download resumes piece by piece.
   DIRECT  above that -> device to device over WebRTC. Nothing is stored, so if it breaks it simply starts again. The broker only relays small encrypted signalling messages. */
const safeName=s=>String(s||'file').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,80)||'file';
const fmtSize=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':n<1073741824?(n/1048576).toFixed(2)+' MB':(n/1073741824).toFixed(2)+' GB';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const R={};
const ownerOf=id=>id.slice(0,id.lastIndexOf('-'));
const slotOf=(m,i)=>(m.a+i)%CFG.slots;
const slotTopic=(owner,slot)=>CFG.file+owner+'/'+slot;
/* TURN: either fixed entries in CFG.turn, or short-lived credentials fetched from your own backend (CFG.turnApi returns {iceServers:[...]}).
   Without a relay, two devices behind NATs that block direct paths (hairpin-less routers, Wi-Fi client isolation, blocked mDNS, carrier NAT) can never connect.
   Debug: localStorage.relay=1 forces relay-only so you can prove the TURN server works. */
let turnLive=[],turnAt=0,turnP=null;
const loadTurn=()=>{if(!CFG.turnApi||Date.now()-turnAt<18e5)return turnP||Promise.resolve();
 turnAt=Date.now();const ac=new AbortController(),t=setTimeout(()=>ac.abort(),3500);
 return turnP=fetch(CFG.turnApi,{cache:'no-store',signal:ac.signal}).then(r=>r.ok?r.json():null).then(j=>{let a=j?.iceServers;if(a&&!Array.isArray(a))a=[a];if(Array.isArray(a)&&a.length)turnLive=a.filter(x=>x&&x.urls).slice(0,4)}).catch(()=>{turnAt=Date.now()-18e5+3e4}).finally(()=>clearTimeout(t))};
const turnReady=()=>Promise.race([loadTurn(),new Promise(r=>setTimeout(r,3500))]);
/* live streaming is same-Wi-Fi only: no STUN, no relay. Debug: localStorage.stun=1 adds STUN back for this feature. */
const lanCfg=()=>({iceServers:CFG.ice.concat(S.get('stun',0)?CFG.stun:[],turnLive,CFG.turn)});
const rtcCfg=()=>({iceServers:CFG.ice.concat(turnLive,CFG.turn),...(S.get('relay',0)?{iceTransportPolicy:'relay'}:{})});
/*FT-CODEC-START*/
/* piece format (binary, no base64): encrypted = iv(12) + AES-GCM ciphertext/tag, bound to "<file id>:<index>" so a piece cannot be swapped between files or positions.
   Without a key = sha256("<id>:<index>"+bytes)(32) + bytes, so a damaged or replaced piece is still caught (header stays zero when SubtleCrypto is unavailable). */
const aadOf=(id,i)=>te.encode(id+':'+i);
async function encBin(k,u8,a){const iv=crypto.getRandomValues(new Uint8Array(12)),c=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:a},k,u8)),o=new Uint8Array(12+c.length);o.set(iv);o.set(c,12);return o}
async function decBin(k,u,a){return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:u.subarray(0,12),additionalData:a},k,u.subarray(12)))}
const zero32=u=>{for(let i=0;i<32;i++)if(u[i])return false;return true};
const tagged=(a,b)=>{const m=new Uint8Array(a.length+b.length);m.set(a);m.set(b,a.length);return m};
async function sealChunk(key,u8,id,i){
 const a=aadOf(id,i);
 if(key)return encBin(key,u8,a);
 const o=new Uint8Array(32+u8.length);o.set(u8,32);
 if(crypto.subtle)o.set(new Uint8Array(await crypto.subtle.digest('SHA-256',tagged(a,u8))));
 return o}
async function openChunk(key,u,id,i){
 const a=aadOf(id,i);
 if(key)return decBin(key,u,a);
 if(u.length<32)throw 0;
 const b=u.subarray(32);
 if(crypto.subtle&&!zero32(u)){const h=new Uint8Array(await crypto.subtle.digest('SHA-256',tagged(a,b)));for(let j=0;j<32;j++)if(h[j]!==u[j])throw 0}
 return b}
const storedOk=m=>!!m&&m.v===2&&Number.isInteger(m.c)&&m.c>=65536&&m.c<=CFG.fchunk&&Number.isInteger(m.a)&&m.a>=0&&m.a<=Number.MAX_SAFE_INTEGER&&m.size>0&&m.size<=CFG.fmax&&m.n===Math.ceil(m.size/m.c)&&m.n<=CFG.slots/2;
/*FT-CODEC-END*/
/* ring position: an ever-growing counter kept on this device; slot = (counter + piece index) mod CFG.slots */
const ringNow=()=>S.get('fabs',0);
const ringAlloc=n=>{const a=ringNow();S.set('fabs',a+n);return a};
/* only the owner clears, and only while no newer file has wrapped round onto these slots */
function clearSlots(fm){
 if(!client?.connected||fm.v!==2||!String(fm.id).startsWith(myId+'-')||!Number.isInteger(fm.a)||!(fm.n>0&&fm.n<=CFG.slots/2))return;
 if(ringNow()-fm.a>CFG.slots)return;
 for(let i=0;i<fm.n;i++)client.publish(slotTopic(myId,slotOf(fm,i)),'',{qos:1,retain:true})}
/* legacy cleanup: older versions kept pieces on per-file topics and listed them here; clear whatever is still listed, once */
function fqSweep(){if(!client?.connected)return;const q=S.get('fq',[]);if(!q.length)return;
 q.forEach(e=>{if(/^[\w-]+$/.test(e.id||'')&&/^[\w-]+$/.test(e.to||''))for(let i=0;i<Math.min(+e.n||0,64);i++)client.publish('hall/file/'+e.to+'/'+e.id+'/'+i,'',{qos:1,retain:true})});S.del('fq')}
function longAsFile(v){if(confirm('That message is over '+CFG.max+' characters. Send it as a text file instead?'))sendFile(new File([v],'snippet.txt',{type:'text/plain'}))}
const online=ms=>new Promise(ok=>{const t=Date.now(),iv=setInterval(()=>{if(client?.connected||Date.now()-t>ms){clearInterval(iv);ok(!!client?.connected)}},250)});
/* one piece: waits for a connection, gives up after 90 s per try, retries with backoff, stops at once on a broker quota / size refusal */
async function upload(topic,pl,ttl){
 for(let a=0;;a++){
  if(!client?.connected&&!await online(30000))throw new Error('offline');
  try{await new Promise((ok,no)=>{const t=setTimeout(()=>no(new Error('timeout')),90000);
    client.publish(topic,pl,{qos:1,retain:true,properties:{messageExpiryInterval:ttl||CFG.fttl}},e=>{clearTimeout(t);e?no(e):ok()})});return}
  catch(e){if(a>=4||e?.code===151||e?.code===149)throw e;await sleep(700*2**a)}}}
async function sendFile(file){
 if(!client?.connected)return toast('Offline. Reconnecting…');
 if(!file.size)return toast('That file is empty.');
 if(file.size>CFG.pmax)return toast('Files can be up to '+fmtSize(CFG.pmax)+'.');
 const direct=file.size>CFG.fmax;
 if(direct){
  if(!window.RTCPeerConnection)return toast('This browser cannot send direct transfers.');
  if(!confirm('This file is over '+fmtSize(CFG.fmax)+', so it is sent directly to the other device and is not stored anywhere. They must be online, and you must keep this page open until they have it. If it breaks, it starts again. Continue?'))return}
 const k0=kindOf(cur),dm=k0==='dm',key=dm?await peerKey(cur):k0==='grp'?G.keyNow?.(cur):rkey;
 if(dm&&!key)return toast('They have not opened the updated app yet, so there is no key to encrypt with.');
 if(k0==='grp'&&!key)return toast('This group has no key on this device yet.');
 const id=myId+'-'+Date.now().toString(36),name=safeName(file.name),g=dm?0:k0==='grp'?cur:1,to=cur;
 if(direct){
  fx[id]={parts:{},got:0,to,meta:{n:0,name,size:file.size,h:'',g,m:'p',v:2},blob:file};
  if(await send('::file::'+JSON.stringify({id,name,size:file.size,n:0,h:'',g,m:'p',v:2})))toast('Ready. Keep this page open until they have the file.');
  return}
 const c=CFG.fchunk,n=Math.ceil(file.size/c),a=ringAlloc(n);
 const seal=i=>file.slice(i*c,(i+1)*c).arrayBuffer().then(b=>sealChunk(key,new Uint8Array(b),id,i));
 try{
  let nxt=seal(0);nxt.catch(()=>{});
  for(let i=0;i<n;i++){
   const pl=await nxt;if(i+1<n){nxt=seal(i+1);nxt.catch(()=>{})}
   await upload(slotTopic(myId,slotOf({a},i)),pl);
   toast('Sending '+name+' · '+Math.round((i+1)/n*100)+'%')}}
 catch(e){return toast(e?.code===151?'The broker data quota is used up for now.':'File sending was interrupted. Nothing was shared. Try again.')}
 /* the card goes out only after every piece is on the broker, so a card always points at a complete file */
 fx[id]={parts:{},got:n,to,meta:{n,c,a,name,size:file.size,h:'',g,v:2},blob:file};
 await send('::file::'+JSON.stringify({id,name,size:file.size,n,c,a,g,v:2}))}
async function onChunk(topic,buf){
 if(!buf||!buf.length)return;
 for(const fid in fx){
  const f=fx[fid],i=f.tmap?.[topic];
  if(i===undefined||!f.sub||f.parts[i]!==undefined||buf.length>f.meta.c+64)continue;
  try{const ks=await keysOfG(f.meta.g,ownerOf(fid));let b;
   for(const key of ks){try{b=await openChunk(key,new Uint8Array(buf.buffer,buf.byteOffset,buf.byteLength),fid,i);break}catch{}}
   if(!b)throw 0;
   if(f.parts[i]!==undefined||!f.sub)continue;
   if(b.length!==(i===f.meta.n-1?f.meta.size-(f.meta.n-1)*f.meta.c:f.meta.c))throw 0;
   f.parts[i]=new Blob([b]);f.got++}
  catch{f.bad=1}
  fileUI(fid)}}
function fileCard(txt){
 let m;try{m=JSON.parse(txt.slice(8))}catch{}
 const p=m?.m==='p',v2=!p&&storedOk(m);
 if(!m||!/^[\w-]+$/.test(m.id||'')||!(m.size>0)||(p&&!m.s&&m.size>CFG.pmax)||(!p&&m.v===2&&!v2))return null;
 const legacy=!p&&!v2;
 const f=fx[m.id]||(fx[m.id]={parts:{},got:0});
 f.meta={n:v2?m.n:0,c:v2?m.c:0,a:v2?m.a:0,name:safeName(m.name),size:m.size,h:'',g:gOf(m.g),m:p?'p':'q',v:legacy?0:2,legacy:legacy?1:0,s:p&&m.s?1:0};
 const d=el('file');d.dataset.f=m.id;d.innerHTML='<span class="mi">description</span><div><b></b><small></small></div><button>Save</button>';
 d.querySelector('b').textContent=f.meta.name;d.querySelector('button').onclick=()=>fx[m.id].blob&&!fx[m.id].err?dl(m.id):fetchFile(m.id);
 if(f.meta.s){d.classList.add('sv');const w=document.createElement('button');w.className='wb';const own=m.id.startsWith(myId+'-');w.textContent=own?'Manage':'Watch';w.onclick=()=>own?hostUI(m.id):watch(m.id);d.append(w);if(own){const x=document.createElement('button');x.className='wb';x.textContent='Watch';x.onclick=()=>watchOwn(m.id);d.append(x)}}
 /* only small files (one piece) are fetched automatically; bigger ones wait for a tap so nobody burns data or the broker's monthly quota by accident */
 setTimeout(()=>{if(!f.blob&&!f.sub&&v2&&m.size<=CFG.auto&&Date.now()-curTs<12e4)fetchFile(m.id);fileUI(m.id)},0);return d}
function finish(id){
 const f=fx[id];if(f.chk)return;f.chk=1;const parts=[];
 for(let i=0;i<f.meta.n;i++){if(f.parts[i]===undefined){f.chk=0;return}parts.push(f.parts[i])}
 const blob=new Blob(parts,{type:'application/octet-stream'});
 if(blob.size!==f.meta.size)f.err=1;
 f.blob=blob;unfetch(id);fileUI(id)}
function fetchFile(id){const f=fx[id];if(!f?.meta||!client?.connected)return toast('Offline. Reconnecting…');
 if(f.meta.m==='p')return p2pGet(id);
 if(f.meta.legacy)return;
 if(f.err||f.bad){unfetch(id);f.parts={};f.got=0;f.blob=null;f.err=0;f.bad=0;f.chk=0}
 const own=ownerOf(id),ts=[];f.tmap={};
 for(let i=0;i<f.meta.n;i++){if(f.parts[i]!==undefined)continue;const t=slotTopic(own,slotOf(f.meta,i));f.tmap[t]=i;ts.push(t)}
 f.sub=1;f.stall=0;if(ts.length)client.subscribe(ts,{qos:1});track(id);fileUI(id)}
/* subscribing again to a topic makes the broker send its retained piece again, so asking for the missing ones is the whole resume logic */
function repair(id){const f=fx[id],t=Object.keys(f.tmap||{}).filter(x=>f.parts[f.tmap[x]]===undefined);if(t.length&&client?.connected)client.subscribe(t,{qos:1})}
function track(id){const f=fx[id];clearInterval(f.iv);let last=-1,tries=0;
 f.iv=setInterval(()=>{if(f.got>=f.meta.n||f.bad){clearInterval(f.iv);return}
  if(f.got===last){tries++;if(tries===4||tries===7)repair(id);if(tries>8){clearInterval(f.iv);f.stall=1;fileUI(id)}}else tries=0;last=f.got},5000)}
function unfetch(id){const f=fx[id];if(!f)return;const t=f.tmap?Object.keys(f.tmap):[];if(f.sub&&t.length&&client?.connected)client.unsubscribe(t);f.sub=0;f.tmap=null}
function fileUI(id){
 const f=fx[id];if(!f?.meta)return;const{n,size}=f.meta,p=f.meta.m==='p',full=!p&&n>0&&f.got>=n,P=f.p2p,mine=id.startsWith(myId+'-');
 if(full&&!f.blob&&!f.bad&&!f.meta.legacy)finish(id);
 const ok=(!!f.blob||!!f.saved)&&!f.err&&!f.bad,wait=p?!!P&&(P.st==='wait'||P.st==='recv'):!!f.sub&&!full&&!f.stall&&!f.bad,fail=p&&P?.st==='fail';
 document.querySelectorAll('.file[data-f="'+id+'"]').forEach(c=>{const b=c.querySelector('button');
  c.querySelector('small').textContent=f.meta.legacy?'Sent with an older version of the app. Ask them to send it again.':f.bad?'Could not open this file. It may have expired, or the room key differs.':f.err?'Corrupted in transit. Tap to fetch again.':
   f.saved?fmtSize(size)+' · saved to your device':
   ok?fmtSize(size)+(p&&mine?' · sent directly, keep this page open':' · ready'):
   p?(fail?P.why:P?.st==='recv'?'Receiving '+Math.round(P.got/size*100)+'% · '+fmtSize(P.got):P?.st==='wait'?'Connecting to sender…':fmtSize(size)+' · direct transfer, sender must be online'):
   f.stall?'Missing '+(n-f.got)+' of '+n+' pieces':f.sub?'Receiving '+f.got+'/'+n:fmtSize(size)+' · tap to fetch';
  b.textContent=ok?'Save':f.stall||f.err||fail?'Retry':'Get file';b.style.display=wait||f.bad||f.saved||f.meta.legacy?'none':''})}
function dl(id){const f=fx[id];if(!f?.blob)return;const a=document.createElement('a');a.href=URL.createObjectURL(f.blob);a.download=f.meta.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}

/* direct mode (WebRTC). Offer/answer travel over MQTT encrypted with the same DM key or room key as chat, so the broker cannot swap the
   connection fingerprints. File bytes go peer to peer and never touch the broker. The sender serves up to 3 downloads of a file at once (8 in total).
   Add a TURN server to CFG.turn so it also works through mobile carrier NAT and strict firewalls. */
const lowMem=()=>navigator.deviceMemory?navigator.deviceMemory<=4:matchMedia('(pointer:coarse)').matches,memLimit=()=>lowMem()?268435456:1073741824;
const gathered=pc=>new Promise(ok=>{if(pc.iceGatheringState==='complete')return ok();const t=setTimeout(ok,4000);pc.addEventListener('icegatheringstatechange',()=>{if(pc.iceGatheringState==='complete'){clearTimeout(t);ok()}})});
/* keeps the screen awake while any direct transfer is running, because a sleeping phone silently stops it */
let wl=null,wlN=0;
async function lockScreen(){try{if(wlN>0&&!wl&&navigator.wakeLock){const w=await navigator.wakeLock.request('screen');wl=w;w.addEventListener('release',()=>{if(wl===w)wl=null})}}catch{}}
async function keepAwake(on){wlN=Math.max(0,wlN+(on?1:-1));if(wlN>0)await lockScreen();else if(wl){const w=wl;wl=null;try{await w.release()}catch{}}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)lockScreen()});
/* returns true once the broker has accepted the message (q=1 waits for the PUBACK), false if it could not be sent at all */
async function rtcSend(peer,o,pl,q){
 if(!client?.connected)return false;
 try{const key=await sigKey(o.g,peer);if(!o.g&&!key)return false;if(typeof o.g==='string'&&!key)return false;
  const t=pl===undefined?'':JSON.stringify(pl);o.e=key?await enc(key,t):t;
  if(!client?.connected)return false;
  return await new Promise(ok=>{const to=q?setTimeout(()=>ok(false),7000):0;
   client.publish(CFG.rtc+peer+'/'+myId,JSON.stringify(o),{qos:q?1:0},err=>{clearTimeout(to);ok(!err)})})}catch{return false}}
/* ---- stream signaling: per-attempt session ids, ordered QoS-1 sends, trickle ICE ---- */
/* candidate kind from its SDP line: mdns (a hidden .local address), host, srflx, prflx, relay */
const cty=c=>{const m=/^(?:a=)?candidate:\S+ \d+ \S+ \d+ (\S+) \d+ typ (\w+)/.exec(c||'');return m?(m[2]==='host'&&m[1].endsWith('.local')?'mdns':m[2]):'?'};
const tally=(o,t)=>{o[t]=(o[t]||0)+1};
const ipOf=c=>{const m=/^(?:a=)?candidate:\S+ \d+ \S+ \d+ (\S+) \d+ typ/.exec(c||'');return m?m[1]:''};
const isV4=a=>/^\d+\.\d+\.\d+\.\d+$/.test(a),priv4=a=>/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a),mask=a=>a.replace(/\.\d+$/,'.x');
/* count a candidate by kind and remember its address (hidden .local names have none) */
const note=(tal,adr,c)=>{const t=cty(c);tally(tal,t);const a=ipOf(c);if(a&&t!=='mdns'&&adr)(adr[t]=adr[t]||new Set()).add(a)};
const first=(o,t)=>o&&o[t]?[...o[t]]:[];
/* what the two sides' addresses say about where the devices are */
function netHint(la,ra){const ls=first(la,'srflx').filter(isV4),rs=first(ra,'srflx').filter(isV4);
 if(ls.length&&rs.length&&!ls.some(a=>rs.includes(a)))return{diff:1,t:'Your devices are not on the same internet connection (public addresses '+mask(ls[0])+' and '+mask(rs[0])+'). One of them may be on mobile data, a VPN or a different Wi-Fi.'};
 const lh=first(la,'host').filter(a=>isV4(a)&&priv4(a)),rh=first(ra,'host').filter(a=>isV4(a)&&priv4(a)),p=a=>a.split('.').slice(0,3).join('.');
 if(lh.length&&rh.length&&!lh.some(a=>rh.some(b=>p(a)===p(b))))return{sub:1,t:'The devices look like they are on different local networks ('+mask(lh[0])+' and '+mask(rh[0])+'). That happens with a guest network, a Wi-Fi extender or a second router. Join both devices to the same Wi-Fi name.'};
 return null}
/* the browser counts every connectivity check it sends and every answer it gets: this tells "blocked both ways" from "one-way" from "never started" */
const iceDoctor=async pc=>{try{const st=await pc.getStats(),o={n:0,sent:0,rrecv:0,qrecv:0,rsent:0};st.forEach(r=>{if(r.type==='candidate-pair'){o.n++;o.sent+=r.requestsSent||0;o.rrecv+=r.responsesReceived||0;o.qrecv+=r.requestsReceived||0;o.rsent+=r.responsesSent||0}});return o}catch{return null}};
const fmtT=o=>Object.entries(o||{}).map(([k,n])=>k+'×'+n).join(' ')||'none';
const rid=()=>Math.random().toString(36).slice(2,10)+(Date.now()%46656).toString(36);
const SK=new Set(['sq','so','sn','sx','sw','sc','po','pn','sr','sa','sh']);
/* one ordered outbox per connection attempt: messages leave in the order they were queued (offer before its candidates) */
function sigOut(peer,fid,sid){let ch=Promise.resolve(true);return(k,pl)=>ch=ch.then(()=>rtcSend(peer,{k,f:fid,s:sid},pl,1),()=>false)}
/* local candidates: batched, and held back until the offer/answer they belong to has been sent */
function Tx(out){const t={buf:[],go:0,tm:0,
 push(c){if(!c||!c.candidate)return;t.buf.push({candidate:c.candidate,sdpMid:c.sdpMid,sdpMLineIndex:c.sdpMLineIndex});t.sched()},
 sched(){if(t.go&&!t.tm&&t.buf.length)t.tm=setTimeout(()=>{t.tm=0;const b=t.buf.splice(0,40);if(b.length)out('sc',b);t.sched()},50)},
 open(){t.go=1;t.sched()},stop(){t.go=0;t.buf=[];clearTimeout(t.tm);t.tm=0}};return t}
/* remote candidates: queued until setRemoteDescription has finished */
const addC=(L,a)=>{if(!Array.isArray(a)||!L)return;for(const c of a.slice(0,40)){if(!c||typeof c.candidate!=='string'||c.candidate.length>400)continue;
 const ci={candidate:c.candidate,sdpMid:typeof c.sdpMid==='string'?c.sdpMid:null,sdpMLineIndex:Number.isInteger(c.sdpMLineIndex)?c.sdpMLineIndex:null};
 if(L.pc?.remoteDescription)L.pc.addIceCandidate(ci).catch(()=>{});else{L.cq=L.cq||[];if(L.cq.length<80)L.cq.push(ci)}}};
const flushC=L=>{const q=L.cq;L.cq=null;if(q&&L.pc)q.forEach(ci=>L.pc.addIceCandidate(ci).catch(()=>{}))};
/* one decision from the two ICE state machines; 'disconnected' gets a short grace period because it often heals itself */
function iceWatch(pc,live,lost){let g=0;const f=()=>{if(!live()){clearTimeout(g);g=0;return}
 const s=pc.connectionState,i=pc.iceConnectionState;
 if(s==='failed'||i==='failed'){clearTimeout(g);g=0;return lost('failed')}
 if(s==='disconnected'||i==='disconnected'){if(!g)g=setTimeout(()=>{g=0;if(live()&&(pc.connectionState==='disconnected'||pc.iceConnectionState==='disconnected'))lost('disconnected')},5000)}
 else if(s==='connected'||i==='connected'||i==='completed'){clearTimeout(g);g=0}};
 pc.addEventListener('connectionstatechange',f);pc.addEventListener('iceconnectionstatechange',f)}
function rtcClose(key){const r=R[key];if(!r)return;delete R[key];try{r.dc?.close()}catch{}try{r.pc?.close()}catch{}}
function p2pEnd(P){if(!P)return;clearTimeout(P.to);clearInterval(P.wd);if(P.aw){P.aw=0;keepAwake(false)}if(P.w){const w=P.w;P.w=null;w.abort().catch(()=>{})}}
function p2pReset(f){const P=f.p2p;if(!P)return;p2pEnd(P);rtcClose(P.rk);f.p2p=null}
function p2pFail(id,why){const f=fx[id],P=f?.p2p;if(!P||P.st==='fail')return;p2pEnd(P);rtcClose(P.rk);P.st='fail';P.why=why||'Connection failed. Tap to retry.';P.parts=[];P.pend=[];fileUI(id)}
async function p2pGet(id){
 const f=fx[id];if(!window.RTCPeerConnection)return toast('This browser cannot receive direct transfers.');
 const owner=ownerOf(id);if(!owner||owner===myId)return;
 /* where the browser allows it (Chrome/Edge on a computer) the file is written straight to disk as it arrives, so size is no longer limited by memory */
 let w=null;
 if(window.showSaveFilePicker){try{w=await(await showSaveFilePicker({suggestedName:f.meta.name})).createWritable()}catch(e){if(e?.name==='AbortError')return}}
 if(!w&&f.meta.size>memLimit())return toast('This file is too big for this device to receive safely (limit '+fmtSize(memLimit())+'). A computer with Chrome or Edge can receive larger files.');
 p2pReset(f);f.err=0;f.blob=null;f.saved=0;
 const P=f.p2p={st:'wait',peer:owner,rk:id+':'+owner,got:0,parts:[],pend:[],pb:0,t:0,w,chain:Promise.resolve(),last:Date.now(),aw:1};
 keepAwake(true);
 rtcSend(owner,{k:'req',f:id,g:f.meta.g});
 P.to=setTimeout(()=>{if(f.p2p===P&&P.st==='wait')p2pFail(id,'No answer. The sender must be online with this page open. Tap to retry.')},30000);
 P.wd=setInterval(()=>{if(f.p2p===P&&P.st==='recv'&&Date.now()-P.last>25000)p2pFail(id,'The transfer stalled. Tap to retry.')},5000);
 fileUI(id)}
async function rtcOffer(from,fid,g){
 const f=fx[fid],deny=r=>rtcSend(from,{k:'deny',f:fid,g:f?.meta?.g||0,r});
 if(!fid.startsWith(myId+'-')||!f?.blob||f.meta?.m!=='p'||(f.meta.g?1:0)!==(g?1:0)||(!f.meta.g&&f.to!==from)||(typeof f.meta.g==='string'&&!G.isMember?.(f.meta.g,from)))return deny('gone');
 if(Object.values(R).filter(r=>r.fid===fid).length>=3||Object.keys(R).length>=8)return deny('busy');
 const key=fid+':'+from;rtcClose(key);
 const pc=new RTCPeerConnection(rtcCfg()),dc=pc.createDataChannel('f');dc.binaryType='arraybuffer';R[key]={pc,dc,fid};
 pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed'||pc.connectionState==='closed')rtcClose(key)};
 setTimeout(()=>{if(R[key]?.pc===pc&&pc.connectionState!=='connected')rtcClose(key)},45000);
 dc.onopen=()=>pump(dc,f.blob,key,pc);
 try{await pc.setLocalDescription(await pc.createOffer());await gathered(pc);rtcSend(from,{k:'offer',f:fid,g:f.meta.g},pc.localDescription.toJSON())}catch{rtcClose(key)}}
/* resolves 'ok' when the send buffer has drained, 'x' if the channel closed, 'stall' if nothing moved for 30 s */
const drain=dc=>new Promise(r=>{const t=setTimeout(()=>done('stall'),30000),done=v=>{clearTimeout(t);dc.removeEventListener('bufferedamountlow',lo);dc.removeEventListener('close',cl);r(v)},lo=()=>done('ok'),cl=()=>done('x');dc.addEventListener('bufferedamountlow',lo);dc.addEventListener('close',cl)});
async function pump(dc,blob,key,pc){
 keepAwake(true);
 try{
  /* 64 KiB messages (when both browsers allow it) instead of 16 KiB: far fewer events per second, so a much faster transfer */
  const SEG=2097152,CH=Math.max(16384,Math.min(65536,pc.sctp?.maxMessageSize||16384)),HI=8388608;
  dc.bufferedAmountLowThreshold=2097152;
  let nx=blob.slice(0,SEG).arrayBuffer();
  for(let o=0;o<blob.size;o+=SEG){
   const seg=new Uint8Array(await nx);if(o+SEG<blob.size)nx=blob.slice(o+SEG,o+2*SEG).arrayBuffer();
   for(let j=0;j<seg.length;j+=CH){
    if(dc.readyState!=='open')return;
    if(dc.bufferedAmount>HI){const st=await drain(dc);if(st==='stall')return rtcClose(key);if(dc.readyState!=='open')return}
    dc.send(seg.subarray(j,j+CH))}}
  dc.send('done');setTimeout(()=>rtcClose(key),6e4)}
 catch{rtcClose(key)}
 finally{keepAwake(false)}}
async function rtcAnswer(from,fid,sdp){
 const f=fx[fid],P=f?.p2p;if(!P||P.peer!==from||P.st!=='wait'||!sdp)return;
 const pc=new RTCPeerConnection(rtcCfg());R[P.rk]={pc,fid};
 pc.onconnectionstatechange=()=>{if(pc.connectionState==='failed')p2pFail(fid,'Could not connect directly. The network may block it. Tap to retry.')};
 pc.ondatachannel=e=>{const dc=e.channel;dc.binaryType='arraybuffer';if(R[P.rk])R[P.rk].dc=dc;
  dc.onmessage=ev=>p2pRecv(fid,ev.data);
  dc.onclose=()=>{if(fx[fid]?.p2p?.st==='recv')p2pFail(fid,'The connection dropped. Tap to retry.')}};
 try{await pc.setRemoteDescription(sdp);await pc.setLocalDescription(await pc.createAnswer());await gathered(pc);
  rtcSend(from,{k:'answer',f:fid,g:f.meta.g},pc.localDescription.toJSON())}catch{p2pFail(fid)}}
function p2pFlush(P){if(!P.pend.length)return;const b=new Blob(P.pend);P.pend=[];P.pb=0;
 if(P.w)P.chain=P.chain.then(()=>P.w&&P.w.write(b)).catch(()=>{P.werr=1});else P.parts.push(b)}
async function p2pDone(id){
 const f=fx[id],P=f?.p2p;if(!P)return;P.st='done';p2pFlush(P);
 if(P.w){await P.chain;const w=P.w;P.w=null;
  try{if(P.werr)throw 0;await w.close()}catch{P.st='recv';return p2pFail(id,'Could not write the file to disk. Tap to retry.')}
  f.saved=1;f.blob=null}
 else f.blob=new Blob(P.parts,{type:'application/octet-stream'});
 f.err=0;rtcClose(P.rk);p2pEnd(P);f.p2p=null;fileUI(id)}
function p2pRecv(id,d){
 const f=fx[id],P=f?.p2p;if(!P||P.st==='fail'||P.st==='done')return;
 P.last=Date.now();
 if(typeof d==='string'){
  if(d!=='done')return;
  if(P.got!==f.meta.size)return p2pFail(id,'The transfer ended early. Tap to retry.');
  return p2pDone(id)}
 if(P.st==='wait'){P.st='recv';clearTimeout(P.to)}
 P.got+=d.byteLength;
 if(P.got>f.meta.size)return p2pFail(id,'More data arrived than expected. Tap to retry.');
 P.pend.push(d);P.pb+=d.byteLength;
 if(P.pb>=4194304)p2pFlush(P);
 if(Date.now()-P.t>200){P.t=Date.now();fileUI(id)}}
/* decrypting is async, so without this a candidate batch could be handled before the offer it belongs to and be dropped */
const rq=new Map();
function onRtc(topic,txt){const from=topic.split('/')[3]||'';const p=(rq.get(from)||Promise.resolve()).then(()=>onRtc0(topic,txt)).catch(()=>{});rq.set(from,p);p.then(()=>{if(rq.get(from)===p)rq.delete(from)});return p}
async function onRtc0(topic,txt){
 const from=topic.split('/')[3];let d;try{d=JSON.parse(txt)}catch{return}
 if(!d||!from||typeof d.f!=='string'||!/^[\w-]+$/.test(d.f))return;
 if(d.g&&d.g!==1&&!/^g_\w{1,24}$/.test(d.g))return;
 if(typeof d.g==='string'&&!G.isMember?.(d.g,from))return;
 const ks=await keysOfG(d.g,from);if(!d.g&&!ks[0])return;
 let pl=null,okd=false;for(const key of ks){try{const t=key?await dec(key,d.e):d.e;pl=t?JSON.parse(t):null;okd=true;break}catch{}}if(!okd)return;
 if(SK.has(d.k))strm(d.k,from,d.f,pl,typeof d.s==='string'&&/^[\w-]{1,24}$/.test(d.s)?d.s:'');
 else if(d.k==='req')rtcOffer(from,d.f,d.g);
 else if(d.k==='offer')rtcAnswer(from,d.f,pl);
 else if(d.k==='answer'){const r=R[d.f+':'+from];if(r?.pc&&pl)r.pc.setRemoteDescription(pl).catch(()=>rtcClose(d.f+':'+from))}
 else if(d.k==='deny')p2pFail(d.f,d.r==='busy'?'The sender is busy with other downloads. Try again in a moment.':'The sender no longer has this file (they refreshed or left). Ask them to send it again.')}
$('#fi').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)sendFile(f)};
const mainEl=document.querySelector('.main');mainEl.ondragover=e=>e.preventDefault();
mainEl.ondrop=e=>{e.preventDefault();const f=e.dataTransfer.files[0];if(f)sendFile(f)};
/* ===== secure vault: temporary locker. file -> ZIP -> pieces -> AES-GCM with a key made from the uploader's password (PBKDF2-SHA256, 600k rounds, random salt).
   Pieces sit on a fixed ring of retained topics owned by the uploader and expire on their own; a small retained index per owner and scope lists the items. ===== */
const VK='AADA-VAULT-1',VIT=6e5,vst={idx:new Map,dl:{},fail:{},hid:{}};let vBox=null;
const vTopic=(o,s)=>CFG.vlt+'d/'+o+'/'+s,vSc=()=>cur==='lab'?'g':cur,vKeys=async(sc,o)=>sc==='g'?[rkey]:sc.startsWith('g_')?(G.keysFor?.(sc)||[]):[await peerKey(o===myId?sc:o)],vRing=()=>S.get('vabs',0),vIdx=(o,sc)=>CFG.vlt+'i/'+o+'/'+sc;
const left=x=>{const s=Math.max(0,(x-Date.now())/1e3);return s<3600?Math.ceil(s/60)+' min':s<172800?Math.round(s/3600)+' h':Math.round(s/86400)+' days'};
const btn=(t,fn,p)=>{const b=document.createElement('button');b.type='button';b.textContent=t;if(p)b.className='p';b.onclick=fn;return b};
/* zip (one file, deflate when it helps, stored otherwise) */
const crcT=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
const crc32=u=>{let c=-1;for(let i=0;i<u.length;i++)c=crcT[(c^u[i])&255]^(c>>>8);return(c^-1)>>>0};
async function deflate(u){const r=new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('deflate-raw')));return new Uint8Array(await r.arrayBuffer())}
async function inflate(u,max){const rd=new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(),out=[];let n=0;
 for(;;){const{done,value}=await rd.read();if(done)break;n+=value.length;if(n>max){rd.cancel();throw 0}out.push(value)}return new Uint8Array(await new Blob(out).arrayBuffer())}
const zh=(cen,me,tm,dt,crc,cs,us,nl,off)=>{const v=new DataView(new ArrayBuffer(cen?46:30));let o=0;const w=(x,l)=>{l===2?v.setUint16(o,x,true):v.setUint32(o,x,true);o+=l};
 w(cen?0x02014b50:0x04034b50,4);if(cen)w(20,2);w(20,2);w(0x800,2);w(me,2);w(tm,2);w(dt,2);w(crc,4);w(cs,4);w(us,4);w(nl,2);w(0,2);
 if(cen){w(0,2);w(0,2);w(0,2);w(0,4);w(off,4)}return new Uint8Array(v.buffer)};
async function zipMany(list){
 const D=new Date,tm=D.getHours()<<11|D.getMinutes()<<5|D.getSeconds()>>1,dt=(Math.max(D.getFullYear(),1980)-1980)<<9|(D.getMonth()+1)<<5|D.getDate(),body=[],cd=[];let off=0;
 for(const{name,u}of list){let d=u,me=0;if(window.CompressionStream){try{const c=await deflate(u);if(c.length<u.length){d=c;me=8}}catch{}}
  const nb=te.encode(name),crc=crc32(u);body.push(zh(0,me,tm,dt,crc,d.length,u.length,nb.length,0),nb,d);cd.push(zh(1,me,tm,dt,crc,d.length,u.length,nb.length,off),nb);off+=30+nb.length+d.length}
 const eo=new DataView(new ArrayBuffer(22));eo.setUint32(0,0x06054b50,true);eo.setUint16(8,list.length,true);eo.setUint16(10,list.length,true);eo.setUint32(12,cd.reduce((s,x)=>s+x.length,0),true);eo.setUint32(16,off,true);
 return new Uint8Array(await new Blob([...body,...cd,new Uint8Array(eo.buffer)]).arrayBuffer())}
/* reads the central directory (works for single-file items made by the first version too); every offset and size is bounds-checked */
function zipList(z,max){
 const v=new DataView(z.buffer,z.byteOffset,z.byteLength),e=z.length-22;if(e<0||v.getUint32(e,true)!==0x06054b50)throw 0;
 const n=v.getUint16(e+10,true),out=[];let p=v.getUint32(e+16,true),tot=0;if(n<1||n>CFG.vfiles)throw 0;
 for(let i=0;i<n;i++){if(p+46>e||v.getUint32(p,true)!==0x02014b50)throw 0;
  const fl=v.getUint16(p+8,true),me=v.getUint16(p+10,true),crc=v.getUint32(p+16,true),cs=v.getUint32(p+20,true),us=v.getUint32(p+24,true),nl=v.getUint16(p+28,true),xl=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),lo=v.getUint32(p+42,true);
  if(fl&9||(me!==0&&me!==8)||lo+30>z.length||v.getUint32(lo,true)!==0x04034b50)throw 0;
  const s=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true);if(s+cs>z.length)throw 0;tot+=us;if(tot>max)throw 0;
  out.push({name:safeName(new TextDecoder().decode(z.subarray(p+46,p+46+nl)).split(/[\\/]/).pop()),me,crc,cs,us,s});p+=46+nl+xl+cl}
 return out}
async function zipGet(z,f){const raw=z.subarray(f.s,f.s+f.cs),out=f.me?await inflate(raw,f.us):raw;if(out.length!==f.us||crc32(out)!==f.crc)throw 0;return out}
/* password key + the copy of the password kept on the owner's device only (AES-GCM under a non-extractable device key in IndexedDB) */
async function pwKey(p,salt,it){const m=await crypto.subtle.importKey('raw',te.encode(p.normalize('NFKC')),'PBKDF2',false,['deriveKey']);return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:it,hash:'SHA-256'},m,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])}
async function devKey(){let k;try{k=await idb('readonly',s=>s.get('vdk'))}catch{}if(!k){k=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);await idb('readwrite',s=>s.put(k,'vdk'))}return k}
async function vSavePw(id,p){try{const k=await devKey(),iv=crypto.getRandomValues(new Uint8Array(12)),ct=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,te.encode(p)));await idb('readwrite',s=>s.put({iv,ct},'vpw:'+id));return true}catch{return false}}
async function vLoadPw(id){try{const r=await idb('readonly',s=>s.get('vpw:'+id));if(!r)return null;return new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv},await devKey(),r.ct))}catch{return null}}
const vDelPw=id=>idb('readwrite',s=>s.delete('vpw:'+id)).catch(()=>{});
/* index: every field is checked, because anyone with the broker login can publish on these topics */
const vOk=(m,o)=>!!m&&typeof m.id==='string'&&/^[\w-]+$/.test(m.id)&&ownerOf(m.id)===o&&typeof m.t==='string'&&Number.isInteger(m.n)&&m.n>=1&&m.n<=CFG.vslots/2&&Number.isInteger(m.c)&&m.c>=65536&&m.c<=CFG.vchunk&&Number.isInteger(m.a)&&m.a>=0&&m.a<=Number.MAX_SAFE_INTEGER&&m.zs>0&&m.n===Math.ceil(m.zs/m.c)&&m.size>0&&m.size<=CFG.vmax&&(m.fc===undefined||(Number.isInteger(m.fc)&&m.fc>=1&&m.fc<=CFG.vfiles))&&/^[\w+/=]{20,30}$/.test(m.s)&&Number.isInteger(m.it)&&m.it>=1e5&&m.it<=2e6&&typeof m.k==='string'&&m.k.length<120&&Number.isFinite(m.x)&&Number.isFinite(m.ts);
async function onVIdx(topic,buf){
 const p=topic.slice(CFG.vlt.length+2).split('/'),o=p[0],sc=p[1];if(p.length!==2||!/^[\w-]+$/.test(o)||!/^[\w-]+$/.test(sc))return;
 if(!buf.length){vst.idx.delete(topic);return vaultUI()}
 let d;try{d=JSON.parse(buf.toString())}catch{return}let items=d?.items;
 if(typeof d?.e==='string'){items=[];for(const k of await vKeys(sc,o)){try{items=JSON.parse(await dec(k,d.e));break}catch{}}}
 items=(Array.isArray(items)?items:[]).filter(m=>vOk(m,o)).slice(0,20).map(m=>({...m,t:m.t.slice(0,60)}));
 vst.idx.set(topic,{o,sc,items});if(o===myId&&items.some(m=>m.x<=Date.now()))vPublish(sc).catch(()=>{});vaultUI()}
async function vPublish(sc,items){
 const t=vIdx(myId,sc);items=(items||vst.idx.get(t)?.items||[]).filter(m=>m.x>Date.now());vst.idx.set(t,{o:myId,sc,items});
 if(!items.length){clearSlot(t);return vaultUI()}
 const k=(await vKeys(sc,myId))[0];if(sc!=='g'&&!k)throw new Error('nokey');
 const p={o:myId};if(k)p.e=await enc(k,JSON.stringify(items));else p.items=items;
 const ttl=Math.ceil((Math.max(...items.map(m=>m.x))-Date.now())/1e3)+60;
 await new Promise((ok,no)=>client.publish(t,JSON.stringify(p),{qos:1,retain:true,properties:{messageExpiryInterval:ttl}},e=>e?no(e):ok()));vaultUI()}
function vItems(){const out=[];for(const{o,sc,items}of vst.idx.values()){if(kindOf(cur)==='lab'?sc==='g':kindOf(cur)==='grp'?sc===cur:(o===myId&&sc===cur)||(o===cur&&sc===myId))items.forEach(m=>{if(m.x>Date.now())out.push({...m,o,sc})})}return out.sort((a,b)=>b.ts-a.ts)}
/* upload: compress, lock, upload pieces, and only then list the item */
async function vAdd(files,title,pass,ttl,keep,hidden){
 const dm=kindOf(cur)==='dm',sc=vSc();if(!client?.connected)return toast('Offline. Reconnecting…');
 if(dm&&!hidden&&!await peerKey(cur))return toast('They have not opened the updated app yet, so there is no key to encrypt with.');
 try{
  toast('Compressing…');const used=new Set,list=[];for(const f of files){let n=safeName(f.name),k=1;while(used.has(n.toLowerCase()))n=safeName(f.name.replace(/(\.[^.]*)?$/,' ('+(k++)+')$1'));used.add(n.toLowerCase());list.push({name:n,u:new Uint8Array(await f.arrayBuffer())})}
  const z=await zipMany(list),c=CFG.vchunk,n=Math.ceil(z.length/c);
  if(n>CFG.vslots/2)return toast('That file is too large for the vault.');
  const a=vRing(),dead=[];for(const v of vst.idx.values())if(v.o===myId)v.items.forEach(m=>{if(a+n-m.a>CFG.vslots)dead.push({...m,sc:v.sc})});
  for(const m of S.get('vhid',[]))if(a+n-m.a>CFG.vslots)dead.push({...m,sc:'#'});
  if(dead.length&&!confirm('Your vault space is full. Adding this file removes your oldest '+(dead.length>1?dead.length+' files':'file')+' ('+dead.map(m=>m.t).join(', ')+'). Continue?'))return;
  if(dead.length){const by={};dead.forEach(m=>(by[m.sc]=by[m.sc]||[]).push(m.id));
   for(const s2 in by)if(s2!=='#')await vPublish(s2,(vst.idx.get(vIdx(myId,s2))?.items||[]).filter(x=>!by[s2].includes(x.id)));dead.filter(m=>m.sc==='#').forEach(m=>{clearSlot(m.ht);S.set('vhid',S.get('vhid',[]).filter(x=>x.id!==m.id))});dead.forEach(m=>vDelPw(m.id))}
  toast('Locking with your password…');
  const salt=crypto.getRandomValues(new Uint8Array(16)),key=await pwKey(pass,salt,VIT),id=myId+'-'+Date.now().toString(36);S.set('vabs',a+n);
  for(let i=0;i<n;i++){await upload(vTopic(myId,(a+i)%CFG.vslots),await sealChunk(key,z.subarray(i*c,(i+1)*c),id,i),ttl);toast('Uploading '+title+' · '+Math.round((i+1)/n*100)+'%')}
  const now=Date.now(),m={id,t:title,n,c,a,zs:z.length,size:files.reduce((s,f)=>s+f.size,0),fc:files.length,s:b64(salt),it:VIT,k:await enc(key,VK),x:now+ttl*1e3,ts:now};
  let code=null;
  if(hidden){code=newCode();const ht=await vHidePub(m,code);S.set('vhid',[{...m,ht,code},...S.get('vhid',[])].slice(0,20))}
  else await vPublish(sc,[m,...(vst.idx.get(vIdx(myId,sc))?.items||[])].slice(0,20));
  if(keep&&!await vSavePw(id,pass))toast('Could not save the password on this device. Remember it.');else toast('Locked and uploaded. Share the password only with people who need it.');return code}
 catch(e){toast(e?.code===151?'The broker data quota is used up for now.':e?.message==='nokey'?'They have not opened the updated app yet.':'Upload was interrupted. Nothing was shared. Try again.')}}
/* download: pieces arrive as retained messages and are decrypted one by one; subscribing again asks the broker to resend the missing ones */
const vFetch=(m,key,note)=>new Promise((ok,no)=>{
 const parts=[],tm={},ts=[],o=ownerOf(m.id);let got=0,last=-1,tries=0;
 for(let i=0;i<m.n;i++){const t=vTopic(o,(m.a+i)%CFG.vslots);tm[t]=i;ts.push(t)}
 const end=e=>{clearInterval(iv);delete vst.dl[m.id];if(client?.connected)client.unsubscribe(ts);e?no(new Error(e)):ok(parts)};
 const iv=setInterval(()=>{if(got===last){if(++tries===3&&client?.connected)client.subscribe(ts,{qos:1});if(tries>8)end('timeout')}else tries=0;last=got},5e3);
 vst.dl[m.id]={async onp(t,buf){const i=tm[t];if(i===undefined||parts[i]||buf.length>m.c+64)return;
  try{const b=await openChunk(key,new Uint8Array(buf.buffer,buf.byteOffset,buf.byteLength),m.id,i);if(b.length!==(i===m.n-1?m.zs-(m.n-1)*m.c:m.c))throw 0;parts[i]=b;got++;note(got/m.n);if(got===m.n)end()}catch{end('bad')}}};
 if(!client?.connected)return end('offline');client.subscribe(ts,{qos:1})});
const onVChunk=(topic,buf)=>{if(buf?.length)for(const id in vst.dl)vst.dl[id].onp(topic,buf)};
const vWait=id=>{const f=vst.fail[id];return f&&f.n>=3?Math.max(0,Math.ceil((f.t-Date.now())/1e3)):0};
const vBad=id=>{const f=vst.fail[id]||(vst.fail[id]={n:0,t:0});f.n++;if(f.n>=3)f.t=Date.now()+Math.min(60,2**(f.n-2))*1e3};
const eyeFor=(pw,eye)=>{eye.onclick=()=>{const s=pw.type==='password';pw.type=s?'text':'password';eye.querySelector('.mi').textContent=s?'visibility_off':'visibility'}};
const PWROW='<span class="pw"><input type="password" autocomplete="off"><button type="button" class="ib eye" aria-label="Show password"><span class="mi">visibility</span></button></span>';
async function vUnlockUI(m){
 const w=el(),sv=ownerOf(m.id)===myId?await vLoadPw(m.id):null;
 w.innerHTML='<p class="sub" style="margin:0 0 14px"></p><label>Password'+PWROW+'</label><p class="err" role="alert"></p><div class="acts"></div>';
 const pw=w.querySelector('input'),err=w.querySelector('.err'),go=btn('Unlock & download',null,1);w.querySelector('.acts').append(go);eyeFor(pw,w.querySelector('.eye'));
 w.querySelector('.sub').textContent=m.t+' · '+fmtSize(m.size)+(sv?' · your saved password is filled in':'');if(sv)pw.value=sv;
 go.onclick=async()=>{const p=pw.value;if(!p)return;const w0=vWait(m.id);if(w0)return err.textContent='Too many wrong tries. Wait '+w0+' s.';
  err.textContent='';go.disabled=true;go.textContent='Checking…';
  try{const key=await pwKey(p,unb(m.s),m.it);try{if(await dec(key,m.k)!==VK)throw 0}catch{vBad(m.id);throw new Error('pw')}
   delete vst.fail[m.id];const parts=await vFetch(m,key,f=>go.textContent='Downloading '+Math.round(f*100)+'%');go.textContent='Unzipping…';
   const z=new Uint8Array(await new Blob(parts).arrayBuffer());vOpened(m,z,zipList(z,CFG.vmax),p)}
  catch(e){err.textContent=e?.message==='pw'?'Wrong password.':e?.message==='timeout'?'Some pieces never arrived. The file may have expired.':e?.message==='offline'?'Offline. Reconnecting…':'This file is damaged or was replaced, so it cannot be opened.';go.disabled=false;go.textContent='Unlock & download'}};
 sheet('Unlock file',w,vaultOpen);setTimeout(()=>pw.focus(),50)}
const vSave=(blob,name)=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)};
/* standard AES-256 .zip for other apps: the library loads only when this button is used (pinned version) */
const ZIPJS='https://cdn.jsdelivr.net/npm/@zip.js/zip.js@2.24.0/dist/zip.min.js';
const zl=()=>window.zip?Promise.resolve():new Promise((ok,no)=>{const s=document.createElement('script');s.src=ZIPJS;s.onload=ok;s.onerror=()=>no(new Error('lib'));document.head.append(s)});
function vOpened(m,z,fl,pass){
 const w=el(),a=el('acts'),zb=btn('Save as locked .zip',async()=>{zb.disabled=true;zb.textContent='Building…';
  try{await zl();zip.configure({useWebWorkers:false});const wr=new zip.ZipWriter(new zip.BlobWriter('application/zip'),{password:pass,encryptionStrength:3});
   for(const f of fl)await wr.add(f.name,new zip.BlobReader(new Blob([await zipGet(z,f)])));vSave(await wr.close(),safeName(m.t)+'.zip');toast('Saved. Open it with the same password.')}
  catch{toast('Could not build the zip. Check your connection and try again.')}zb.disabled=false;zb.textContent='Save as locked .zip'},1);
 w.append(el('sub','Unlocked. Save the files you need, or take everything as one password-protected .zip (AES-256) that opens in 7-Zip, WinRAR, Keka and similar apps with this same password.'));
 fl.forEach(f=>{const r=el('file');r.innerHTML='<span class="mi">description</span><div><b></b><small></small></div>';r.querySelector('b').textContent=f.name;r.querySelector('small').textContent=fmtSize(f.us);
  r.append(btn('Save',async()=>{try{vSave(new Blob([await zipGet(z,f)]),f.name)}catch{toast('This file is damaged.')}}));w.append(r)});
 a.style.marginTop='12px';a.append(zb);w.append(a);sheet('Unlocked',w,vaultOpen)}
async function vShowPw(m){
 const pw=await vLoadPw(m.id),w=el(),box=el('url',pw?'••••••••••••':'No password is saved on this device. Only you know it.'),a=el('acts');
 w.append(el('sub','Kept only on this device, encrypted. It is never sent anywhere.'),box,a);
 if(pw){a.append(btn('Show for 15 s',()=>{box.textContent=pw;setTimeout(()=>{if(box.isConnected)box.textContent='••••••••••••'},15e3)}),btn('Copy',()=>navigator.clipboard?.writeText(pw).then(()=>toast('Copied'),()=>toast('Copy failed')),1))}
 sheet('Password for '+m.t,w,vaultOpen)}
async function vDel(m){
 if(!confirm('Delete “'+m.t+'” from the vault for everyone?'))return;
 try{await vPublish(m.sc,(vst.idx.get(vIdx(myId,m.sc))?.items||[]).filter(x=>x.id!==m.id))}catch{return toast('Could not delete. Try again.')}
 if(client?.connected&&vRing()-m.a<=CFG.vslots)for(let i=0;i<m.n;i++)client.publish(vTopic(myId,(m.a+i)%CFG.vslots),'',{qos:1,retain:true});
 vDelPw(m.id);toast('Deleted')}
/* hidden files: in no list at all. A random 80-bit access code gives both the (hashed) index topic and the key that encrypts the index entry, so the code plus the password opens it from any phone. */
const B32='0123456789ABCDEFGHJKMNPQRSTVWXYZ',newCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>B32[x&31]).join(''),fmtCode=c=>c.match(/.{4}/g).join('-'),cleanCode=s=>s.toUpperCase().replace(/O/g,'0').replace(/[IL]/g,'1').replace(/[^0-9A-Z]/g,'');
async function codeKeys(c){const h=async t=>new Uint8Array(await crypto.subtle.digest('SHA-256',te.encode(t+c))),a=await h('aada-vault-topic:'),k=await h('aada-vault-key:');
 return{topic:CFG.vlt+'h/'+Array.from(a.subarray(0,16),x=>x.toString(16).padStart(2,'0')).join(''),key:await crypto.subtle.importKey('raw',k,'AES-GCM',false,['encrypt','decrypt'])}}
async function vHidePub(m,code){const{topic,key}=await codeKeys(code),pl=JSON.stringify({e:await enc(key,JSON.stringify(m))}),ttl=Math.ceil((m.x-Date.now())/1e3)+60;
 await new Promise((ok,no)=>client.publish(topic,pl,{qos:1,retain:true,properties:{messageExpiryInterval:ttl}},e=>e?no(e):ok()));return topic}
function vByCode(raw){const code=cleanCode(raw);if(code.length!==16)return Promise.reject(new Error('fmt'));
 return codeKeys(code).then(({topic,key})=>new Promise((ok,no)=>{if(!client?.connected)return no(new Error('offline'));
  const t=setTimeout(()=>{delete vst.hid[topic];client.unsubscribe(topic);no(new Error('none'))},1e4);
  vst.hid[topic]=async buf=>{clearTimeout(t);delete vst.hid[topic];client.unsubscribe(topic);
   try{const m=JSON.parse(await dec(key,JSON.parse(buf.toString()).e));if(!vOk(m,ownerOf(m.id))||m.x<=Date.now())throw 0;ok(m)}catch{no(new Error('bad'))}};
  client.subscribe(topic,{qos:1})}))}
function vCodeUI(code,title){const w=el(),a=el('acts');
 w.append(el('sub','Anyone with this code and the password can open “'+title+'” from any phone, even outside this chat. Share the two through different channels.'),el('url',fmtCode(code)),a);
 a.append(btn('Done',vaultOpen),btn('Copy',()=>navigator.clipboard?.writeText(fmtCode(code)).then(()=>toast('Copied'),()=>toast('Copy failed'))),btn('Send in chat',()=>{send('Vault code for “'+title+'”: '+fmtCode(code));closeSheet()},1));sheet('Access code',w)}
function vCodeIn(){const w=el();w.innerHTML='<label>Access code<input autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX-XXXX-XXXX"></label><p class="err" role="alert"></p><div class="acts"></div>';
 const i=w.querySelector('input'),err=w.querySelector('.err'),go=btn('Find file',null,1);w.querySelector('.acts').append(go);
 go.onclick=async()=>{err.textContent='';go.disabled=true;go.textContent='Looking…';
  try{vUnlockUI(await vByCode(i.value))}catch(e){err.textContent=e.message==='fmt'?'The code has 16 letters and numbers.':e.message==='offline'?'Offline. Reconnecting…':e.message==='none'?'No file found for this code. It may have expired or been deleted.':'That entry is damaged.';go.disabled=false;go.textContent='Find file'}};
 sheet('Open with a code',w,vaultOpen);setTimeout(()=>i.focus(),50)}
async function vDelHid(m){if(!confirm('Delete “'+m.t+'” for good? Its access code stops working.'))return;
 if(client?.connected){clearSlot(m.ht);if(vRing()-m.a<=CFG.vslots)for(let i=0;i<m.n;i++)client.publish(vTopic(myId,(m.a+i)%CFG.vslots),'',{qos:1,retain:true})}
 S.set('vhid',S.get('vhid',[]).filter(x=>x.id!==m.id));vDelPw(m.id);toast('Deleted');vaultUI()}
function vForm(files){
 const w=el();w.innerHTML='<label>Name shown in the list<input maxlength="60"></label><label>Password to unlock'+PWROW+'</label><div class="acts" style="margin:-4px 0 12px"></div><label>Keep it for<select><option value="3600">1 hour</option><option value="21600">6 hours</option><option value="86400" selected>24 hours</option></select></label><label>Who can see it<select><option value="">Everyone in this chat</option><option value="1">Nobody, only with an access code</option></select></label><label class="chk"><input type="checkbox" checked> Remember the password on this device only</label><p class="err" role="alert"></p><div class="acts"></div>';
 const[ti,pw,kc]=w.querySelectorAll('input'),[sel,vis]=w.querySelectorAll('select'),err=w.querySelector('.err'),[ga,aa]=w.querySelectorAll('.acts'),go=btn('Zip, lock & upload',null,1);
 ti.value=(files.length>1?files.length+' files':files[0].name).slice(0,60);eyeFor(pw,w.querySelector('.eye'));
 ga.append(btn('Generate a strong password',()=>{const A='abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';pw.value=Array.from(crypto.getRandomValues(new Uint32Array(14)),x=>A[x%A.length]).join('');pw.type='text'}));
 aa.append(btn('Cancel',vaultOpen),go);
 go.onclick=()=>{const p=pw.value;if(p.length<8||!/\d/.test(p)||!/\D/.test(p))return err.textContent='Use at least 8 characters with both letters and numbers.';
  closeSheet();const tt=ti.value.trim().slice(0,60)||'Files';vAdd(files,tt,p,+sel.value,kc.checked,!!vis.value).then(c=>c?vCodeUI(c,tt):vaultOpen())};
 sheet(files.length>1?'Lock '+files.length+' files':'Lock “'+files[0].name.slice(0,30)+'”',w)}
function vPick(){const f=document.createElement('input');f.type='file';f.multiple=true;f.onchange=()=>{const x=[...f.files];if(!x.length)return;if(x.length>CFG.vfiles)return toast('Up to '+CFG.vfiles+' files at a time.');if(x.some(q=>!q.size))return toast('One of the files is empty.');if(x.reduce((s,q)=>s+q.size,0)>CFG.vmax)return toast('Together the files can be up to '+fmtSize(CFG.vmax)+'.');vForm(x)};f.click()}
function vaultOpen(){
 if(!crypto.subtle)return toast('The vault needs a secure (https) connection.');
 vBox=el();sheet(kindOf(cur)==='dm'?'Vault with '+thrName(cur):kindOf(cur)==='lab'?'Group vault':thrName(cur)+' vault',vBox);vaultUI()}
function vaultUI(){
 if(!vBox?.isConnected)return;vBox.replaceChildren();
 vBox.append(el('sub',(kindOf(cur)==='lab'?'A shared locker for everyone in the lab. ':kindOf(cur)==='grp'?'A shared locker for everyone in this group. ':'Only the two of you see this list. ')+'Files are zipped and locked with a password the uploader chooses, then removed automatically. Anyone here can download a file, but only someone with the password can open it.'));
 const ad=btn('Add a file',vPick,0);ad.className='cta';const oc=btn('Open with an access code',vCodeIn);oc.className='pback';vBox.append(ad,oc);const items=vItems(),box=el();box.style.marginTop='16px';vBox.append(box);
 if(!items.length)box.append(el('sub','Nothing in the vault yet.'));
 items.forEach(m=>{const r=el('file'),own=m.o===myId;r.innerHTML='<span class="mi">lock</span><div><b></b><small></small></div>';r.querySelector('b').textContent=m.t;
  r.querySelector('small').textContent=(own?'You':users.get(m.o)?.name||'Someone')+' · '+fmtSize(m.size)+(m.fc>1?' · '+m.fc+' files':'')+' · expires in '+left(m.x);
  const u=btn('Unlock',()=>vUnlockUI(m));r.append(u);
  if(own){const k=btn('',()=>vShowPw(m)),d=btn('',()=>vDel(m));k.className=d.className='vk';k.title='Show my password';d.title='Delete';k.innerHTML='<span class="mi">key</span>';d.innerHTML='<span class="mi">delete</span>';r.append(k,d)}
  box.append(r)});
 const hd=S.get('vhid',[]).filter(m=>m.x>Date.now());
 if(hd.length){box.append(el('sub','Hidden files, only you see these'));hd.forEach(m=>{const r=el('file');r.innerHTML='<span class="mi">visibility_off</span><div><b></b><small></small></div>';r.querySelector('b').textContent=m.t;
  r.querySelector('small').textContent=fmtSize(m.size)+(m.fc>1?' · '+m.fc+' files':'')+' · expires in '+left(m.x);r.append(btn('Unlock',()=>vUnlockUI(m)));
  const k=btn('',()=>vShowPw(m)),c=btn('',()=>vCodeUI(m.code,m.t)),d=btn('',()=>vDelHid(m));[k,c,d].forEach(x=>x.className='vk');k.title='Show my password';c.title='Show access code';d.title='Delete';
  k.innerHTML='<span class="mi">key</span>';c.innerHTML='<span class="mi">share</span>';d.innerHTML='<span class="mi">delete</span>';r.append(k,c,d);box.append(r)})}}
function flush(){
 ready=true;const dn={};backlog.sort((a,b)=>a.timestamp-b.timestamp).forEach(m=>{m.th=m.th||'lab';store(m);
  if(m.th===cur)add(m,m.userId===myId);else if(m.th!=='lab'){unr[m.th]=(unr[m.th]||0)+1;dn[m.th]=m}});
 backlog=[];Object.values(dn).forEach(notify);renderMembers();
 if(skipped)sys(`${skipped} earlier message${skipped>1?'s are':' is'} encrypted with a different room key`);skipped=0}
function saveCred(){if(lastCred&&window.PasswordCredential)navigator.credentials.store(new PasswordCredential({id:lastCred.u,password:lastCred.p,name:lastCred.n})).catch(()=>{});lastCred=null}
function openThread(id){
 stopTyping();ST.close?.(true);cur=id;setCtx(null);unr[id]=0;list.replaceChildren();lastDay='';last=null;typText='';
 const k=kindOf(id),a=$('#tav'),n=mkAv(thrName(id),id==='lab'?'lab':id);
 $('#tt').textContent=thrName(id);a.dataset.s=n.dataset.s;a.style.background=n.style.background;
 a.textContent=k==='lab'?'':ini(thrName(id));if(k==='lab')a.replaceChildren(el('mi','science'));
 input.placeholder=k==='lab'?'Share an idea or snippet…':k==='grp'?'Message the group…':'Private message…';
 $('#comp').classList.toggle('has',!!input.value.trim());
 hist.filter(m=>(m.th||'lab')===id).forEach(m=>add(m,m.userId===myId,true));
 if(!list.children.length)empty();toBottom();showTyping();showPins();renderMembers()}

/* sheets */
function preview(lang,code){
 const l=lang.toLowerCase(),doc=l==='css'?`<style>${code}</style><div class="demo">CSS preview</div>`:/^(js|javascript)$/.test(l)?`<script>${code}<\/script>`:/<html|<!doctype/i.test(code)?code:code;
 const f=document.createElement('iframe');f.className='pv';f.sandbox='allow-scripts';f.srcdoc=`<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:14px;font-family:system-ui,sans-serif">${doc}`;
 sheet('Live preview',f)}
async function linkSheet(u){
 if(!/^https?:\/\//i.test(u))return;
 if(!Prefs.get('linkcheck')){window.open(u,'_blank','noopener,noreferrer');return}
 const w=el(),url=el('url',u),res=el('res warn','Checking this link…'),acts=el('acts');w.append(url,res,acts);sheet('Link safety',w);
 const go=()=>{window.open(u,'_blank','noopener,noreferrer');closeSheet()};
 const btns=(open,label)=>{acts.replaceChildren();const c=document.createElement('button');c.textContent='Cancel';c.onclick=closeSheet;acts.append(c);if(open){const o=document.createElement('button');o.className='p';o.textContent=label;o.onclick=go;acts.append(o)}};
 btns(false);
 try{const ac=new AbortController(),t=setTimeout(()=>ac.abort(),9000);
  const r=await fetch(CFG.api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:u}),signal:ac.signal});clearTimeout(t);
  if(!r.ok)throw 0;const d=await r.json(),ok=d.status==='safe'||d.status==='clean';
  res.className='res '+(ok?'good':'bad');res.textContent=ok?'No threats found. This link looks safe.':'This link may be unsafe. Opening it is not recommended.';btns(ok,'Open link')}
 catch{res.className='res warn';res.textContent='We could not verify this link. Open it only if you trust the sender.';btns(true,'Open anyway')}}

/* alerts */
let unreadN=0;const base=document.title;
const setUnread=n=>{unreadN=n;document.title=n?`(${n}) ${base}`:base};
document.addEventListener('visibilitychange',()=>{if(!document.hidden){setUnread(0);if(client?.connected)pub('online')}});
addEventListener('focus',()=>setUnread(0));
function chime(){try{actx=actx||new(window.AudioContext||window.webkitAudioContext)();actx.resume?.();const n=actx.currentTime;[[660,0],[880,.12]].forEach(([f,d])=>{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=f;o.connect(g);g.connect(actx.destination);g.gain.setValueAtTime(0,n+d);g.gain.linearRampToValueAtTime(.07,n+d+.01);g.gain.exponentialRampToValueAtTime(.001,n+d+.22);o.start(n+d);o.stop(n+d+.24)})}catch{}}
function notify(m){const hidden=document.hidden||!document.hasFocus();if(hidden)setUnread(unreadN+1);if(!Prefs.get('notif'))return;
 const mn=mentioned(m.message);if(Prefs.get('sound'))chime();if(!hidden&&mn)Haptics.warning();
 if(hidden&&'Notification'in window&&Notification.permission==='granted'){try{const g=kindOf(m.th)==='grp';new Notification((g?thrName(m.th)+' · ':'')+m.name+(mn?' mentioned you':''),{body:m.message.startsWith('::file::')?'Sent a file':m.message.startsWith('::stk::')?'Sent a sticker':m.message.slice(0,90),tag:'aadameet',silent:true})}catch{}}}
async function setNotif(on){Prefs.set('notif',on);if(on&&'Notification'in window&&Notification.permission==='default')try{await Notification.requestPermission()}catch{}}

/* chrome */
const signOut=()=>{navigator.credentials?.preventSilentAccess?.();pub('offline');setTimeout(()=>{try{client.end(true)}catch{}location.reload()},150)};
addEventListener('pagehide',()=>{if(client?.connected)pub('offline')});
if(window.visualViewport){const app=$('#app'),vv=visualViewport;const f=()=>{if(innerWidth<900){app.style.height=vv.height+'px';scrollTo(0,0)}};vv.addEventListener('resize',f)}
/* ===== live streaming (v4, same Wi-Fi only) =====
   The host serves 512 KiB blocks of the original file. A viewer's <video> reads them through the service worker as ordinary range requests
   (no re-encoding, any size, seeking works).
     1. ONE TRANSPORT: a direct WebRTC link between the devices. No TURN, no STUN (unless localStorage.stun=1), and NOTHING goes through the MQTT broker
        except small encrypted signalling messages (offer/answer/candidates). If the devices cannot reach each other the player says why instead of
        falling back to a slow path.
     2. SAME WI-FI MODE is a lease around ICE gathering (browsers only reveal a device's real LAN address while the mic/camera permission is held).
     3. BUFFER FIRST: playback starts only once a few seconds are buffered (4-12 s, chosen from the measured speed and the video's bitrate), and a
        stall pauses briefly to rebuild a safety buffer instead of stuttering. Prefetch depth follows the measured speed too.
     4. Blocks the player has read are kept on this device (IndexedDB) after the player is closed, with least-recently-used clean-up across videos.
     5. The host serves urgent blocks (what the player needs now) before prefetch blocks. Failed or silent links are dropped and their blocks are
        re-requested from another peer or the host. */
const BS=524288,CAP=16,SPAN=33554432,H={},V={};
setInterval(()=>{const now=Date.now();for(const fid in H)for(const[pid,c]of[...H[fid].v])if(c.dc?.kaSeen&&now-(c.dc.last||now)>30000)drop(fid,pid,c)},5000);
const RTC={hi:1048576,lo:262144};                            /* direct link: send-buffer high/low marks */
const MIME={mp4:'video/mp4',m4v:'video/mp4',mov:'video/quicktime',webm:'video/webm',mkv:'video/x-matroska',ogv:'video/ogg'};
const extOf=n=>(n.split('.').pop()||'mp4').toLowerCase().replace(/[^\w]/g,'')||'mp4',uname=id=>users.get(id)?.name||'Someone';
const hr=id=>{if($('#sth')?.dataset.f===id)hostUI(id)};
const peersOf=h=>new Set(h.v.keys());
const fmtRate=b=>b>=1048576?(b/1048576).toFixed(1)+' MB/s':Math.round(b/1024)+' KB/s';
const netKind=async pc=>{try{const r=await pc.getStats();let t='Direct';r.forEach(s=>{if(s.type==='candidate-pair'&&s.nominated&&s.state==='succeeded'){const l=r.get(s.localCandidateId);if(l)t=l.candidateType==='host'?'Local network':l.candidateType==='relay'?'Relayed':'Direct'}});return t}catch{return'Direct'}};

/* ---- Same Wi-Fi mode -----------------------------------------------------------------------------------------------------------------------------
   Browsers hide a device's real LAN address behind a random .local name, and many phones/routers cannot resolve it, so two devices on one Wi-Fi never meet.
   The address is revealed only while the site holds camera/mic permission (Chrome and Firefox: granted or capturing; Safari: only while capturing).
   So we (1) probe to see whether it is revealed, (2) if not, hold a muted mic stream across ICE gathering, (3) verify with a second probe, (4) release it. */
const lan={on:false,ip:'',denied:false,msg:''};
function lanProbe(ms){return new Promise(ok=>{let pc,fin=0,masked=0;const ips=[];
 const done=()=>{if(fin)return;fin=1;clearTimeout(t);try{pc.close()}catch{}ok({exposed:ips.length>0,ips,masked})};const t=setTimeout(done,ms);
 try{pc=new RTCPeerConnection({iceServers:[]})}catch{return ok({exposed:false,ips:[],masked:0})}
 pc.createDataChannel('p');pc.onicecandidate=e=>{if(!e.candidate)return done();const c=e.candidate.candidate,k=cty(c);if(k==='mdns')masked++;else if(k==='host'){const a=ipOf(c);if(a&&!ips.includes(a))ips.push(a)}};
 pc.createOffer().then(o=>pc.setLocalDescription(o)).catch(done)})}
const noLease={ok:false,release(){}};
async function lanAcquire(ask){
 if(!window.RTCPeerConnection)return noLease;
 const p1=lan.exp&&Date.now()-lan.exp<60000?{exposed:true,ips:lan.ip?[lan.ip]:[]}:await lanProbe(1000);
 if(p1.exposed){lan.on=true;lan.ip=p1.ips[0]||'';lan.msg='';lan.exp=Date.now();return{ok:true,release(){},already:1}}
 const md=navigator.mediaDevices;
 if(!md?.getUserMedia){lan.msg='This browser cannot turn on Same Wi-Fi mode. Use Chrome on a phone or laptop; only one of the two devices needs it.';return noLease}
 let state='';try{state=(await navigator.permissions.query({name:'microphone'})).state}catch{}
 if(state==='denied'){lan.denied=true;lan.msg='The microphone is blocked for this site. Tap the lock icon in the address bar, set Microphone to Allow, then try again.';return noLease}
 if(!ask&&state!=='granted')return noLease;
 let st=null;
 try{st=await md.getUserMedia({audio:true})}
 catch(e){
  if(e?.name==='NotFoundError'){try{st=await md.getUserMedia({video:true})}catch(e2){lan.msg=e2?.name==='NotFoundError'?'This device has no microphone or camera, so it cannot use Same Wi-Fi mode. Turn it on from a phone or laptop that has one; only one of the two devices needs it.':'Camera or microphone permission was not given. Nothing is recorded; it only lets the browser show your local address.';return noLease}}
  else{if(e?.name==='NotAllowedError')lan.denied=true;lan.msg=e?.name==='NotAllowedError'?'Microphone permission was not given. Nothing is recorded; it only lets the browser show your local address.':'Same Wi-Fi mode could not start ('+(e?.name||'error')+').';return noLease}}
 st.getTracks().forEach(t=>{t.enabled=false});        /* muted: nothing is captured, the stream only keeps the permission active */
 let rel=0,tm=0;const release=()=>{if(rel)return;rel=1;clearTimeout(tm);st.getTracks().forEach(t=>t.stop())};
 tm=setTimeout(release,25000);
 const p2=await lanProbe(1500);
 if(!p2.exposed){release();lan.msg='Your browser still hides its local address. In the permission prompt choose “Allow while visiting the site” (not “this time”), then try again, or turn Same Wi-Fi mode on from the other device.';return noLease}
 lan.on=true;lan.ip=p2.ips[0]||'';lan.msg='';lan.denied=false;return{ok:true,release}}
/* explicit user action: may prompt. Remembers the choice so later attempts hold the lease automatically. */
async function lanMode(){const r=await lanAcquire(true);if(r.ok){S.set('lan',1);r.release();toast(r.already?'Your browser already shares its Wi-Fi address.':'Same Wi-Fi mode is on. Nothing is recorded.',3500);return 1}toast(lan.msg||'Same Wi-Fi mode could not start.',6000);return 0}
/* automatic: used right before a connection is built, only if the user turned the mode on before */
const lanHold=async()=>{if(!S.get('lan',0)&&!lan.on)return null;const r=await lanAcquire(!!S.get('lan',0));return r.ok&&!r.already?r:null};

/* ---- host ------------------------------------------------------------------------------------------------------------------------------------- */
async function sendStream(file,auto){loadTurn();
 if(!client?.connected)return toast('Offline. Reconnecting…');
 if(!file.size)return toast('That file is empty.');
 if(!window.RTCPeerConnection)return toast('This browser cannot stream.');
 const dm=kindOf(cur)==='dm';if(dm&&!await peerKey(cur))return toast('They have not opened the updated app yet, so there is no key to encrypt with.');
 const id=myId+'-'+Date.now().toString(36),name=safeName(file.name),g=dm?0:kindOf(cur)==='grp'?cur:1,to=cur;
 fx[id]={parts:{},got:0,to,meta:{n:0,name,size:file.size,h:'',g,m:'p',v:2,s:1},blob:file};
 const h=H[id]={v:new Map,pend:new Map,ok:new Set,ban:new Set,auto:!!auto};
 if(await send('::file::'+JSON.stringify({id,name,size:file.size,n:0,h:'',g,m:'p',v:2,s:1})))toast('Streaming. Keep this page open.')}
function hostUI(id){
 const f=fx[id],h=H[id];if(!f||!h)return;let s=$('#sth');if(!s){s=el('');s.id='sth';document.body.append(s)}
 s.dataset.f=id;s.replaceChildren(el('sh-t','Streaming · '+f.meta.name+(h.off?' (stopped)':'')));
 h.pend.forEach((_,p)=>{const r=el('sh-r',uname(p)+' wants to watch');r.append(btn('Allow',()=>allow(id,p),1),btn('Deny',()=>{const sd=h.pend.get(p);h.pend.delete(p);rtcSend(p,{k:'sx',f:id,s:sd},'deny',1);hostUI(id)}));s.append(r)});
 peersOf(h).forEach(p=>{const x=h.v.get(p),net=x?.opened?x.net:'connecting…';
  const r=el('sh-r',uname(p)+' · '+net);r.append(btn('Remove',()=>{h.ban.add(p);rtcSend(p,{k:'sx',f:id,s:(x||{}).sid},'ban',1);dropAll(id,p)}));s.append(r)});
 if(!h.pend.size&&!peersOf(h).size)s.append(el('sh-r','No viewers yet. Up to '+CAP+' can watch at once.'));
 if(h.nc)s.append(el('sh-r','Some viewers could not connect. Streaming works only between devices on the same Wi-Fi. '+(lan.on?'Same Wi-Fi mode is on here; check that both devices use the same network (not a guest network).':'Turning on Same Wi-Fi mode on this device or theirs usually fixes it.')));
 const c=el('sh-r');c.append(btn('Close',()=>s.remove()));c.append(btn('Watch here',()=>watchOwn(id),1));
 if(!lan.on&&h.nc)c.append(btn('Same Wi-Fi mode',async()=>{if(await lanMode()){h.v.forEach((x,p)=>{if(!x.opened)rtcSend(p,{k:'sh',f:id,s:x.sid},'retry',1)});h.nc=0}hostUI(id)}));
 if(!h.off&&f.meta.g)c.append(btn(h.auto?'Ask first':'Let group in',()=>{h.auto=!h.auto;hostUI(id)}));
 if(!h.off)c.append(btn('Stop sharing',()=>{h.off=1;peersOf(h).forEach(p=>dropAll(id,p));h.pend.clear();hostUI(id)}));s.append(c)}
async function hostFail(fid,p,x){const h=H[fid];if(!h||h.v.get(p)!==x||x.failing)return;x.failing=1;
 if(!x.opened){const d=await iceDoctor(x.pc),nh=netHint(x.la,x.ra);h.nc=(h.nc||0)+1;console.warn('[stream] a viewer could not connect directly',{viewer:p,local:x.lc,remote:x.rc,doctor:d,hint:nh});
  toast('Could not connect directly to '+uname(p)+'. '+(nh?nh.t:d&&!d.rrecv&&!d.qrecv?'Neither device heard the other, so the Wi-Fi or a firewall is blocking direct connections.':'Open Manage and turn on Same Wi-Fi mode.'),8000)}
 drop(fid,p,x)}
async function allow(fid,p,s){
 const f=fx[fid],h=H[fid];if(!f||!h||h.off)return;const sid=s||h.pend.get(p)||rid();
 h.pend.delete(p);h.ok.add(p);h.cur=h.cur||new Map;h.cur.set(p,sid);drop(fid,p,0,1);
 await turnReady();const lease=await lanHold();if(h.cur.get(p)!==sid||h.off){lease?.release();return}
 const out=sigOut(p,fid,sid),pc=new RTCPeerConnection(lanCfg()),dc=pc.createDataChannel('s');dc.binaryType='arraybuffer';dc.hi=RTC.hi;dc.lo=RTC.lo;dc.kind='rtc';
 const tx=Tx(out),x={pc,dc,sid,tx,net:'connecting…',lease},live=()=>h.v.get(p)===x;h.v.set(p,x);
 pc.onicecandidate=e=>{if(e.candidate){x.lc=x.lc||{};x.la=x.la||{};note(x.lc,x.la,e.candidate.candidate)}tx.push(e.candidate)};
 iceWatch(pc,live,()=>hostFail(fid,p,x));
 setTimeout(()=>{if(live()&&!['connected','completed'].includes(pc.iceConnectionState)&&pc.connectionState!=='connected')hostFail(fid,p,x)},40000);
 dc.onopen=()=>{x.opened=1;x.aw=1;keepAwake(true);lease?.release();dc.chunk=Math.max(16384,Math.min(32768,pc.sctp?.maxMessageSize||16384));
  netKind(pc).then(n=>{x.net=n;hr(fid)});bc(fid);hr(fid)};
 dc.onmessage=ev=>hostRecv(fid,dc,ev);
 dc.onclose=()=>drop(fid,p,x);
 try{await pc.setLocalDescription(await pc.createOffer());if(!await out('so',pc.localDescription.toJSON()))throw 0;tx.open()}catch{drop(fid,p,x)}
 hr(fid)}
async function hostHash(f,b){f.hs=f.hs||new Map;let h=f.hs.get(b);if(!h){h=await sha(await f.blob.slice(b*BS,(b+1)*BS).arrayBuffer());f.hs.set(b,h)}return h}
function bc(fid){const h=H[fid];if(!h)return;const m=JSON.stringify({roster:[...peersOf(h)]});
 h.v.forEach(x=>{try{if(x.opened&&x.dc.readyState==='open')x.dc.send(m)}catch{}})}
function drop(fid,p,x,quiet){const h=H[fid],c=h?.v.get(p);if(!c||(x&&c!==x))return;h.v.delete(p);bc(fid);if(c.aw){c.aw=0;keepAwake(false)}c.lease?.release();c.tx?.stop();try{c.dc.close()}catch{}try{c.pc.close()}catch{}if(!quiet)hr(fid)}
function dropAll(fid,p){const h=H[fid];if(!h)return;drop(fid,p);hr(fid)}
/* one request message from a viewer, on either transport: {b,u} = send block b (u = the player needs it now), {b,u,bump} = make a queued block urgent, {hq:[start,count]} = hashes */
function hostRecv(fid,ch,ev){const f=fx[fid];if(!f||typeof ev.data!=='string')return;let r;try{r=JSON.parse(ev.data)}catch{return}
 if(!r||typeof r!=='object')return;ch.last=Date.now();if(r.ka){ch.kaSeen=1;try{if(ch.readyState==='open')ch.send('{"ka":1}')}catch{}return}
 const S=ch.srv=ch.srv||{q:[],run:0,hb:0,cur:-1};
 if(r.hq){const[s,c]=r.hq;if(S.hb||!Number.isInteger(s)||!Number.isInteger(c)||s<0||c<1||c>64||s*BS>=f.meta.size)return;S.hb=1;
  (async()=>{try{const hs=[];for(let i=s;i<s+c&&i*BS<f.meta.size;i++)hs.push(await hostHash(f,i));if(ch.readyState==='open')ch.send(JSON.stringify({hs:s,h:hs.join('')}))}catch{}S.hb=0})();return}
 if(!Number.isInteger(r.b)||r.b<0||r.b*BS>=f.meta.size)return;
 const i=S.q.findIndex(t=>t.b===r.b);
 if(i>=0){if(r.u&&i>0){const t=S.q.splice(i,1)[0];t.u=1;S.q.unshift(t)}return}
 if(r.bump||S.cur===r.b||S.q.length>24)return;
 const it={b:r.b,u:r.u?1:0};r.u?S.q.unshift(it):S.q.push(it);if(!S.run)serve(f,ch)}
/* per-channel sender: urgent requests jump the queue, and the send buffer is kept small so they are never stuck behind bulk data */
async function serve(f,ch){
 const S=ch.srv;S.run=1;const CH=ch.chunk||16384,rd=b=>f.blob.slice(b*BS,(b+1)*BS).arrayBuffer();let nx=null;
 const pre=()=>{nx=S.q.length?{b:S.q[0].b,p:rd(S.q[0].b)}:null;nx&&nx.p.catch(()=>{})};
 try{pre();while(S.q.length&&ch.readyState==='open'){
  const b=S.q.shift().b;S.cur=b;const u=new Uint8Array(await(nx&&nx.b===b?nx.p:rd(b)));pre();
  ch.send(JSON.stringify({b,l:u.length}));
  for(let j=0;j<u.length;j+=CH){
   if(ch.bufferedAmount>(ch.hi||RTC.hi)){ch.bufferedAmountLowThreshold=ch.lo||RTC.lo;if(await drain(ch)!=='ok')throw 0}
   ch.send(u.subarray(j,j+CH))}
  S.cur=-1}}catch{}
 S.run=0}
function strm(k,from,fid,pl,sid){
 if(fid.startsWith(myId+'-')){
  const f=fx[fid],h=H[fid],no=r=>rtcSend(from,{k:'sx',f:fid,s:sid},r,1);
  if(k==='sq'){
   if(!sid)return no('old');
   if(!f?.blob||!h||h.off||(!f.meta.g&&f.to!==from)||(typeof f.meta.g==='string'&&!G.isMember?.(f.meta.g,from)))return no('gone');
   if(h.ban.has(from))return no('ban');
   if(peersOf(h).size>=CAP&&!peersOf(h).has(from))return no('busy');
   if(h.ok.has(from)||!f.meta.g||h.auto)return allow(fid,from,sid);
   h.pend.set(from,sid);toast(uname(from)+' wants to watch');hostUI(fid);
   return sigOut(from,fid,sid)('sw')}
  if(k==='sr')return no('lan');           /* an older app asking for the MQTT relay: video is never sent through the broker */
  const x=h?.v.get(from);if(!x||x.sid!==sid)return;
  if(k==='sn'){if(pl&&!x.ans){x.ans=1;x.pc.setRemoteDescription(pl).then(()=>flushC(x)).catch(()=>drop(fid,from,x))}}
  else if(k==='sc'){x.rc=x.rc||{};x.ra=x.ra||{};if(Array.isArray(pl))pl.forEach(c=>note(x.rc,x.ra,c?.candidate));addC(x,pl)}
  return}
 const v=V[fid];if(!v||v.dead)return;
 if(k==='sc'){const L=v.pl.get(v.peer);if(L&&L.sid===sid&&from===v.peer&&Array.isArray(pl)){v.rc=v.rc||{};v.ra=v.ra||{};pl.forEach(c=>note(v.rc,v.ra,c?.candidate));addC(L,pl);return}
  const P=v.pl.get(from);if(P&&P.sid===sid&&v.ro.has(from))addC(P,pl);return}
 if(k==='po'||k==='pn'){if(!v.ro.has(from))return;return k==='po'?pAnswer(v,from,pl,sid):pAcc(v,from,pl,sid)}
 if(v.peer!==from)return;
 if(k==='sh'){if(!hostLinks(v).some(L=>L.kind==='rtc'))reDirect(v,1);return}
 if(k==='sw'){if(sid&&sid===v.sid&&v.ds==='wait'){v.appr=1;sMsg(v,'Waiting for '+uname(from)+' to let you in…');arm(v,90000)}return}
 if(k==='sx'){if(sid&&sid!==v.sid)return;if(pl==='gone')LIVE.delete(fid);return vFail(v,{deny:'The host declined.',ban:'The host removed you.',busy:'The host has too many viewers. Try again soon.',gone:'This stream is no longer available.',old:'Your app is out of date. Refresh the page and try again.',lan:'Streaming now works only on the same Wi-Fi. Refresh the page and try again.'}[pl]||'Unavailable.')}
 if(k==='so'){if(!sid)return vFail(v,'The host is using an older version of the app. Ask them to refresh the page.');if(sid===v.sid&&pl&&v.ds==='wait')vAnswer(v,pl)}}
/* the sender can watch their own file straight from this device (no network involved) */
function watchOwn(fid){const f=fx[fid];if(!f?.blob)return toast('This video is no longer on this device.');
 if(aV&&!aV.dead){if(aV.fid===fid)return sp.hidden=false;return toast('Close the video that is open first.')}
 const v={fid,local:1,name:f.meta.name,st:'open',pl:new Map,tries:0,dead:0,url:URL.createObjectURL(f.blob)};
 keepAwake(true);v.aw=1;openPlayer(v);sMsg(v,'');spq('.sp-net').textContent='Your own video';vid.src=v.url;vid.play().catch(()=>{})}
/* ---- viewer ------------------------------------------------------------------------------------------------------------------------------------ */
/* the helper must (1) be registered, (2) control this page, (3) answer on the URL the <video> will use. All URLs are anchored to the registration scope, never to location. */
let swReg=null;const swScope=()=>swReg?.scope||new URL('./',location.href).href;
let swGood=0;
async function swOk(){
 if(swGood&&navigator.serviceWorker?.controller)return'';
 const s=navigator.serviceWorker;if(!s||!window.isSecureContext)return'Streaming needs HTTPS and a recent browser.';
 try{swReg=await s.register('sw.js',{updateViaCache:'none'});swReg.update().catch(()=>{});
  if(!location.href.startsWith(swReg.scope))return'Open the site at its normal address (with the / at the end) to stream.';
  await s.ready;
  if(!s.controller)await new Promise(r=>{s.addEventListener('controllerchange',r,{once:true});setTimeout(r,4000)});
  if(!s.controller)return'The stream helper is installed but not active on this page yet. Reload the page once and try again.';
  for(let i=0;i<6;i++){try{const r=await fetch(new URL('__aadastream/__ping',swReg.scope).href,{cache:'no-store'});if(r.ok&&(await r.text()).startsWith('ok')){swGood=1;return''}}catch{}await new Promise(r=>setTimeout(r,400+i*300))}
  return'The stream helper is not responding. Reload the page and try again. Make sure sw.js is in the same folder as index.html.'}
 catch{return'The stream helper could not start. Make sure sw.js is in the same folder as index.html and the site uses HTTPS.'}}
/* streamed range responses work in Chromium and Firefox; Safari and every iOS browser get the buffered mode */
const streamOk=()=>{const u=navigator.userAgent;return typeof ReadableStream==='function'&&!/iPhone|iPad|iPod/i.test(u)&&/Chrome|Chromium|Edg\/|OPR\/|Firefox|SamsungBrowser/.test(u)};
const playUrl=v=>new URL('__aadastream/'+v.fid+'.'+v.ext+'?m='+(v.sm?'s':'b'),swScope()).href;
async function watch(fid){
 const f=fx[fid];if(!f?.meta||!client?.connected)return toast('Offline. Reconnecting…');
 if(!window.RTCPeerConnection)return toast('This browser cannot receive streams.');
 if(V[fid])return sp.hidden=false;
 loadTurn();const why=await swOk();if(why)return toast(why,6000);
 if(V[fid])return sp.hidden=false;
 const kept=await sget('m~'+fid);if(V[fid])return sp.hidden=false;
 const v=V[fid]={fid,peer:ownerOf(fid),st:'wait',ds:'idle',cache:new Map,dirty:new Set,inf:new Map,q:[],sts:new Set,pl:new Map,ro:new Set,hs:new Map,hp:new Set,have:new Set,ord:[],cool:new Map,nb:Math.ceil(f.meta.size/BS),tries:0,dfail:0,rb:0,rate:0,last:Date.now(),size:f.meta.size,ext:extOf(f.meta.name),name:f.meta.name,sid:'',ct:{},sm:streamOk()};
 v.type=MIME[v.ext]||'video/mp4';
 if(kept&&kept.fid===fid&&kept.size===f.meta.size)unbits(kept.b,v.nb).forEach(b=>{v.have.add(b);v.ord.push(b)});     /* blocks kept from an earlier viewing of this stream */
 persistCache(v,0);if(!gcDone){gcDone=1;cacheGC(fid)}
 keepAwake(true);v.aw=1;openPlayer(v);vConnect(v);
 v.wd=setInterval(()=>swTick(v),1000)}
const hostLinks=v=>[...v.pl.values()].filter(L=>L.host&&L.open&&!L.dead&&L.dc?.readyState==='open').sort((a,b)=>(a.kind==='rtc'?0:1)-(b.kind==='rtc'?0:1));
const rtcLink=v=>v.pl.get(v.peer);
function vClose(v){const L=rtcLink(v);if(L)lkDrop(v,L);v.hp.clear()}
const vCloseAll=vClose;
/* stage timer: while waiting for the host's offer (15 s, or 90 s once the host says it is asking for approval) */
function arm(v,ms){clearTimeout(v.to);const sid=v.sid;v.to=setTimeout(()=>{if(v.sid===sid&&v.ds==='wait')vLost(v,v.appr?'The host did not let you in.':'No answer. The host must be online with this page open.')},ms)}
const iceWhy=v=>{const l=v.ct||{},r=v.rc||{},d=v.dr,relay=!!(CFG.turn.length||turnLive.length),n=o=>Object.values(o).reduce((a,b)=>a+b,0),nh=netHint(v.la,v.ra);
 const diag='\n(this device: '+fmtT(l)+' · host: '+fmtT(r)+')'+(d?'\nconnection checks: sent '+d.sent+', answered '+d.rrecv+', received '+d.qrecv:'');
 console.warn('[stream] ICE did not connect',{local:l,remote:r,doctor:d,hint:nh,relay});
 if(!n(r))return'The host’s network details never arrived. Ask them to refresh the page and try again.'+diag;
 if(d&&!d.sent)return'The host’s details arrived, but no connection checks could start. Refresh both devices and try again.'+diag;
 if(relay)return(l.relay?'Could not connect, even through the relay. The host may have left.':'Could not reach the relay server. Check the network and try again.')+diag;
 if(nh)return nh.t+diag;
 if(d&&d.qrecv&&!d.rrecv)return'This device hears the host, but the host never answers. That usually means a firewall on the host is blocking incoming connections. On Windows set the Wi-Fi network to Private and allow the browser through the firewall.'+diag;
 if(l.host||r.host||l.prflx||r.prflx)return'Neither device could reach the other, although at least one shows its real address. The Wi-Fi is probably blocking device-to-device traffic (guest, public, college or hotel Wi-Fi, or “AP isolation” in the router), or a firewall is blocking it. A phone hotspot is the quickest test.'+diag;
 return'Both devices hide their local addresses and this router cannot loop traffic back. Turn on Same Wi-Fi mode on at least one of them (a phone or laptop with a microphone), then try again.'+diag};
/* a new direct attempt (viewer -> host: "sq" with a fresh session id). With quiet=1 or while a link is already carrying the video it never touches the player's message. */
async function vConnect(v){
 vClose(v);clearTimeout(v.to);const sid=v.sid=rid();v.ds='wait';v.appr=0;v.ct={};v.rc={};v.la={};v.ra={};v.dr=null;v.ice=0;v.out=sigOut(v.peer,v.fid,sid);
 if(!hostLinks(v).length){v.st='wait';sMsg(v,'Connecting to '+uname(v.peer)+'…')}
 const ok=await v.out('sq');
 if(v.dead||v.sid!==sid||v.ds!=='wait')return;
 if(!ok){if(hostLinks(v).length){v.ds='idle';return scheduleDirect(v)}return vLost(v,client?.connected?uname(v.peer)+' is not reachable yet. Try again in a moment.':'You are offline.')}
 arm(v,15000)}
function reDirect(v){if(v.dead||v.st==='fail')return;const T=rtcLink(v);if(T&&T.open&&!T.dead)return;clearTimeout(v.dto);return vConnect(v)}
function scheduleDirect(v){clearTimeout(v.dto);if(v.dead||v.st==='fail')return;const d=[6000,15000,40000,90000][Math.min(v.dfail,3)];v.dfail++;
 v.dto=setTimeout(()=>{const T=rtcLink(v);if(!v.dead&&!(T&&T.open)&&v.ds!=='conn'&&v.ds!=='wait')reDirect(v)},d)}
/* the direct attempt did not work (timeout, ICE failure). If another link is carrying the video the direct one is retried later; otherwise the session fails with the reason. */
function directFailed(v,sid,why){
 if(v.dead||v.st==='fail'||(sid&&v.sid!==sid))return;
 const T=rtcLink(v);if(T&&T.open)return;if(T)lkDrop(v,T);v.ds='idle';v.ice=1;clearTimeout(v.to);
 if(hostLinks(v).length){scheduleDirect(v);return}
 vLost(v,why||iceWhy(v),1)}
async function vAnswer(v,sdp){
 clearTimeout(v.to);v.ds='conn';if(!hostLinks(v).length)v.st='conn';const sid=v.sid,out=v.out,L=lk(v,v.peer,1);L.sid=sid;L.kind='rtc';
 const alive=()=>v.sid===sid&&!v.dead&&!L.dead;
 v.to=setTimeout(()=>{if(alive()&&!L.open)directFailed(v,sid)},30000);
 await turnReady();const lease=await lanHold();L.lease=lease;
 if(!alive()){lease?.release();return}
 const pc=L.pc=new RTCPeerConnection(lanCfg()),tx=L.tx=Tx(out),live=()=>L.pc===pc&&!L.dead&&v.sid===sid;
 pc.onicecandidate=e=>{const c=e.candidate;if(!c)return;note(v.ct,v.la,c.candidate);tx.push(c)};
 iceWatch(pc,live,()=>{if(L.open)lkLost(v,L);else directFailed(v,sid)});
 const t0=Date.now();L.pt=setInterval(async()=>{if(!live()||L.open){clearInterval(L.pt);return}const d=await iceDoctor(pc);if(!d||!live()||L.open)return;v.dr=d;
  if(!hostLinks(v).length)sMsg(v,'Looking for a direct path to '+uname(v.peer)+'… '+Math.round((Date.now()-t0)/1000)+' s');
  /* nothing heard in 5 s: this device may be hiding its address. If the browser will not ask the user, turn Same Wi-Fi mode on by itself and retry */
  if(Date.now()-t0>=5000&&!d.rrecv&&!d.qrecv&&!v.autoLan&&!lan.on&&!S.get('lan',0)){v.autoLan=1;autoLan(v)}},1500);
 pc.addEventListener('iceconnectionstatechange',()=>{if(live()&&!hostLinks(v).length)sMsg(v,'Connecting to '+uname(v.peer)+'… ('+pc.iceConnectionState+')')});
 pc.ondatachannel=e=>{L.dc=e.channel;e.channel.binaryType='arraybuffer';lkWire(v,L)};
 try{await pc.setRemoteDescription(sdp);flushC(L);await pc.setLocalDescription(await pc.createAnswer());if(!await out('sn',pc.localDescription.toJSON()))throw 0;tx.open()}
 catch{directFailed(v,sid,'Could not connect.')}}
async function autoLan(v){let st='';try{st=(await navigator.permissions.query({name:'microphone'})).state}catch{}if(st==='granted'&&await lanMode())reDirect(v)}
/* the whole session failed (nothing is carrying the video): retry from the start, then give up */
function vLost(v,why,ice){if(v.dead||v.st==='fail'||v.rtm)return;clearTimeout(v.to);clearTimeout(v.dto);vCloseAll(v);v.sid='';v.ds='idle';v.st='wait';if(ice){v.ice=1;if(v.tries<2)v.tries=2}
 if(v.tries<3){v.tries++;v.rtm=1;sMsg(v,'Reconnecting…');setTimeout(()=>{v.rtm=0;if(!v.dead&&v.st==='wait')vConnect(v)},1500*v.tries)}else vFail(v,why)}
function vFail(v,why){if(v.dead)return;clearTimeout(v.to);clearTimeout(v.dto);v.sid='';v.st='fail';v.ds='idle';v.why=why;vCloseAll(v);sMsg(v,why,1)}
/* ---- swarm: every viewer also serves the blocks it holds. Peers are only the people the host lists, every block is checked against the host's SHA-256, and the host is asked last. ---- */
const MAXP=5,win=L=>Math.max(L.host?4:2,Math.min(8,Math.ceil((L.rtt||100)/1000*(L.bps||1e6)/BS)+1));let sdbP=null;
const sdb=()=>sdbP||(sdbP=new Promise((ok,no)=>{const r=indexedDB.open('aadastream',1);r.onupgradeneeded=()=>r.result.createObjectStore('b');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)}));
const sop=async(m,f)=>{const d=await sdb();return new Promise((ok,no)=>{const t=d.transaction('b',m),r=f(t.objectStore('b'));t.oncomplete=()=>ok(r.result);t.onerror=t.onabort=()=>no(t.error)})};
const sput=(k,u)=>sop('readwrite',s=>s.put(u,k)).catch(()=>{}),sget=k=>sop('readonly',s=>s.get(k)).catch(()=>null),sdel=k=>sop('readwrite',s=>s.delete(k)).catch(()=>{}),sclr=id=>sop('readwrite',s=>s.delete(IDBKeyRange.bound(id+':',id+';'))).catch(()=>{});
const hx=u=>{let s='';for(const x of u)s+=x.toString(16).padStart(2,'0');return s},sha=async u=>hx(new Uint8Array(await crypto.subtle.digest('SHA-256',u)));
const CBUD=()=>lowMem()?268435456:805306368;          /* disk budget for kept blocks: 256 MB on small devices, 768 MB otherwise */
let gcDone=0;
/* what is kept on this device: per video an index entry ("m~<id>") plus its blocks ("<id>:<n>"). Least recently used videos go first when over budget or older than a day; blocks with no index entry are removed. */
async function cacheGC(keep){try{const d=await sdb(),st=()=>d.transaction('b','readonly').objectStore('b'),all=(r)=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
  const ms=await all(st().getAll(IDBKeyRange.bound('m~','m~\uffff'))),ks=await all(st().getAllKeys());
  const seen=new Set(ms.map(m=>m.fid));ks.forEach(k=>{if(typeof k!=='string'||k.startsWith('m~'))return;const f=k.split(':')[0];if(!seen.has(f)&&!V[f]){seen.add(f);sclr(f)}});
  ms.sort((a,z)=>z.t-a.t);let tot=0;const lim=CBUD(),now=Date.now();
  for(const m of ms){const sz=(m.c||0)*BS;if(m.fid!==keep&&!V[m.fid]&&(now-m.t>864e5||tot+sz>lim)){await sclr(m.fid);await sdel('m~'+m.fid)}else tot+=sz}}catch{}}
/* saves the index of what is held on disk. final=1 (player closing) first writes every block that is still only in memory. */
async function persistCache(v,final){
 if(v.local||!v.fid)return;
 try{if(final){const jobs=[];v.dirty.forEach(b=>{const u=v.cache.get(b);if(u)jobs.push(sput(v.fid+':'+b,u))});v.dirty.clear();await Promise.all(jobs)}
  const held=new Set([...v.have].filter(b=>final||!v.dirty.has(b)));
  await sput('m~'+v.fid,{fid:v.fid,n:v.name,size:v.size,t:Date.now(),c:held.size,b:bits(held,v.nb)});
  if(final)cacheGC(v.fid)}catch{}}
const bits=(set,n)=>{const a=new Uint8Array(Math.ceil(n/8));set.forEach(b=>{if(b<n)a[b>>3]|=1<<(b&7)});return hx(a)};
const unbits=(h,n)=>{const s=new Set;if(typeof h!=='string')return s;for(let b=0;b<n&&(b>>3)*2<h.length;b++)if(parseInt(h.substr((b>>3)*2,2),16)&(1<<(b&7)))s.add(b);return s};
/* the status text in the player: how the video is arriving and how fast */
const lbl=v=>{if(aV!==v)return;const hl=hostLinks(v)[0],n=[...v.pl.values()].filter(x=>!x.host&&x.open).length;let t='';
 if(hl){t=v.net||'Direct';const sd=speedOf(v);if(sd>2e4)t+=' · '+fmtRate(sd);const q=quality(v);if(q)t+=' · '+q;const a=ahead();if(a>=1)t+=' · '+Math.round(a)+'s ahead';if(n)t+=' · '+n+' peer'+(n>1?'s':'')}
 spq('.sp-net').textContent=t};
/* the old "use my Wi-Fi" chip was only for the relay; the failure screen has the Same Wi-Fi mode button instead */
function lanUI(v){if(aV!==v)return;const b=spq('[data-a=lan]');if(b)b.hidden=true}
function lk(v,id,host){
 const L={id,host:host?1:0,kind:host?'rtc':'peer',pc:null,dc:null,have:new Set,wait:[],tm:new Map,no:new Set,cur:null,q:[],run:0,open:0,bad:0,last:Date.now()};v.pl.set(id,L);
 if(!host)setTimeout(()=>{if(!L.open&&!L.dead){v.cool.set(id,Date.now()+3000);lkDrop(v,L)}},15000);return L}
function lkDrop(v,L){
 if(L.dead)return;L.dead=1;clearInterval(L.pt);clearTimeout(L.to);L.lease?.release();L.tx?.stop();L.cq=null;if(v.pl.get(L.id)===L)v.pl.delete(L.id);
 try{L.dc?.close()}catch{}try{L.pc?.close()}catch{}
 L.wait.forEach(b=>{if(v.inf.has(b)&&!v.q.includes(b))v.q.unshift(b)});L.wait=[];L.cur=null;L.q=[];lbl(v);if(!v.dead)vPump(v)}
/* a link died. A peer link is just dropped. A host link: another host link keeps going; if it was the direct one, the relay takes over and the direct link is retried; if nothing is left the session retries. */
function lkLost(v,L){
 if(L.dead)return;if(!L.host){v.cool.set(L.id,Date.now()+8000);lkDrop(v,L);return}
 const kind=L.kind;lkDrop(v,L);if(v.dead||v.st==='fail')return;
 if(kind==='rtc'){v.ds='idle';
  if(hostLinks(v).length)scheduleDirect(v);
  else vLost(v,'The connection dropped.')}}
function playStart(v){const u=playUrl(v);
 if(!v.started){v.started=1;vid.preload='auto';vid.src=u;gateStart(v,'start')}else if(vid.error){const t=vid.currentTime;vid.src=u;vid.currentTime=t;gateStart(v,'start')}}
/* ---- buffer first: the player waits until a few seconds are buffered before it plays (and again after a stall), so it does not stutter ---- */
const speedOf=v=>{let m=v.rate||0;v.pl.forEach(L=>{if(L.bps>m)m=L.bps});return m};
const ahead=()=>{const b=vid.buffered,t=vid.currentTime;for(let i=0;i<b.length;i++)if(t>=b.start(i)-.25&&t<=b.end(i)+.05)return Math.max(0,b.end(i)-t);return 0};
const ratio=v=>{const d=vid.duration,s=speedOf(v);return d>0&&isFinite(d)&&s>0?s/(v.size/d):0};
const quality=v=>{const q=ratio(v);return !q?'':q>=4?'Excellent':q>=2?'Good':q>=1.2?'Fair':'Weak'};
/* seconds to hold back: 4 when the link is much faster than the video's bitrate, up to 12 when it is barely fast enough; 5 until the speed is known */
function bufGoal(v,kind){const q=ratio(v);let g=!q?5:q>=4?4:q>=2?6:q>=1.2?9:12;if(kind!=='start')g=Math.min(g,Math.max(3,g-2));return g}
function gateStart(v,kind){
 if(v.dead||v.local)return;endGate(v);const g=v.gate={kind,t0:Date.now(),iv:0,la:0,lt:Date.now()};vid.pause();
 g.iv=setInterval(()=>{if(v.dead||aV!==v||v.gate!==g)return endGate(v);
  const a=ahead(),d=vid.duration,known=d>0&&isFinite(d),left=known?d-vid.currentTime:1e9,goal=Math.min(bufGoal(v,kind),Math.max(1,left-.3)),waited=Date.now()-g.t0;
  /* the browser may not buffer while paused (iOS), so never wait for ever: start after a cap even with a thin buffer */
  const cap=kind==='start'?(v.sm?30000:6000):12000;
  if(a>g.la+.05){g.la=a;g.lt=Date.now()}
  const idle=waited>8000&&Date.now()-g.lt>4000;      /* the browser is not buffering while paused: start playing, which makes it load */
  if(idle||a>=goal||(waited>cap&&(a>=1||waited>cap*1.5))||(known&&vid.readyState>=4&&a>=left-.3)){endGate(v);vid.play().catch(()=>{});return}
  if(v.st==='open')sMsg(v,(kind==='start'?'Buffering… ':'Rebuffering… ')+Math.min(99,Math.round(a/goal*100))+'%'+(speedOf(v)>2e4?' · '+fmtRate(speedOf(v)):''))},250)}
function endGate(v){if(!v.gate)return;clearInterval(v.gate.iv);v.gate=null;if(aV===v&&v.st==='open')sMsg(v,'')}
/* MP4 players look for the index at the end of the file first, so fetch the last two blocks as soon as a link opens */
function prime(v){if(v.primed||!/^(mp4|m4v|mov)$/.test(v.ext))return;v.primed=1;for(const n of[v.nb-1,v.nb-2])if(n>0&&!v.have.has(n)&&!v.cache.has(n))want(v,n,0,1)}
function lkWire(v,L){
 const dc=L.dc;
 dc.onopen=()=>{if(v.dead||L.dc!==dc||L.dead)return;L.open=1;L.last=Date.now();
  if(L.host){clearTimeout(L.to);L.lease?.release();
   if(L.kind==='rtc'){v.ds='open';v.dfail=0;clearTimeout(v.dto);clearTimeout(v.to);netKind(L.pc).then(n=>{v.net=n;lbl(v)})}
   if(v.st!=='open'){v.st='open';v.tries=0;v.rtm=0;sMsg(v,'')}
   playStart(v);prime(v);lbl(v)}
  else{try{dc.send(JSON.stringify({have:bits(v.have,v.nb)}))}catch{}lbl(v)}
  vPump(v)};
 dc.onmessage=ev=>lkRecv(v,L,ev.data);dc.onclose=()=>lkLost(v,L)}
async function pConn(v,id){
 const L=lk(v,id),sid=L.sid=rid(),out=sigOut(id,v.fid,sid);await turnReady();if(L.dead||v.dead)return;
 const pc=L.pc=new RTCPeerConnection(lanCfg()),dc=L.dc=pc.createDataChannel('p'),tx=L.tx=Tx(out);dc.binaryType='arraybuffer';lkWire(v,L);
 pc.onicecandidate=e=>tx.push(e.candidate);iceWatch(pc,()=>L.pc===pc&&!L.dead,()=>lkLost(v,L));
 try{await pc.setLocalDescription(await pc.createOffer());if(!await out('po',pc.localDescription.toJSON()))throw 0;tx.open()}catch{lkDrop(v,L)}}
async function pAnswer(v,id,sdp,sid){
 if(!sdp||!sid)return;const old=v.pl.get(id);if(old&&old.sid===sid)return;if(old)lkDrop(v,old);
 if([...v.pl.values()].filter(x=>!x.host).length>=MAXP)return;
 const L=lk(v,id);L.sid=sid;const out=sigOut(id,v.fid,sid);await turnReady();if(L.dead||v.dead)return;
 const pc=L.pc=new RTCPeerConnection(lanCfg()),tx=L.tx=Tx(out);
 pc.onicecandidate=e=>tx.push(e.candidate);iceWatch(pc,()=>L.pc===pc&&!L.dead,()=>lkLost(v,L));
 pc.ondatachannel=e=>{L.dc=e.channel;e.channel.binaryType='arraybuffer';lkWire(v,L)};
 try{await pc.setRemoteDescription(sdp);flushC(L);await pc.setLocalDescription(await pc.createAnswer());if(!await out('pn',pc.localDescription.toJSON()))throw 0;tx.open()}catch{lkDrop(v,L)}}
function pAcc(v,id,sdp,sid){const L=v.pl.get(id);if(L?.pc&&sdp&&!L.ans&&L.sid===sid){L.ans=1;L.pc.setRemoteDescription(sdp).then(()=>flushC(L)).catch(()=>lkDrop(v,L))}}
/* the one with the larger id starts the call, so two people never call each other at once */
function pFill(v){const now=Date.now();let n=[...v.pl.values()].filter(x=>!x.host).length;
 for(const id of v.ro){if(n>=MAXP)break;if(!v.pl.has(id)&&myId>id&&(v.cool.get(id)||0)<now){n++;pConn(v,id)}}}
function needH(v,b){const h=hostLinks(v)[0],s=b-b%16;if(h&&!v.hp.has(s)){v.hp.add(s);try{h.dc.send(JSON.stringify({hq:[s,16]}))}catch{}}}
/* a block becomes urgent while it is already waiting on a link: tell that link's sender to move it up */
const bump=(v,b)=>v.pl.forEach(L=>{if(L.host&&L.open&&L.wait.includes(b))try{L.dc.send(JSON.stringify({b,u:1,bump:1}))}catch{}});
function want(v,b,front,keep){
 let e=v.inf.get(b);
 if(!e){let res;const p=new Promise(r=>res=r);e={p,res,u:front?1:0,t0:Date.now(),keep:keep?1:0};v.inf.set(b,e);front?v.q.unshift(b):v.q.push(b);if(front)setTimeout(()=>vPump(v),550)}
 else{if(keep)e.keep=1;
  if(front){if(!e.u){e.u=1;e.t0=Date.now();setTimeout(()=>vPump(v),550)}const i=v.q.indexOf(b);if(i>0){v.q.splice(i,1);v.q.unshift(b)}else if(i<0)bump(v,b)}}
 vPump(v);return e.p}
async function getBlock(v,b){
 const c=v.cache.get(b);if(c){v.cache.delete(b);v.cache.set(b,c);return c}
 if(v.have.has(b)){const s=await sget(v.fid+':'+b);if(s&&s.length===Math.min(BS,v.size-b*BS)){const u=new Uint8Array(s);v.cache.set(b,u);return u}v.have.delete(b)}
 return want(v,b,1)}
function req(v,L,b){const e=v.inf.get(b);L.wait.push(b);L.tm.set(b,Date.now());try{L.dc.send(JSON.stringify({b,u:e?.u?1:0}))}catch{lkDrop(v,L)}}
/* peers first (best held-and-checked copy), the host only for blocks nobody has or when a block is urgent and peers are busy */
function vPump(v){
 if(v.dead)return;const hl=hostLinks(v)[0],ok=L=>L.open&&!L.dead&&L.dc.readyState==='open';
 for(let i=0;i<v.q.length;){
  const b=v.q[i],e=v.inf.get(b);if(!e){v.q.splice(i,1);continue}
  const hold=[...v.pl.values()].filter(L=>!L.host&&ok(L)&&L.have.has(b)&&!L.no.has(b));
  let c=null;
  if(hold.length){if(!v.hs.has(b))needH(v,b);else c=hold.filter(L=>L.wait.length<win(L)).sort((a,z)=>(z.bps||1e6)-(a.bps||1e6))[0]||null}
  if(!c&&(!hold.length||(e.u&&Date.now()-e.t0>500))&&hl&&hl.wait.length<win(hl)&&!hl.no.has(b))c=hl;
  if(!c){i++;continue}
  v.q.splice(i,1);req(v,c,b)}}
function lkRecv(v,L,d){
 if(L.dead)return;L.last=Date.now();
 if(typeof d==='string'){let m;try{m=JSON.parse(d)}catch{return}if(!m||typeof m!=='object')return;
  if(m.hs!==undefined){if(!L.host||!Number.isInteger(m.hs))return;const h=String(m.h||'');for(let i=0;i*64<h.length;i++)v.hs.set(m.hs+i,h.slice(i*64,i*64+64));v.hp.delete(m.hs);return vPump(v)}
  if(m.roster){if(!L.host||!Array.isArray(m.roster))return;v.ro=new Set(m.roster.filter(x=>typeof x==='string'&&/^[\w-]+$/.test(x)&&x!==myId));v.pl.forEach(x=>{if(!x.host&&!v.ro.has(x.id))lkDrop(v,x)});return pFill(v)}
  if(m.have!==undefined){if(!L.host){L.have=unbits(m.have,v.nb);vPump(v)}return}
  if(Number.isInteger(m.add)){if(!L.host&&m.add>=0&&m.add<v.nb){L.have.add(m.add);vPump(v)}return}
  if(!Number.isInteger(m.b)||m.b<0||m.b>=v.nb)return;
  if(m.l===undefined&&!m.x)return L.host?0:lkServe(v,L,m.b);
  /* the sender may answer urgent requests first, so match the reply to any block we are waiting for, not only the oldest */
  const wi=L.wait.indexOf(m.b);if(wi<0)return lkLost(v,L);
  if(m.x){L.wait.splice(wi,1);L.tm.delete(m.b);L.have.delete(m.b);L.no.add(m.b);if(v.inf.has(m.b))v.q.unshift(m.b);return vPump(v)}
  if(m.l!==Math.min(BS,v.size-m.b*BS))return lkLost(v,L);
  const r0=Date.now()-(L.tm.get(m.b)||Date.now());L.rtt=L.rtt?.7*L.rtt+.3*r0:r0;L.cur={b:m.b,l:m.l,got:0,buf:new Uint8Array(m.l)};return}
 const c=L.cur;if(!c)return;const u=new Uint8Array(d);if(c.got+u.length>c.l)return lkLost(v,L);c.buf.set(u,c.got);c.got+=u.length;v.rb+=u.length;
 if(c.got===c.l){L.cur=null;const wi=L.wait.indexOf(c.b);if(wi>=0)L.wait.splice(wi,1);lkDone(v,L,c)}}
async function lkDone(v,L,c){
 const u=c.buf,b=c.b,e=v.inf.get(b),h=v.hs.get(b),now=Date.now(),dt=Math.max(1,now-Math.max(L.tm.get(b)||0,L.ld||0)),r=c.l/dt*1000;L.bps=L.bps?.7*L.bps+.3*r:r;L.ld=now;L.tm.delete(b);
 if(!e)return vPump(v);
 if(h&&await sha(u)!==h){if(v.inf.get(b)!==e)return;if(L.host)return vFail(v,"The host's file changed. Ask them to share it again.");L.no.add(b);if(!L.host&&++L.bad>=2)lkDrop(v,L);v.q.unshift(b);return vPump(v)}
 if(v.inf.get(b)!==e)return;
 v.cache.set(b,u);v.inf.delete(b);e.res(u);
 if(!v.have.has(b)){v.have.add(b);v.ord.push(b);v.dirty.add(b);
  v.pl.forEach(P=>{if(!P.host&&P.open)try{P.dc.send(JSON.stringify({add:b}))}catch{}})}
 /* blocks are written to the on-disk store only when they leave memory, so playing straight through costs no disk writes */
 while(v.cache.size>(lowMem()?24:64)){const k=v.cache.keys().next().value,val=v.cache.get(k);v.cache.delete(k);if(v.dirty.delete(k))sput(v.fid+':'+k,val)}
 while(v.ord.length>(lowMem()?400:1000)){const x=v.ord.shift();v.have.delete(x);v.dirty.delete(x);sdel(v.fid+':'+x)}
 vPump(v)}
async function lkServe(v,L,b){
 if(L.q.length>8)return;L.q.push(b);if(L.run)return;L.run=1;
 try{while(L.q.length&&L.dc?.readyState==='open'){const n=L.q.shift();
  let u=v.cache.get(n)||(v.have.has(n)?await sget(v.fid+':'+n):null);u=u&&new Uint8Array(u);
  if(!u||u.length!==Math.min(BS,v.size-n*BS)){L.dc.send(JSON.stringify({b:n,x:1}));continue}
  L.dc.send(JSON.stringify({b:n,l:u.length}));
  for(let j=0;j<u.length;j+=16384){if(L.dc.bufferedAmount>2097152){L.dc.bufferedAmountLowThreshold=524288;if(await drain(L.dc)!=='ok')throw 0}L.dc.send(u.subarray(j,j+16384))}}}catch{}
 L.run=0}
/* once a second: speed, swap a stuck request to a peer, drop a silent link (its blocks are re-requested elsewhere), refill peer links, save the cache index */
function swTick(v){
 if(v.dead)return;const now=Date.now();v.rate=v.rate?.6*v.rate+.4*v.rb:v.rb;v.rb=0;
 v.pl.forEach(L=>{
  if(L.host&&L.open&&!L.dead&&L.dc?.readyState==='open'){if(now-(L.pk||0)>3000){L.pk=now;try{L.dc.send('{"ka":1}')}catch{return lkLost(v,L)}}
   if(now-(L.last||now)>10000)return lkLost(v,L)}
  const b=L.wait[0];if(b===undefined)return;const age=now-(L.tm.get(b)||now);
  if(L.host){const lim=12000;if(age>lim&&now-L.last>lim)return lkLost(v,L);
   const e=v.inf.get(b);if(e?.u&&!e.h&&age>2500&&v.hs.has(b)){const P=[...v.pl.values()].filter(x=>!x.host&&x.open&&x.have.has(b)&&!x.no.has(b)&&x.wait.length<win(x)).sort((p,q)=>(q.bps||1e6)-(p.bps||1e6))[0];if(P){e.h=1;req(v,P,b)}}}
  else{const e=v.inf.get(b),H0=hostLinks(v)[0];
   if(e?.u&&!e.h&&age>1200&&H0&&H0.wait.length<4){e.h=1;req(v,H0,b)}
   if(age>5000&&now-L.last>5000){v.cool.set(L.id,now+20000);lkDrop(v,L)}}});
 lbl(v);if(now-(v.pf||0)>5000){v.pf=now;pFill(v)}
 if(now-(v.pw||0)>30000){v.pw=now;persistCache(v,0)}}
/* how far ahead to prefetch: ~30 s of video on a fast link, ~40 s normally, ~60 s when the link is only just fast enough */
const look=v=>{const d=vid.duration;let n=6;if(d>0&&isFinite(d)){const q=ratio(v),secs=!q?40:q>=4?30:q>=1.5?40:60;n=Math.ceil(secs*(v.size/d)/BS)}return Math.max(6,Math.min(n,lowMem()?14:40))};
/* blocks outside every active stream's window are dropped from the queue (urgent and primed ones stay) */
function vPurge(v){v.q=v.q.filter(b=>{const e=v.inf.get(b);if(e&&!e.u&&!e.keep&&v.sts.size&&![...v.sts].some(s=>b>=s.lo&&b<=s.hi)){v.inf.delete(b);return false}return true})}
const vAhead=(v,b,la)=>{for(let i=1;i<=la;i++){const n=b+i;if(n<v.nb&&!v.cache.has(n)&&!v.have.has(n))want(v,n,0)}};
/* STREAMED range response: the worker asks for one chunk at a time (flow control), we send the next block's bytes as soon as they are here. */
async function vStream(v,d,port){
 let s=d.s,t=d.t;const size=v.size;if(d.suf>0){s=Math.max(0,size-d.suf);t=-1}
 if(s>=size)return port.postMessage({bad:1,total:size});
 const e=Math.min(t<0?size-1:t,size-1,s+SPAN-1),st={dead:0,cr:0,wake:null,lo:0,hi:0};
 v.sts.add(st);
 port.onmessage=ev=>{const m=ev.data||{};if(m.credit){st.cr+=m.credit;st.last=Date.now();st.wake&&st.wake()}else if(m.cancel){st.dead=1;st.wake&&st.wake()}};
 port.postMessage({s,e,total:size,type:v.type,stream:1});
 let pos=s;st.last=Date.now();
 try{while(pos<=e&&!st.dead&&!v.dead){
  const b=Math.floor(pos/BS),la=look(v);st.lo=b;st.hi=b+la;vPurge(v);vAhead(v,b,la);
  const u=await getBlock(v,b);if(st.dead||v.dead)break;
  const o=b*BS,a=pos-o,z=Math.min(e+1,o+BS)-o,chunk=u.slice(a,z);
  while(st.cr<=0&&!st.dead&&!v.dead){if(Date.now()-st.last>120000){st.dead=1;break}await new Promise(r=>{st.wake=r;setTimeout(r,1000)})}
  if(st.dead||v.dead)break;st.cr--;port.postMessage({buf:chunk.buffer},[chunk.buffer]);pos=o+z}
  if(!st.dead&&!v.dead&&pos>e)port.postMessage({end:1})}
 catch{try{port.postMessage({err:1})}catch{}}
 v.sts.delete(st);try{port.onmessage=null;port.close()}catch{}}
/* BUFFERED range response (Safari/iOS): answer as soon as the first block is in; later blocks are included only if they are already here */
async function vRange(v,s,t,suf){
 const size=v.size;if(suf>0){s=Math.max(0,size-suf);t=-1}if(s>=size)return{bad:1,total:size};
 const RS=2097152,e0=Math.min(t<0?size-1:t,size-1,s+RS-1),b1=Math.floor(s/BS),b2=Math.floor(e0/BS),la=look(v),ps=[];
 for(let b=b2;b>=b1;b--)ps.unshift(getBlock(v,b));
 const tmp={lo:b1,hi:b2+la};v.sts.add(tmp);vPurge(v);vAhead(v,b2,la);setTimeout(()=>v.sts.delete(tmp),30000);
 const us=[await ps[0]];for(let i=1;i<ps.length&&v.cache.has(b1+i);i++)us.push(v.cache.get(b1+i));
 const e=Math.min(e0,(b1+us.length)*BS-1),out=new Uint8Array(e-s+1);
 us.forEach((u,i)=>{const o=(b1+i)*BS,a=Math.max(s,o),z=Math.min(e+1,o+BS);out.set(u.subarray(a-o,z-o),a-s)});
 return{s,e,total:size,type:v.type,buf:out.buffer}}
navigator.serviceWorker?.addEventListener('message',async ev=>{const d=ev.data,p=ev.ports[0];if(!d?.aadaStream||!p)return;const v=V[d.aadaStream];if(!v||v.dead)return p.postMessage(null);
 if(d.m==='s')return vStream(v,d,p);
 try{const r=await vRange(v,d.s,d.t,d.suf);p.postMessage(r,r.buf?[r.buf]:[])}catch{p.postMessage(null)}});
/* player */
const sp=document.createElement('div');sp.id='sp';sp.hidden=true;
sp.innerHTML='<video playsinline></video><div class="sp-top"><button data-a="x" aria-label="Close"><span class="mi">arrow_back</span></button><b></b><span class="sp-net"></span><button data-a="lan" class="sp-lanb" hidden>Use my Wi-Fi</button><button data-a="pip" aria-label="Picture in picture"><span class="mi">picture_in_picture_alt</span></button></div><div class="sp-mid"><span class="mi sp-spin">autorenew</span><div class="sp-msg"></div><button class="sp-retry" hidden>Try again</button><button class="sp-lan" hidden>Same Wi-Fi mode</button></div><div class="sp-bot"><input type="range" min="0" max="1000" value="0" aria-label="Seek"><div class="sp-row"><button data-a="pp" aria-label="Play or pause"><span class="mi">play_arrow</span></button><span class="sp-t">0:00 / 0:00</span><button data-a="spd">1×</button><button data-a="fs" aria-label="Fullscreen"><span class="mi">fullscreen</span></button></div></div>';
document.body.append(sp);
const vid=sp.querySelector('video'),spq=q=>sp.querySelector(q),tm=s=>{s=Math.max(0,s|0);const h=s/3600|0;return(h?h+':'+String(s%3600/60|0).padStart(2,'0'):s/60|0)+':'+String(s%60).padStart(2,'0')};
let aV=null,hideT,lastTap=0;
const showC=()=>{sp.classList.remove('hide');clearTimeout(hideT);if(!vid.paused)hideT=setTimeout(()=>sp.classList.add('hide'),3000)};
function sMsg(v,t,fail){if(aV!==v)return;spq('.sp-msg').textContent=t;spq('.sp-retry').hidden=!fail;spq('.sp-lan').hidden=!(fail&&v.ice);sp.classList.toggle('busy',!!t&&!fail);lanUI(v)}
function openPlayer(v){aV=v;sp.hidden=false;spq('.sp-top b').textContent=v.name;spq('.sp-net').textContent='';
 spq('.sp-retry').onclick=()=>{if(v.local){sMsg(v,'');vid.load();vid.play().catch(()=>{});return}v.tries=0;v.dfail=0;vConnect(v)};
 spq('.sp-lan').onclick=()=>lanClick(v);
 if('mediaSession' in navigator){navigator.mediaSession.metadata=new MediaMetadata({title:v.name,artist:'AADAmeet'});
  const m=(a,f)=>{try{navigator.mediaSession.setActionHandler(a,f)}catch{}};
  m('play',()=>toggle());m('pause',()=>{if(aV?.gate)endGate(aV);vid.pause()});m('seekbackward',()=>vid.currentTime-=10);m('seekforward',()=>vid.currentTime+=10);m('seekto',d=>{vid.currentTime=d.seekTime})}
 showC()}
/* "Use my Wi-Fi": ask once for the permission that reveals this device's Wi-Fi address, then retry the direct link while the video keeps playing on the relay */
async function lanClick(v){if(!v||v.local||v.dead)return;const b=spq('[data-a=lan]'),b2=spq('.sp-lan');b.disabled=b2.disabled=true;
 const wasFail=v.st==='fail';if(wasFail)sMsg(v,'Asking for permission…\nAllow the microphone prompt. Nothing is recorded.');
 const ok=await lanMode();b.disabled=b2.disabled=false;
 if(ok){v.tries=0;v.dfail=0;wasFail?vConnect(v):reDirect(v)}else if(wasFail)sMsg(v,lan.msg+'\n\n'+(v.why||''),1)}
function closePlayer(){const v=aV;if(!v)return;v.dead=1;aV=null;clearInterval(v.wd);clearTimeout(v.to);clearTimeout(v.dto);endGate(v);[...v.pl.values()].forEach(L=>lkDrop(v,L));persistCache(v,1);
 if(v.aw){v.aw=0;keepAwake(false)}if(v.url)URL.revokeObjectURL(v.url);if(!v.local)delete V[v.fid];vid.pause();vid.removeAttribute('src');vid.load();
 if(document.pictureInPictureElement)document.exitPictureInPicture().catch(()=>{});
 if(document.fullscreenElement){try{screen.orientation?.unlock()}catch{}document.exitFullscreen().catch(()=>{})}sp.hidden=true}
const cyc=[1,1.25,1.5,2,0.75];
sp.addEventListener('click',e=>{
 const b=e.target.closest('button[data-a]');
 if(!b){if(e.target.closest('.sp-bot,.sp-retry,.sp-lan,.sp-lanb'))return;const n=Date.now(),r=sp.getBoundingClientRect();
  if(n-lastTap<300){vid.currentTime+=e.clientX>r.left+r.width/2?10:-10;lastTap=0;showC();return}lastTap=n;
  sp.classList.contains('hide')?showC():(clearTimeout(hideT),sp.classList.add('hide'));return}
 const a=b.dataset.a;showC();
 if(a==='x')closePlayer();
 else if(a==='lan')lanClick(aV);
 else if(a==='pp')toggle();
 else if(a==='spd'){vid.playbackRate=cyc[(cyc.indexOf(vid.playbackRate)+1)%cyc.length];b.textContent=vid.playbackRate+'×'}
 else if(a==='pip'){if(document.pictureInPictureElement)document.exitPictureInPicture();else if(document.pictureInPictureEnabled)vid.requestPictureInPicture().catch(()=>toast('Picture in picture is not available.'));else if(vid.webkitSetPresentationMode)vid.webkitSetPresentationMode('picture-in-picture');else toast('Picture in picture is not available here.')}
 else if(a==='fs'){if(document.fullscreenElement){try{screen.orientation?.unlock()}catch{}document.exitFullscreen()}
  else if(sp.requestFullscreen)sp.requestFullscreen().then(()=>screen.orientation?.lock?.('landscape').catch(()=>{})).catch(()=>{});
  else vid.webkitEnterFullscreen?.()}});
spq('input').oninput=e=>{if(vid.duration)vid.currentTime=e.target.value/1000*vid.duration;showC()};
const ic=(n)=>spq('[data-a=pp] .mi').textContent=n;
function toggle(){const v=aV;if(v?.gate){endGate(v);vid.play().catch(()=>{});return}vid.paused?vid.play().catch(()=>{}):vid.pause()}
vid.addEventListener('play',()=>{if(aV?.gate)endGate(aV);ic('pause');showC()});vid.addEventListener('pause',()=>{ic('play_arrow');sp.classList.remove('hide')});
vid.addEventListener('waiting',()=>{const v=aV;if(v?.st!=='open')return;sp.classList.add('busy');if(!v.local&&v.started&&!v.gate&&!vid.ended&&ahead()<.5)gateStart(v,'stall')});
['playing','canplay'].forEach(n=>vid.addEventListener(n,()=>{if((aV?.st==='open'||aV?.st==='conn')&&!aV.gate)sp.classList.remove('busy')}));
vid.addEventListener('timeupdate',()=>{const d=vid.duration||0;spq('.sp-t').textContent=tm(vid.currentTime)+' / '+tm(d);if(d&&document.activeElement!==spq('input'))spq('input').value=vid.currentTime/d*1000;
 const b=vid.buffered;spq('input').style.setProperty('--bf',d&&b.length?b.end(b.length-1)/d*100+'%':'0%')});
vid.addEventListener('error',()=>{const v=aV;if(!v||v.dead||v.st==='fail')return;if(v.sm&&!v.fell&&v.st==='open'&&vid.error?.code!==3){v.fell=1;v.sm=false;const t=vid.currentTime;vid.src=playUrl(v);vid.currentTime=t;vid.play().catch(()=>{});return}if(vid.error?.code===4&&v.started)vFail(v,'This device cannot play this format (.'+v.ext+'). Ask for an MP4 (H.264).');else if(v.st==='open')sMsg(v,'Playback problem.',1)});
addEventListener('keydown',e=>{if(sp.hidden||/input|textarea/i.test(e.target.tagName)&&e.target.type!=='range')return;
 if(e.key===' '||e.key==='k'){e.preventDefault();toggle()}else if(e.key==='ArrowRight')vid.currentTime+=10;else if(e.key==='ArrowLeft')vid.currentTime-=10;else if(e.key==='f')spq('[data-a=fs]').click();else if(e.key==='Escape'&&!document.fullscreenElement)closePlayer()});
$('#sfi').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)pickMode(f)};
function pickMode(file){if(kindOf(cur)==='dm')return sendStream(file,0);$('#sth')?.remove();const s=el('');s.id='sth';s.dataset.f='';
 const row=(t,d,fn)=>{const r=el('sh-r'),w=el('',t);w.style.flex='1';r.append(w,btn(d,()=>{s.remove();fn()},1));return r},c=el('sh-r');c.append(btn('Cancel',()=>s.remove()));
 s.append(el('sh-t','Stream to the group'),row('Anyone in the group can join','Open',()=>sendStream(file,1)),row('You approve each person','Ask me',()=>sendStream(file,0)),c);document.body.append(s)}
const liveBy=id=>[...LIVE.values()].some(s=>s.by===id);
function liveNote(m){if(m.bad||m.userId===myId||typeof m.message!=='string'||!m.message.startsWith('::file::'))return;let f;try{f=JSON.parse(m.message.slice(8))}catch{return}
 if(!f||!f.s||typeof f.id!=='string'||!/^[\w-]+$/.test(f.id)||!(f.size>0))return;
 LIVE.set(f.id,{id:f.id,name:String(f.name||'video').slice(0,80),size:f.size,by:m.userId,th:m.th,g:gOf(f.g)});Haptics.select();toast('▶ '+(users.get(m.userId)?.name||'Someone')+' started streaming');renderMembers()}
function joinLive(s){fx[s.id]=fx[s.id]||{parts:{},got:0,to:s.th,meta:{n:0,name:s.name,size:s.size,h:'',g:s.g,m:'p',v:2,s:1}};watch(s.id)}
addEventListener('online',()=>Object.values(V).forEach(v=>{if(v.dead)return;if(!hostLinks(v).length){v.tries=0;vConnect(v)}else{pFill(v);if(!rtcLink(v)?.open)reDirect(v)}}));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)Object.values(V).forEach(v=>{if(!v.dead)vPump(v)})});
/* ---- buttons that need the chat internals ---- */
$('#plus').onclick=e=>{const b=e.currentTarget;Haptics.select();b.setAttribute('aria-expanded','true');
 UI.menu([{icon:'attach_file',label:'Send a file',fn:()=>$('#fi').click()},{icon:'code',label:'Code block',fn:insertCode},{icon:'smart_display',label:'Stream a video',fn:()=>$('#sfi').click()},{icon:'lock',label:'Secure vault',fn:vaultOpen}],b,{up:true,onClose:()=>b.setAttribute('aria-expanded','false')})};
$('#more').onclick=e=>{Haptics.select();UI.menu([{icon:'info',label:kindOf(cur)==='grp'?'Group info':'Details',fn:()=>HM.info?.(cur)},{icon:'lock',label:'Secure vault',fn:vaultOpen},{icon:'smart_display',label:'Stream a video',fn:()=>$('#sfi').click()},{icon:'delete_sweep',label:'Clear my view',fn:clearView,danger:true}],e.currentTarget,{right:true,up:false})};
$('#stk').onclick=()=>{Haptics.select();ST.toggle?.()};
function setName(n){n=String(n||'').trim().slice(0,24);if(!n||!me)return false;me.name=n;const w=S.get('who');if(w){w.n=n;S.set('who',w)}pub('online');renderMembers();return true}
/* ---- feature modules (js/stickers.js, groups.js, home.js, settings.js) get a narrow view of this closure ---- */
const core={$,el,esc,S,CFG,toast,sheet,closeSheet,btn,fmtSize,color,ini,mkAv,shapeOf,kindOf,thrName,b64,unb,te,enc,dec,idb,peerKey,users,unr,LIVE,gseq,
 get me(){return me},myId,get client(){return client},get cur(){return cur},get hist(){return hist},get rkey(){return rkey},get myPub(){return myPub},get ready(){return ready},get G(){return G},get ST(){return ST},
 pub,send,enterThread,showHome,openThread,renderMembers,vaultOpen,insertCode,clearView,verifyKey,safetyCode,signOut,setNotif,setName,joinLive,liveBy,lanProbe,swOk,cty,chrome,sys,store,saveHist,clearSlot,retryDm,sleep,
 lan,get swGood(){return swGood},flushHist,onMsg,lanMode,clearStreamCache:()=>sop('readwrite',s=>s.clear()).catch(()=>{})};
if(window.AADA){AADA.boot(core);G=AADA.m.groups||{};ST=AADA.m.stickers||{};HM=AADA.m.home||{}}

})();
