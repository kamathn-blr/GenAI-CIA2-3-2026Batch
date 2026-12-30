import os, re, hashlib, time, hmac, base64, json, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from typing import Any
import fitz
from fastapi import BackgroundTasks, FastAPI, Header, HTTPException, Request
from pydantic import BaseModel
from supabase import create_client
from google import genai
from google.genai import types

app = FastAPI(title="ResearchIQ Document Worker", version="0.1.0")
class ProcessJob(BaseModel): paper_id: str; user_id: str

def clients():
    url=os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL")
    key=os.getenv("SUPABASE_SERVICE_ROLE_KEY"); gemini_key=os.getenv("GEMINI_API_KEY")
    if not all([url,key,gemini_key]): raise RuntimeError("Worker requires SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and GEMINI_API_KEY")
    return create_client(url,key),genai.Client(api_key=gemini_key)

def chunks_for_pages(pages: list[tuple[int,str]], size=1400, overlap=180):
    out=[]; carry=""; start_page=1; idx=0
    for page,text in pages:
        clean=re.sub(r"\s+"," ",text).strip()
        if not clean: continue
        if not carry: start_page=page
        pos=0
        while pos<len(clean):
            capacity=size-len(carry)
            piece=clean[pos:pos+max(capacity,1)]
            carry=(carry+" "+piece).strip(); pos+=len(piece)
            if len(carry)>=size:
                out.append({"chunk_index":idx,"page_start":start_page,"page_end":page,"content":carry});idx+=1
                carry=carry[-overlap:];start_page=page
            if len(piece)==0: break
    if carry.strip():out.append({"chunk_index":idx,"page_start":start_page,"page_end":pages[-1][0] if pages else start_page,"content":carry.strip()})
    return out

def embed_many(client: Any,texts: list[str],batch_size: int=24)->list[list[float]]:
    model=os.getenv("GEMINI_EMBEDDING_MODEL","gemini-embedding-001")
    batches=[texts[start:start+batch_size] for start in range(0,len(texts),batch_size)]
    def embed_batch(batch: list[str])->list[list[float]]:
        response=client.models.embed_content(model=model,contents=batch,config=types.EmbedContentConfig(output_dimensionality=1536))
        embeddings=response.embeddings or []
        if len(embeddings)!=len(batch):
            raise RuntimeError(f"Embedding service returned {len(embeddings)} vectors for {len(batch)} chunks.")
        vectors=[item.values for item in embeddings]
        if any(vector is None or len(vector)!=1536 for vector in vectors):
            raise RuntimeError("Embedding service returned a vector with an unexpected dimension.")
        return vectors
    if not batches: return []
    with ThreadPoolExecutor(max_workers=min(4,len(batches))) as pool:
        vectors=[vector for batch_vectors in pool.map(embed_batch,batches) for vector in batch_vectors]
    return vectors

def update_status(supabase: Any,paper_id: str,paper_patch: dict[str,Any],job_patch: dict[str,Any])->None:
    queries=[
        supabase.table("research_papers").update(paper_patch).eq("id",paper_id),
        supabase.table("processing_jobs").update(job_patch).eq("paper_id",paper_id),
    ]
    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(lambda query: query.execute(),queries))


@app.get("/health")
def health(): return {"status":"ok"}

def verify_auth_hook(payload: bytes, headers: Any) -> dict[str, Any]:
    secret=os.getenv("SUPABASE_AUTH_HOOK_SECRET", "")
    if not secret: raise HTTPException(status_code=503, detail="Email hook is not configured")
    secret_value=secret.removeprefix("v1,whsec_")
    try: key=base64.b64decode(secret_value, validate=True)
    except Exception: raise HTTPException(status_code=503, detail="Email hook secret is invalid")
    hook_id=headers.get("webhook-id", "")
    timestamp=headers.get("webhook-timestamp", "")
    signature=headers.get("webhook-signature", "")
    try:
        if abs(time.time()-int(timestamp))>300: raise ValueError("stale")
    except Exception: raise HTTPException(status_code=401, detail="Invalid email hook signature")
    signed=f"{hook_id}.{timestamp}.".encode()+payload
    expected=base64.b64encode(hmac.new(key,signed,hashlib.sha256).digest()).decode()
    valid=any(hmac.compare_digest(item.removeprefix("v1,"),expected) for item in signature.split())
    if not valid: raise HTTPException(status_code=401, detail="Invalid email hook signature")
    try: return json.loads(payload)
    except Exception: raise HTTPException(status_code=400, detail="Invalid email hook payload")

