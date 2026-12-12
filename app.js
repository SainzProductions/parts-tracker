{
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmtDate=s=>{if(!s)return'';const[y,m,d]=s.split('-');return `${+m}/${+d}/${y.slice(2)}`};
const cfg=window.APP_CONFIG||{};const APP_V='15';fetch('./?t='+Date.now(),{cache:'no-store'}).then(r=>r.text()).then(h=>{const m=h.match(/app\.js\?v=(\d+)/);if(m&&m[1]!==APP_V)location.replace(location.pathname+'?v='+m[1])}).catch(()=>{});
let sb=null,user=null,parts=[],sel=new Set(),editId=null,signup=false;

/* ---------- setup / auth ---------- */
function show(which){$('auth').hidden=which!=='auth';$('app').hidden=which!=='app';$('who').hidden=which!=='app'}
function aMsg(t,err){$('aMsg').textContent=t;$('aMsg').className=err?'err':''}
if(!window.supabase||!cfg.SUPABASE_URL||/PASTE/.test(cfg.SUPABASE_URL+cfg.SUPABASE_ANON_KEY)){
  show('auth');$('af').hidden=true;$('aTitle').textContent='Almost ready';
  $('aSub').textContent='This app isn\'t connected to its database yet. Add the Supabase URL and key to config.js.';
}else{
  sb=window.supabase.createClient(cfg.SUPABASE_URL,cfg.SUPABASE_ANON_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
  sb.auth.onAuthStateChange((ev,session)=>{
    if(ev==='PASSWORD_RECOVERY'){show('auth');setMode('reset');return}
    const u=session?.user||null;
    if(u&&(!user||u.id!==user.id)){user=u;$('whoEmail').textContent=u.email;show('app');load()}
    else if(!u){user=null;parts=[];show('auth');setMode('in')}
  });
}
function setMode(m){
  signup=m==='up';
  $('aTitle').textContent=m==='up'?'Create your account':m==='reset'?'Set a new password':'Sign in';
  $('aBtn').textContent=m==='up'?'Create account':m==='reset'?'Save new password':'Sign in';
  $('aSwap').textContent=m==='up'?'Already have an account? Sign in':'New here? Create an account';
  $('aEmail').parentElement.hidden=m==='reset';$('aEmail').required=m!=='reset';
  $('aSwap').hidden=$('aReset').hidden=m==='reset';
  $('aPass').autocomplete=m==='in'?'current-password':'new-password';
  $('af').dataset.mode=m;aMsg('');
}
$('aSwap').addEventListener('click',()=>setMode(signup?'in':'up'));
$('af').addEventListener('submit',async e=>{
  e.preventDefault();const email=$('aEmail').value.trim(),password=$('aPass').value,m=$('af').dataset.mode||'in';
  $('aBtn').disabled=true;aMsg('');
  try{
    if(m==='up'){
      const{data,error}=await sb.auth.signUp({email,password,options:{emailRedirectTo:location.origin+location.pathname}});
      if(error)throw error;
      if(!data.session)aMsg('Check your email and tap the confirmation link, then sign in here.');
    }else if(m==='reset'){
      const{error}=await sb.auth.updateUser({password});if(error)throw error;
      location.replace(location.pathname)
    }else{
      const{error}=await sb.auth.signInWithPassword({email,password});if(error)throw error;
    }
  }catch(err){aMsg(err.message||'Something went wrong.',true)}
  finally{$('aBtn').disabled=false}
});
$('aReset').addEventListener('click',async()=>{
  const email=$('aEmail').value.trim();if(!email){aMsg('Type your email above first.',true);return}
  const{error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname});
  aMsg(error?error.message:'Check your email for a reset link.',!!error);
});
$('signOut').addEventListener('click',()=>sb.auth.signOut());

/* ---------- data ---------- */
const fromRow=r=>({id:r.id,pn:r.pn,desc:r.equipment||'',qty:r.qty,unit:r.unit||'ea',loc:r.loc,date:r.ordered||'',status:r.status||'Ordered',notes:r.notes||'',created:Date.parse(r.created_at)||0});
async function load(){
  if(!user)return;
  const{data,error}=await sb.from('parts').select('*').order('ordered',{ascending:false});
  if(error){$('tb').innerHTML=`<tr><td colspan="9" class="empty">Could not load your parts: ${esc(error.message)}</td></tr>`;return}
  parts=data.map(fromRow);render();
  loadCO();
}
/* ---------- customers & incoming orders ---------- */
let customers=[],orders=[],cSel='';
const ORDER_URL=location.origin+location.pathname.replace(/[^/]*$/,'')+'order.html?c=';
async function loadCO(){
  const[c,o]=await Promise.all([sb.from('customers').select('*').order('created_at',{ascending:true}),sb.from('orders').select('*').order('created_at',{ascending:false}).limit(200)]);
  if(!c.error)customers=c.data;if(!o.error)orders=o.data;
  renderCO();
}
function eqFor(pn){const m=parts.filter(p=>p.pn===pn).sort((a,b)=>b.created-a.created)[0];return m?.desc||''}
function orderText(o){return(o.items||[]).map((i,n)=>`${n+1}. ${i.pn} — Qty: ${i.qty}`).join('\n')+`\n\nPlease quote with availability. Thanks`}
function renderCO(){
  const locs=uniq('loc'),picked=new Set([...document.querySelectorAll('#cSites input:checked')].map(i=>i.value));
  $('cSites').innerHTML=locs.length?locs.map(l=>`<label><input type="checkbox" value="${esc(l)}"${picked.has(l)?' checked':''}>${esc(l)}</label>`).join(''):'<span class="hint">Add parts with a job site first.</span>';
  const act=customers.filter(c=>c.active).sort((a,b)=>a.name.localeCompare(b.name));
  if(!act.some(c=>c.id===cSel))cSel='';
  $('cPickL').hidden=!act.length;
  $('cPick').innerHTML=`<option value="">Select a customer (${act.length})</option>`+act.map(c=>`<option value="${esc(c.id)}"${c.id===cSel?' selected':''}>${esc(c.name)}</option>`).join('');
  const c=act.find(x=>x.id===cSel);
  $('cList').innerHTML=!act.length?'<p class="hint">No customers yet.</p>':c?`<div class="cust"><h3>${esc(c.name)}<span class="act"><button type="button" class="ghost" data-cc="${esc(c.id)}">Copy link</button><button type="button" class="ghost" data-cr="${esc(c.id)}">Remove</button></span></h3>
    <span class="sites">Job sites: ${esc((c.sites||[]).join(', ')||'none')}</span><span class="link">${esc(ORDER_URL+c.token)}</span></div>`:'';
  const n=orders.filter(o=>o.status==='New').length;$('oNew').hidden=!n;$('oNew').textContent=n;
  $('oList').innerHTML=orders.map(o=>`<div class="ord ${esc(o.status)}"><h3>${esc(o.customer_name)} <span class="badge ${esc(o.status)}">${esc(o.status)}</span></h3>
    <span class="when">${esc(new Date(o.created_at).toLocaleString([], {month:'numeric',day:'numeric',year:'2-digit',hour:'numeric',minute:'2-digit'}))}</span>
    <ol>${(o.items||[]).map(i=>`<li><b>${esc(i.pn)}</b> — Qty: ${esc(i.qty)}${eqFor(i.pn)?` <span class="hint">(${esc(eqFor(i.pn))})</span>`:''}</li>`).join('')}</ol>
    <div class="act"><button type="button" data-oe="${esc(o.id)}">Email to supplier</button>${o.status==='New'?`<button type="button" class="ghost" data-oh="${esc(o.id)}">Mark handled</button>`:''}<button type="button" class="ghost" data-od="${esc(o.id)}">Delete</button></div></div>`).join('')||'<p class="hint">No orders yet.</p>';
}
$('cf').addEventListener('submit',async e=>{
  e.preventDefault();
  const name=$('cName').value.trim(),sites=[...document.querySelectorAll('#cSites input:checked')].map(i=>i.value);
  if(!name)return;if(!sites.length){$('cMsg').textContent='Pick at least one job site.';return}
  $('cBtn').disabled=true;
  const{data:nc,error}=await sb.from('customers').insert({name,sites}).select('id').single();
  $('cBtn').disabled=false;
  if(error){$('cMsg').textContent='Could not add – '+error.message;return}
  $('cName').value='';for(const i of document.querySelectorAll('#cSites input'))i.checked=false;
  cSel=nc.id;$('cMsg').textContent='Added. Copy the link below and send it to them.';setTimeout(()=>$('cMsg').textContent='',4000);
  await loadCO();
});
let pendingC=null,pendingO=null;
function arm(t,key,set){t.textContent='Confirm';t.style.borderColor='var(--red)';t.style.color='var(--red)';set(key);setTimeout(()=>{t.textContent=t.dataset.cr?'Remove':'Delete';t.style.cssText='';set(null)},4000)}
$('cPick').addEventListener('change',e=>{cSel=e.target.value;renderCO()});
$('cList').addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;
  const c=customers.find(x=>x.id===(t.dataset.cc||t.dataset.cr));if(!c)return;
  if(t.dataset.cc){const url=ORDER_URL+c.token;
    try{await navigator.clipboard.writeText(url);t.textContent='Copied!'}catch{prompt('Copy this link:',url)}
    setTimeout(()=>t.textContent='Copy link',2000)}
  else{if(pendingC!==c.id){arm(t,c.id,v=>pendingC=v);return}
    pendingC=null;const{error}=await sb.from('customers').update({active:false}).eq('id',c.id);if(!error)await loadCO()}
});
$('oList').addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;
  const o=orders.find(x=>x.id===(t.dataset.oe||t.dataset.oh||t.dataset.od));if(!o)return;
  if(t.dataset.oe){location.href='mailto:?subject='+encodeURIComponent(o.customer_name)+'&body='+encodeURIComponent(orderText(o))}
  else if(t.dataset.oh){const{error}=await sb.from('orders').update({status:'Handled'}).eq('id',o.id);if(error)$('oMsg').textContent=error.message;else await loadCO()}
  else{if(pendingO!==o.id){arm(t,o.id,v=>pendingO=v);return}
    pendingO=null;const{error}=await sb.from('orders').delete().eq('id',o.id);if(error)$('oMsg').textContent=error.message;else await loadCO()}
});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)load()});
async function put(p){
  const row={pn:p.pn,equipment:p.desc||null,qty:+p.qty||0,unit:p.unit,loc:p.loc,ordered:p.date||null,status:p.status,notes:p.notes||null};
  const q=p.id?sb.from('parts').update(row).eq('id',p.id):sb.from('parts').insert(row);
  const{error}=await q;if(error)throw error;await load();
}
async function del(id){const{error}=await sb.from('parts').delete().eq('id',id);if(error)throw error;await load()}

