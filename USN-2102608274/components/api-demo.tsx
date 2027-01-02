"use client";

import { useState } from "react";

const unauthenticated = `curl.exe -i -X POST "$BASE_URL/api/v1/generate" -H "Content-Type: application/json" -d '{"task":"List the 10 largest files in my home folder"}'`;
const authenticated = `curl.exe -i -X POST "$BASE_URL/api/v1/generate" -H "Authorization: Bearer $env:APP_API_KEY" -H "Content-Type: application/json" -d '{"task":"List the 10 largest files in my home folder","shell":"bash","distro":"Portable Linux","experience":"beginner"}'`;

function CopyButton({ value, id, copied, onCopy }: { value: string; id: string; copied: string; onCopy: (id: string, value: string) => void }) {
  return <button className="small-btn api-copy" type="button" onClick={() => onCopy(id, value)}>{copied === id ? "Copied" : "Copy command"}</button>;
}

export default function ApiDemo() {
  const [copied, setCopied] = useState("");
  async function copy(id: string, value: string) {
    try { await navigator.clipboard.writeText(value); setCopied(id); window.setTimeout(() => setCopied(""), 1600); }
    catch { setCopied(""); }
  }
  return <section className="doc-block api-demo"><h2>Try the API authentication flow</h2><p>These copyable examples use Windows PowerShell and <code>curl.exe</code>. Set <code>$BASE_URL</code> to your deployment address (for local use, for example <code>http://localhost:3001</code>). The first request omits authentication and should return <code>401 UNAUTHORIZED</code>. For the second, the server must have <code>APP_API_KEY</code> configured and the terminal variable must contain the same value.</p>
    <div className="api-example-head"><span>1 · Without a key (expected 401)</span><CopyButton id="unauth" value={unauthenticated} copied={copied} onCopy={copy}/></div><pre>{unauthenticated}</pre>
    <div className="api-example-head"><span>2 · With a key (expected 200)</span><CopyButton id="auth" value={authenticated} copied={copied} onCopy={copy}/></div><pre>{authenticated}</pre>
    <p className="api-secret-note">PowerShell setup: <code>$BASE_URL = "http://localhost:3001"</code> and <code>$env:APP_API_KEY = "your app key"</code>. Keep the real key private. The Gemini key is not used as the app API key.</p>
  </section>;
}
