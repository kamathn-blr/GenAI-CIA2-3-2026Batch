import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/supabase-server";
const schema=z.object({paper_id:z.string().uuid()});
export async function POST(request:Request){
 const {supabase,user}=await requireUser();if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});
 const parsed=schema.safeParse(await request.json());if(!parsed.success)return NextResponse.json({error:"Invalid paper id."},{status:400});
 const {data:paper,error}=await supabase.from("research_papers").select("id,status").eq("id",parsed.data.paper_id).single();if(error||!paper)return NextResponse.json({error:"Paper not found."},{status:404});
 const base=process.env.PYTHON_SERVICE_URL,secret=process.env.WORKER_SECRET;if(!base||!secret)return NextResponse.json({error:"Document worker is not configured."},{status:503});
 const {data:existingJobs,error:lookupError}=await supabase.from("processing_jobs").select("id").eq("paper_id",paper.id).order("created_at",{ascending:false}).limit(1);if(lookupError)throw lookupError;if(existingJobs?.[0]){const {error}=await supabase.from("processing_jobs").update({status:"uploaded",attempts:0,error_message:null,started_at:null,completed_at:null}).eq("id",existingJobs[0].id);if(error)throw error;}else{const {error}=await supabase.from("processing_jobs").insert({paper_id:paper.id,user_id:user.id,status:"uploaded"});if(error)throw error;}
 await supabase.from("research_papers").update({status:"uploaded",error_message:null}).eq("id",paper.id);
 fetch(`${base}/process`,{method:"POST",headers:{"content-type":"application/json","x-worker-secret":secret},body:JSON.stringify({paper_id:paper.id,user_id:user.id})}).then(async response=>{if(!response.ok){const body=await response.json().catch(()=>({}));const message=String(body.detail||`Worker returned HTTP ${response.status}`).slice(0,900);await supabase.from("research_papers").update({status:"failed",error_message:message}).eq("id",paper.id);await supabase.from("processing_jobs").update({status:"failed",error_message:message}).eq("paper_id",paper.id);}}).catch(async()=>{await supabase.from("research_papers").update({status:"failed",error_message:"Could not connect to the document worker."}).eq("id",paper.id);});
 return NextResponse.json({ok:true,status:"uploaded"},{status:202});
}
