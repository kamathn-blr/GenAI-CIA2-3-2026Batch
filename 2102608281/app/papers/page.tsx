import { Workspace } from "@/components/workspace";
import { createClient } from "@/lib/supabase-server";
import { redirect } from "next/navigation";
export default async function Papers(){let user=null;try{const supabase=await createClient();const result=await supabase.auth.getUser();user=result.data.user;}catch{redirect("/login");}if(!user)redirect("/login");return <Workspace page="papers"/>;}