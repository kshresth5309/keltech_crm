// @vitest-environment node
// @ts-expect-error Node built-ins are supplied by the Vitest node runtime; the browser app intentionally omits Node types.
import { readFileSync } from "node:fs";
// @ts-expect-error Node built-ins are supplied by the Vitest node runtime; the browser app intentionally omits Node types.
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { strFromU8, unzipSync } from "fflate";
import { mergeTemplateBytes } from "./docxRenderer";

declare const process: { cwd(): string };

describe("draft DOCX merge",()=>{
  it("replaces every placeholder while preserving the source letter wording",()=>{
    const template=readFileSync(resolve(process.cwd(),"public/document-templates/demand-letter-template-v2.docx"));
    const files=unzipSync(template);
    const allXml=Object.entries(files).filter(([name])=>name.endsWith(".xml")).map(([,bytes])=>strFromU8(bytes)).join("\n");
    const keys=[...allXml.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)].map((match)=>match[1]);
    const values=Object.fromEntries(keys.map((key)=>[key,key==="customer_name"?"TEST CUSTOMER":`value-${key}`]));
    const merged=unzipSync(mergeTemplateBytes(template,values));
    const documentXml=strFromU8(merged["word/document.xml"]);
    expect(documentXml).not.toContain("{{");
    expect(documentXml).toContain("TEST CUSTOMER");
    expect(documentXml).toContain("This letter &amp; mail is in reference to your booking of flat in our project");
    expect(keys).toContain("r1_particular");
    expect(keys).toContain("sgst_rate");
    expect(keys).toContain("cgst_rate");
  });

  it("escapes XML special characters in editable form values",()=>{
    const template=readFileSync(resolve(process.cwd(),"public/document-templates/final-reminder-template-v2.docx"));
    const allXml=Object.entries(unzipSync(template)).filter(([name])=>name.endsWith(".xml")).map(([,bytes])=>strFromU8(bytes)).join("\n");
    const keys=[...allXml.matchAll(/\{\{([a-zA-Z0-9_]+)\}\}/g)].map((match)=>match[1]);
    const values=Object.fromEntries(keys.map((key)=>[key,"A & B <Review>"]));
    const merged=unzipSync(mergeTemplateBytes(template,values));
    const documentXml=strFromU8(merged["word/document.xml"]);
    expect(documentXml).toContain("A &amp; B &lt;Review&gt;");
    expect(documentXml.toLowerCase()).not.toContain("interest");
  });
});
