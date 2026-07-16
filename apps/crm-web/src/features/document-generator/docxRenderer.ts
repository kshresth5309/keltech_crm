import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { DemandDocumentType } from "./types";

const templateFiles: Record<DemandDocumentType,string> = {
  demand_letter: "demand-letter-template-v1.docx",
  reminder_1: "reminder-1-template-v1.docx",
  reminder_2: "reminder-1-template-v1.docx",
  reminder_3: "reminder-1-template-v1.docx",
  final_reminder: "final-reminder-template-v2.docx",
};

export async function renderDraftDocx(documentType: DemandDocumentType, values: Record<string,string>, unitId: string) {
  const response = await fetch(`/document-templates/${templateFiles[documentType]}`);
  if (!response.ok) throw new Error("The letter template could not be loaded.");
  const bytes=mergeTemplateBytes(new Uint8Array(await response.arrayBuffer()),values);
  const output=new Uint8Array(bytes.byteLength); output.set(bytes);
  const blob=new Blob([output.buffer],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
  const date=new Date().toISOString().slice(0,10);
  const filename=`DRAFT-${documentType.replaceAll("_","-")}-${safe(unitId)}-${date}.docx`;
  const checksum=[...new Uint8Array(await crypto.subtle.digest("SHA-256",await blob.arrayBuffer()))].map((part)=>part.toString(16).padStart(2,"0")).join("");
  return { blob,filename,checksum };
}

export function mergeTemplateBytes(template: Uint8Array, values: Record<string,string>) {
  const files = unzipSync(template);
  const token = /\{\{([a-zA-Z0-9_]+)\}\}/g;
  for (const [name,bytes] of Object.entries(files)) {
    if (!name.endsWith(".xml")) continue;
    const xml=strFromU8(bytes);
    files[name]=strToU8(xml.replace(token,(_match,key:string)=>escapeXml(values[key] ?? "")));
  }
  const unresolved=Object.entries(files).filter(([name])=>name.endsWith(".xml")).flatMap(([,bytes])=>[...strFromU8(bytes).matchAll(token)].map((match)=>match[1]));
  if (unresolved.length) throw new Error(`Unresolved template fields: ${[...new Set(unresolved)].join(", ")}`);
  return zipSync(files,{level:6});
}

export function downloadDraftDocx(blob: Blob, filename: string) {
  const url=URL.createObjectURL(blob); const anchor=document.createElement("a");
  anchor.href=url; anchor.download=filename; anchor.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function safe(value:string){return value.replace(/[^a-zA-Z0-9_-]+/g,"-").replace(/^-+|-+$/g,"") || "unit";}
function escapeXml(value:string){return value.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&apos;");}
