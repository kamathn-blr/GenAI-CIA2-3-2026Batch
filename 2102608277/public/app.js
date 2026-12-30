
const $=s=>document.querySelector(s)
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const money=n=>n.toLocaleString('en-IN',{style:'currency',currency:'INR'})
const paths=[
'M4 4h16v16H4zM8 9h8m-8 5h5','M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z','M9 3h6v5H9zM12 8v4M5 16v-4h14v4M2 16h6v5H2zM16 16h6v5h-6z','M3 19 10 11 14 15 21 5M14 5h7v7','M5 3h10l4 4v14H5zM9 12h6M9 16h5','M3 13Q10 13 10 4Q10 13 18 13Q10 13 10 22Q10 13 3 13M19 2v6m-3-3h6','M3 8h18l-2 13H5zM8 10V6a4 4 0 0 1 8 0v4','M3 4h18v13H3zM7 21h10M12 17v4M3 8h18','M3 4h18v16H3zM10 9l5 3-5 3Z']
const icon=i=>'<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[i]+'"/></svg>'
const pages=['Requirements','Plan overview','Architecture','What-if analysis','Report']
const samples=[
 ['Online store','Orders, payments and product images','I am building an online store for 2,000 daily shoppers, with 80 GB of images, 400 GB monthly traffic and ₹18,000 per month.',2000,80,400,18000,3],
 ['Static website','A portfolio or college website','I want a static college website for 500 daily visitors with 5 GB storage, 40 GB monthly outbound data and a ₹2,000 budget.',500,5,40,2000,2],
 ['Media streaming','Video playback and file storage','I need a video learning platform for 5,000 daily students, 1 TB storage and 6 TB outbound monthly. My budget is ₹60,000.',5000,1000,6000,60000,2]
]
let draft={},r=null,a=null,page=0,mode=0,log=[],busy=false,brief='',connected=false,scenario={},example=-1
let activeProjectId=null,projectMessage=''
const projectStorePrefix='cloudpilot-projects:'
const line=(l,v)=>'<div class="row line"><span>'+l+'</span><b>'+v+'</b></div>'
const card=(title,body)=>'<section class="card"><h2>'+title+'</h2>'+body+'</section>'
const btn=(label,action,cls='soft')=>'<button type="button" class="'+cls+'" onclick="'+action+'">'+label+'</button>'
function modal(html){$('#content').innerHTML=html;if(!$('dialog').open)$('dialog').showModal();$('dialog').scrollTop=0}
function projectEmail(){return String(window.CloudPilotAuth?.email||'').trim().toLowerCase()}
function projectStoreKey(){return projectStorePrefix+projectEmail()}
function validSavedProject(x){return x&&typeof x.id==='string'&&/^[A-Za-z0-9_-]{6,100}$/.test(x.id)&&x.requirements}
function localProjects(){
 try{const value=JSON.parse(localStorage.getItem(projectStoreKey())||'[]');return Array.isArray(value)?value.filter(validSavedProject):[]}catch{return []}
}
async function readProjects(){
 if(!projectEmail())return []
 if(window.CloudPilotProjects)return (await window.CloudPilotProjects.list()).filter(validSavedProject)
 return localProjects()
}
function projectFailure(error){
 const text=String(error?.message||error||'Unknown storage error')
 return /cloudpilot_projects|relation .* does not exist/i.test(text)?'Project database is not ready. Run the Supabase migration first.':text
}
async function saveProject(){
 if(!r||!a)return
 const now=Date.now()
 if(!activeProjectId)activeProjectId=globalThis.crypto?.randomUUID?.()||now.toString(36)+Math.random().toString(36).slice(2,8)
 const saved={id:activeProjectId,requirements:{...r},selection:{t:a.t,p:a.p},assumptions:[...assumptions],notice,log:log.slice(-100).map(x=>({text:String(x.text).slice(0,3000),me:!!x.me})),updatedAt:now}
 projectMessage='Saving securely…';render()
 try{
  if(window.CloudPilotProjects)await window.CloudPilotProjects.upsert(saved)
  else{const projects=localProjects();localStorage.setItem(projectStoreKey(),JSON.stringify([saved,...projects.filter(x=>x.id!==activeProjectId)].slice(0,30)))}
  projectMessage='Saved and synced across your devices.'
 }catch(error){projectMessage='Could not save: '+projectFailure(error)}
 render()
}
async function openProject(id){
 let projects
 try{projects=await readProjects()}catch(error){alert('Could not load projects: '+projectFailure(error));return}
 const saved=projects.find(x=>x.id===id)
 if(!saved)return
 const requirements=clean(saved.requirements)
 if(!requirements.type||!Object.keys(fields).every(k=>requirements[k]!==undefined)){
  alert('This saved project is incomplete and cannot be opened.');return
 }
 const t=Number.isInteger(saved.selection?.t)&&saved.selection.t>=0&&saved.selection.t<tiers.length?saved.selection.t:recommend(requirements).t
 const p=Number.isInteger(saved.selection?.p)&&saved.selection.p>=0&&saved.selection.p<providers.length?saved.selection.p:recommend(requirements).p
 r=draft=requirements;a=estimate(r,t,p);assumptions=Array.isArray(saved.assumptions)?saved.assumptions.filter(k=>k in fields):[]
 notice=typeof saved.notice==='string'?saved.notice:''
 log=Array.isArray(saved.log)?saved.log.filter(x=>x&&typeof x.text==='string').map(x=>({text:x.text.slice(0,3000),me:!!x.me})):[]
 activeProjectId=id;projectMessage='Opened from saved projects.';page=1;mode=0
 $('dialog').close();render();window.scrollTo(0,0)
}
async function deleteProject(id){
 let projects
 try{projects=await readProjects()}catch(error){alert('Could not load projects: '+projectFailure(error));return}
 const target=projects.find(x=>x.id===id)
 if(!target||!confirm('Delete “'+target.requirements.name+'” from saved projects?'))return
 try{
  if(window.CloudPilotProjects)await window.CloudPilotProjects.remove(id)
  else localStorage.setItem(projectStoreKey(),JSON.stringify(projects.filter(x=>x.id!==id)))
 }catch(error){alert('Could not delete project: '+projectFailure(error));return}
 if(activeProjectId===id){activeProjectId=null;projectMessage='The saved copy was deleted. Your open plan is unchanged.'}
 savedProjects()
}
async function savedProjects(){
 const email=projectEmail()
 if(!email){modal('<h2>Saved projects</h2><p>Sign in with your email to view saved work.</p>');return}
 modal('<div class="saved-loading"><span></span><h3>Loading your projects…</h3><p>Syncing securely with Supabase.</p></div>')
 let projects
 try{projects=await readProjects()}catch(error){modal('<div class="saved-empty"><span>!</span><h3>Could not load projects</h3><p>'+esc(projectFailure(error))+'</p></div>');return}
 const body=projects.length?'<div class="saved-list">'+projects.map(x=>{
  const req=clean(x.requirements),selection=x.selection||{},date=new Date(x.updatedAt||0)
  const savedTier=Number.isInteger(selection.t)&&selection.t>=0&&selection.t<tiers.length?selection.t:0
  const savedProvider=Number.isInteger(selection.p)&&selection.p>=0&&selection.p<providers.length?selection.p:0
  const plan=req.type&&Object.keys(fields).every(k=>req[k]!==undefined)?estimate(req,savedTier,savedProvider):null
  return '<section class="saved-card"><div class="saved-card-main"><span class="saved-icon">'+esc((req.name||'P').slice(0,2).toUpperCase())+'</span><div><h3>'+esc(req.name||'Untitled project')+'</h3><p>'+esc(req.type||'Cloud project')+(plan?' · '+esc(plan.provider)+' · '+money(plan.total)+'/month':'')+'</p><small>Updated '+esc(isNaN(date)?'recently':date.toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}))+'</small></div></div><div class="saved-actions">'+btn('Open',"openProject('"+x.id+"')",'primary')+btn('Delete',"deleteProject('"+x.id+"')",'danger')+'</div></section>'
 }).join('')+'</div>':'<div class="saved-empty"><span>▣</span><h3>No saved projects yet</h3><p>Generate a plan, then choose “Save project” to keep it here.</p></div>'
 modal('<div class="saved-heading"><div><small>PROJECT LIBRARY</small><h2>Saved projects</h2><p>Only projects saved for <b>'+esc(email)+'</b> appear here.</p></div><span class="saved-count">'+projects.length+(projects.length===1?' project':' projects')+'</span></div>'+body)
}
$('#close').onclick=()=>$('dialog').close()
$('#new').onclick=()=>{if(!busy&&confirm('Start over and clear the current project and conversation?'))location.reload()}
function glossary(){
 const terms={vCPU:'A share of a processor. More vCPUs let the server work on more tasks at once.',RAM:'Temporary working memory. More RAM lets the app hold more active requests or larger data sets.',Database:'An organised place to store information such as accounts and orders. PostgreSQL supports related tables and transactions.',CDN:'A content delivery network keeps copies near visitors so files travel a shorter distance.',Cache:'A fast temporary copy of frequently requested data. It can reduce database work.',Queue:'A waiting list of tasks that workers process in the background.',Firewall:'A filter for incoming requests. A web application firewall (WAF) can block suspicious web traffic.', 'Load balancer':'Distributes incoming requests across servers so one server does not handle everything.',Backup:'A separate copy of your data that you can restore after an accident.'}
 modal('<h2>Cloud glossary</h2>'+Object.entries(terms).concat(Object.values(fields).map(f=>[f[0],f[4]])).map(([k,v])=>'<h3 style="margin-top:15px">'+k+'</h3><p>'+v+'</p>').join(''))
}
function go(i){
 if(busy)return
 if(page===0)remember()
 page=i;render();window.scrollTo(0,0)
}
function remember(){
 if($('#brief'))brief=$('#brief').value
 if($('#form'))draft=clean(readForm())
}
function readForm(){
 const x=Object.fromEntries(new FormData($('#form')))
 for(const k of ["edge","shared","jobs"])x[k]=!!x[k]
 for(const k in fields)x[k]=x[k]===''?null:Number(x[k])
 return x
}
function logs(){
 return '<div class="logs" aria-live="polite">'+log.map((x,i)=>'<div class="msg '+(x.me?'me':'')+'">'+esc(x.text)+'</div>').join('')+(busy?'<p>Analyzing your request…</p>':'')+'</div>'
}
function compose(inChat=false){
 return '<form onsubmit="event.preventDefault();send('+inChat+')">'+
 '<textarea onkeydown="if(event.key===&quot;Enter&quot;&&!event.shiftKey&&!event.isComposing){event.preventDefault();this.form.requestSubmit()}" id="'+(inChat?'question':'brief')+'" required maxlength="3000" aria-label="Project description or question" placeholder="'+(inChat?'Ask a question or describe a change…':'For example, I’m building a food delivery app for 3,000 daily users. My monthly budget is ₹15,000. What should I use?')+'">'+(inChat?'':esc(brief))+'</textarea><div class="row"><span class="hint">'+(connected?'✦ Gemini · Leave out secrets and private data':'Local chat · Basic English prompts supported')+'</span><button '+(busy?'disabled':'')+' class="primary">'+(inChat||log.length?'Send message':'Analyze project')+' →</button></div></form>'
}
function sample(i){
 if(busy)return
 example=i
 const [type,,text,users,storage,traffic,budget,peak]=samples[i]
 brief=text;draft={};notice='';assumptions=[]
 log=[];mode=0;render();$('#setup').scrollIntoView({behavior:'smooth'})
}
function switchMode(i){if(busy)return;remember();mode=i;render()}
function setup(){
 return '<div class="hero"><small>INFRASTRUCTURE PLANNER</small><h1>What are you building?</h1><p>Describe your project to get a cloud architecture, resource recommendations and a cost estimate in rupees.</p></div>'+
 '<section class="card" id="setup"><div class="tabs">'+['Describe your project','Guided form'].map((v,i)=>btn(icon(i?0:5)+v,'switchMode('+i+')',i===mode?'on':'')).join('')+'</div>'+
 (mode?form():logs()+compose()+(log.length?'<div class="actions">'+(draft.type&&missing(draft)?btn('Estimate remaining details',"document.querySelector('#brief').value='estimate';send(false)",'chip'):'')+btn('Optional guided form','switchMode(1)','chip')+'</div>':''))+'</section>'+
 '<div class="row examples"><h2>Try an example</h2><span class="muted">Choose a starting point</span></div><div class="grid">'+samples.map(([title,desc],i)=>btn(icon(i+6)+'<b>'+title+'</b><p>'+desc+'</p>','sample('+i+')','tile')).join('')+'</div>'
}
function input(k,v,spec=fields){
 const [title,min,max,placeholder,help]=spec[k]
 return '<div><label>'+title+'<input type="number" name="'+k+'" min="'+min+'" max="'+max+'" step="1" required placeholder="'+(placeholder??'')+'" value="'+(v??'')+'"></label>'+(help?'<details><summary>What does this mean?</summary><p>'+help+'</p></details>':'')+'</div>'
}
function enhancements(){
 return '<h3 style="margin-top:20px">Additional services</h3><p>Check any extra needs. Your workload may already include some of these services.</p>'+[['edge','CDN for faster file delivery'],['shared','Shared cache for frequent requests'],['jobs','Queue for background jobs']].map(([key,title])=>'<label><input style="width:auto" type="checkbox" name="'+key+'" '+(draft[key]?'checked':'')+'> '+title+'</label>').join('')
}
function form(){
 return '<h2>Tell me about your project</h2><p>Fill in what you know. Use editable estimates for missing numbers, or ask the assistant for help.</p><form id="form" onsubmit="event.preventDefault();generate()"><div class="two"><label>Project name<input name="name" required maxlength="70" pattern=".*\\S.*" placeholder="My project" value="'+esc(draft.name||'')+'"></label><label>Application type<select name="type" required onchange="tip()"><option value="">Choose a workload</option>'+types.map(v=>'<option '+(draft.type===v?'selected':'')+'>'+v+'</option>').join('')+'</select></label></div><p id="tip"></p><div class="two">'+Object.keys(fields).map(k=>input(k,draft[k])).join('')+'</div>'+enhancements()+'<div class="actions">'+btn('Estimate missing values','fillDefaults()')+btn('Ask the assistant','chat()')+'</div><p id="defaults"></p><button class="primary">Generate plan →</button></form>'
}
function tip(){
 const index=types.indexOf($('#form').elements.type.value)
 $('#tip').textContent=index<0?'':profiles[index][3]
}
function fillDefaults(){
 const f=$('#form').elements,kind=types.indexOf(f.type.value),changed=[]
 for(const [k,[title,,,def]] of Object.entries(fields)){
 if(f[k].value===''){f[k].value=k==='traffic'?Math.min(fields.traffic[2],Math.round(+f.users.value*([.1,.2,.05,1.5,.08,.12][kind]||.1))):def;changed.push(title)}
 }
 $('#defaults').textContent=changed.length?'Sample assumptions added for '+changed.join(', ')+'. Review them before generating.':'All numeric fields are filled.'
}
function generate(){
 draft=clean(readForm())
 if(draft.type==='Static website'&&(draft.jobs||draft.shared)){alert('For background jobs or a shared cache, choose Web app or clear those options.');return}
 notice='';assumptions=[];projectMessage=''
 r={...draft};a=recommend(r);page=1;mode=0;render();window.scrollTo(0,0)
}
function chat(){
 if(!busy&&page===0)remember()
 modal('<h2>Ask CloudPilot</h2>'+logs()+'<div class="actions">'+(a?btn('Explain my plan',"promptChat(0)",'chip')+btn('How can I save?', 'promptChat(1)','chip'):btn('Help me estimate traffic','promptChat(2)','chip'))+btn('Explain RAM','promptChat(3)','chip')+'</div>'+compose(true))
 scrollLog()
}
function promptChat(i){
 $('#question').value=['Explain why these resources fit this specific project and flag limitations.','How can I reduce the current monthly bill?','How do I estimate traffic for my app?','Explain RAM with an example.'][i];send(true)
}
function scrollLog(){document.querySelectorAll('.logs').forEach(el=>el.scrollTop=el.scrollHeight)}
const prompts={
 type:'What are you building? For example, an online store, a portfolio, or a chat app.',
 users:'About how many people will use it each day?',
 budget:'What is your monthly budget in rupees?',
 storage:'How many GB of files and records will you store?',
 traffic:'How many GB will visitors download each month? Say “estimate” if unsure.'
}
let assumptions=[],notice=''
function missing(x){return Object.keys(prompts).find(k=>x[k]===undefined)}
function localInput(question,pending){
 const q=question.toLowerCase().replace(/(\d),(?=\d)/g,'$1').replace(/(\d+(?:\.\d+)?)\s*(k|lakhs?|crores?|million|thousand)\b/g,(_,n,m)=>String(+n*(m.startsWith('lakh')?1e5:m.startsWith('crore')?1e7:m==='million'?1e6:1000)))
 const patch={}
 if(/^(what if|explain|why|what does|what is|how do|how can|define)\b/.test(q))return patch
 const kind=[
  ['Online store',/online store|shop|e-?commerce|marketplace|retail/],
  ['Static website',/static|portfolio|landing page/],
  ['Media streaming',/streaming|video platform|netflix/],
  ['Data analytics',/analytics|data pipeline/],
  ['Real-time chat',/messag|real.time chat|chat app/],
  ['Web app',/deep[ -]?learning|machine[ -]?learning|\bai\b|computer vision|face[ -]?recognition|facial recognition|biometric|attendance system|app|website|portal|platform|booking|web site|blog/]
 ].find(([,re])=>re.test(q))
 if(kind)patch.type=kind[0]
 if(/face[ -]?recognition|facial recognition|biometric/.test(q)&&/attendance|student|class/.test(q)){
  patch.name='Face recognition attendance system'
  patch.jobs=true
 }
 const users=q.match(/(\d+)\s*(?:daily\s+|active\s+)*(?:users|visitors|shoppers|students|people|customers|viewers|dau|per day|daily)\b(?!\s*(?:per month|monthly))/)||q.match(/(?:daily users|dau)\D{0,9}(\d+)/)
 if(users)patch.users=+users[1]
 const budget=q.match(/(?:₹|inr|rs\.?)\s*(\d+)/)||q.match(/(\d+)\s*(?:rupees|inr|rs\b)/)||q.match(/budget\s*(?:is|of|to|:)?\s*(\d+)/)
 if(budget)patch.budget=+budget[1]
 for(const m of q.matchAll(/(\d+(?:\.\d+)?)\s*(gb|tb)\b/g)){
  const before=q.slice(0,m.index),after=q.slice(m.index+m[0].length)
  const key=/^\s*(?:of )?(?:monthly|traffic|outbound|downloads|bandwidth|per month|\/mo)/.test(after)||/(?:traffic|outbound|downloads|bandwidth|monthly outbound data)\s*(?:is|of|to|:)?\s*$/.test(before)?'traffic':/^\s*(?:storage|of images|of files|stored)/.test(after)?'storage':pending==='traffic'&&!('traffic' in patch)?'traffic':'storage'
  patch[key]=Math.round(+m[1]*(m[2]==='tb'?1000:1))
 }
 const growth=q.match(/(\d+)\s*%/),peak=q.match(/(\d+)\s*(?:x|×|times)/)
 if(growth)patch.growth=+growth[1]
 if(peak)patch.peak=+peak[1]
 if(pending&&/^\d+$/.test(q))patch[pending]=+q
 return clean(patch)
}
function localHelp(q){
 const terms={ram:'RAM is temporary working memory. More memory helps handle more active requests.',cpu:'A vCPU is a share of processing power for running your application.',traffic:fields.traffic[4],storage:fields.storage[4],budget:fields.budget[4],growth:fields.growth[4],peak:fields.peak[4],users:fields.users[4]}
 if(/^(explain|what|why|how|define)/i.test(q)){
 const match=Object.keys(terms).find(k=>q.toLowerCase().includes(k))
 if(match)return terms[match]
 if(a)return a.reason+' '+spec(a)+'. For cost alternatives see Plan overview.'
 }
 return ''
}
function localInsight(q,patch){
 if(patch.name==='Face recognition attendance system'||/face[ -]?recognition|facial recognition/.test(q.toLowerCase()))return 'For this student attendance system, use a camera or classroom client, a secure API, face detection and embeddings for matching, and a database for attendance and audit records. Keep reference images encrypted, add consent, liveness checks and manual correction. GPU inference or model training needs a separate specialist estimate, but the surrounding application can still be planned here.'
 if(patch.type)return 'I identified this as a '+patch.type.toLowerCase()+' and will keep that project context while collecting only the missing sizing details.'
 return ''
}
function complete(current,patch,estimateRest){
 const next=clean({...current,...patch})
 const defaults={users:1000,budget:10000,storage:50,peak:2,growth:40}
 const assumed=assumptions.filter(k=>!(k in patch))
 if(next.type&&(estimateRest||!missing(next)))for(const k of ['users','budget','storage','traffic','peak','growth']){
  if(next[k]!==undefined||(!estimateRest&&k in prompts))continue
  next[k]=k==='traffic'?Math.round(next.users*[.1,.2,.05,1.5,.08,.12][types.indexOf(next.type)]):defaults[k]
  assumed.push(k)
 }
 if(next.type)next.name||=next.type
 if(next.type==='Static website'){next.shared=false;next.jobs=false}
 return {next,assumed}
}
function assumptionText(){
 return assumptions.length?'Sample assumptions / planning assumptions · '+assumptions.map(k=>fields[k][0]+' '+r[k].toLocaleString('en-IN')).join(' · ')+'. Review or change these in chat.':''
}
async function send(inChat){
 const question=$(inChat?'#question':'#brief').value.trim()
 if(!question||busy)return
 const current=page?r:draft,pending=missing(current)
 const estimateRest=/^(?:please )?(?:estimate(?: the rest| it)?|use (?:defaults|estimates)|skip|not sure|i don.t know)[.!]?$/i.test(question)
 const payload={question,requirements:current,missingEstimateInputs:Object.keys(fields).filter(k=>current[k]===undefined),history:log.slice(-6).map(x=>({role:x.me?'user':'assistant',text:x.text.slice(0,1600)})),selected:page?a:null,costOrder:labels,alternatives:page?options(r).map(x=>[x.provider,x.tier,x.total]):[],currency:'INR'}
 log.push({text:question,me:true});busy=true
 if(!inChat)brief=''
 if(inChat)chat();else render()
 let patch={},answer='',followUp='',fallback='',modelReady=null
 if(!estimateRest){
 try{
 const response=await fetch('/api/chat',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
 const result=await response.json()
 if(!response.ok)throw Error(result.error||'Gemini unavailable.')
 patch=clean(result.changes)
  answer=result.answer
  followUp=typeof result.followUp==='string'?result.followUp.trim():''
  modelReady=typeof result.ready==='boolean'?result.ready:null
 const inferred=localInput(question,pending)
 for(const [key,value] of Object.entries(inferred))if(!(key in patch)&&current[key]===undefined)patch[key]=value
 }catch(err){
 fallback='Local mode · '+err.message
 patch=localInput(question,pending)
 answer=localHelp(question)||localInsight(question,patch)
 }
 }
 const {next,assumed}=complete(current,patch,estimateRest||modelReady===true)
 const needed=missing(next)
 const changed=Object.keys(patch).some(k=>current[k]!==patch[k])
 const ready=modelReady===true&&!!next.type||modelReady===null&&!needed&&(changed||estimateRest||!a)
 const responseText=[fallback,answer,followUp].filter(Boolean).join('\n')
 if(ready){
 r=draft=next;assumptions=assumed;a=recommend(r);page=1;mode=0;projectMessage=''
 notice=[fallback,answer,assumptionText()].filter(Boolean).join('\n')
 log.push({text:[notice,'Plan ready · '+a.provider+' / '+a.tier+' · '+money(a.total)+' per month'].filter(Boolean).join('\n')})
 $('dialog').close()
 }else{
 if(!page){draft=next;assumptions=assumed}
  const localQuestion=(modelReady===null||modelReady===true&&!next.type)&&needed?prompts[needed]:''
  const noFollowUp=(modelReady===false||modelReady===true&&!next.type)&&!followUp?'I can continue with clearly labeled estimates if you reply “estimate”.':''
  log.push({text:[responseText,localQuestion,noFollowUp,!answer&&!followUp&&!localQuestion?'Try “estimate” to continue with clearly labeled assumptions.':''].filter(Boolean).join('\n')})
 }
 busy=false
 if(ready){render();window.scrollTo(0,0)}
 else if(inChat){const reopen=$('dialog').open;if(!page)mode=0;render();if(reopen)chat()}
 else render()
 scrollLog()
}
function choose(t,p){a=estimate(r,t,p);projectMessage='';render()}
function budget(x){
 const diff=r.budget-x.total
 return '<span class="'+(diff<0?'bad':'ok')+'">'+money(Math.abs(diff))+(diff<0?' over budget':' remaining')+'</span>'
}
function overview(){
 const best=recommend(r),same=providers.map((_,p)=>estimate(r,a.t,p))
 return '<div class="row"><h2>Choose a plan</h2>'+budget(a)+'</div><div class="grid">'+tiers.map((v,t)=>{
 const x=estimate(r,t,a.p)
 return btn('<b>'+v+'</b><div class="price">'+money(x.total)+'</div><p>per month · '+(x.servers?x.servers+' × '+x.cpu+' vCPU':'Edge hosting')+'</p>','choose('+t+','+a.p+')','tile '+(t===a.t?'on':''))
 }).join('')+'</div><div class="note">'+(best.total>r.budget?'No configuration meets your budget. Lowest estimate is ':'Recommended for your workload and budget · ')+best.provider+' / '+best.tier+' · '+money(best.total)+' per month '+(best.t===a.t&&best.p===a.p?'':btn('Select','choose('+best.t+','+best.p+')','chip'))+'</div>'+
 '<div class="two">'+card('Cost breakdown',line('Monthly cost',money(a.total))+line('Yearly cost',money(a.annual))+labels.map((v,i)=>line(v,money(a.costs[i]))).join(''))+
 card('Compare providers','<p>'+a.tier+' · Select a provider to update the plan.</p>'+same.map(x=>btn('<div class="row">'+x.provider+'<b>'+money(x.total)+'</b></div><div class="bar"><div style="width:'+100*x.total/Math.max(...same.map(y=>y.total))+'%"></div></div><span class="muted">'+money(x.annual)+' / year</span>','choose('+x.t+','+x.p+')','provider '+(x.p===a.p?'on':''))).join('')+'<p>Budget · '+money(r.budget)+' / month</p>')+'</div>'+resources()+savings()+growth()
}
function spec(x){
 return x.servers?x.servers+' × '+x.svc[0]+' · '+x.cpu+' vCPU, '+x.ram+' GB RAM each':'Static hosting · no dedicated servers'
}
function resources(){
 return card('Why these resources?','<p>'+a.reason+'</p>'+line('Compute',spec(a))+line('Database',a.database?a.svc[1]+' · '+a.db+' · '+a.database+' sizing unit(s)':'None needed')+line('Object storage',r.storage+' GB · '+a.svc[2])+line('Data delivery',a.cdn?a.svc[3]:'Direct')+(a.redis?line('Shared cache',a.svc[4]):'')+(a.queue?line('Job queue',a.svc[5]):'')+'<p>'+ (a.servers?'The model weights '+r.users+' daily users by a '+r.peak+'× peak and the '+r.type+' workload. '+['Economy uses baseline capacity.','Balanced adds 30% compute headroom.','High performance adds 70% headroom and at least two servers.'][a.t]:'The tier changes backup capacity. Static files use the CDN in every tier.')+'</p>'+btn('Explain with Gemini','explain()','soft'))
}
function explain(){chat();promptChat(0)}
function savings(){
 const cheap=options(r).sort((x,y)=>x.total-y.total)[0]
 return card('Cost-saving alternatives','<p>'+(cheap.total<a.total?'Switching to '+cheap.provider+' '+cheap.tier+' could save '+money(a.total-cheap.total)+' monthly. Check backup capacity and peak load before downgrading.':'You have selected the least expensive configuration.')+'</p>'+line('20% less outbound data through compression',money(a.costs[3]*.2)+' saved / mo')+line('Archive 25% of stored data',money((a.costs[2]+a.costs[5])*.25)+' gross savings / mo')+'<p>Subtract any archive, retrieval or processing fees from these savings.</p>')
}
function growth(){
 return card('Growth forecast','<p>Assuming '+r.growth+'% growth over a year for users, storage and traffic.</p>'+[0,6,12].map(m=>{
 const future={...r};for(const k of ['users','storage','traffic'])future[k]=Math.ceil(r[k]*(1+r.growth*m/1200))
 const x=estimate(future,a.t,a.p)
 return line(m?m+' months':'Now',money(x.total)+' / mo')+'<p>'+future.users.toLocaleString('en-IN')+' daily users · '+future.storage+' GB stored · '+spec(x)+' · '+x.database+' DB units</p>'
 }).join(''))
}
function architecture(){
 const s=a.svc,node=v=>'<div class="node">'+v+'</div>',arrow='<div class="arrow">↓</div>'
 const path=[a.queue&&r.type==='Data analytics'?'Data producers · HTTPS':'Users · HTTPS',s[6]+' · Web firewall']
 if(a.cdn)path.push(s[3]+' · CDN')
 if(a.servers>1)path.push(s[8]+' · Load balancer')
 if(a.queue&&r.type==='Data analytics')path.push(s[5]+' · Job queue')
 if(a.servers)path.push(spec(a))
 const ends=[s[2]+' · '+r.storage+' GB']
 if(a.database)ends.push(s[1]+' · PostgreSQL')
 if(a.queue&&r.type!=='Data analytics')ends.push(s[5]+' → Background jobs')
 if(a.redis)ends.push(s[4]+' · Cache')
 return card(a.provider+' · '+a.tier,'<p>Logical flow for '+r.type+' · '+money(a.total)+' / month</p><div class="diagram">'+path.map(node).join(arrow)+arrow+'<div class="branches">'+ends.map(node).join('')+'</div>'+arrow+node('Encrypted backups · persistent data')+'</div>')+
 card('Security & recovery','<p>Use '+s[6]+' to filter requests. Require HTTPS, enable MFA for administrators and grant each service only the permissions it needs. '+(a.database?'Keep PostgreSQL private and allow connections only from the application network.':'Restrict storage access to the CDN.')+'</p><p>Use object versioning '+(a.database?'and managed database snapshots ':'')+'with encrypted daily backups. Evaluate '+s[7]+' for supported resources and test restores. The estimate reserves '+a.copies*100+'% of stored data for backup copies. Verify actual retention and replication costs.</p>'+btn('Explain architecture with Gemini','explain()'))
}
function simulate(){
 scenario={...r}
 return card('Test a change','<p>Adjust demand to recalculate server count automatically, or override the server configuration. The current plan stays unchanged.</p><form id="sim"><div class="two">'+['users','storage','traffic','peak'].map(k=>input(k,r[k])).join('')+'</div>'+(a.servers?'<label style="margin:18px 0"><input style="width:auto" type="checkbox" id="manual"> Set CPU, RAM and server count manually</label><div id="custom" hidden><div class="grid">'+Object.keys(extras).map(k=>input(k,a[k],extras)).join('')+'</div></div>':'')+'<div id="delta" aria-live="polite"></div><button class="primary">Apply demand changes</button></form>')+growth()
}
function update(){
 const f=$('#sim'),manual=$('#manual')?.checked
 if($('#custom')){$('#custom').hidden=!manual;$('#custom').querySelectorAll('input').forEach(el=>el.disabled=!manual)}
 const data=Object.fromEntries([...new FormData(f)].map(([k,v])=>[k,Number(v)]))
 f.querySelector('button').hidden=!!manual
 if(!f.checkValidity()){$('#delta').textContent='Enter numbers within the allowed ranges.';return}
 scenario=clean({...r,...data})
 const x=estimate(scenario,a.t,a.p,manual?data:{}),diff=x.total-a.total
 $('#delta').innerHTML='<div class="note">'+line('Current monthly',money(a.total))+line('Scenario monthly',money(x.total))+line('Yearly estimate',money(x.annual))+line(diff>0?'Increase / month':'Savings / month',money(Math.abs(diff)))+'<p>'+spec(x)+'</p>'+budget(x)+(x.servers<x.needed?'<p>Below modeled capacity. Try at least '+x.needed+' servers.</p>':'')+(manual?'<p>Manual sizing is for comparison only. Clear the checkbox to apply demand changes.</p>':'')+'</div>'
}
function report(){
 return reportMarkup()
}
function reportTable(headers,rows){
 return '<div class="report-table-wrap"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x??'Not specified')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'
}
function reportMarkup(){
 const created=new Date().toLocaleString('en-IN',{dateStyle:'long',timeStyle:'short'})
 const budgetGap=r.budget-a.total
 const assumptionRows=assumptions.map(k=>[fields[k][0],r[k].toLocaleString('en-IN')])
 const resourceRows=[
  ['Compute',a.servers?a.svc[0]: 'Static hosting',spec(a)],
  ['Database',a.database?a.svc[1]+' · PostgreSQL': 'Not included',a.database?a.database+' sizing unit(s)':'No persistent relational database modeled'],
  ['Object storage',a.svc[2],r.storage.toLocaleString('en-IN')+' GB'],
  ['Outbound delivery',a.cdn?a.svc[3]+' · CDN':'Direct delivery',r.traffic.toLocaleString('en-IN')+' GB / month'],
  ['Load balancing',a.servers>1?a.svc[8]:'Not included',a.servers>1?'Routes traffic across '+a.servers+' servers':'Single server or static hosting'],
  ['Firewall',a.svc[6],'Web request filtering'],
  ['Backups',a.svc[7],a.copies*100+'% of stored data reserved in this estimate'],
  ['Shared cache',a.redis?a.svc[4]:'Not included',a.redis?'Enabled for frequent or shared requests':'Not modeled'],
  ['Background queue',a.queue?a.svc[5]:'Not included',a.queue?'Enabled for asynchronous work':'Not modeled']
 ]
 const comparison=options(r).map(x=>[x.provider,x.tier,x.servers?String(x.servers):'Static',x.cpu?x.cpu+' vCPU / '+x.ram+' GB RAM':'—',x.database?String(x.database):'—',money(x.total),money(x.annual),x.t===a.t&&x.p===a.p?'Selected':''])
 const comparisonCosts=options(r).flatMap(x=>labels.map((label,i)=>[x.provider,x.tier,label,money(x.costs[i])]).concat([ [x.provider,x.tier,'Monthly total',money(x.total)] ]))
 const forecast=[0,6,12].map(m=>{
  const future={...r}
  for(const k of ['users','storage','traffic'])future[k]=Math.ceil(r[k]*(1+r.growth*m/1200))
  const x=estimate(future,a.t,a.p)
  return [m===0?'Current':'Month '+m,future.users.toLocaleString('en-IN'),future.storage.toLocaleString('en-IN')+' GB',future.traffic.toLocaleString('en-IN')+' GB',money(x.total)]
 })
 const cheapest=options(r).sort((x,y)=>x.total-y.total)[0]
 const flow=[a.queue&&r.type==='Data analytics'?'Data producers · HTTPS':'Users · HTTPS',a.svc[6]+' · Web firewall']
 if(a.cdn)flow.push(a.svc[3]+' · CDN')
 if(a.servers>1)flow.push(a.svc[8]+' · Load balancer')
 if(a.queue&&r.type==='Data analytics')flow.push(a.svc[5]+' · Job queue')
 if(a.servers)flow.push(spec(a))
 const branch=[a.svc[2]+' · '+r.storage+' GB']
 if(a.database)branch.push(a.svc[1]+' · PostgreSQL')
 if(a.queue&&r.type!=='Data analytics')branch.push(a.svc[5]+' · Background jobs')
 if(a.redis)branch.push(a.svc[4]+' · Cache')
 const conversation=log.length?log.map(x=>'<li><b>'+(x.me?'You':'CloudPilot')+':</b> '+esc(x.text).replaceAll('\n','<br>')+'</li>').join(''):'<li>No project conversation was recorded.</li>'
 return '<article class="report-document">'+
  '<header class="report-cover"><div class="report-brand">CLOUDPILOT · CLOUD PLANNING</div><h1>Project Architecture &amp; Cost Report</h1><p class="report-project-name">'+esc(r.name)+'</p><p>'+esc(r.type)+' · Prepared '+esc(created)+'</p><div class="report-summary"><span>Recommended option</span><b>'+esc(a.provider+' · '+a.tier)+'</b><strong>'+esc(money(a.total))+' / month</strong><span>'+esc(money(a.annual))+' estimated per year</span></div></header>'+
  '<section><h2>Executive summary</h2><p>CloudPilot recommends '+esc(a.provider+' '+a.tier)+' for this '+esc(r.type.toLowerCase())+'. The modeled monthly estimate is '+esc(money(a.total))+' against a budget of '+esc(money(r.budget))+'. '+esc(budgetGap>=0?'The estimate is within budget by '+money(budgetGap)+'.':'The estimate is over budget by '+money(-budgetGap)+'.')+'</p>'+(notice?'<p><b>Planning note:</b> '+esc(notice).replaceAll('\n','<br>')+'</p>':'')+'<p class="report-caveat">Illustrative INR classroom estimates. These are not live provider quotes or deployment guarantees.</p></section>'+
  '<section><h2>Project requirements</h2>'+reportTable(['Input','Value'],[
   ['Application type',r.type],['Daily active users',r.users.toLocaleString('en-IN')],['Stored data',r.storage.toLocaleString('en-IN')+' GB'],['Monthly outbound data',r.traffic.toLocaleString('en-IN')+' GB'],['Monthly budget',money(r.budget)],['Expected annual growth',r.growth+'%'],['Peak load multiplier',r.peak+'×'],['CDN requested',r.edge?'Yes':'No'],['Shared cache requested',r.shared?'Yes':'No'],['Background jobs requested',r.jobs?'Yes':'No']])+'</section>'+
  '<section><h2>Recommended architecture</h2><p>'+esc(a.provider+' · '+a.tier)+' · '+esc(a.reason)+'</p><div class="report-flow">'+flow.map((v,i)=>'<span>'+esc(v)+'</span>'+(i<flow.length-1?'<b>↓</b>':'')).join('')+'<b>↓</b><div class="report-branches">'+branch.map(v=>'<span>'+esc(v)+'</span>').join('')+'</div><b>↓</b><span>Encrypted backups · persistent data</span></div>'+reportTable(['Component','Mapped service','Estimated configuration'],resourceRows)+'<h3>Security and recovery guidance</h3><p>Require HTTPS, enable MFA for administrators and give each service only the permissions it needs. '+(a.database?'Keep PostgreSQL private and allow connections only from the application network.':'Restrict object storage access to the CDN where applicable.')+' Use encrypted backups and object versioning, evaluate provider backup coverage, and test restores. Validate retention and replication charges before deployment.</p></section>'+
  '<section><h2>Selected cost breakdown</h2>'+reportTable(['Cost category','Monthly estimate'],labels.map((v,i)=>[v,money(a.costs[i])]).concat([['Total per month',money(a.total)],['Estimated annual total',money(a.annual)],['Monthly budget',money(r.budget)],['Budget status',budgetGap>=0?money(budgetGap)+' remaining':money(-budgetGap)+' over budget']]))+'</section>'+
  '<section><h2>Provider and tier comparison</h2><p>All nine model combinations use the same project requirements.</p><h3>All monthly estimates</h3>'+reportTable(['Provider','Tier','Servers','Compute','DB units','Monthly INR','Annual INR','Plan'],comparison)+'<h3>Itemized costs for all combinations</h3>'+reportTable(['Provider','Tier','Cost category','Monthly INR'],comparisonCosts)+'</section>'+
  '<section><h2>Growth forecast</h2><p>Forecast uses '+esc(r.growth+'% annual growth')+' for daily users, storage and outbound data. Annual totals use twelve flat months.</p>'+reportTable(['Horizon','Daily users','Storage','Outbound data / month','Estimated cost / month'],forecast)+'</section>'+
  '<section><h2>Cost-saving alternatives</h2>'+reportTable(['Option','Illustrative effect'],[
   ['Lowest priced configuration',cheapest.provider+' · '+cheapest.tier+' · '+money(cheapest.total)+' / month'+(cheapest.total<a.total?' · '+money(a.total-cheapest.total)+' below selected plan':'')],
   ['Reduce outbound data by 20%',money(a.costs[3]*.2)+' possible monthly savings through compression'],
   ['Archive 25% of stored data',money((a.costs[2]+a.costs[5])*.25)+' gross possible savings before archive and retrieval fees']])+'</section>'+
  '<section><h2>Planning assumptions and limits</h2>'+(assumptionRows.length?reportTable(['Assumed input','Value'],assumptionRows):'<p>No sizing defaults were added by CloudPilot.</p>')+'<p>Taxes, support, region differences and specialist services are excluded. GPU training and inference, media transcoding, email delivery and other workload-specific services may need separate sizing. Validate provider rates and capacity with load tests.</p></section>'+
  '<section><h2>Project conversation</h2><ol class="report-conversation">'+conversation+'</ol></section>'+
  '<footer>CloudPilot · '+esc(r.name)+' · '+esc(created)+'</footer></article>'
}
function download(){
 const csv=['Provider,Tier,Servers,vCPU per server,RAM GB per server,Storage GB,Monthly outbound GB,Database units,'+labels.join(',')+',Monthly INR,Annual INR,Budget INR,Selected',...options(r).map(x=>[x.provider,x.tier,x.servers,x.cpu,x.ram,r.storage,r.traffic,x.database,...x.costs,x.total,x.annual,r.budget,x.t===a.t&&x.p===a.p?'Yes':'No'].join(','))].join('\r\n')
 const el=document.createElement('a');el.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));el.download='CloudPilot-INR.csv';el.click();setTimeout(()=>URL.revokeObjectURL(el.href),1000)
}
const caveat='<p>Illustrative INR prices for a classroom model. No live provider quotes. Taxes, support, region differences and specialist services are excluded. Validate capacity with load tests.</p>'
function heading(){return '<small>'+pages[page].toUpperCase()+'</small><h1>'+esc(r.name)+'</h1><h3>'+a.provider+' · '+a.tier+' · '+money(a.total)+' / month · '+money(a.annual)+' / year</h3>'}
function printReport(){
 $('#print').innerHTML=reportMarkup();window.print()
}
function downloadDoc(){
 const css='.report-document{font:11pt Arial,sans-serif;color:#1f2937;line-height:1.5}.report-cover{padding:0 0 18pt;border-bottom:3pt solid #a47b4a}.report-brand{font-size:9pt;font-weight:bold;letter-spacing:2pt;color:#705331}.report-document h1{font-size:27pt;margin:16pt 0 4pt;color:#171717}.report-project-name{font-size:18pt;margin:0}.report-summary{margin-top:18pt;padding:12pt;background:#f4f1ec}.report-summary>*{display:block;margin:3pt 0}.report-summary strong{font-size:19pt;color:#705331}.report-document section{margin:20pt 0;page-break-inside:auto}.report-document h2{font-size:16pt;border-bottom:1pt solid #b7a48b;padding-bottom:5pt}.report-document h3{font-size:12pt;margin-top:16pt}.report-document table{width:100%;border-collapse:collapse;margin:9pt 0}.report-document th,.report-document td{border:1pt solid #d4d4d8;padding:6pt;text-align:left;vertical-align:top}.report-document th{background:#eee9e1}.report-document tr{page-break-inside:avoid}.report-caveat{padding:8pt;background:#f5f5f5;font-size:9pt}.report-flow{padding:10pt;text-align:center;background:#f7f6f4}.report-flow span{display:inline-block;padding:6pt;margin:3pt;border:1pt solid #cfc8bd}.report-flow>b{margin:4pt}.report-branches{margin:6pt}.report-conversation li{margin:0 0 7pt;page-break-inside:avoid}.report-document footer{margin-top:24pt;padding-top:8pt;border-top:1pt solid #d4d4d8;color:#666;font-size:9pt}'
 const html='<!doctype html><html><head><meta charset="utf-8"><title>'+esc(r.name)+' - CloudPilot Report</title><style>'+css+'</style></head><body>'+reportMarkup()+'</body></html>'
 const el=document.createElement('a');el.href=URL.createObjectURL(new Blob([html],{type:'application/msword;charset=utf-8'}));el.download='CloudPilot-'+r.name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')+'.doc';el.click();setTimeout(()=>URL.revokeObjectURL(el.href),1000)
}
function render(){
 $('nav').innerHTML='<small>WORKSPACE</small>'+pages.map((v,i)=>'<button '+(i&&!a?'disabled':'')+' class="'+(i===page?'on':'')+'" onclick="go('+i+')">'+icon(i)+v+'</button>').join('')
 $('#trail').innerHTML='Workspace &nbsp; / &nbsp; <b>'+pages[page]+'</b>'
 $('article').innerHTML=page?heading()+'<div class="actions">'+btn(activeProjectId?'Save changes':'Save project','saveProject()','primary')+btn('Edit in chat','chat()')+btn('Guided form','mode=1;go(0)')+btn('Save as PDF','printReport()')+btn('Download Word (.doc)','downloadDoc()')+btn('Download CSV','download()')+(projectMessage?'<span class="save-status">✓ '+esc(projectMessage)+'</span>':'')+'</div>'+(page===1&&notice?'<div class="note">'+esc(notice)+'</div>':'')+caveat+[null,overview,architecture,simulate,report][page]()+btn(icon(5)+' Chat about this plan','chat()','primary ask'):setup()
 if($('#form'))tip()
 if(page===3){const f=$('#sim');f.oninput=update;f.onsubmit=e=>{e.preventDefault();if(!$('#manual')?.checked){notice='';projectMessage='';assumptions=assumptions.filter(k=>r[k]===scenario[k]);draft=r=scenario;a=estimate(r,a.t,a.p);go(1)}};update()}
 scrollLog()
}
render()
fetch('/api/chat').then(x=>x.json()).then(x=>{
 connected=x.configured;$('#status').textContent=connected?'✦ Gemini configured':'✦ Local chat'
 if($('#brief')&&!busy){$('.hint').textContent=connected?'✦ Gemini · Leave out secrets and private data':'Local chat · Basic English prompts supported'}
}).catch(()=>$('#status').textContent='Local chat')

