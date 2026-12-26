import {kinds,check} from './engine.js'
export function parse(sql){
 if(sql.length>100000)throw Error('Use a schema under 100 KB.')
 const plan=sql.replace(/--[^\n]*/g,'').replace(/"/g,'').split(';').map(s=>s.trim()).filter(Boolean).map(stmt=>{
 let match=stmt.match(/^create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?(\w+)\s*\(([\s\S]*)\)$/i)
 if(!match)throw Error('Only simple CREATE TABLE statements are accepted.')
 let [,name,body]=match,fields=[],links=[]
 for(let part of body.split(/,(?![^()]*\))/)){
 let line=part.trim().replace(/^constraint\s+\w+\s+/i,'')
 let key=line.match(/^(primary key|foreign key|unique)\s*\(\s*(\w+)\s*\)/i)
 let ref=line.match(/references\s+(?:public\.)?(\w+)\s*\(\s*(\w+)\s*\)/i)
 if(/check\s*\(|generated\s+always/i.test(line))throw Error('Remove CHECK or generated expressions and configure the rule manually.')
 if(key){links.push([key[2],key[1].toLowerCase(),ref]);continue}
 let col=line.match(/^(\w+)\s+(\w+)/)
 if(!col||/^(primary|foreign|unique|constraint|check)$/i.test(col[1]))throw Error('Unsupported column or composite key: '+line)
 let [,n,type]=col,lower=n.toLowerCase(),pk=/primary\s+key/i.test(line)
 let kind=/uuid/i.test(type)?'uuid':/int|serial/i.test(type)?(pk?'id':'integer'):/float|decimal|numeric|real|double/i.test(type)?'decimal':/timestamp/i.test(type)?'timestamp':/date/i.test(type)?'date':/bool/i.test(type)?'boolean':kinds.includes(lower)?lower:({full_name:'name',first_name:'first',last_name:'last',zip:'postal',phone_number:'phone'})[lower]||'format'
 fields.push({name:n,kind,pk,unique:/\bunique\b/i.test(line),required:pk||/not\s+null/i.test(line),rule:kind==='format'?'Item-####':undefined,ref:ref?ref[1]+'.'+ref[2]:undefined})
 }
 for(let [n,key,ref] of links){
 let f=fields.find(f=>f.name===n)
 if(!f)throw Error('Unknown column '+n)
 if(key==='primary key'){f.pk=true;if(f.kind==='integer')f.kind='id'}
 else if(key==='unique')f.unique=true
 else if(ref)f.ref=ref[1]+'.'+ref[2]
 else throw Error('Missing reference for '+n)
 }
 return {name,count:100,fields}
 })
 check(plan);return plan
}
