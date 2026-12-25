const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm')
const {types,clean,estimate,options,recommend}=require('./public/model')
const r={name:'Test',type:'Web app',users:1000,traffic:100,storage:10,budget:15000,growth:50,peak:2}
test('54 combinations, annual totals, budget and scale',()=>{
 for(const type of types){
 const req={...r,type}
 assert.equal(options(req).length,9)
 for(const x of options(req)){
 assert.equal(x.total,+x.costs.reduce((n,v)=>n+v,0).toFixed(2))
 assert.equal(x.annual,+(x.total*12).toFixed(2))
 assert.ok(estimate({...req,traffic:1000},x.t,x.p).total>x.total)
 }
 const min=Math.min(...options(req).map(x=>x.total))
 assert.equal(recommend({...req,budget:0}).total,min)
 assert.ok(recommend({...req,budget:Math.ceil(min)}).total<=Math.ceil(min))
 }
})
test('workload-specific design and customization',()=>{
 const [web,shop,site,media,data,chat]=types.map(type=>estimate({...r,type},1,0))
 assert.equal(site.servers,0);assert.equal(site.database,0)
 assert.ok(shop.cdn&&media.cdn&&data.queue&&chat.redis)
 assert.ok(estimate({...r,shared:true,jobs:true},1,0).total>web.total)
 assert.ok(estimate(r,1,0,{cpu:8,ram:16,servers:2}).total>web.total)
 assert.deepEqual(clean({name:' demo ',users:-1,type:'Other',edge:true,budget:0}),{name:'demo',edge:true,budget:0})
})
test('server API missing key and simulated structured response',async()=>{
 const chat=require('./api/chat'),req={method:'POST',body:{question:'A shop with a budget of 2 lakh'}}
 let code,data
 const res={writeHead(s){code=s},end(d){data=JSON.parse(d)}}
 delete process.env.GEMINI_API_KEY
 await chat(req,res);assert.equal(code,503)
 process.env.GEMINI_API_KEY='mock'
 global.fetch=async(url,opts)=>{
 assert.equal(opts.headers['x-goog-api-key'],'mock')
 assert.match(opts.body,/2 lakh/)
 return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({answer:'How many shoppers each day?',changes:{type:'Online store',budget:200000,peak:-1}})}]}}]})}
 }
 await chat(req,res);assert.equal(code,200);assert.equal(data.changes.budget,200000);assert.ok(!data.changes.peak)
 let attempts=0
 const realSetTimeout=global.setTimeout
 global.setTimeout=fn=>{queueMicrotask(fn);return 0}
 global.fetch=async()=>++attempts<3?{ok:false,status:503}:{ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({answer:'Recovered after a temporary outage.'})}]}}]})}
 try{await chat(req,res)}finally{global.setTimeout=realSetTimeout}
 assert.equal(code,200);assert.equal(attempts,3);assert.equal(data.answer,'Recovered after a temporary outage.')
})
test('public configuration exposes only Supabase browser settings',()=>{
 const config=require('./api/config'),previous={url:process.env.SUPABASE_URL,key:process.env.SUPABASE_PUBLISHABLE_KEY,secret:process.env.SUPABASE_SECRET_KEY}
 process.env.SUPABASE_URL='https://example.supabase.co';process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_abcdefghijklmnopqrstuvwxyz';process.env.SUPABASE_SECRET_KEY='must-not-leak'
 let code,headers,body
 config({method:'GET'},{writeHead(s,h){code=s;headers=h},end(value){body=JSON.parse(value)}})
 assert.equal(code,200);assert.equal(headers['Cache-Control'],'no-store');assert.equal(body.configured,true)
 assert.equal(body.supabaseUrl,'https://example.supabase.co');assert.equal(body.supabaseKey,process.env.SUPABASE_PUBLISHABLE_KEY);assert.doesNotMatch(JSON.stringify(body),/must-not-leak/)
 for(const [key,value] of Object.entries(previous)){const name=key==='url'?'SUPABASE_URL':key==='key'?'SUPABASE_PUBLISHABLE_KEY':'SUPABASE_SECRET_KEY';if(value===undefined)delete process.env[name];else process.env[name]=value}
})
test('screen markup and rupee report generation using stub DOM',()=>{
 const nodes={}
 const ctx={document:{querySelector:k=>['#form','#brief'].includes(k)?null:(nodes[k]??={}),querySelectorAll:()=>[]},fetch:async()=>({json:async()=>({configured:false})}),window:{print(){}},req:r}
 const result=vm.runInNewContext(['model','app'].map(k=>fs.readFileSync('public/'+k+'.js','utf8')).join('\n')+
 '\nr=req;a=recommend(r);page=1;printReport();[setup(),form(),overview(),architecture(),simulate(),report(),money(123456)]',ctx)
 for(const [i,re] of [/Analyze project/,/Additional services/,/Compare providers/,/PostgreSQL/,/server count/,/All monthly estimates/,/₹1,23,456/].entries())assert.match(result[i],re)
 assert.match(nodes['#print'].innerHTML,/Growth forecast/)
})
test('saved projects are isolated by signed-in email and can be reopened',async()=>{
 const nodes={'dialog':{showModal(){this.open=true},close(){this.open=false}},'#form':null,'#brief':null,'#sim':null}
 const storage=new Map()
 const ctx={document:{querySelector:k=>k in nodes?nodes[k]:(nodes[k]={}),querySelectorAll:()=>[]},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},fetch:async()=>({json:async()=>({configured:false})}),window:{CloudPilotAuth:{email:'First@Example.com'},scrollTo(){},print(){}},req:r}
 vm.createContext(ctx)
 await vm.runInContext(['model','app'].map(k=>fs.readFileSync('public/'+k+'.js','utf8')).join('\n')+'\nr=req;a=recommend(r);page=1;saveProject()',ctx)
 assert.equal((await vm.runInContext('readProjects()',ctx)).length,1)
 const id=(await vm.runInContext('readProjects()',ctx))[0].id
 ctx.window.CloudPilotAuth={email:'second@example.com'}
 assert.equal((await vm.runInContext('readProjects()',ctx)).length,0)
 ctx.window.CloudPilotAuth={email:'first@example.com'}
 await vm.runInContext(`r=null;a=null;openProject('${id}')`,ctx)
 assert.equal(vm.runInContext('r.name',ctx),'Test')
 assert.equal(vm.runInContext('page',ctx),1)
})
function session(active=false){
 const nodes={'dialog':{close(){this.open=false}},'#brief':{value:''},'#question':{value:''}}
 const messages=[]
 const ctx={document:{querySelector:k=>['#form'].includes(k)?null:(nodes[k]??={}),querySelectorAll:()=>[]},window:{scrollTo(){}},fetch:async(_,opts)=>({ok:active,json:async()=>opts?active?messages.shift():{error:'Gemini unavailable'}:{configured:active}})}
 vm.createContext(ctx)
 vm.runInContext(['model','app'].map(k=>fs.readFileSync('public/'+k+'.js','utf8')).join('\n'),ctx)
 return async (q,reply)=>{
 messages.push(reply);nodes['#brief'].value=q
 await vm.runInContext('send(false)',ctx)
 return vm.runInContext('({draft,r,a,page,last:log.at(-1).text,notice})',ctx)
 }
}
test('user online store prompt generates a plan without a form when API fails',async()=>{
 const send=session()
 const state=await send('I am building an online store for 2,000 daily shoppers, with 80 GB of images, 400 GB monthly traffic and ₹18,000 per month.')
 assert.equal(state.page,1)
 assert.equal(state.r.users,2000);assert.equal(state.r.budget,18000)
 assert.equal(state.r.storage,80);assert.equal(state.r.traffic,400)
 assert.match(state.notice,/Local mode/)
 assert.equal((await send('Change my budget to ₹5,000')).r.budget,5000)
})
test('multi-turn short answers and definitions retain context',async()=>{
 const send=session()
 await send('Build a portfolio')
 await send('200')
 await send('₹2,000')
 assert.match((await send('what is storage?')).last,/files/)
 await send('5 GB')
 const state=await send('40 GB')
 assert.equal(state.page,1);assert.equal(state.r.users,200);assert.equal(state.r.storage,5);assert.equal(state.r.traffic,40)
 assert.equal(state.a.servers,0)
})
test('face recognition project is retained and only the next missing detail is requested',async()=>{
 const send=session()
 const first=await send('I want to build a deep learning based student attendance system by face recognition')
 assert.equal(first.draft.type,'Web app')
 assert.equal(first.draft.name,'Face recognition attendance system')
 assert.equal(first.draft.jobs,true)
 assert.match(first.last,/camera or classroom client/i)
 assert.match(first.last,/how many people will use it each day/i)
 assert.doesNotMatch(first.last,/what are you building/i)
})
test('local extraction fills an AI omission without replacing collected answers',async()=>{
 const send=session(true)
 const first=await send('I want to build a deep learning based student attendance system by face recognition',{answer:'Use face embeddings and an attendance database.',changes:{}})
 assert.equal(first.draft.type,'Web app')
 assert.equal(first.draft.name,'Face recognition attendance system')
 assert.match(first.last,/how many people will use it each day/i)
 const second=await send('It is an app for 600 daily students',{answer:'Recorded.',changes:{users:600}})
 assert.equal(second.draft.type,'Web app')
 assert.equal(second.draft.users,600)
})
test('use estimates and flag assumptions',async()=>{
 const send=session()
 await send('I want a chat app for 5k daily users')
 const state=await send('estimate')
 assert.equal(state.r.users,5000);assert.equal(state.page,1);assert.match(state.notice,/Sample assumptions/)
})
test('Gemini conversation automatically builds and updates without form submission',async()=>{
 const send=session(true)
 const state=await send('Build a shop',{answer:'OK',changes:{type:'Online store',users:100,budget:20000,storage:10}})
 assert.match(state.last,/download/)
 const final=await send('50 GB',{answer:'Good',changes:{traffic:50}})
 assert.equal(final.page,1)
 assert.equal((await send('Double daily users',{answer:'Updated',changes:{users:200}})).r.users,200)
})
test('complete AI requirements open the overview without another question',async()=>{
 const send=session(true)
 const state=await send('A face recognition attendance system for 600 daily students, 25 GB storage, 80 GB monthly traffic and a 12000 rupee monthly budget',{answer:'The requirements are complete.',changes:{name:'Face recognition attendance system',type:'Web app',users:600,storage:25,traffic:80,budget:12000,jobs:true}})
 assert.equal(state.page,1)
 assert.equal(state.r.users,600)
 assert.equal(state.r.traffic,80)
 assert.match(state.last,/Plan ready/i)
 assert.doesNotMatch(state.last,/how many|what are you building|monthly budget/i)
})
