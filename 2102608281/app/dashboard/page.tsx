import { Workspace } from "@/components/workspace";
import { createClient } from "@/lib/supabase-server";
import { redirect } from "next/navigation";
export default async function Dashboard(){let user=null;try{const s=await createClient();const result=await s.auth.getUser();user=result.data.user;}catch{redirect("/login");}if(!user)redirect("/login");return <Workspace page="dashboard"/>;}
