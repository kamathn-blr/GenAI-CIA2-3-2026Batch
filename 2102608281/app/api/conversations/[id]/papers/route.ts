import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/supabase-server";
const schema=z.object({paper_ids:z.array(z.string().uuid()).max(50)});
export async function PUT(request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;const {supabase,user}=await requireUser();if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});
 const parsed=schema.safeParse(await request.json());if(!parsed.success)return NextResponse.json({error:"Invalid paper selection."},{status:400});
 const {data:conversation,error}=await supabase.from("conversations").select("id").eq("id",id).single();if(error||!conversation)return NextResponse.json({error:"Conversation not found."},{status:404});
 if(parsed.data.paper_ids.length){const {data:owned,error:paperError}=await supabase.from("research_papers").select("id").in("id",parsed.data.paper_ids);if(paperError)throw paperError;if((owned||[]).length!==new Set(parsed.data.paper_ids).size)return NextResponse.json({error:"One or more papers are unavailable."},{status:403});}
 const {error:deleteError}=await supabase.from("conversation_papers").delete().eq("conversation_id",id);if(deleteError)throw deleteError;
 if(parsed.data.paper_ids.length){const rows=[...new Set(parsed.data.paper_ids)].map(paper_id=>({conversation_id:id,paper_id,user_id:user.id}));const {error:insertError}=await supabase.from("conversation_papers").insert(rows);if(insertError)throw insertError;}
 return NextResponse.json({paper_ids:parsed.data.paper_ids});
}
