const providers=['AWS','Microsoft Azure','Google Cloud']
const tiers=['Economy','Balanced','High performance']
const types=['Web app','Online store','Static website','Media streaming','Data analytics','Real-time chat']
const profiles=[
 [1,2,'PostgreSQL','A relational database keeps accounts and application records together.'],
 [1.6,2,'PostgreSQL','Transactions keep orders and inventory consistent. Cache product pages, never checkout responses.'],
 [0,0,'','Files can be served from object storage through an edge cache without a permanent app server.'],
 [.8,2,'PostgreSQL','Store original media in object storage. Cache playback at the edge and keep metadata in SQL. Transcoding is extra.'],
 [3,4,'PostgreSQL','Memory-heavy workers process batches from a queue. Keep raw inputs in storage and index results in SQL.'],
 [2,2,'PostgreSQL','A shared cache coordinates live connections. Store message history separately in SQL. Test peak simultaneous sessions.']
]
const services=[
 ['EC2','RDS','S3','CloudFront','ElastiCache','SQS','AWS WAF','AWS Backup','ALB'],
 ['Azure VMs','Azure Database','Blob Storage','Front Door','Managed Redis','Queue Storage','Azure WAF','Azure Backup','Load Balancer'],
 ['Compute Engine','Cloud SQL','Cloud Storage','Cloud CDN','Memorystore','Pub/Sub','Cloud Armor','Backup and DR','Cloud Load Balancing']
]
const labels=['Compute','Database','Storage','Outbound data','Load balancer','Backups','Edge / cache / queue','Firewall']
// Illustrative INR rates for one month. CPU, RAM, DB unit, GB stored, GB outbound, LB, edge, cache, queue, WAF.
const rates=[[840,195,2040,6.8,7.65,1360,380,1150,150,425],[900,205,2295,7.65,7.39,1530,350,1020,185,400],[790,180,2125,6.63,7.22,1275,450,1100,145,460]]
const fields={
 users:['Daily active users',1,10000000,1000,'People who use your app in a day. If 200 students log in twice each, enter 200.'],
 storage:['Stored data (GB)',1,10000000,50,'All files and records kept in the cloud. About 1,000 photos of 5 MB each use 5 GB.'],
 traffic:['Monthly outbound data (GB)',0,100000000,100,'Data sent to users. A 2 MB page opened 50,000 times is about 100 GB.'],
 budget:['Monthly budget (₹)',0,1000000000,10000,'Your spending limit each month in rupees. Enter zero to check whether a free plan is possible.'],
 growth:['Expected annual growth (%)',0,1000,40,'A 50% increase takes 1,000 daily users to 1,500 after one year.'],
 peak:['Peak load multiplier',1,100,2,'How much busier the busiest time is than normal. Choose 5 for a fivefold sale-day spike.']
}
const extras={cpu:['vCPU per server',1,128],ram:['RAM per server (GB)',1,1024],servers:['Server count',1,100000]}
function clean(input){
 const out={}
 if(typeof input?.name==='string'&&input.name.trim())out.name=input.name.trim().slice(0,70)
 for(const key of ["edge","shared","jobs"])if(typeof input?.[key]==="boolean")out[key]=input[key]
 if(types.includes(input?.type))out.type=input.type
 for(const [k,[,min,max]] of Object.entries(fields)){
 const n=input?.[k];if(Number.isInteger(n)&&n>=min&&n<=max)out[k]=n
 }
 return out
}
function estimate(r,t,p,override={}){
 const kind=types.indexOf(r.type),[weight,memory,db,reason]=profiles[kind]
 const [c,m,d,s,out,lb,edge,cache,q,waf]=rates[p],svc=services[p]
 const units=Math.ceil(r.users*weight*r.peak/10000)
 const cpu=weight?(override.cpu||[2,4,8][t]):0
 const ram=weight?(override.ram||cpu*memory):0
 const needed=weight?Math.max(t===2?2:1,Math.ceil(units*[1,1.3,1.7][t]/Math.min(cpu,ram/memory))):0
 const servers=weight?(override.servers||needed):0
 const database=weight?Math.ceil(units/6)*(t===2?2:1):0
 const cdn=!!r.edge||[2,3].includes(kind)||kind===1&&t>0
 const redis=weight>0&&(!!r.shared||kind===5||kind===1&&t===2)
 const queue=weight>0&&(!!r.jobs||kind===4)
 const copies=[.25,.5,1][t]
 const costs=[servers*(c*cpu+m*ram),database*d,s*r.storage,r.traffic*out*(cdn?.78:1),servers>1?lb:0,s*r.storage*copies,(cdn?edge:0)+(redis?cache:0)+(queue?q:0),waf].map(v=>Math.round(v*100)/100)
 const total=+costs.reduce((a,b)=>a+b,0).toFixed(2)
 return {t,p,provider:providers[p],tier:tiers[t],cpu,ram,servers,needed,database,db,reason,cdn,redis,queue,copies,svc,costs,total,annual:+(total*12).toFixed(2)}
}
function options(r){return providers.flatMap((_,p)=>tiers.map((_,t)=>estimate(r,t,p)))}
function recommend(r){
 const all=options(r).sort((a,b)=>a.total-b.total)
 const target=r.type==='Static website'?0:r.peak>=5?2:1
 return all.find(x=>x.t===target&&x.total<=r.budget)||all.find(x=>x.total<=r.budget)||all[0]
}
if(typeof module!=='undefined')module.exports={clean,estimate,options,recommend,types,fields}