/* ---------- table & quote ---------- */
$('date').value=today();
function filtered(){
  const q=$('q').value.trim().toLowerCase(),l=$('fLoc').value,st=$('fStatus').value;
  if(!l&&!q)return[];
  return parts.filter(p=>(!l||p.loc===l)&&(!st||p.status===st)&&(!q||[p.pn,p.desc,p.notes,p.loc].join(' ').toLowerCase().includes(q)))
    .sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.created||0)-(a.created||0));
}
function uniq(k){return[...new Set(parts.map(p=>p[k]).filter(Boolean))].sort((a,b)=>a.localeCompare(b))}
function render(){
  const locs=uniq('loc'),pns=uniq('pn');
  $('sOrders').textContent=parts.length;$('sParts').textContent=pns.length;$('sJobs').textContent=locs.length;
  $('pnList').innerHTML=pns.map(v=>`<option value="${esc(v)}">`).join('');
  $('locList').innerHTML=locs.map(v=>`<option value="${esc(v)}">`).join('');
  const cur=$('fLoc').value;
  $('fLoc').innerHTML='<option value="">None</option>'+locs.map(v=>`<option${v===cur?' selected':''}>${esc(v)}</option>`).join('');
  for(const id of [...sel]) if(!parts.some(p=>p.id===id)) sel.delete(id);
  const rows=filtered();
  $('tb').innerHTML=rows.length?rows.map(p=>`<tr>
    <td data-l="Select"><input type="checkbox" data-s="${esc(p.id)}"${sel.has(p.id)?' checked':''} aria-label="Select ${esc(p.pn)}"></td>
    <td class="pn" data-l="Product #">${esc(p.pn)}</td><td data-l="Equipment">${esc(p.desc)}</td>
    <td class="num" data-l="Qty">${esc(p.qty)} ${esc(p.unit)}</td><td data-l="Job site">${esc(p.loc)}</td>
    <td data-l="Ordered">${esc(fmtDate(p.date))}</td><td data-l="Status"><span class="tag ${esc((p.status||'').split(' ')[0])}">${esc(p.status)}</span></td>
    <td data-l="Notes">${esc(p.notes)}</td>
    <td data-l=""><div class="act"><button class="ghost" data-e="${esc(p.id)}">Edit</button><button class="ghost" data-d="${esc(p.id)}">Delete</button></div></td></tr>`).join('')
    :`<tr><td colspan="9" class="empty">${!parts.length?'No parts yet — add your first order above.':(!$('fLoc').value&&!$('q').value.trim())?'Pick a job site above to see its parts, or search by product #.':'No parts match these filters.'}</td></tr>`;
  $('all').checked=rows.length>0&&rows.every(p=>sel.has(p.id));
  quote();
}
function quoteRows(){
  const base=parts.filter(p=>sel.has(p.id));
  if($('qMerge').value==='1'){
    const m=new Map();
    for(const p of base){const k=(p.pn||'')+'|'+(p.unit||'');const o=m.get(k);if(o){o.qty=+o.qty+ +p.qty;if(p.loc&&!o.locs.includes(p.loc))o.locs.push(p.loc)}else m.set(k,{...p,qty:+p.qty,locs:p.loc?[p.loc]:[]})}
    return[...m.values()].map(p=>({...p,loc:p.locs.join('; ')}));
  }
  return base;
}
const sendQty=new Map();
const rowKey=p=>$('qMerge').value==='1'?(p.pn||'')+'|'+(p.unit||''):p.id;
function sendRows(){return quoteRows().map(p=>({...p,qty:sendQty.has(rowKey(p))?sendQty.get(rowKey(p)):p.qty}))}
function quoteText(){
  const r=sendRows();
  $('qText').value=r.length?r.map((p,i)=>`${i+1}. ${p.pn} \u2014 Qty: ${p.qty}${p.unit&&p.unit!=='ea'?' '+p.unit:''}`).join('\n')+`\n\nPlease quote with availability. Thanks`:'';
}
function quote(){
  const r=sendRows();
  $('qInfo').textContent=sel.size?`${sel.size} checked part${sel.size>1?'s':''} \u2014 set the quantity to send for each one below.`:'Pick a job site above, then check the parts you want quoted.';
  $('qList').innerHTML=r.map(p=>{const k=rowKey(p),q=+p.qty;const nums=[];for(let i=1;i<=100;i++)nums.push(i);if(!nums.includes(q))nums.unshift(q);
    return `<div class="qrow"><span class="qpn">${esc(p.pn)}</span><label>Qty <select data-k="${esc(k)}" aria-label="Quantity to send for ${esc(p.pn)}">${nums.map(n=>`<option${n===q?' selected':''}>${n}</option>`).join('')}</select>${p.unit&&p.unit!=='ea'?' '+esc(p.unit):''}</label></div>`}).join('');
  quoteText();
}
$('qList').addEventListener('change',e=>{const s=e.target.closest('select[data-k]');if(!s)return;sendQty.set(s.dataset.k,+s.value);quoteText()});
function fill(p){
  editId=p?p.id:null;
  $('pn').value=p?.pn||'';$('desc').value=p?.desc||'';$('qty').value=p?.qty??1;$('unit').value=p?.unit||'ea';
  $('loc').value=p?.loc||'';$('date').value=p?.date||today();$('status').value=p?.status||'Ordered';$('notes').value=p?.notes||'';
  $('saveBtn').textContent=p?'Update part':'Save part';$('cancelEdit').hidden=!p;
}
$('f').addEventListener('submit',async e=>{
  e.preventDefault();
  const p={id:editId,pn:$('pn').value.trim(),desc:$('desc').value.trim(),qty:$('qty').value,unit:$('unit').value,loc:$('loc').value.trim(),date:$('date').value,status:$('status').value,notes:$('notes').value.trim()};
  const wasEdit=!!editId;$('saveBtn').disabled=true;
  try{await put(p);$('fLoc').value=p.loc;render();$('saveMsg').textContent=wasEdit?'Updated.':'Saved.';fill(null);if(!wasEdit){$('loc').value=p.loc;$('date').value=p.date}$('pn').focus()}
  catch(err){$('saveMsg').textContent='Could not save – '+(err?.message||'try again')}
  finally{$('saveBtn').disabled=false;setTimeout(()=>$('saveMsg').textContent='',3000)}
});
$('cancelEdit').addEventListener('click',()=>fill(null));
$('pn').addEventListener('change',()=>{const v=$('pn').value.trim();if($('desc').value)return;const m=parts.filter(p=>p.pn===v).sort((a,b)=>b.created-a.created)[0];if(m){$('desc').value=m.desc||'';$('unit').value=m.unit||'ea'}});
let pendingDel=null;
$('tb').addEventListener('click',async e=>{
  const t=e.target.closest('button,input');if(!t)return;
  if(t.dataset.s){t.checked?sel.add(t.dataset.s):sel.delete(t.dataset.s);$('all').checked=filtered().every(p=>sel.has(p.id));quote()}
  else if(t.dataset.e){fill(parts.find(p=>p.id===t.dataset.e));$('f').scrollIntoView({behavior:'smooth'});$('pn').focus({preventScroll:true})}
  else if(t.dataset.d){
    if(pendingDel!==t.dataset.d){pendingDel=t.dataset.d;t.textContent='Confirm';t.style.borderColor='var(--red)';t.style.color='var(--red)';setTimeout(()=>{if(pendingDel===t.dataset.d){pendingDel=null;t.textContent='Delete';t.style.cssText=''}},4000);return}
    pendingDel=null;sel.delete(t.dataset.d);try{await del(t.dataset.d)}catch{t.textContent='Failed'}
  }
});
$('all').addEventListener('change',e=>{for(const p of filtered())e.target.checked?sel.add(p.id):sel.delete(p.id);render()});
for(const id of['q','fLoc','fStatus'])$(id).addEventListener('input',render);
for(const id of['qFor','qMerge'])$(id).addEventListener('input',quote);

