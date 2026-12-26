export const kinds='id uuid name first last email phone city state country postal address salary price company job product date timestamp integer decimal boolean choice format'.split(' ')
export const starter=()=>[{name:'customers',count:1000,fields:['id','full_name:name','email','city','salary','status:choice'].map(v=>{
 const [name,kind=name]=v.split(':')
 return {name,kind,pk:name==='id',required:true,unique:name==='email',...(kind==='salary'?{min:20000,max:150000}:kind==='choice'?{rule:'Active,Active,Pending,Inactive'}:{})}
})}]
export const validName=s=>typeof s==='string'&&/^[a-zA-Z][a-zA-Z0-9_]{0,62}$/.test(s)&&!['constructor','prototype'].includes(s)
const numeric=['id','salary','integer','price','decimal']
const dates=['date','timestamp']
function bounds(f){
 let date=dates.includes(f.kind),money=['salary','price'].includes(f.kind)
 let [lo,hi]=[f.min??(date?'2024-01-01':money?100:1),f.max??(date?'2026-01-01':money?150000:100000)]
 if(date)return [Date.parse(lo),Date.parse(hi)]
 return [+lo,+hi]
}
export function check(plan){
 if(!Array.isArray(plan)||!plan.length||plan.length>20)throw Error('Use 1–20 tables.')
 let seen=new Set(),total=0,cells=0
 for(let t of plan){
 if(!validName(t.name)||seen.has(t.name))throw Error('Use distinct table names starting with a letter. Only letters, digits and underscores are allowed.')
 seen.add(t.name)
 if(!Number.isInteger(t.count)||t.count<1||t.count>100000)throw Error('Enter a whole row count between 1 and 100,000.')
 if(!Array.isArray(t.fields)||!t.fields.length||t.fields.length>60)throw Error('Use 1–60 fields per table.')
 total+=t.count; cells+=t.count*t.fields.length
 let names=new Set()
 if(t.fields.filter(f=>f.pk).length>1)throw Error('Only single-column primary keys are supported.')
 for(let f of t.fields){
 if(!validName(f.name)||names.has(f.name))throw Error(t.name+': check blank, repeated or invalid field names.')
 names.add(f.name)
 if(!kinds.includes(f.kind))throw Error('Unsupported generator for '+f.name)
 if([f.pk,f.required,f.unique].some(x=>x!=null&&typeof x!=='boolean'))throw Error('Expected boolean flags.')
 if(f.ref){
 let p=plan.find(p=>p.name===f.ref.split('.')[0])
 if(!p?.fields.some(k=>k.pk&&p.name+'.'+k.name===f.ref))throw Error(f.name+': reference a primary key, e.g. customers.id')
 if((f.pk||f.unique)&&p.count<t.count)throw Error('Too few parent rows for unique '+f.name)
 continue
 }
 if(f.rule!=null&&(typeof f.rule!=='string'||f.rule.length>160))throw Error('Rules can contain up to 160 characters.')
 if(['choice','format'].includes(f.kind)&&!f.rule?.trim())throw Error('Add a rule for '+f.name)
 let [a,b]=bounds(f)
 if(!Number.isFinite(a+b)||a>b||Math.max(Math.abs(a),Math.abs(b))>1e15)throw Error('Check range for '+f.name)
 if(['integer','id'].includes(f.kind)&&(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)))throw Error('Use whole numbers for '+f.name)
 if((f.unique||f.pk||f.kind==='id')&&numeric.includes(f.kind)&&Math.floor((b-a)*(['decimal','price','salary'].includes(f.kind)?100:1)+1.000001)<t.count)throw Error('Widen range for '+f.name)
 }
 }
 if(total>100000||cells>1500000)throw Error('Limit is 100,000 total rows or 1.5 million cells.')
 return total
}
const first='Aarav Diya Ananya Ishaan Anika Arjun Riya Kabir Meera Neha Aditya Nisha Kiran Priya Rahul Aditi Vihaan Sanya Dev Sana Sameer Mira'.split(' ')
const last='Sharma Patel Rao Khan Mehta Das Shah Verma Singh Iyer Joshi Kapoor Reddy Jain Gupta Malhotra Sen Nair Bose Roy'.split(' ')
const places=['Mumbai|Maharashtra|400001','Delhi|Delhi|110001','Pune|Maharashtra|411001','Bengaluru|Karnataka|560001','Chennai|Tamil Nadu|600001','Hyderabad|Telangana|500001','Kolkata|West Bengal|700001','Jaipur|Rajasthan|302001'].map(x=>x.split('|'))
export function generate(plan,seed=42,progress=()=>{}){
 let total=check(plan),done=0,data={},issues=[],errors=0,bad=0
 let pending=plan.slice()
 while(pending.length){
 let t=pending.find(t=>t.fields.every(f=>!f.ref||Object.hasOwn(data,f.ref.split('.')[0])))
 if(!t)throw Error('Circular or self references are unsupported.')
 pending.splice(pending.indexOf(t),1)
 const rows=[],sets=t.fields.map(f=>f.unique||f.pk?new Set():null)
 let hash=s=>{let h=seed|0;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);return h>>>0}
 let specs=t.fields.map(f=>({s:hash(t.name+'.'+f.name),range:bounds(f),options:f.rule?.split(',').map(v=>v.trim()),ref:f.ref?.split('.')}))
 let base=hash(t.name)
 for(let i=0;i<t.count;i++){
 function mix(x){x=Math.imul(x^(x>>>16),0x7feb352d);x=Math.imul(x^(x>>>15),0x846ca68b);return (x^(x>>>16))>>>0}
 let s=mix(base+i)
 function random(){s=(Math.imul(1664525,s)+1013904223)>>>0;return s/4294967296}
 const pick=a=>a[Math.floor(random()*a.length)]
 const a=pick(first),b=pick(last),[city,state,postal]=pick(places),row={},start=errors
 t.fields.forEach((f,j)=>{
 const {ref,range:[lo,hi],options}=specs[j],k=f.kind,u=sets[j]
 s=mix(specs[j].s+i)
 function value(){
 if(ref){let p=data[ref[0]];return p[u?i:Math.floor(random()*p.length)][ref[1]]}
 switch(k){
 case 'id':return lo+i
 case 'uuid':return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>((random()*16|0)&(c==='y'?3:15)|(c==='y'?8:0)).toString(16))
 case 'first':return a
 case 'last':return b
 case 'name':return a+' '+b
 case 'email':return (a+'.'+b+(i+1)+'@example.com').toLowerCase()
 case 'phone':return '+91'+(7000000000+(i*7919+base)%3000000000)
 case 'city':return city
 case 'state':return state
 case 'postal':return postal
 case 'country':return 'India'
 case 'address':return (i+1)+' Lake Road, '+city+', '+state+' '+postal
 case 'company':return pick(['Nova','Atlas','Aster','Vertex','River'])+' '+pick(['Labs','Systems','Works','Finance'])
 case 'job':return pick(['Engineer','Designer','Manager','Analyst','Teacher'])
 case 'product':return pick(['Desk lamp','USB hub','Monitor','Keyboard','Headphones'])
 case 'date':case 'timestamp':return new Date(lo+(u?i:Math.floor(random()*(1+Math.floor((hi-lo)/86400000))))*86400000).toISOString().slice(0,k==='date'?10:24)
 case 'boolean':return u?!!(i%2):random()>.5
 case 'choice':return u?options[i%options.length]:pick(options)
 case 'format':return f.rule.replace(/\{i\}|#+|@/g,x=>x==='@'?String.fromCharCode(65+Math.floor(random()*26)):x==='{i}'?i+1:String(i+1).padStart(x.length,'0'))
 default:let m=k==='integer'?1:100,L=Math.ceil(lo*m),H=Math.floor(hi*m)
 return (L+(u?i:Math.floor(random()*(H-L+1))))/m
 }}
 let v=value();row[f.name]=v
 function fail(msg){errors++;if(issues.length<50)issues.push(t.name+' · row '+(i+1)+' · '+f.name+' — '+msg)}
 if(v==null||v===''){if(f.required||f.pk)fail('required value missing')}
 else if(!ref){
 if(numeric.includes(k)&&(typeof v!=='number'||v<lo||v>hi))fail('outside numeric range')
 if(dates.includes(k)&&!(Date.parse(v)>=lo&&Date.parse(v)<=hi))fail('outside date range')
 if(k==='email'&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v))fail('invalid email')
 if(k==='phone'&&!/^\+91[6-9]\d{9}$/.test(v))fail('invalid phone')
 }
 if(u){if(u.has(v))fail('duplicate value');u.add(v)}
 })
 if(errors>start)bad++
 rows.push(row);if(++done%500===0)progress(done/total)
 }
 data[t.name]=rows
 }
 return {data,total,bad,errors,issues}
}
