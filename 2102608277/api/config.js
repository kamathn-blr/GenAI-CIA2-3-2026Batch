module.exports=(req,res)=>{
 function send(code,obj){res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(obj))}
 if(req.method!=='GET')return send(405,{error:'GET required'})
 const supabaseUrl=process.env.SUPABASE_URL?.trim()||''
 const supabaseKey=(process.env.SUPABASE_PUBLISHABLE_KEY||process.env.SUPABASE_ANON_KEY)?.trim()||''
 let validUrl=false
 try{const parsed=new URL(supabaseUrl);validUrl=parsed.protocol==='https:'&&!parsed.username&&!parsed.password&&parsed.pathname==='/'&&parsed.search===''&&parsed.hash===''}catch{}
 const configured=validUrl&&supabaseKey.length>20
 send(200,{configured,supabaseUrl:configured?supabaseUrl.replace(/\/$/,''):'',supabaseKey:configured?supabaseKey:''})
}