/* ---------- send ---------- */
if(navigator.share)$('shareBtn').hidden=false;$('emailBtn').addEventListener('click',()=>{const t=$('qText').value;if(!t){$('qMsg').textContent='Nothing to send yet.';return}const subj=$('qFor').value.trim();location.href='mailto:?'+(subj?'subject='+encodeURIComponent(subj)+'&':'')+'body='+encodeURIComponent(t)});
$('shareBtn').addEventListener('click',async()=>{
  const t=$('qText').value;if(!t){$('qMsg').textContent='Nothing to send yet.';return}
  const subj=$('qFor').value.trim();try{await navigator.share(subj?{title:subj,text:t}:{text:t})}catch{}
});
$('copyBtn').addEventListener('click',async()=>{
  const t=$('qText').value;if(!t){$('qMsg').textContent='Nothing to copy yet.';return}
  try{await navigator.clipboard.writeText(t);$('qMsg').textContent='Copied – paste it into a text or email.'}
  catch{$('qText').select();$('qMsg').textContent='Press Ctrl/Cmd+C to copy the selected text.'}
});
$('csvBtn').addEventListener('click',async()=>{
  const r=sendRows();if(!r.length){$('qMsg').textContent='No parts in the list yet.';return}
  const c=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const csv=[['Product #','Qty'],...r.map(p=>[p.pn,p.qty+(p.unit&&p.unit!=='ea'?' '+p.unit:'')])].map(a=>a.map(c).join(',')).join('\r\n');
  const name='quote-request-'+($('qFor').value.trim().replace(/[^a-z0-9]+/gi,'-').toLowerCase()||today())+'.csv';
  const file=new File([csv],name,{type:'text/csv'});
  const subj=$('qFor').value.trim();if(navigator.canShare&&navigator.canShare({files:[file]})){try{await navigator.share(subj?{files:[file],title:subj}:{files:[file]});return}catch(e){if(e.name==='AbortError')return}}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),5000);$('qMsg').textContent='Spreadsheet downloaded.';
});
}
