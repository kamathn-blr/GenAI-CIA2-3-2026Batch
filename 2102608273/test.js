import assert from 'node:assert/strict'
import {Readable} from 'node:stream'
import {starter,generate} from './public/engine.js'
import {parse} from './public/sql.js'
import {file} from './public/export.js'
import api from './api/forge.js'
import {createAccountHandler} from './account.js'
import {writeFile} from 'node:fs/promises'
const schema=parse('CREATE TABLE orders(id int primary key, customer_id int references customers(id), amount numeric(10,2));CREATE TABLE customers(id int primary key,email text unique not null);')
schema[0].count=850
const result=generate(schema)
assert.equal(result.errors,0)
assert(result.data.orders.every(r=>result.data.customers.some(c=>c.id===r.customer_id)))
assert.deepEqual(result,generate(schema))
assert.throws(()=>parse('DROP TABLE customers;'))
assert.throws(()=>parse('CREATE TABLE things(id int references things(id));'))
let plan=starter()
plan[0].count=100000
let bulk=generate(plan)
assert.equal(bulk.total,100000)
assert.equal(bulk.errors,0)
plan[0].count=10
plan[0].fields.push({name:'code',kind:'format',rule:'X-###'},{name:'repeated',kind:'choice',rule:'one',unique:true})
const sample=generate(plan)
assert.equal(sample.errors,9)
assert.equal(sample.data.customers[0].code,'X-001')
const rows=sample.data.customers
for(let fmt of ['csv','json','sql','xlsx']){
 const out=file('customers',rows,fmt)
 assert(out.size>100)
 if(fmt==='json')assert.deepEqual(JSON.parse(await out.text()),rows)
 if(fmt==='sql')assert((await out.text()).includes('INSERT INTO "customers"'))
 if(fmt==='xlsx'&&process.argv[2])await writeFile(process.argv[2],new Uint8Array(await out.arrayBuffer()))
}
for(const k of ['SUPABASE_URL','SUPABASE_SECRET_KEY','TEST_TABLES','GEMINI_API_KEY','ENABLE_HOSTED_GEMINI'])delete process.env[k]
async function call(body,localDevelopment=true){
 let status,response
 await api({body,localDevelopment,method:'POST',headers:{'content-type':'application/json'}},{writeHead(code){status=code},end(s){response=JSON.parse(s)}})
 return {status,response}
}
assert.equal((await call({action:'ai'})).status,400)
assert.equal((await call({action:'insert'})).status,400)
process.env.GEMINI_API_KEY='mock'
let insertCalls=0
global.fetch=async (url,args)=>{
 if(url.includes('generateContent'))return Response.json({candidates:[{content:{parts:[{text:JSON.stringify({plan:starter()})}]}}]})
 insertCalls++
 assert.equal(url,'https://example.invalid/rest/v1/customers')
 assert.equal(args.headers.apikey,'sb_secret_test')
 assert.equal(args.headers.Authorization,undefined)
 assert.deepEqual(JSON.parse(args.body),rows)
 return new Response(null,{status:201})
}
const aiRequest={action:'ai',plan:starter(),prompt:'test'}
assert.equal((await call(aiRequest)).status,200)
assert.equal((await call(aiRequest,false)).status,403)
process.env.ENABLE_HOSTED_GEMINI='true'
assert.equal((await call(aiRequest,false)).status,200)

process.env.SUPABASE_URL='https://example.invalid/'
process.env.SUPABASE_SECRET_KEY='sb_secret_test'
assert.deepEqual((await call({action:'config'})).response,{ai:true,insert:true,tables:['customers','orders']})
assert.equal((await call({action:'config'},false)).response.insert,false)
assert.equal((await call({action:'insert',table:'private',rows})).status,400)
assert.equal((await call({action:'insert',table:'customers',rows},false)).status,403)
for(const action of ['login','signup','logout'])assert.equal((await call({action})).status,400)
assert.equal(insertCalls,0)
assert.deepEqual(await call({action:'insert',table:'customers',rows}),{status:200,response:{count:rows.length}})
assert.equal(insertCalls,1)