def send_auth_email(recipient: str, subject: str, text: str, html: str) -> None:
    api_key=os.getenv("MAILJET_API_KEY", "")
    api_secret=os.getenv("MAILJET_API_SECRET", "")
    sender=os.getenv("MAILJET_FROM_EMAIL", "")
    sender_name=os.getenv("MAILJET_FROM_NAME", "ResearchIQ")
    missing=[name for name,value in (("MAILJET_API_KEY",api_key),("MAILJET_API_SECRET",api_secret),("MAILJET_FROM_EMAIL",sender)) if not value]
    if missing: raise RuntimeError("Missing Render environment variables: "+", ".join(missing))
    body={"Messages":[{"From":{"Email":sender,"Name":sender_name},"To":[{"Email":recipient}],"Subject":subject,"TextPart":text,"HTMLPart":html}]}
    auth=base64.b64encode(f"{api_key}:{api_secret}".encode()).decode()
    request=urllib.request.Request(
        "https://api.mailjet.com/v3.1/send",
        data=json.dumps(body).encode(),
        headers={"Authorization":"Basic "+auth,"Content-Type":"application/json","Accept":"application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request,timeout=12) as response:
            result=json.loads(response.read().decode())
    except urllib.error.HTTPError as exc:
        raise RuntimeError(f"Mailjet rejected the email request (HTTP {exc.code}). Check the API key and verified sender address.") from exc
    except (urllib.error.URLError,TimeoutError,OSError) as exc:
        raise RuntimeError("Could not connect to the Mailjet HTTPS API.") from exc
    messages=result.get("Messages",[]) if isinstance(result,dict) else []
    if not messages or messages[0].get("Status")!="success":
        raise RuntimeError("Mailjet did not accept the email request.")

def deliver_auth_email(recipient: str, subject: str, text: str, html: str, action: str) -> None:
    try:
        send_auth_email(recipient,subject,text,html)
        recipient_domain=recipient.rsplit("@",1)[-1] if "@" in recipient else "unknown"
        print(f"[auth-email] Mailjet accepted {action} message (recipient_domain={recipient_domain})",flush=True)
    except Exception as exc:
        print(f"[auth-email] delivery failed: {exc}",flush=True)

@app.post("/auth/send-email-hook")
async def send_auth_email_hook(request: Request, background_tasks: BackgroundTasks):
    payload=await request.body()
    if len(payload)>64_000: raise HTTPException(status_code=413,detail="Email hook payload is too large")
    event=verify_auth_hook(payload,request.headers)
    user=event.get("user") or {}
    email_data=event.get("email_data") or {}
    recipient=user.get("email")
    action=email_data.get("email_action_type")
    if not recipient or not action: raise HTTPException(status_code=400,detail="Email hook payload is incomplete")
    token=str(email_data.get("token") or "")
    site_url=str(email_data.get("site_url") or os.getenv("NEXT_PUBLIC_SITE_URL", "" )).rstrip("/")
    if action=="signup":
        subject="Verify your ResearchIQ account"
        text=f"Welcome to ResearchIQ.\n\nYour email verification code is {token}. It expires according to your Supabase Auth settings. Do not share this code.\n"
        html=f'''<!doctype html><html><body style="margin:0;background:#f5f6f8;font-family:Arial,sans-serif;color:#182033"><main style="max-width:520px;margin:32px auto;padding:32px;background:#fff;border:1px solid #e2e6ed;border-radius:16px"><p style="font-weight:bold;color:#40588e">ResearchIQ</p><h1 style="font-size:24px">Verify your email</h1><p>Use this code to confirm your ResearchIQ account.</p><p style="padding:18px;background:#f4f6fb;border-radius:12px;text-align:center;font-size:32px;font-weight:700;letter-spacing:8px">{token}</p><p>This code expires according to your Supabase Auth settings. Never share it with anyone.</p><p style="color:#687386;font-size:13px">If you did not create this account, you can ignore this email.</p></main></body></html>'''
    else:
        token_hash=str(email_data.get("token_hash") or "")
        redirect_to=str(email_data.get("redirect_to") or site_url)
        if not token_hash or not site_url: raise HTTPException(status_code=400,detail="Email action link is unavailable")
        supabase_url=os.getenv("SUPABASE_URL") or os.getenv("NEXT_PUBLIC_SUPABASE_URL", "")
        if not supabase_url: raise HTTPException(status_code=503,detail="Supabase URL is not configured")
        from urllib.parse import urlencode
        link=f"{supabase_url.rstrip('/')}/auth/v1/verify?{urlencode({'token':token_hash,'type':action,'redirect_to':redirect_to})}"
        labels={"recovery":"Reset your ResearchIQ password","magiclink":"Sign in to ResearchIQ","invite":"Accept your ResearchIQ invitation","email_change":"Confirm your email change"}
        subject=labels.get(action,"ResearchIQ account verification")
        text=f"Use this secure link to continue: {link}\nIf you did not request this, ignore this email."
        html=f'<p>Use this secure link to continue:</p><p><a href="{link}">Continue to ResearchIQ</a></p><p>If you did not request this, ignore this email.</p>'
    background_tasks.add_task(deliver_auth_email,recipient,subject,text,html,action)
    return {}

@app.post("/process")
def process(job:ProcessJob,x_worker_secret:str|None=Header(default=None)):
    secret=os.getenv("WORKER_SECRET")
    if not secret or x_worker_secret!=secret: raise HTTPException(status_code=401,detail="Unauthorized worker request")
    supabase,ai=clients()
    rows=supabase.table("research_papers").select("*").eq("id",job.paper_id).eq("user_id",job.user_id).limit(1).execute().data or []
    row=rows[0] if rows else None
    if not row: raise HTTPException(status_code=404,detail="Paper not found for this user")
    if row["status"]=="completed": return {"status":"completed","paper_id":job.paper_id}
    started=time.perf_counter()
    try:
        update_status(supabase,job.paper_id,{"status":"extracting","error_message":None},{"status":"extracting","attempts":1,"started_at":"now()"})
        content=supabase.storage.from_("research-papers").download(row["storage_path"])
        downloaded=time.perf_counter()
        digest=hashlib.sha256(content).hexdigest()
        document=fitz.open(stream=content,filetype="pdf")
        if document.needs_pass: raise ValueError("This PDF is password protected.")
        if len(document)==0: raise ValueError("This PDF has no pages.")
        pages=[(i+1,page.get_text("text")) for i,page in enumerate(document)]
        text_length=sum(len(t.strip()) for _,t in pages)
        if text_length<40: raise ValueError("No selectable text found. This appears to be a scanned/image-only PDF; OCR is not configured, so it cannot be indexed yet.")
        pieces=chunks_for_pages(pages,size=2400,overlap=240)
        extracted=time.perf_counter()
        if not pieces: raise ValueError("No usable text was extracted from the PDF.")
        update_status(supabase,job.paper_id,{"status":"embedding","page_count":len(document)},{"status":"embedding"})
        vectors=embed_many(ai,[piece["content"] for piece in pieces])
        embedded=time.perf_counter()
        records=[{"paper_id":job.paper_id,"user_id":job.user_id,**piece,"embedding":vector} for piece,vector in zip(pieces,vectors)]
        update_status(supabase,job.paper_id,{"status":"indexing"},{"status":"indexing"})
        supabase.table("document_chunks").delete().eq("paper_id",job.paper_id).execute()
        for offset in range(0,len(records),100): supabase.table("document_chunks").insert(records[offset:offset+100]).execute()
        update_status(supabase,job.paper_id,{"status":"completed","error_message":None},{"status":"completed","completed_at":"now()","error_message":None})
        print(f"[worker] paper processed: pages={len(document)} chunks={len(records)} download={downloaded-started:.2f}s extract={extracted-downloaded:.2f}s embed={embedded-extracted:.2f}s index={time.perf_counter()-embedded:.2f}s total={time.perf_counter()-started:.2f}s")
        return {"status":"completed","paper_id":job.paper_id,"pages":len(document),"chunks":len(records),"sha256":digest}
    except Exception as exc:
        message=str(exc)[:1000]
        supabase.table("research_papers").update({"status":"failed","error_message":message}).eq("id",job.paper_id).execute()
        supabase.table("processing_jobs").update({"status":"failed","error_message":message}).eq("paper_id",job.paper_id).execute()
        raise HTTPException(status_code=422,detail=message)

