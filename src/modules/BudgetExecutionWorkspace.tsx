import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Pencil, Trash2, X, Save, RefreshCw, Search, Wallet, TrendingUp, AlertTriangle, ClipboardList, Receipt, CheckCircle2, Clock3 } from 'lucide-react';
import { supabase } from '../lib/supabase';
import{requireOnline}from'../lib/offlineSync';
import SmartTable from '../components/SmartTable';
import './budget-execution.css';
import {useCompanyCurrency,formatCompanyMoney} from '../lib/companyCurrency';
import BudgetVariancePanel from './BudgetVariancePanel';
import ForecastingWorkspace from './ForecastingWorkspace';
import BudgetWorkspace from './BudgetWorkspace';

type BudgetLine = { id:string; code:string; label:string; cost_center:string; fiscal_year:number; initial_amount:number; revised_amount:number; actual_amount:number; notes:string };
type Engagement = { id:string; budget_line_id:string|null; reference:string|null; name:string; amount:number; engaged_on:string|null; due_on:string|null; supplier_name:string; status:string; notes:string };
type Expense = { id:string; budget_line_id:string|null; engagement_id:string|null; reference:string|null; description:string; amount:number; expense_date:string; supplier_name:string; status:string; payment_status:string; paid_amount:number; paid_on:string|null; payment_reference:string; notes:string };
type Kind = 'engagement'|'expense';
type Draft = { budget_line_id:string; engagement_id:string; reference:string; label:string; amount:string; date:string; due_on:string; supplier_name:string; status:string; payment_status:string; paid_amount:string; paid_on:string; payment_reference:string; notes:string };
const today=()=>new Date().toISOString().slice(0,10);
const blank=():Draft=>({budget_line_id:'',engagement_id:'',reference:'',label:'',amount:'',date:today(),due_on:'',supplier_name:'',status:'pending',payment_status:'unpaid',paid_amount:'0',paid_on:'',payment_reference:'',notes:''});

const num=(v:string)=>Math.max(0,Number(v)||0);
const statusLabel=(s:string)=>({draft:'Brouillon',pending:'En attente',approved:'Approuvé',rejected:'Rejeté',closed:'Clôturé',archived:'Archivé'}[s]??s);
const paymentLabel=(s:string)=>({unpaid:'Non payé',partial:'Partiellement payé',paid:'Payé'}[s]??s);