const accountHandler=createAccountHandler(':memory:')
async function accountCall(body,headers={},handler=accountHandler){
 const req=Readable.from(body?[Buffer.from(JSON.stringify(body))]:[])
 req.method=body?'POST':'GET'
 req.headers={host:'127.0.0.1:3000','content-type':'application/json',...headers}
 let status,response,cookie
 await handler(req,{
  writeHead(code,values){status=code;cookie=values['Set-Cookie']},
  end(value){response=JSON.parse(value)}
 })
 return {status,response,cookie}
}
const credentials={email:'Test@example.com',password:'local-test-password'}
assert.deepEqual((await accountCall()).response,{user:null})
assert.equal((await accountCall({action:'signup',...credentials},{origin:'http://other.example'})).status,403)
assert.equal((await accountCall({action:'signup',...credentials,password:'short'})).status,400)
const registered=await accountCall({action:'signup',...credentials})
assert.equal(registered.status,201)
assert.equal(registered.response.user.email,'test@example.com')
assert.match(registered.cookie,/HttpOnly; SameSite=Strict/)
const sessionHeader={cookie:registered.cookie.split(';')[0]}
assert.deepEqual((await accountCall(null,sessionHeader)).response,registered.response)
assert.equal((await accountCall({action:'signup',...credentials})).status,409)
assert.equal((await accountCall({action:'login',...credentials,password:'wrong-password'})).status,401)
const signedOut=await accountCall({action:'logout'},sessionHeader)
assert.match(signedOut.cookie,/Max-Age=0/)
assert.deepEqual((await accountCall(null,sessionHeader)).response,{user:null})
const signedIn=await accountCall({action:'login',...credentials})
assert.equal(signedIn.status,200)
assert.deepEqual(signedIn.response,registered.response)
assert.notEqual(signedIn.cookie,registered.cookie)

const supabaseEnv={SUPABASE_URL:'https://example.supabase.co/',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SUPABASE_SECRET_KEY:'sb_secret_unused'}
const incomplete=createAccountHandler(':memory:',{SUPABASE_URL:supabaseEnv.SUPABASE_URL})
assert.equal((await accountCall(null,{},incomplete)).response.ready,false)
assert.equal((await accountCall({action:'signup',...credentials},{},incomplete)).status,503)

const supabaseHandler=createAccountHandler(':memory:',supabaseEnv)
const supabaseAccount=(body,headers)=>accountCall(body,headers,supabaseHandler)
const providerUser={id:'ac7f22c3-c459-44a2-a28e-66c28364c5d0',email:'test@example.com'}
const token='example.header.signature'
let confirmed=false,loggedOut=false
global.fetch=async (url,options)=>{
 const request=new URL(url)
 assert.equal(request.origin,'https://example.supabase.co')
 assert.equal(options.headers.apikey,supabaseEnv.SUPABASE_PUBLISHABLE_KEY)
 assert.equal(options.redirect,'error')
 if(request.pathname==='/auth/v1/signup'){
  assert.equal(request.searchParams.get('redirect_to'),'http://127.0.0.1:3000/login')
  assert.deepEqual(JSON.parse(options.body),{email:providerUser.email,password:credentials.password})
  if(!confirmed)return Response.json(providerUser)
  return Response.json({user:providerUser,access_token:token,expires_in:3600})
 }
 if(request.pathname==='/auth/v1/token'){
  assert.equal(request.searchParams.get('grant_type'),'password')
  if(!confirmed)return Response.json({code:'email_not_confirmed'},{status:400})
  return Response.json({user:providerUser,access_token:token,expires_in:3600})
 }
 assert.equal(options.headers.Authorization,`Bearer ${token}`)
 if(request.pathname==='/auth/v1/logout'){
  assert.equal(options.method,'POST')
  assert.equal(request.searchParams.get('scope'),'local')
  loggedOut=true
  return new Response(null,{status:204})
 }
 assert.equal(request.pathname,'/auth/v1/user')
 return loggedOut?new Response(null,{status:401}):Response.json(providerUser)
}
assert.deepEqual((await supabaseAccount()).response,{provider:'supabase',ready:true,user:null})
const pending=await supabaseAccount({action:'signup',...credentials})
assert.equal(pending.status,202)
assert.deepEqual(pending.response,{user:null,pendingConfirmation:true})
assert.equal(pending.cookie,undefined)
assert.equal((await supabaseAccount({action:'login',...credentials})).status,403)
confirmed=true
const immediate=await supabaseAccount({action:'signup',...credentials})
assert.equal(immediate.status,201)
assert.deepEqual(immediate.response,{user:providerUser})
const remoteLogin=await supabaseAccount({action:'login',...credentials})
assert.deepEqual(remoteLogin.response,{user:providerUser})
assert.match(remoteLogin.cookie,/Max-Age=3600; Path=\/api\/account; HttpOnly; SameSite=Strict/)
const remoteSession={cookie:remoteLogin.cookie.split(';')[0]}
assert.deepEqual((await supabaseAccount(null,remoteSession)).response.user,providerUser)
assert.match((await supabaseAccount({action:'logout'},remoteSession)).cookie,/Max-Age=0/)
assert.equal((await supabaseAccount(null,remoteSession)).response.user,null)
console.log('Passed generator, SQL, validation, export, local accounts and mocked Supabase integrations')
