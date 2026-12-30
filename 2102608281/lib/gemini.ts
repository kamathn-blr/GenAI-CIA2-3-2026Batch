import { GoogleGenAI,Type } from "@google/genai";
function client(){const key=process.env.GEMINI_API_KEY;if(!key)throw new Error("Gemini is not configured. Set GEMINI_API_KEY on the server.");return new GoogleGenAI({apiKey:key});}
export async function embedText(text:string){const result=await client().models.embedContent({model:process.env.GEMINI_EMBEDDING_MODEL??"gemini-embedding-001",contents:text,config:{outputDimensionality:1536}});const values=result.embeddings?.[0]?.values;if(!values)throw new Error("Gemini returned no embedding.");return values;}
export async function generate(prompt:string){const result=await client().models.generateContent({model:process.env.GEMINI_MODEL??"gemini-2.5-flash",contents:prompt});if(!result.text)throw new Error("Gemini returned no answer.");return result.text;}

