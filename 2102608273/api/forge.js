import {check,kinds} from '../public/engine.js'
export default async function handler(req,res){
 const {
  GEMINI_API_KEY:key, GEMINI_MODEL:model='gemini-3.1-flash-lite', ENABLE_HOSTED_GEMINI:hostedGemini,
  SUPABASE_URL:url, SUPABASE_SECRET_KEY:secret, TEST_TABLES:tables='customers,orders'
 }=process.env
 const local=req.localDevelopment===true
 const aiEnabled=!!key&&(local||hostedGemini==='true')
 const insertEnabled=local&&!!url?.startsWith('https://')&&!!secret?.startsWith('sb_secret_')
 const allowedTables=tables.split(',').map(table=>table.trim()).filter(table=>/^[a-z][a-z0-9_]*$/.test(table))
 function send(value,status=200){res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(value))}
 try{
 if(req.method!=='POST'||!req.headers['content-type']?.startsWith('application/json'))return send({error:'Expected JSON POST'},400)
 const {action,prompt,plan,table,rows}=req.body
 if(action==='config')return send({ai:aiEnabled,insert:insertEnabled,tables:allowedTables})
 if(action==='insert'){
  if(!local)return send({error:'Direct inserts are available from the local DataForge server.'},403)
  if(!insertEnabled)throw Error('Set an HTTPS SUPABASE_URL and SUPABASE_SECRET_KEY in .env and restart.')
  if(!allowedTables.includes(table)||!Array.isArray(rows)||!rows.length||rows.length>250)throw Error('Check the destination table and batch size.')
  const response=await fetch(url.replace(/\/$/,'')+'/rest/v1/'+table,{
   method:'POST',
   headers:{apikey:secret,'Content-Type':'application/json',Prefer:'return=minimal'},
   body:JSON.stringify(rows),
   redirect:'error'
  })
  if(!response.ok){
   const error=await response.json().catch(()=>null)
   throw Error(error?.message||'Supabase insert failed ('+response.status+').')
  }
  return send({count:rows.length})
 }
 if(action!=='ai')return send({error:'Unknown action.'},400)
 if(!local&&hostedGemini!=='true')return send({error:'Gemini is disabled on this deployment.'},403)
 if(!aiEnabled)throw Error('Set GEMINI_API_KEY in .env and restart.')
 if(typeof prompt!=='string'||!prompt.trim()||prompt.length>3000||!Array.isArray(plan)||JSON.stringify(plan).length>35000)throw Error('Check prompt or schema length.')
 const rules='Return JSON only: {"plan":[{"name":"customers","count":100,"fields":[{"name":"id","kind":"id","pk":true}]}],"summary":"short explanation"}. Generate a complete replacement schema for a new request or edit the current schema for follow-ups. Preserve unrelated fields on edits. Use only these kinds: '+kinds.join(', ')+'. India locale. name means full name. Fields optionally take boolean pk,required,unique, numeric min,max (YYYY-MM-DD strings for dates), rule (comma-separated for choice, # padded row number, @ random uppercase, {i} index for format), ref like customers.id pointing to primary key. One pk per table. Max 100000 rows combined. Simple snake_case identifiers. Never output SQL or code. Explain unsupported requests in summary.'
 const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'x-goog-api-key':key,'Content-Type':'application/json'},body:JSON.stringify({systemInstruction:{parts:[{text:rules}]},contents:[{parts:[{text:JSON.stringify({plan,prompt})}]}],generationConfig:{responseMimeType:'application/json'}})})
 if(!r.ok)throw Error('Gemini '+r.status+' — '+(r.status===429?'Quota reached. Try later.':r.status===404?'Check GEMINI_MODEL.':'Check API key and model access.'))
 const d=JSON.parse((await r.json()).candidates[0].content.parts.at(-1).text)
 check(d.plan);send({plan:d.plan,summary:String(d.summary||'Schema updated')})
 }catch(e){send({error:e.message},400)}
}
