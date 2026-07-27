import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Calculator, CheckCircle2, FileDown, FileWarning, Landmark, PencilLine, Save, ShieldAlert, UserRound } from "lucide-react";
import { Link, useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import { PageHeader } from "../../components/ui/PageHeader";
import { StatusBadge } from "../../components/ui/StatusBadge";
import type { AppProfile } from "../auth/profile";
import { canEditDemandDocuments } from "../../lib/roles";
import { compactText, formatCurrency, formatDate } from "../../lib/format";
import { createDemandDraft, createReminderDraft, recordDocumentRender, saveDemandDraft, useDemandGeneratorContext, useDocumentAutofill, useDocumentBankAccounts, useGeneratedDocument, useRefreshDocumentGenerator } from "./api";
import { buildAutofillValues, mergeSavedDraftWithAutofill, validateDevelopmentDraft } from "./documentWorkflowModel";
import { downloadDraftDocx, renderDraftDocx } from "./docxRenderer";
import type { DemandDocumentType, DevelopmentDemandDraft } from "./types";

type ShellContext = { profile: AppProfile };
const emptyDraft: DevelopmentDemandDraft = { values: {}, overrideReason: "", bankAccountVersionId: "" };
const customerFields = [
  ["issue_date", "Letter date"], ["customer_name", "Customer name"], ["customer_mobile", "Mobile number"],
  ["customer_address_line_1", "Address line 1"], ["customer_address_line_2", "Address line 2"],
] as const;
const letterFields = [
  ["salutation", "Salutation"], ["unit_no", "Unit / flat"], ["floor", "Floor"], ["tower", "Tower / block"],
  ["due_pct", "Current milestone percentage"], ["payment_days", "Payment period (days)"],
] as const;

export function DemandGeneratorPage() {
  const { profile } = useOutletContext<ShellContext>();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const triggerKey = params.get("trigger_key");
  const demandCaseId = params.get("demand_case_id");
  const documentType = parseDocumentType(params.get("document_type"));
  const [documentId,setDocumentId]=useState(params.get("document_id"));
  const canEdit=canEditDemandDocuments(profile.role);
  const context=useDemandGeneratorContext(triggerKey,canEdit);
  const autofill=useDocumentAutofill(triggerKey,canEdit);
  const docQuery=useGeneratedDocument(documentId,true);
  const bankAccounts=useDocumentBankAccounts(canEdit);
  const refresh=useRefreshDocumentGenerator();
  const [draft,setDraft]=useState<DevelopmentDemandDraft>(emptyDraft);
  const [initialised,setInitialised]=useState(false);
  const [repaired,setRepaired]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState<string|null>(null);
  const [error,setError]=useState<string|null>(null);

  useEffect(()=>{
    if(initialised||!autofill.data) return;
    if(documentId&&!docQuery.data) return;
    if(docQuery.data?.final_values){
      const raw=docQuery.data.final_values;
      const saved=Object.fromEntries(Object.entries(raw).filter(([,value])=>typeof value!=="object").map(([key,value])=>[key,String(value??"")]));
      const merged=mergeSavedDraftWithAutofill(saved,autofill.data,documentType);
      setDraft({values:merged.values,overrideReason:String(docQuery.data.override_map.reason??""),bankAccountVersionId:String(raw["bank.account_version_id"]??"")});
      setRepaired(merged.repaired);
    } else {
      setDraft({values:buildAutofillValues(autofill.data,documentType),overrideReason:"",bankAccountVersionId:""});
    }
    setInitialised(true);
  },[autofill.data,docQuery.data,documentId,documentType,initialised]);

  const validation=useMemo(()=>validateDevelopmentDraft(draft,autofill.data?.financial_summary),[draft,autofill.data]);
  const selectedBank=useMemo(()=>bankAccounts.data?.find((account)=>account.account_version_id===draft.bankAccountVersionId)??null,[bankAccounts.data,draft.bankAccountVersionId]);
  const finalValues=useMemo<Record<string,unknown>>(()=>({...draft.values,
    "bank.account_version_id":draft.bankAccountVersionId,
    bank_company:selectedBank?.company_name??"",bank_name:selectedBank?.bank_name??"",bank_account:selectedBank?.account_number??"",bank_ifsc:selectedBank?.ifsc_code??"",bank_branch:selectedBank?.branch_address??"",
  }),[draft,selectedBank]);

  if(!canEdit) return <main className="workspace normalized-module-page"><EmptyState title="Demand generation unavailable" description="Your role cannot create or edit demand documents." /></main>;
  if(!triggerKey) return <main className="workspace normalized-module-page"><EmptyState title="Demand source required" description="A stable trigger key is required. Open this form from an eligible demand or reminder action." /></main>;
  if(documentType!=="demand_letter"&&!demandCaseId) return <main className="workspace normalized-module-page"><EmptyState title="Demand case required" description="A demand case is required to create a reminder from its issued predecessor." /></main>;

  async function persist(){
    if(validation.state==="incomplete"||validation.state==="blocked_template") throw new Error("Resolve the items in Review before saving or generating the draft.");
    const overrides=draft.overrideReason.trim()?{reason:draft.overrideReason.trim()}:{};
    if(documentId){await saveDemandDraft(documentId,finalValues,overrides);return documentId;}
    const result=documentType==="demand_letter"
      ? await createDemandDraft(triggerKey!,finalValues)
      : await createReminderDraft(demandCaseId!,documentType,finalValues);
    if(result.result==="existing") await saveDemandDraft(result.document_id,finalValues,overrides);
    setDocumentId(result.document_id);
    const next=new URLSearchParams(params); next.set("document_id",result.document_id);
    navigate(`/document-generator/demand?${next.toString()}`,{replace:true});
    return result.document_id;
  }
  async function save(){setBusy(true);setError(null);setMessage(null);try{const id=await persist();setRepaired(false);setMessage(`Draft saved (${id.slice(0,8)}...).`);await refresh();}catch(caught){setError(caught instanceof Error?caught.message:"Could not save draft.");}finally{setBusy(false);}}
  async function generate(){setBusy(true);setError(null);setMessage(null);try{
    const id=await persist();
    const values=Object.fromEntries(Object.entries(finalValues).map(([key,value])=>[key,String(value??"")]));
    const rendered=await renderDraftDocx(documentType,values,autofill.data?.unit_id??params.get("unit_id")??"unit");
    const recorded=await recordDocumentRender(id,rendered.filename,rendered.checksum);
    downloadDraftDocx(rendered.blob,rendered.filename);
    setRepaired(false);setMessage(`Draft DOCX generated and version ${recorded.version_no} recorded.`);await refresh();
  }catch(caught){setError(caught instanceof Error?caught.message:"Could not generate draft DOCX.");}finally{setBusy(false);}}
  function updateValue(key:string,value:string){setDraft((current)=>({...current,values:{...current.values,[key]:value}}));}

  const row=context.data;
  const financial=autofill.data?.financial_summary;
  const scheduleRows=autofill.data?.payment_plan_rows.slice(-4)??[];
  const blocked=validation.state==="incomplete"||validation.state==="blocked_template";
  return <main className="workspace normalized-module-page demand-generator-page workflow-slice-page">
    <PageHeader eyebrow="Document Generator" title={`Create ${labelDocumentType(documentType)}`} description="Check the source calculation, edit the letter fields, choose a bank account, then generate the draft." actions={<Link className="secondary-button compact" to="/document-generator"><ArrowLeft size={15}/> Action inbox</Link>} />
    <section className="development-warning"><ShieldAlert size={20}/><div><strong>{autofill.data?.preview_notice??"DRAFT DOCX - NOT FOR ISSUE"}</strong><span>This workflow creates an internal review draft. Approval, numbering, legal sign-off, and issuance remain blocked.</span></div></section>
    <div className="generator-steps" aria-label="Demand generation steps"><span className="active"><b>1</b> Check calculation</span><span><b>2</b> Edit letter</span><span><b>3</b> Choose bank and generate</span></div>
    {autofill.isLoading||context.isLoading||(documentId&&docQuery.isLoading)?<LoadingState label="Loading source evidence and calculating the demand" />:autofill.error||context.error||docQuery.error?<div className="form-error" role="alert">{autofill.error?.message??context.error?.message??docQuery.error?.message}</div>:!row||!autofill.data?<EmptyState compact title="Source unavailable" description="This demand or reminder source is no longer available to your role." />:
      <div className="demand-generator-grid"><div className="demand-editor-column">
        <div className="editable-fields-key"><PencilLine aria-hidden="true" size={16}/><span><strong>Editable fields</strong> have a blue background and border.</span></div>
        {repaired?<section className="autofill-repair-notice"><CheckCircle2 size={18}/><div><strong>Incorrect zero values were replaced from source evidence.</strong><span>Save or generate to record the corrected values as a new audited document version.</span></div></section>:null}
        <section className="card-panel generator-section"><div className="generator-section-heading"><span className="step-icon"><Calculator size={18}/></span><div><span className="eyebrow">Step 1</span><h2>Check the source and calculation</h2><p>These values come from preserved payment-plan, unit, GST, and receipt evidence.</p></div><StatusBadge value={financial?.status} /></div>
          <div className="source-context-grid"><span>Unit<strong>{row.unit_id}</strong></span><span>Construction milestone<strong>{row.milestone_label}</strong></span><span>Payment-plan milestone<strong>{compactText(row.payment_plan_milestone_raw)}</strong></span><span>Completed<strong>{formatDate(row.construction_completed_at?.slice(0,10))}</strong></span></div>
          <div className="calculation-summary-grid"><div><span>Cumulative dues</span><strong>{formatCurrency(financial?.cumulative_due_after_credit??null)}</strong><small>Base plus GST after input credit</small></div><div className="minus"><span>Receipts collected</span><strong>- {formatCurrency(financial?.received_total??null)}</strong><small>{financial?.receipt_source==="receipt_rows"?"From receipt records":"From the unit summary"}</small></div><div className="net"><span>Amount to demand</span><strong>{formatCurrency(financial?.net_amount??null)}</strong><small>Interest: {formatCurrency(0)}</small></div></div>
          <div className="calculation-rule">{formatCurrency(financial?.cumulative_due_after_credit??null)} cumulative dues - {formatCurrency(financial?.received_total??null)} receipts = <strong>{formatCurrency(financial?.net_amount??null)}</strong></div>
          {financial?.messages.map((item)=><p className="source-review-message" key={item}><FileWarning size={14}/>{item}</p>)}
          <div className="schedule-table-wrap"><table className="schedule-table"><thead><tr><th>Milestone</th><th>%</th><th>Base</th><th>SGST</th><th>CGST</th><th>Total</th></tr></thead><tbody>{scheduleRows.map((source,index)=>{const n=index+1;return <tr key={source.sequence_no}><td><input aria-label={`Milestone ${n}`} value={draft.values[`r${n}_particular`]??""} onChange={(event)=>updateValue(`r${n}_particular`,event.target.value)}/></td><td><input aria-label={`Percentage ${n}`} value={draft.values[`r${n}_pct`]??""} onChange={(event)=>updateValue(`r${n}_pct`,event.target.value)}/></td>{["demand","sgst","cgst","total"].map((suffix)=><td key={suffix}><input aria-label={`${suffix} ${n}`} value={draft.values[`r${n}_${suffix}`]??""} onChange={(event)=>updateValue(`r${n}_${suffix}`,event.target.value)}/></td>)}</tr>})}</tbody><tfoot><tr><th colSpan={2}>Cumulative total</th><td><input aria-label="Gross base" value={draft.values.gross_demand??""} onChange={(event)=>updateValue("gross_demand",event.target.value)}/></td><td><input aria-label="Gross SGST" value={draft.values.gross_sgst??""} onChange={(event)=>updateValue("gross_sgst",event.target.value)}/></td><td><input aria-label="Gross CGST" value={draft.values.gross_cgst??""} onChange={(event)=>updateValue("gross_cgst",event.target.value)}/></td><td><input aria-label="Gross total" value={draft.values.gross_total??""} onChange={(event)=>updateValue("gross_total",event.target.value)}/></td></tr></tfoot></table></div>
          <p className="table-help">The four most recent applicable milestones are printed in the letter. All amounts remain editable before generation.</p>
        </section>

        <section className="card-panel generator-section"><div className="generator-section-heading"><span className="step-icon"><UserRound size={18}/></span><div><span className="eyebrow">Step 2</span><h2>Edit the letter details</h2><p>Review the customer and letter fields that will appear in the DOCX.</p></div></div><div className="friendly-field-grid">{customerFields.map(([key,label])=><label key={key}>{label}<input value={draft.values[key]??""} onChange={(event)=>updateValue(key,event.target.value)}/></label>)}</div><h3>Unit and payment terms</h3><div className="friendly-field-grid">{letterFields.map(([key,label])=><label key={key}>{label}<input value={draft.values[key]??""} onChange={(event)=>updateValue(key,event.target.value)}/></label>)}</div>
          <div className="net-edit-grid"><label>Net base<input value={draft.values.net_base??""} onChange={(event)=>updateValue("net_base",event.target.value)}/></label><label>Net SGST<input value={draft.values.net_sgst??""} onChange={(event)=>updateValue("net_sgst",event.target.value)}/></label><label>Net CGST<input value={draft.values.net_cgst??""} onChange={(event)=>updateValue("net_cgst",event.target.value)}/></label><label className="net-field">Final demand amount<input value={draft.values.net_amount??""} onChange={(event)=>updateValue("net_amount",event.target.value)}/></label></div>
          <label className="full-field">Amount in words<input value={draft.values.net_amount_words??""} onChange={(event)=>updateValue("net_amount_words",event.target.value)}/></label>
          <details className="advanced-settings"><summary>Other letter settings</summary><div className="friendly-field-grid"><label>Project name<input value={draft.values.project_name??""} onChange={(event)=>updateValue("project_name",event.target.value)}/></label><label>Project address<input value={draft.values.project_address??""} onChange={(event)=>updateValue("project_address",event.target.value)}/></label><label>CRM phone<input value={draft.values.crm_phone??""} onChange={(event)=>updateValue("crm_phone",event.target.value)}/></label><label>Payment period in words<input value={draft.values.payment_days_words??""} onChange={(event)=>updateValue("payment_days_words",event.target.value)}/></label><label>GST rate<input value={draft.values.gst_rate??""} onChange={(event)=>updateValue("gst_rate",event.target.value)}/></label><label>Signatory name<input value={draft.values.signatory_name??""} onChange={(event)=>updateValue("signatory_name",event.target.value)}/></label></div></details>
        </section>

        <section className="card-panel generator-section"><div className="generator-section-heading"><span className="step-icon"><Landmark size={18}/></span><div><span className="eyebrow">Step 3</span><h2>Choose the receiving bank</h2><p>The selected account details will be written into this document version.</p></div></div><label className="full-field">Bank account<select value={draft.bankAccountVersionId} onChange={(event)=>setDraft((current)=>({...current,bankAccountVersionId:event.target.value}))}><option value="">Select a bank account</option>{bankAccounts.data?.map((account)=><option key={account.account_version_id} value={account.account_version_id}>{account.display_label}</option>)}</select></label>{selectedBank?<div className="bank-account-summary"><strong>{selectedBank.company_name}</strong><span>{selectedBank.bank_name} - {selectedBank.account_number}</span><span>IFSC {selectedBank.ifsc_code}</span><span>{selectedBank.branch_address}</span></div>:null}<label className="full-field">Reason for manual changes (only if needed)<span>Explain material changes to source-derived customer, date, or financial values.</span><textarea rows={2} value={draft.overrideReason} onChange={(event)=>setDraft((current)=>({...current,overrideReason:event.target.value}))}/></label></section>
      </div><aside className="demand-preview-column">
        <section className="card-panel review-card"><div className="section-title-row"><h2>Review and generate</h2><StatusBadge value={blocked?"needs attention":"ready for draft"} /></div><div className="review-amount"><span>Final demand amount</span><strong>{draft.values.net_amount?`Rs. ${draft.values.net_amount}`:"Not available"}</strong></div><dl><div><dt>Customer</dt><dd>{compactText(draft.values.customer_name)}</dd></div><div><dt>Unit</dt><dd>{compactText(draft.values.unit_no)}</dd></div><div><dt>Bank</dt><dd>{selectedBank?.display_label??"Not selected"}</dd></div><div><dt>Document</dt><dd>{labelDocumentType(documentType)}</dd></div></dl><div className="preview-watermark">DRAFT - NOT FOR ISSUE</div></section>
        <section className="card-panel validation-panel"><div className="section-title-row"><h2>Items to review</h2><span>{validation.messages.length}</span></div>{validation.messages.map((item)=><p key={item}><FileWarning size={14}/> {item}</p>)}</section>
        <section className="card-panel workflow-actions"><button type="button" className="primary-button" disabled={busy||blocked} onClick={()=>void generate()}><FileDown size={16}/> {busy?"Working...":"Save and generate draft"}</button><button type="button" className="secondary-button" disabled={busy||blocked} onClick={()=>void save()}><Save size={16}/> Save draft only</button>{message?<p className="success-message"><CheckCircle2 size={15}/> {message}</p>:null}{error?<div className="form-error">{error}</div>:null}<p className="muted">The generated file is an internal draft. It cannot be approved or issued from this development workflow.</p></section>
      </aside></div>}
  </main>;
}

function parseDocumentType(value:string|null):DemandDocumentType{return value&&["reminder_1","reminder_2","reminder_3","final_reminder"].includes(value)?value as DemandDocumentType:"demand_letter";}
function labelDocumentType(value:DemandDocumentType){return ({demand_letter:"Demand Letter",reminder_1:"First Reminder",reminder_2:"Second Reminder",reminder_3:"Third Reminder",final_reminder:"Final Reminder"} as Record<DemandDocumentType,string>)[value];}
