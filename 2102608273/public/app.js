import {starter,kinds,check} from './engine.js'
import {parse} from './sql.js'
import {file} from './export.js'
import {canUseAccounts,requestAccount} from './session.js'
const $=id=>document.getElementById(id)
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const opts=(arr,v)=>arr.map(x=>'<option '+(x===v?'selected':'')+'>'+esc(x)+'</option>').join('')
let plan=starter(),seed=42,result,used,config={},timer,account=null
function toast(s){clearTimeout(timer);$('toast').textContent=s;$('toast').hidden=false;timer=setTimeout(()=>$('toast').hidden=true,5500)}
const accountReady = canUseAccounts
 ? requestAccount().then(({ user }) => {
   account = user
   if (user) {
     $('account-email').textContent = user.email
     $('account-email').title = user.email
     $('account-email').hidden = false
     $('account-action').textContent = 'Sign out'
   }
   $('account-controls').hidden = false
 }).catch(() => {})
 : Promise.resolve()

$('account-action').onclick = async () => {
 if (!account) return location.assign('/login')
 const button = $('account-action')
 button.disabled = true
 try {
   await requestAccount('logout')
   location.replace('/')
 } catch (error) {
   toast(error.message)
   button.disabled = false
 }
}
function modal(html,lock=false){$('inside').innerHTML=html;$('close').hidden=lock;$('modal').oncancel=e=>{if(lock)e.preventDefault()};$('modal').showModal()}
const close=()=>$('modal').close()
$('close').onclick=close
async function api(action,params={}){
 const r=await fetch('/api/forge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...params})})
 if(!r.headers.get('content-type')?.includes('json'))throw Error('API unavailable ('+r.status+'). Use npm start or check Vercel functions.')
 const d=await r.json();if(!r.ok)throw Error(d.error);return d
}
function show(page){
 for(let s of document.querySelectorAll('section'))s.hidden=s.id!==page
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page))
 $('title').textContent=page;$('generate').hidden=!['Studio','Schema'].includes(page)
 if(page==='Studio')setup()
 if(page==='Schema')editor()
 if(page==='Preview')preview()
 if(page==='History')accountReady.then(()=>{if(!$('History').hidden)historyView()})
 window.scrollTo(0,0)
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>show(b.dataset.page))
$('theme').onclick=()=>{localStorage.theme=document.body.classList.toggle('dark')?'dark':'light'}
document.body.classList.toggle('dark',localStorage.theme==='dark')
$('open').onclick=()=>show('Schema')
$('back').onclick=()=>show('Studio')
function totals(){$('total').textContent=plan.reduce((a,t)=>a+t.count,0).toLocaleString()+' rows  ·  '+plan.length+(plan.length===1?' table':' tables')+'  ·  '+plan.reduce((a,t)=>a+t.fields.length,0)+' fields'}
function setup(){
 $('setup').innerHTML=plan.map((t,i)=>'<div class="config"><div><strong>▦ &nbsp; '+esc(t.name)+'</strong><div class="chips">'+t.fields.map(f=>'<span>'+esc(f.name)+(f.pk?' · PK':f.ref?' ↗':'')+'</span>').join('')+'</div></div><label>Rows<input type="number" min="1" max="100000" data-count="'+i+'" value="'+t.count+'"></label><button data-edit="'+i+'">Edit fields</button></div>').join('')+'<div class="bar"><button id="another">＋ Add table</button><label>Seed<input id="seed" type="number" value="'+seed+'"></label></div>'
 $('seed').oninput=e=>seed=Number(e.target.value)|0
 $('another').onclick=addTable
 $('setup').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{show('Schema');$('card'+b.dataset.edit).scrollIntoView()})
 totals()
}
document.addEventListener('input',e=>{if(e.target.dataset.count!=null){plan[e.target.dataset.count].count=Number(e.target.value);totals()}})
function addTable(){plan.push({name:'table_'+(plan.length+1),count:100,fields:[{name:'id',kind:'id',pk:true}]});show('Schema');$('card'+(plan.length-1)).scrollIntoView()}
$('addTable').onclick=addTable
function editor(){
 $('editor').innerHTML=plan.map((t,i)=>'<article id="card'+i+'"><div class="line"><label>Table name<input data-table value="'+esc(t.name)+'"></label><label>Rows<input type="number" data-count="'+i+'" value="'+t.count+'"></label><button data-drop>Remove table</button></div><div class="scroll"><table><thead><tr>'+['Field','Generator','PK','Required','Unique','Min','Max','Rule','Parent key',''].map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+t.fields.map((f,j)=>'<tr data-j="'+j+'">'+['name','kind','pk','required','unique','min','max','rule','ref'].map(k=>'<td>'+(k==='kind'?'<select data-k="kind">'+opts(kinds,f.kind)+'</select>':'<input aria-label="'+k+'" data-k="'+k+'" '+(['pk','required','unique'].includes(k)?'type="checkbox" '+(f[k]?'checked':''):'value="'+esc(f[k])+'"')+'>')+'</td>').join('')+'<td><button data-delete aria-label="Remove field">×</button></td></tr>').join('')+'</tbody></table></div><button data-add>＋ Add field</button></article>').join('')
 plan.forEach((t,i)=>{
 const el=$('card'+i)
 el.querySelector('[data-table]').oninput=e=>t.name=e.target.value
 el.querySelector('[data-drop]').onclick=()=>{if(plan.length===1)return toast('Keep at least one table.');plan.splice(i,1);editor()}
 el.querySelector('[data-add]').onclick=()=>{t.fields.push({name:'field_'+(t.fields.length+1),kind:'format',rule:'Item-####'});editor()}
 el.querySelectorAll('tr[data-j]').forEach((tr,j)=>{
 tr.querySelector('[data-delete]').onclick=()=>{t.fields.splice(j,1);editor()}
 tr.querySelectorAll('[data-k]').forEach(input=>input.oninput=()=>{t.fields[j][input.dataset.k]=input.type==='checkbox'?input.checked:input.value||undefined})
 })
 })
 totals()
}
$('import').onclick=()=>$('upload').click()
$('upload').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;let parsed=parse(await f.text());if(confirm('Replace the current schema?')){plan=parsed;editor();toast('Review imported types and rules before generating.')}}catch(e){toast(e.message)}finally{$('upload').value=''}}
$('example').onclick=()=>$('prompt').value='Create 500 customers with id, full_name, unique email, city, salary and status. Add 2,000 orders with id, customer_id referencing customers.id and amount between 100 and 5000.'
$('ask').onclick=async()=>{
 if(!$('prompt').value.trim())return toast('Describe the data or a change first.')
 modal('<h2>Planning your schema…</h2><div class="pulse"></div>',true)
 try{let d=await api('ai',{plan,prompt:$('prompt').value});check(d.plan);plan=d.plan;$('reply').textContent=d.summary;$('prompt').value='';$('prompt').placeholder='Ask for a change to this schema…';setup();close();toast('Review your configuration, then generate.')}
 catch(e){close();toast(e.message)}
}
const historyKey=()=>account?`forge.history.local.${account.id}`:'forge.history.local'
const historyRows=()=>JSON.parse(localStorage.getItem(historyKey())||'[]')
function historyView(){
 const runs=historyRows()
 $('runs').innerHTML=runs.map((r,i)=>'<article class="line"><div><strong>'+esc(r.plan.map(t=>t.name).join(', '))+'</strong><br>'+new Date(r.time).toLocaleString()+' · '+r.count+' rows · '+r.errors+' issues</div><div class="bar"><button data-load="'+i+'">Open</button><button data-remove="'+i+'">Delete</button></div></article>').join('')||'<article>No runs yet. Generate your first dataset in the studio.</article>'
 $('runs').querySelectorAll('[data-load]').forEach(b=>b.onclick=()=>{const r=runs[b.dataset.load];plan=r.plan;seed=r.seed;show('Studio');run(false)})
 $('runs').querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>{runs.splice(b.dataset.remove,1);localStorage.setItem(historyKey(),JSON.stringify(runs));historyView()})
}
function run(save=true){
 try{check(plan)}catch(e){return toast(e.message)}
 let worker=new Worker('/worker.js',{type:'module'})
 modal('<h2>Generating and validating</h2><progress id="progress" max="1"></progress><button id="cancel">Cancel</button>',true)
 const stop=()=>{worker.terminate();close()}
 $('cancel').onclick=stop
 worker.onerror=()=>{stop();toast('Worker failed. Check the schema or reduce row count.')}
 worker.onmessage=({data:d})=>{
 if(d.p){$('progress').value=d.p;return}
 stop();if(d.error)return toast(d.error)
 result=d.result;used=JSON.stringify([plan,seed])
 if(save)try{localStorage.setItem(historyKey(),JSON.stringify([{plan,seed,time:Date.now(),count:result.total,errors:result.errors},...historyRows()].slice(0,40)))}catch{toast('Browser storage full. History was not saved.')}
 show('Preview')
 }
 worker.postMessage({plan,seed})
}
$('run').onclick=async()=>{
 const button=$('run')
 button.disabled=true
 try{await accountReady;run()}finally{button.disabled=false}
}

