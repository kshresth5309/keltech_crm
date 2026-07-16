import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, FileDown, FileWarning, Save, ShieldAlert } from "lucide-react";
import { Link, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import type { AppProfile } from "../auth/profile";
import { canEditDemandDocuments, canReviewDemandDocuments, roleLabel } from "../../lib/roles";
import { compactText, formatCurrency, formatDate } from "../../lib/format";
import { createDemandDraft, createReminderDraft, recordDocumentRender, saveDemandDraft, useDemandGeneratorContext, useDocumentAutofill, useDocumentBankAccounts, useGeneratedDocument, useRefreshDocumentGenerator } from "./api";
import { buildAutofillValues, placeholderGroups, validateDevelopmentDraft } from "./documentWorkflowModel";
import { downloadDraftDocx, renderDraftDocx } from "./docxRenderer";
import type { DemandDocumentType, DevelopmentDemandDraft } from "./types";

type ShellContext = { profile: AppProfile };
const emptyDraft: DevelopmentDemandDraft = { values: {}, overrideReason: "", bankAccountVersionId: "" };

export function DemandGeneratorPage() {
  const { profile } = useOutletContext<ShellContext>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const triggerKey = params.get("trigger_key");
  const demandCaseId = params.get("demand_case_id");
  const documentType = parseDocumentType(params.get("document_type"));
  const [documentId,setDocumentId]=useState(params.get("document_id"));
  const context=useDemandGeneratorContext(triggerKey,canEditDemandDocuments(profile.role));
  const autofill=useDocumentAutofill(triggerKey,canEditDemandDocuments(profile.role));
  const docQuery=useGeneratedDocument(documentId,true);
  const bankAccounts=useDocumentBankAccounts(canEditDemandDocuments(profile.role));
  const refresh=useRefreshDocumentGenerator();
  const [draft,setDraft]=useState<DevelopmentDemandDraft>(emptyDraft);
  const [initialised,setInitialised]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);

  useEffect(()=>{
    if(initialised) return;
    if(docQuery.data?.final_values){
      const raw=docQuery.data.final_values;
      setDraft({values:Object.fromEntries(Object.entries(raw).filter(([,value])=>typeof value!=="object").map(([key,value])=>[key,String(value??"")])),overrideReason:String(docQuery.data.override_map.reason??""),bankAccountVersionId:String(raw["bank.account_version_id"]??"")});
      setInitialised(true);
    } else if(!documentId&&autofill.data){
      setDraft({values:buildAutofillValues(autofill.data,documentType),overrideReason:"",bankAccountVersionId:""});
      setInitialised(true);
    }
  },[autofill.data,docQuery.data,documentId,documentType,initialised]);

  const validation=useMemo(()=>validateDevelopmentDraft(draft),[draft]);
  const selectedBank=useMemo(()=>bankAccounts.data?.find((account)=>account.account_version_id===draft.bankAccountVersionId)??null,[bankAccounts.data,draft.bankAccountVersionId]);
  const finalValues=useMemo<Record<string,unknown>>(()=>({...draft.values,
    "bank.account_version_id":draft.bankAccountVersionId,
    bank_company:selectedBank?.company_name??"",bank_name:selectedBank?.bank_name??"",bank_account:selectedBank?.account_number??"",bank_ifsc:selectedBank?.ifsc_code??"",bank_branch:selectedBank?.branch_address??"",
  }),[draft,selectedBank]);

  if(!canEditDemandDocuments(profile.role)) return <main className="workspace"><div className="loading-block">Your role cannot create or edit demand documents.</div></main>;
  if(!triggerKey) return <main className="workspace"><div className="form-error">A stable trigger_key is required. Open this form from an eligible demand or reminder action.</div></main>;
  if(documentType!=="demand_letter"&&!demandCaseId) return <main className="workspace"><div className="form-error">A demand_case_id is required to create a reminder from its issued predecessor.</div></main>;

  async function persist(){
    if(validation.state==="incomplete") throw new Error("Complete the required fields before saving or generating the draft.");
    if(documentId){await saveDemandDraft(documentId,finalValues,draft.overrideReason.trim()?{reason:draft.overrideReason.trim()}:{});return documentId;}
    const result=documentType==="demand_letter"
      ? await createDemandDraft(triggerKey!,finalValues)
      : await createReminderDraft(demandCaseId!,documentType,finalValues);
    setDocumentId(result.document_id);
    const next=new URLSearchParams(params); next.set("document_id",result.document_id);
    navigate(`/document-generator/demand?${next.toString()}`,{replace:true});
    return result.document_id;
  }
  async function save(){setBusy(true);setError(null);setMessage(null);try{const id=await persist();setMessage(`Draft saved (${id.slice(0,8)}…).`);await refresh();}catch(caught){setError(caught instanceof Error?caught.message:"Could not save draft.");}finally{setBusy(false);}}
  async function generate(){setBusy(true);setError(null);setMessage(null);try{
    const id=await persist();
    const values=Object.fromEntries(Object.entries(finalValues).map(([key,value])=>[key,String(value??"")]));
    const rendered=await renderDraftDocx(documentType,values,autofill.data?.unit_id??params.get("unit_id")??"unit");
    const recorded=await recordDocumentRender(id,rendered.filename,rendered.checksum);
    downloadDraftDocx(rendered.blob,rendered.filename);
    setMessage(`Draft DOCX generated and version ${recorded.version_no} recorded.`);await refresh();
  }catch(caught){setError(caught instanceof Error?caught.message:"Could not generate draft DOCX.");}finally{setBusy(false);}}
  function updateValue(key:string,value:string){setDraft((current)=>({...current,values:{...current.values,[key]:value}}));}

  const row=context.data;
  return <main className="workspace demand-generator-page">
    <header className="topbar"><div className="page-heading dashboard-heading"><div><Link className="text-button" to="/document-generator"><ArrowLeft size={15}/> Document Generator</Link><h1>{labelDocumentType(documentType)} Generator</h1><p>Autofilled form; every placeholder can be reviewed and edited before the draft DOCX is created.</p></div><span className="role-pill">{roleLabel(profile.role)}</span></div></header>
    <section className="development-warning"><ShieldAlert size={20}/><div><strong>{autofill.data?.preview_notice??"DRAFT DOCX - NOT FOR ISSUE"}</strong><span>Draft merging is enabled for internal review. The cumulative due-less-receipts formula excludes interest; GST/component QA, approval, numbering, legal sign-off, and issuance remain blocked.</span></div></section>
    {autofill.isLoading||context.isLoading?<div className="loading-block">Loading verified source data and autofill values</div>:autofill.error||context.error?<div className="form-error">{autofill.error?.message??context.error?.message}</div>:!row||!autofill.data?<div className="form-error">This demand/reminder source is no longer available to your role.</div>:
      <div className="demand-generator-grid"><div className="demand-editor-column">
        <section className="card-panel source-context-band"><div className="section-title-row"><h2>Source context</h2><span className="document-state-chip eligible">read-only evidence</span></div><div className="source-context-grid"><span>Unit<strong>{row.unit_id}</strong></span><span>Tower / floor<strong>{row.tower} / {compactText(row.floor_raw)}</strong></span><span>Construction milestone<strong>{row.milestone_label}</strong></span><span>Completed<strong>{formatDate(row.construction_completed_at?.slice(0,10))}</strong></span><span>Payment-plan row<strong>{compactText(row.payment_plan_milestone_raw)}</strong></span><span>Cumulative dues less receipts<strong>{formatCurrency(row.candidate_net_demand)}</strong></span></div></section>
        {placeholderGroups.map((group)=><section className="card-panel demand-form" key={group.title}><div className="section-title-row"><h2>{group.title}</h2><span className="muted">autofilled · editable</span></div><div className="document-placeholder-grid">{group.fields.map(([key,label])=><label key={key}>{label}<span>{`{{${key}}}`}</span><input value={draft.values[key]??""} onChange={(event)=>updateValue(key,event.target.value)}/></label>)}</div></section>)}
        <section className="card-panel demand-form"><div className="section-title-row"><h2>Bank account</h2><span className="muted">versioned snapshot</span></div><label>Bank account to print<span>The selected full details are inserted into the DOCX and saved with this version.</span><select value={draft.bankAccountVersionId} onChange={(event)=>setDraft({...draft,bankAccountVersionId:event.target.value})}><option value="">Select a bank account</option>{bankAccounts.data?.map((account)=><option key={account.account_version_id} value={account.account_version_id}>{account.display_label}</option>)}</select></label>{selectedBank?<div className="bank-account-summary"><strong>{selectedBank.company_name}</strong><span>{selectedBank.bank_name} · {selectedBank.account_number}</span><span>IFSC {selectedBank.ifsc_code}</span><span>{selectedBank.branch_address}</span></div>:null}<label>Override reason<span>Record why source-derived identity, address, date, or financial values were materially changed.</span><textarea rows={2} value={draft.overrideReason} onChange={(event)=>setDraft({...draft,overrideReason:event.target.value})}/></label></section>
      </div><aside className="demand-preview-column">
        <section className="card-panel structured-preview"><div className="section-title-row"><h2>Draft summary</h2><FileWarning size={18}/></div><div className="preview-watermark">DRAFT · NOT FOR ISSUE</div><p><strong>Customer:</strong> {compactText(draft.values.customer_name)}</p><p><strong>Unit:</strong> {compactText(draft.values.unit_no)}</p><p><strong>Net amount:</strong> ₹ {compactText(draft.values.net_amount)}</p><p><strong>Bank:</strong> {selectedBank?.display_label??"Not selected"}</p><p className="muted">The downloaded file is a source-derived review draft. It is not an approved or issued letter.</p></section>
        <section className="card-panel validation-panel"><div className="section-title-row"><h2>Validation</h2><span className={`document-state-chip ${validation.state==="incomplete"?"blocked":"eligible"}`}>{validation.state}</span></div>{validation.messages.map((item)=><p key={item}><FileWarning size={14}/> {item}</p>)}</section>
        <section className="card-panel workflow-actions"><button type="button" className="primary-button" disabled={busy||validation.state==="incomplete"} onClick={()=>void generate()}><FileDown size={16}/> Save and generate draft DOCX</button><button type="button" className="secondary-button" disabled={busy||validation.state==="incomplete"} onClick={()=>void save()}><Save size={16}/> Save without generating</button>{message?<p className="success-message"><CheckCircle2 size={15}/> {message}</p>:null}{error?<div className="form-error">{error}</div>:null}<button type="button" className="secondary-button" disabled>Submit for approval · blocked</button>{canReviewDemandDocuments(profile.role)?<button type="button" className="secondary-button" disabled>Approve · blocked</button>:null}<button type="button" className="secondary-button" disabled>Record issuance · blocked</button><p className="muted">Reminder eligibility still depends on an issued prior stage, the configured 10/2/3-day cadence, and a positive receipt-allocation balance.</p></section>
      </aside></div>}
  </main>;
}

function parseDocumentType(value:string|null):DemandDocumentType{return value&&["reminder_1","reminder_2","reminder_3","final_reminder"].includes(value)?value as DemandDocumentType:"demand_letter";}
function labelDocumentType(value:DemandDocumentType){return value.replaceAll("_"," ").replace(/\b\w/g,(letter)=>letter.toUpperCase());}
