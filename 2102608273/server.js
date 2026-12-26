import http from 'node:http'
import {readFile} from 'node:fs/promises'
import api from './api/forge.js'
import {createAccountHandler} from './account.js'
const account = createAccountHandler(undefined, process.env)
http.createServer(async(req,res)=>{
 try{
 const path=req.url.split('?')[0]
 if(path==='/api/forge'||path==='/api/account'){
 // Keep the loopback API on localhost even if another hostname resolves here.
 if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(req.headers.host||'')){
  res.writeHead(403,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'Open DataForge using 127.0.0.1 or localhost.'}));return
 }
 if(path==='/api/account')return await account(req,res)
 let data=''
 req.setEncoding('utf8')
 for await(const chunk of req){data+=chunk;if(data.length>3000000)throw Error()}
 req.body=JSON.parse(data||'{}')
 req.localDevelopment=true
 return await api(req,res)
 }
 const file=path==='/'||path==='/login'||path==='/login.html'?'/index.html':path==='/workspace'?'/workspace.html':path
 if(!/^\/[a-z]+\.(html|css|js)$/.test(file))throw Error()
 const bytes=await readFile(new URL('./public'+file,import.meta.url))
 res.setHeader('Content-Type',({'html':'text/html',css:'text/css',js:'text/javascript'})[file.split('.')[1]]+'; charset=utf-8')
 res.end(bytes)
 }catch{res.writeHead(404);res.end('Not found')}
}).listen(process.env.PORT||3000,'127.0.0.1',()=>console.log('DataForge at http://127.0.0.1:'+(process.env.PORT||3000)))