export default function BudgetExecutionWorkspace({companyId}:{companyId?:string|null}){
  const currency=useCompanyCurrency(companyId),money=(v:number)=>formatCompanyMoney(v,currency);
  const [lines,setLines]=useState<BudgetLine[]>([]);
  const [engagements,setEngagements]=useState<Engagement[]>([]);
  const [expenses,setExpenses]=useState<Expense[]>([]);
  const [year,setYear]=useState(new Date().getFullYear());
  const [tab,setTab]=useState<'setup'|'overview'|'analysis'|'forecast'|'engagements'|'expenses'>('setup');
  const [query,setQuery]=useState('');
  const [kind,setKind]=useState<Kind>('engagement');
  const [draft,setDraft]=useState<Draft>(blank());
  const [editing,setEditing]=useState<string|null>(null);
  const [modal,setModal]=useState(false);
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [notice,setNotice]=useState('');

  const load=useCallback(async()=>{
    if(!supabase||!companyId){setLines([]);setEngagements([]);setExpenses([]);return;}
    setLoading(true);
    const start=`${year}-01-01`,end=`${year}-12-31`;
    const [b,e,x]=await Promise.all([
      supabase.from('budget_lines').select('*').eq('company_id',companyId).eq('fiscal_year',year).order('code'),
      supabase.from('engagements').select('*').eq('company_id',companyId).gte('engaged_on',start).lte('engaged_on',end).order('engaged_on',{ascending:false}),
      supabase.from('expenses').select('*').eq('company_id',companyId).gte('expense_date',start).lte('expense_date',end).order('expense_date',{ascending:false})
    ]);
    const error=b.error||e.error||x.error;
    if(error)setNotice('Chargement incomplet : '+error.message);
    setLines((b.data??[]) as BudgetLine[]);
    setEngagements((e.data??[]) as Engagement[]);
    setExpenses((x.data??[]) as Expense[]);
    setLoading(false);
  },[companyId,year]);
  useEffect(()=>{void load();},[load]);

  const lineName=(id:string|null)=>lines.find(l=>l.id===id)?.label??'Non affecté';
  const approved=engagements.filter(x=>['approved','closed'].includes(x.status));
  const committed=approved.reduce((s,x)=>s+Number(x.amount),0);
  const validatedExpenses=expenses.filter(x=>['approved','closed'].includes(x.status));
  const paid=validatedExpenses.reduce((s,x)=>s+Number(x.paid_amount||0),0);
  const paidAgainstCommitments=validatedExpenses.filter(x=>x.engagement_id).reduce((s,x)=>s+Number(x.paid_amount||0),0);
  const remainingCommitments=Math.max(0,committed-paidAgainstCommitments);
  const totalBudget=lines.reduce((s,x)=>s+Number(x.revised_amount),0);
  const available=totalBudget-paid-remainingCommitments;
  const utilization=totalBudget?paid/totalBudget*100:0;
  const filteredEngagements=useMemo(()=>engagements.filter(x=>[x.reference,x.name,x.supplier_name,lineName(x.budget_line_id)].join(' ').toLowerCase().includes(query.toLowerCase())),[engagements,query,lines]);
  const filteredExpenses=useMemo(()=>expenses.filter(x=>[x.reference,x.description,x.supplier_name,lineName(x.budget_line_id)].join(' ').toLowerCase().includes(query.toLowerCase())),[expenses,query,lines]);
  const byLine=lines.map(line=>{
    const lineEng=approved.filter(x=>x.budget_line_id===line.id);
    const lineExp=validatedExpenses.filter(x=>x.budget_line_id===line.id);
    const committedAmount=lineEng.reduce((s,x)=>s+Number(x.amount),0);
    const paidAmount=lineExp.reduce((s,x)=>s+Number(x.paid_amount||0),0);
    const linkedPaid=lineExp.filter(x=>x.engagement_id).reduce((s,x)=>s+Number(x.paid_amount||0),0);
    const openCommit=Math.max(0,committedAmount-linkedPaid);
    return { ...line,committed:committedAmount,paid:paidAmount,openCommit,available:Number(line.revised_amount)-paidAmount-openCommit };
  });

  function openNew(k:Kind){setKind(k);setEditing(null);setDraft(blank());setModal(true);}
  function openEdit(k:Kind,row:Engagement|Expense){
    setKind(k);setEditing(row.id);
    if(k==='engagement'){
      const x=row as Engagement;
      setDraft({...blank(),budget_line_id:x.budget_line_id??'',reference:x.reference??'',label:x.name,amount:String(x.amount),date:x.engaged_on??today(),due_on:x.due_on??'',supplier_name:x.supplier_name??'',status:x.status,notes:x.notes??''});
    }else{
      const x=row as Expense;
      setDraft({...blank(),budget_line_id:x.budget_line_id??'',engagement_id:x.engagement_id??'',reference:x.reference??'',label:x.description,amount:String(x.amount),date:x.expense_date,supplier_name:x.supplier_name??'',status:x.status,payment_status:x.payment_status??'unpaid',paid_amount:String(x.paid_amount??0),paid_on:x.paid_on??'',payment_reference:x.payment_reference??'',notes:x.notes??''});
    }
    setModal(true);
  }
  async function save(e:FormEvent){
    e.preventDefault();if(!companyId){setNotice('Aucune entreprise active associée à cette session.');return;}if(!requireOnline('enregistrer un budget ou un engagement'))return;
    if(kind==='expense'){
      const amount=num(draft.amount), paidAmount=num(draft.paid_amount);
      if(paidAmount>amount){setNotice('Le montant payé ne peut pas dépasser le montant de la dépense.');return;}
      if(draft.payment_status==='paid'&&paidAmount!==amount){setNotice('Une dépense marquée payée doit avoir un montant payé égal au montant total.');return;}
      if(draft.payment_status==='partial'&&(paidAmount<=0||paidAmount>=amount)){setNotice('Pour un paiement partiel, le montant payé doit être supérieur à zéro et inférieur au montant total.');return;}
      if(draft.payment_status==='unpaid'&&paidAmount!==0){setNotice('Une dépense non payée doit avoir un montant payé égal à zéro.');return;}
    }
    setSaving(true);
    let saveError:{message:string}|null=null;
    const {data:actor}=await supabase!.auth.getUser();const actorId=actor.user?.id??null;const audit=kind==='engagement'?{created_by:actorId}:{submitted_by:actorId};const approval={approved_by:draft.status==='approved'?actorId:null};const common={company_id:companyId,budget_line_id:draft.budget_line_id||null,reference:draft.reference.trim()||null,supplier_name:draft.supplier_name.trim(),notes:draft.notes.trim()};
    if(kind==='engagement'){
      const payload={...common,...(editing?{}:audit),...approval,name:draft.label.trim(),amount:num(draft.amount),engaged_on:draft.date,due_on:draft.due_on||null,status:draft.status};
      const response=editing
        ? await supabase!.from('engagements').update(payload).eq('id',editing).eq('company_id',companyId)
        : await supabase!.from('engagements').insert(payload);
      saveError=response.error;
    }else{
      const payload={...common,...(editing?{}:audit),...approval,engagement_id:draft.engagement_id||null,description:draft.label.trim(),amount:num(draft.amount),expense_date:draft.date,status:draft.status,payment_status:draft.payment_status,paid_amount:num(draft.paid_amount),paid_on:draft.paid_on||null,payment_reference:draft.payment_reference.trim()};
      const response=editing
        ? await supabase!.from('expenses').update(payload).eq('id',editing).eq('company_id',companyId)
        : await supabase!.from('expenses').insert(payload);
      saveError=response.error;
    }
    if(saveError){setNotice('Enregistrement impossible : '+saveError.message);setSaving(false);return;}
    setSaving(false);setModal(false);setNotice(kind==='engagement'?'Engagement enregistré.':'Dépense enregistrée.');await load();
  }
  async function remove(k:Kind,id:string){
    if(!window.confirm('Confirmer la suppression de cet enregistrement ?'))return;
    const {error}=await supabase!.from(k==='engagement'?'engagements':'expenses').delete().eq('id',id).eq('company_id',companyId);
    if(error)setNotice('Suppression impossible : '+error.message);else{setNotice('Enregistrement supprimé.');await load();}
  }

  if(!companyId)return <section className="bx-empty"><Wallet size={26}/><h3>Aucune entreprise active</h3><p>Connectez-vous à un espace entreprise pour accéder au suivi budgétaire.</p></section>;
  return <section className="bx-workspace">
    <div className="bx-toolbar"><div><span className="bx-eyebrow">EXÉCUTION ET CONTRÔLE</span><h2>Pilotage budgétaire</h2><p>Suivez les engagements, les dépenses validées et les paiements par enveloppe.</p></div><div className="bx-actions"><select value={year} onChange={e=>setYear(Number(e.target.value))}>{[year-1,year,year+1].map(y=><option key={y} value={y}>Exercice {y}</option>)}</select><button className="bx-primary" onClick={()=>openNew('engagement')}><Plus size={15}/> Nouvel engagement</button></div></div>
    <div className="bx-kpis">
      <article><span><Wallet size={16}/> Budget révisé</span><strong>{money(totalBudget)}</strong><small>{lines.length} ligne(s) budgétaire(s)</small></article>
      <article><span><ClipboardList size={16}/> Engagements approuvés</span><strong>{money(committed)}</strong><small>{approved.length} engagement(s) · engagements validés</small></article>
      <article><span><Receipt size={16}/> Dépenses payées</span><strong>{money(paid)}</strong><small>{utilization.toFixed(1)} % du budget révisé</small><div className="bx-progress"><i style={{width:Math.min(utilization,100)+'%'}}/></div></article>
      <article><span><TrendingUp size={16}/> Disponible prévisionnel</span><strong className={available<0?'bx-negative':''}>{money(available)}</strong><small>Après paiements et engagements restant à couvrir</small></article>
    </div>
    <div className="bx-tabs"><button className={tab==='setup'?'active':''} onClick={()=>setTab('setup')}>Construction du budget</button><button className={tab==='overview'?'active':''} onClick={()=>setTab('overview')}>Synthèse par poste</button><button className={tab==='analysis'?'active':''} onClick={()=>setTab('analysis')}>Analyse des écarts</button><button className={tab==='forecast'?'active':''} onClick={()=>setTab('forecast')}>Prévisions budgétaires</button><button className={tab==='engagements'?'active':''} onClick={()=>setTab('engagements')}>Engagements <b>{engagements.length}</b></button><button className={tab==='expenses'?'active':''} onClick={()=>setTab('expenses')}>Dépenses <b>{expenses.length}</b></button><span/><button className="bx-refresh" onClick={()=>void load()}><RefreshCw size={15}/> Actualiser</button></div>
    {(tab==='engagements'||tab==='expenses')&&<div className="bx-list-tools"><div className="bx-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher une référence, un poste, un fournisseur…"/></div><button className="bx-primary" onClick={()=>openNew(tab==='engagements'?'engagement':'expense')}><Plus size={15}/> {tab==='engagements'?'Ajouter un engagement':'Ajouter une dépense'}</button></div>}
    {loading?<div className="bx-loading">Chargement des données budgétaires…</div>:tab==='setup'?<BudgetWorkspace companyId={companyId}/>:tab==='overview'?<div className="bx-card"><div className="bx-card-head"><div><h3>Exécution par ligne budgétaire</h3><p>Les engagements approuvés et les paiements sont calculés à partir des registres.</p></div><span className="bx-count">{byLine.length} poste(s)</span></div><div className="bx-table-scroll"><SmartTable columns={['Code / Poste','Centre de coûts','Budget révisé','Engagé','Payé','Engagement restant','Disponible']} rows={byLine.map(x=>({id:x.id,cells:[<><b>{x.code}</b><small>{x.label}</small></>,x.cost_center||'—',money(x.revised_amount),money(x.committed),money(x.paid),money(x.openCommit),<span className={x.available<0?'bx-negative':'bx-positive'}>{money(x.available)}</span>],values:[x.code+' '+x.label,x.cost_center,x.revised_amount,x.committed,x.paid,x.openCommit,x.available]}))} emptyLabel="Aucune ligne budgétaire pour cet exercice."/></div></div>:tab==='analysis'?<BudgetVariancePanel lines={lines} engagements={engagements} expenses={expenses} year={year} currency={currency}/>:tab==='forecast'?<ForecastingWorkspace companyId={companyId} year={year}/>:tab==='engagements'?<div className="bx-card"><div className="bx-card-head"><div><h3>Registre des engagements</h3><p>Commandes, contrats et dépenses engagées à suivre.</p></div></div><div className="bx-table-scroll"><SmartTable columns={['Référence','Libellé / Fournisseur','Ligne budgétaire','Date','Échéance','Montant','Statut','Actions']} rows={filteredEngagements.map(x=>({id:x.id,cells:[<b>{x.reference||'—'}</b>,<>{x.name}<small>{x.supplier_name||'Fournisseur non renseigné'}</small></>,lineName(x.budget_line_id),x.engaged_on||'—',x.due_on||'—',money(x.amount),<span className={'bx-status '+x.status}>{statusLabel(x.status)}</span>,<div className="bx-row-actions"><button onClick={()=>openEdit('engagement',x)} title="Modifier"><Pencil size={14}/></button><button onClick={()=>void remove('engagement',x.id)} title="Supprimer"><Trash2 size={14}/></button></div>],values:[x.reference,x.name,x.supplier_name,lineName(x.budget_line_id),x.engaged_on,x.due_on,x.amount,x.status]}))} emptyLabel="Aucun engagement pour ces critères."/>{!filteredEngagements.length&&<div className="bx-no-data">Aucun engagement enregistré pour cet exercice.</div>}</div></div>:<div className="bx-card"><div className="bx-card-head"><div><h3>Registre des dépenses</h3><p>Factures et paiements, avec rapprochement facultatif à un engagement.</p></div></div><div className="bx-table-scroll"><SmartTable columns={['Référence','Dépense / Fournisseur','Ligne budgétaire','Date','Montant','Payé','Statut','Paiement','Actions']} rows={filteredExpenses.map(x=>({id:x.id,cells:[<b>{x.reference||'—'}</b>,<>{x.description}<small>{x.supplier_name||'Fournisseur non renseigné'}</small></>,lineName(x.budget_line_id),x.expense_date,money(x.amount),money(x.paid_amount||0),<span className={'bx-status '+x.status}>{statusLabel(x.status)}</span>,<span className={'bx-payment '+x.payment_status}>{paymentLabel(x.payment_status)}</span>,<div className="bx-row-actions"><button onClick={()=>openEdit('expense',x)} title="Modifier"><Pencil size={14}/></button><button onClick={()=>void remove('expense',x.id)} title="Supprimer"><Trash2 size={14}/></button></div>],values:[x.reference,x.description,x.supplier_name,lineName(x.budget_line_id),x.expense_date,x.amount,x.paid_amount,x.status,x.payment_status]}))} emptyLabel="Aucune dépense pour ces critères."/>{!filteredExpenses.length&&<div className="bx-no-data">Aucune dépense enregistrée pour cet exercice.</div>}</div></div>}
    {notice&&<button className="bx-notice" onClick={()=>setNotice('')}>{notice} <X size={13}/></button>}
    {modal&&<div className="bx-backdrop" onClick={()=>setModal(false)}><form className="bx-modal" onSubmit={save} onClick={e=>e.stopPropagation()}><header><div><h3>{editing?'Modifier': 'Nouvel'} {kind==='engagement'?'engagement':'enregistrement de dépense'}</h3><p>Les montants sont exprimés en {currency}.</p></div><button type="button" onClick={()=>setModal(false)}><X/></button></header><div className="bx-form-grid">
      <label>Référence<input value={draft.reference} onChange={e=>setDraft({...draft,reference:e.target.value})} placeholder={kind==='engagement'?'ENG-2026-001':'DEP-2026-001'}/></label>
      <label>Poste budgétaire<select required value={draft.budget_line_id} onChange={e=>setDraft({...draft,budget_line_id:e.target.value})}><option value="">Choisir une ligne</option>{lines.map(x=><option key={x.id} value={x.id}>{x.code} · {x.label}</option>)}</select></label>
      <label className="bx-wide">{kind==='engagement'?'Objet de l’engagement':'Libellé de la dépense'}<input required value={draft.label} onChange={e=>setDraft({...draft,label:e.target.value})} placeholder="Description claire de l’opération"/></label>
      <label>Fournisseur<input value={draft.supplier_name} onChange={e=>setDraft({...draft,supplier_name:e.target.value})} placeholder="Nom du fournisseur"/></label>
      <label>Montant ({currency})<input type="number" min="0" step="1" required value={draft.amount} onChange={e=>setDraft({...draft,amount:e.target.value})}/></label>
      <label>Date<input type="date" required value={draft.date} onChange={e=>setDraft({...draft,date:e.target.value})}/></label>
      <label>Statut<select value={draft.status} onChange={e=>setDraft({...draft,status:e.target.value})}><option value="draft">Brouillon</option><option value="pending">En attente</option><option value="approved">Approuvé</option><option value="rejected">Rejeté</option><option value="closed">Clôturé</option></select></label>
      {kind==='engagement'?<label>Échéance prévue<input type="date" value={draft.due_on} onChange={e=>setDraft({...draft,due_on:e.target.value})}/></label>:<>
        <label>Engagement associé<select value={draft.engagement_id} onChange={e=>setDraft({...draft,engagement_id:e.target.value})}><option value="">Aucun</option>{engagements.filter(x=>x.status==='approved'||x.status==='closed').map(x=><option key={x.id} value={x.id}>{x.reference||x.name} · {money(x.amount)}</option>)}</select></label>
        <label>État du paiement<select value={draft.payment_status} onChange={e=>setDraft({...draft,payment_status:e.target.value})}><option value="unpaid">Non payé</option><option value="partial">Partiellement payé</option><option value="paid">Payé</option></select></label>
        <label>Montant payé ({currency})<input type="number" min="0" step="1" value={draft.paid_amount} onChange={e=>setDraft({...draft,paid_amount:e.target.value})}/></label>
        <label>Date de paiement<input type="date" value={draft.paid_on} onChange={e=>setDraft({...draft,paid_on:e.target.value})}/></label>
        <label>Référence de paiement<input value={draft.payment_reference} onChange={e=>setDraft({...draft,payment_reference:e.target.value})}/></label>
      </>}
      <label className="bx-wide">Commentaire<textarea value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})} rows={2}/></label>
    </div><footer><button type="button" className="bx-cancel" onClick={()=>setModal(false)}>Annuler</button><button className="bx-primary" disabled={saving||!supabase}><Save size={15}/>{saving?'Enregistrement…':'Enregistrer'}</button></footer></form></div>}
  </section>;
}
