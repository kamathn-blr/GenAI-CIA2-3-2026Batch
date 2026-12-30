const fs=require('node:fs'),http=require('node:http'),api=require('./api/chat'),config=require('./api/config')
const server=http.createServer(async(req,res)=>{
 const path=req.url.split('?')[0]
 if(path==='/api/config')return config(req,res)
 if(path==='/api/chat'){
  let raw=''
  req.setEncoding('utf8')
  for await(const part of req){raw+=part;if(raw.length>40000)return res.writeHead(413).end()}
  try{req.body=JSON.parse(raw)}catch{}
  return api(req,res)
 }
 const file=path==='/'?'index.html':path.slice(1)
 if(!/^(index\.html|app\.js|auth\.js|model\.js|style\.css|cloud\.svg)$/.test(file))return res.writeHead(404).end()
 res.setHeader('Content-Type',({'html':'text/html','css':'text/css','js':'text/javascript','svg':'image/svg+xml'})[file.split('.')[1]]+'; charset=utf-8')
 res.end(fs.readFileSync(__dirname+'/public/'+file))
})
let port=Number(process.env.PORT)||3210
function start(){server.listen(port,'127.0.0.1')}
server.on('listening',()=>console.log('Open http://127.0.0.1:'+port))
server.on('error',e=>{if(e.code==='EADDRINUSE'&&port<65535){port++;start()}else throw e})
start()