function preview(){
 const el=$('results')
 if(!result){el.innerHTML='<article>Generate a dataset to see rows and validation results.</article>';return}
 const {data,total,errors,bad,issues}=result
 const tables=Object.keys(data),percent=(100*(total-bad)/total).toFixed(2)
 el.innerHTML=(used!==JSON.stringify([plan,seed])?'<p>Showing the previous run. Generate again to apply your changes.</p>':'')+'<div class="metrics">'+[['Rows',total.toLocaleString()],['Valid',percent+'%'],['Issues',errors]].map(([label,n])=>'<article><small>'+label+'</small><b>'+n+'</b></article>').join('')+'</div><details><summary>Validation report · '+bad+' invalid rows<div class="meter"><div style="width:'+percent+'%"></div></div></summary>'+esc(issues.join('\n')||'No issues found.').replaceAll('\n','<br>')+'</details><article><div class="bar"><select aria-label="Table" id="table">'+opts(tables)+'</select><input id="search" placeholder="Search rows"><select aria-label="Filter column" id="column"></select><select id="format">'+opts(['csv','json','xlsx','sql'])+'</select><button id="download" class="primary">↓ Export table</button></div><div id="grid" class="scroll"></div><div class="line"><span id="page"></span><div><button id="prev">← Previous</button> <button id="next">Next →</button></div></div></article><button id="insert">Insert all tables into Supabase ↗</button>'
 el.insertAdjacentHTML('beforeend','<article><div class="line"><strong>Most frequent values</strong><select id="dimension" aria-label="Chart field"></select></div><div id="bars"></div></article>')
 function chart(){
 const key=$('dimension').value,counts=new Map()
 for(const row of view)counts.set(row[key],(counts.get(row[key])||0)+1)
 const top=[...counts].sort((a,b)=>b[1]-a[1]).slice(0,6)
 $('bars').innerHTML=top.map(([v,n])=>'<div class="line"><span>'+esc(v)+'</span><b>'+n.toLocaleString()+'</b></div><div class="meter" style="background:var(--wash)"><div style="background:#7861ed;width:'+100*n/top[0][1]+'%"></div></div>').join('')||'No values'
 }
 $('dimension').onchange=chart
 let rows,keys,page,sort,dir,view
 function select(){
 rows=data[$('table').value];keys=Object.keys(rows[0]);sort=null;$('column').innerHTML=opts(['All fields',...keys]);$('dimension').innerHTML=opts(keys,keys.find(k=>/status|city|department|country/.test(k)));$('search').value='';filter()
 }
 function filter(){
 const q=$('search').value.toLowerCase(),k=$('column').value
 view=rows.filter(r=>(k==='All fields'?Object.values(r):[r[k]]).some(v=>String(v).toLowerCase().includes(q)))
 if(sort)view.sort((a,b)=>dir*(a[sort]>b[sort]?1:a[sort]<b[sort]?-1:0))
 page=0;draw();chart()
 }
 function draw(){
 $('grid').innerHTML='<table><thead><tr>'+keys.map(k=>'<th><button>'+esc(k)+(sort===k?(dir===1?' ↑':' ↓'):' ↕')+'</button></th>').join('')+'</tr></thead><tbody>'+view.slice(page*15,page*15+15).map(r=>'<tr>'+keys.map(k=>'<td>'+esc(r[k])+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
 $('grid').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{dir=sort===keys[i]?-dir:1;sort=keys[i];filter()})
 $('page').textContent=view.length?'Page '+(page+1)+' of '+Math.ceil(view.length/15)+' · '+view.length+' rows':'No matching rows'
 $('prev').disabled=!page;$('next').disabled=page*15+15>=view.length
 }
 $('table').onchange=select;$('column').onchange=filter;$('search').oninput=filter
 $('prev').onclick=()=>{page--;draw()};$('next').onclick=()=>{page++;draw()}
 $('download').onclick=()=>{
 let name=$('table').value,fmt=$('format').value,a=document.createElement('a')
 a.href=URL.createObjectURL(file(name,rows,fmt));a.download=name+'.'+fmt;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
 }
 const insert=$('insert')
 insert.hidden=!config.insert
 insert.onclick=async()=>{
 if(errors)return toast('Fix validation errors before insertion.')
 if(tables.some(t=>!config.tables.includes(t)))return toast('Allowed test tables: '+config.tables.join(', '))
 if(!confirm('Insert '+total+' rows into '+tables.join(', ')+'? Earlier batches remain if a later batch fails.'))return
 modal('<h2>Inserting test data</h2><progress id="progress" value="0" max="'+total+'"></progress>',true)
 let n=0
 try{for(let table of tables)for(let i=0;i<data[table].length;i+=250){
 const d=await api('insert',{table,rows:data[table].slice(i,i+250)});n+=d.count;$('progress').value=n
 }toast(n+' rows inserted.')}catch(e){toast(n+' confirmed. '+e.message)}finally{close()}
 }
 select()
}
show('Studio')
api('config').then(d=>{
 config=d
 $('ai').textContent=config.ai?'GEMINI':'GEMINI · SETUP NEEDED'
 const insert=$('insert')
 if(insert)insert.hidden=!config.insert
}).catch(e=>toast(e.message))
