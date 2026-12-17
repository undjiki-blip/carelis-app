import { useCallback, useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AlertTriangle, ArrowRight, BarChart3, CalendarDays, Download, FileDown, FileText, RefreshCw, ShieldCheck } from 'lucide-react';
import { supabase } from '../lib/supabase';
import SmartTable from '../components/SmartTable';
import './financial-reporting.css';
import {useCompanyCurrency,formatCompanyMoney} from '../lib/companyCurrency';

type BudgetLine={id:string;code:string;label:string;cost_center:string|null;fiscal_year:number;initial_amount:number;revised_amount:number};
type Engagement={id:string;reference:string|null;name:string;amount:number;engaged_on:string|null;due_on:string|null;supplier_name:string|null;status:string;budget_line_id:string|null};
type Expense={id:string;reference:string|null;description:string;amount:number;expense_date:string; supplier_name:string|null;status:string;payment_status:string;paid_amount:number;paid_on:string|null;budget_line_id:string|null;engagement_id:string|null};
type Alert={id:string;severity:'critical'|'warning'|'info';title:string;detail:string;action:string;target:string};


const dateLabel=(s:string)=>new Date(s+'T00:00:00').toLocaleDateString('fr-FR');
const approved=(s:string)=>s==='approved'||s==='closed';
const csv=(v:unknown)=>'"'+String(v??'').replace(/"/g,'""')+'"';

export function OperationalAlerts({companyId,onNavigate}:{companyId:string|null|undefined;onNavigate:(module:string)=>void}){
 const currency=useCompanyCurrency(companyId),money=(v:number)=>formatCompanyMoney(v,currency);
 const [items,setItems]=useState<Alert[]>([]),[open,setOpen]=useState(false),[loading,setLoading]=useState(false);
 const refresh=useCallback(async()=>{
  if(!supabase||!companyId){setItems([]);return;}
  setLoading(true);
  const today=new Date().toISOString().slice(0,10);
  const [b,e,x]=await Promise.all([
   supabase.from('budget_lines').select('id,code,label,revised_amount').eq('company_id',companyId),
   supabase.from('engagements').select('id,reference,name,amount,due_on,status,budget_line_id').eq('company_id',companyId),
   supabase.from('expenses').select('id,reference,description,amount,expense_date,supplier_name,status,payment_status,paid_amount,budget_line_id').eq('company_id',companyId)
  ]);
  const next:Alert[]=[];
  if(b.error||e.error||x.error) next.push({id:'data-error',severity:'critical',title:'Contrôle des données incomplet',detail:'Une source financière n’a pas pu être chargée. Vérifiez les droits et la connexion.',action:'Ouvrir le reporting',target:'reports'});
  const lines=b.data??[],eng=e.data??[],expenses=x.data??[];
  for(const line of lines){
   const budget=Number(line.revised_amount)||0,actual=expenses.filter(row=>row.budget_line_id===line.id&&approved(row.status)).reduce((sum,row)=>sum+Number(row.amount||0),0);
   if(budget>0&&actual>budget)next.push({id:'over-'+line.id,severity:'critical',title:'Dépassement budgétaire',detail:line.code+' · '+line.label+' : dépassement de '+money(actual-budget)+'.',action:'Examiner le budget',target:'budgets'});
  }
  for(const row of eng){
   if(row.status==='pending')next.push({id:'approval-'+row.id,severity:'warning',title:'Engagement en attente de validation',detail:(row.reference||row.name)+' · une décision est attendue.',action:'Traiter les engagements',target:'budgets'});
   if(approved(row.status)&&row.due_on&&row.due_on<today)next.push({id:'due-'+row.id,severity:'warning',title:'Engagement arrivé à échéance',detail:(row.reference||row.name)+' · échéance '+dateLabel(row.due_on)+'.',action:'Voir les engagements',target:'budgets'});
  }
  for(const row of expenses){
   if(approved(row.status)&&!row.budget_line_id)next.push({id:'unallocated-'+row.id,severity:'warning',title:'Dépense non imputée',detail:(row.reference||row.description)+' · affecter une ligne budgétaire.',action:'Affecter au budget',target:'budgets'});
   if(approved(row.status)&&!row.supplier_name)next.push({id:'supplier-'+row.id,severity:'warning',title:'Fournisseur non renseigné',detail:(row.reference||row.description)+' · compléter la fiche fournisseur.',action:'Vérifier les dépenses',target:'budgets'});
   if(approved(row.status)&&Number(row.paid_amount)>Number(row.amount))next.push({id:'payment-'+row.id,severity:'critical',title:'Incohérence de paiement',detail:(row.reference||row.description)+' · montant payé supérieur au montant de la dépense.',action:'Corriger la dépense',target:'budgets'});
  }
  if(!lines.length)next.push({id:'no-budget',severity:'info',title:'Aucun budget disponible',detail:'Créez les lignes budgétaires avant de produire une analyse complète.',action:'Créer un budget',target:'budgets'});
  if(!next.length)next.push({id:'healthy',severity:'info',title:'Aucune anomalie détectée',detail:'Les contrôles financiers exécutés ne signalent pas d’alerte.',action:'Consulter les rapports',target:'reports'});
  setItems(next);setLoading(false);
 },[companyId]);
 useEffect(()=>{void refresh()},[refresh]);
 const count=items.filter(x=>x.severity!=='info').length;
 return <div className="carelis-alerts">
  <button className="carelis-alert-trigger" onClick={()=>setOpen(v=>!v)} aria-expanded={open}><AlertTriangle size={15}/><span>Alertes & actions</span><b>{count}</b></button>
  {open&&<div className="carelis-alert-pop">
   <div className="carelis-alert-head"><div><b>Centre de vigilance</b><small>Contrôles de données et actions à effectuer</small></div><button onClick={()=>void refresh()} title="Actualiser"><RefreshCw size={14}/></button></div>
   {loading?<p className="carelis-alert-empty">Actualisation des contrôles…</p>:items.map(a=><article key={a.id} className={'carelis-alert-item '+a.severity}><span className="carelis-alert-icon">{a.severity==='critical'?'!':a.severity==='warning'?'⚠':'i'}</span><div><b>{a.title}</b><p>{a.detail}</p><button onClick={()=>{onNavigate(a.target);setOpen(false)}}>{a.action}<ArrowRight size={12}/></button></div></article>)}
   <small className="carelis-alert-note">Les contrôles s’appuient sur les données accessibles de l’espace actif. Les autres modules recevront leurs règles dès leur connexion à leurs registres métier.</small>
  </div>}
 </div>;
}

export default function FinancialReportsWorkspace({companyId}:{companyId:string|null|undefined}){
 const currency=useCompanyCurrency(companyId),money=(v:number)=>formatCompanyMoney(v,currency);
 const [companyName,setCompanyName]=useState('Organisation');
 const [lines,setLines]=useState<BudgetLine[]>([]),[engagements,setEngagements]=useState<Engagement[]>([]),[expenses,setExpenses]=useState<Expense[]>([]);
 const [year,setYear]=useState(new Date().getFullYear()),[report,setReport]=useState('executive'),[start,setStart]=useState(new Date(new Date().getFullYear(),0,1).toISOString().slice(0,10)),[end,setEnd]=useState(new Date().toISOString().slice(0,10));
 const [loading,setLoading]=useState(false),[notice,setNotice]=useState('');
 const load=useCallback(async()=>{
  if(!supabase||!companyId){setLines([]);setEngagements([]);setExpenses([]);return;}
  setLoading(true);
  const [c,b,e,x]=await Promise.all([
   supabase.from('companies').select('name,legal_name,currency').eq('id',companyId).maybeSingle(),
   supabase.from('budget_lines').select('id,code,label,cost_center,fiscal_year,initial_amount,revised_amount').eq('company_id',companyId).eq('fiscal_year',year).order('code'),
   supabase.from('engagements').select('id,reference,name,amount,engaged_on,due_on,supplier_name,status,budget_line_id').eq('company_id',companyId).gte('engaged_on',start).lte('engaged_on',end),
   supabase.from('expenses').select('id,reference,description,amount,expense_date,supplier_name,status,payment_status,paid_amount,paid_on,budget_line_id,engagement_id').eq('company_id',companyId).gte('expense_date',start).lte('expense_date',end).order('expense_date')
  ]);
  const error=b.error||e.error||x.error||c.error;
  if(error)setNotice('Certaines données n’ont pas pu être chargées : '+error.message);
  setCompanyName(c.data?.legal_name||c.data?.name||'Organisation');
  setLines((b.data??[]) as BudgetLine[]);setEngagements((e.data??[]) as Engagement[]);setExpenses((x.data??[]) as Expense[]);
  setLoading(false);
 },[companyId,year,start,end]);
 useEffect(()=>{void load()},[load]);
 const validExpenses=useMemo(()=>expenses.filter(x=>approved(x.status)),[expenses]);
 const validEngagements=useMemo(()=>engagements.filter(x=>approved(x.status)),[engagements]);
 const budget=lines.reduce((s,x)=>s+Number(x.revised_amount||0),0);
 const spent=validExpenses.reduce((s,x)=>s+Number(x.amount||0),0);
 const paid=validExpenses.reduce((s,x)=>s+Number(x.paid_amount||0),0);
 const committed=validEngagements.reduce((s,x)=>s+Number(x.amount||0),0);
 const variance=budget-spent;
 const byCost=useMemo(()=>{const m=new Map<string,{budget:number;spent:number;paid:number;engaged:number;count:number}>();for(const line of lines){const k=line.cost_center||'Non affecté';const v=m.get(k)||{budget:0,spent:0,paid:0,engaged:0,count:0};v.budget+=Number(line.revised_amount||0);v.count++;m.set(k,v)}for(const exp of validExpenses){const k=lines.find(l=>l.id===exp.budget_line_id)?.cost_center||'Non affecté';const v=m.get(k)||{budget:0,spent:0,paid:0,engaged:0,count:0};v.spent+=Number(exp.amount||0);v.paid+=Number(exp.paid_amount||0);m.set(k,v)}for(const eng of validEngagements){const k=lines.find(l=>l.id===eng.budget_line_id)?.cost_center||'Non affecté';const v=m.get(k)||{budget:0,spent:0,paid:0,engaged:0,count:0};v.engaged+=Number(eng.amount||0);m.set(k,v)}return [...m.entries()].map(([name,v])=>({name,...v,variance:v.budget-v.spent})).sort((a,b)=>b.spent-a.spent)},[lines,validExpenses,validEngagements]);
 const bySupplier=useMemo(()=>{const m=new Map<string,{spent:number;paid:number;count:number}>();for(const x of validExpenses){const k=x.supplier_name||'Non renseigné';const v=m.get(k)||{spent:0,paid:0,count:0};v.spent+=Number(x.amount||0);v.paid+=Number(x.paid_amount||0);v.count++;m.set(k,v)}return [...m.entries()].map(([name,v])=>({name,...v})).sort((a,b)=>b.spent-a.spent)},[validExpenses]);
 const monthly=useMemo(()=>Array.from({length:12},(_,i)=>{const key=String(i+1).padStart(2,'0');const rows=validExpenses.filter(x=>x.expense_date?.slice(0,7)===year+'-'+key);return {month:new Date(year,i,1).toLocaleDateString('fr-FR',{month:'long'}),amount:rows.reduce((s,x)=>s+Number(x.amount||0),0),paid:rows.reduce((s,x)=>s+Number(x.paid_amount||0),0),count:rows.length}}),[validExpenses,year]);
 const title=report==='executive'?'Rapport exécutif financier':report==='cost'?'Analyse par centre de coûts':report==='supplier'?'Exposition fournisseurs':report==='monthly'?'Performance mensuelle':'Registre des dépenses';
 const rows=report==='cost'?byCost.map(x=>[x.name,money(x.budget),money(x.spent),money(x.variance),money(x.engaged)]):report==='supplier'?bySupplier.map(x=>[x.name,money(x.spent),money(x.paid),String(x.count)]):report==='monthly'?monthly.map(x=>[x.month,money(x.amount),money(x.paid),String(x.count)]):validExpenses.map(x=>[x.reference||'—',dateLabel(x.expense_date),x.description,x.supplier_name||'Non renseigné',money(x.amount),money(x.paid_amount)]);
 const columns=report==='cost'?['Centre de coûts','Budget révisé','Dépenses validées','Écart','Engagements']:report==='supplier'?['Fournisseur','Dépenses validées','Paiements','Opérations']:report==='monthly'?['Période','Dépenses validées','Paiements','Opérations']:['Référence','Date','Libellé','Fournisseur','Montant','Payé'];
 function exportCsv(){const data=[columns,...rows];const body='\uFEFF'+data.map(r=>r.map(csv).join(';')).join('\n');const url=URL.createObjectURL(new Blob([body],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='carelis-'+report+'-'+year+'.csv';a.click();URL.revokeObjectURL(url)}
 function exportPdf(){
  const doc=new jsPDF({orientation:report==='ledger'||report==='cost'?'landscape':'portrait',unit:'mm',format:'a4'});
  const pageW=doc.internal.pageSize.getWidth(),pageH=doc.internal.pageSize.getHeight();
  const navy:[number,number,number]=[24,42,67],gold:[number,number,number]=[207,151,43],muted:[number,number,number]=[104,117,136];
  const docRef='CR-'+year+'-'+Date.now().toString().slice(-6);
  const drawHeader=(page:number)=>{doc.setFillColor(24,42,67);doc.rect(0,0,pageW,31,'F');doc.setFillColor(207,151,43);doc.rect(14,9,8,8,'F');doc.setFillColor(255,255,255);doc.rect(18,13,8,8,'F');doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(17);doc.text('carelis',30,17);doc.setFontSize(7);doc.setFont('helvetica','normal');doc.text('FINANCIAL PERFORMANCE & CONTROL',30,23);doc.setFontSize(8);doc.text(companyName.toUpperCase().slice(0,65),pageW-14,14,{align:'right'});doc.setTextColor(45,58,77);doc.setFont('helvetica','bold');doc.setFontSize(16);doc.text(title,14,43);doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(104,117,136);doc.text('Période : '+dateLabel(start)+' au '+dateLabel(end)+'  |  Exercice : '+year,14,49);doc.text('Référence : '+docRef,14,54);doc.setDrawColor(225,230,236);doc.line(14,59,pageW-14,59);};
  const drawFooter=(page:number,total:number)=>{doc.setDrawColor(220,225,232);doc.line(14,pageH-15,pageW-14,pageH-15);doc.setFont('helvetica','normal');doc.setFontSize(7);doc.setTextColor(104,117,136);doc.text('CONFIDENTIEL · Document de gestion interne · Généré par Carelis',14,pageH-10);doc.text('Page '+page+' / '+total,pageW-14,pageH-10,{align:'right'});};
  drawHeader(1);
  let y=66;
  if(report==='executive'){
   const cards=[['BUDGET RÉVISÉ',money(budget)],['DÉPENSES VALIDÉES',money(spent)],['PAIEMENTS',money(paid)],['ÉCART BUDGÉTAIRE',money(variance)]];
   const gap=5,w=(pageW-28-gap*3)/4;
   cards.forEach((c,i)=>{const x=14+i*(w+gap);doc.setFillColor(246,248,251);doc.roundedRect(x,y,w,19,2,2,'F');doc.setTextColor(104,117,136);doc.setFontSize(6);doc.text(c[0],x+3,y+6);doc.setTextColor(24,42,67);doc.setFont('helvetica','bold');doc.setFontSize(8);doc.text(c[1],x+3,y+13);});
   y+=28;doc.setTextColor(24,42,67);doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('Synthèse de gestion',14,y);y+=6;doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(104,117,136);
   const summary=['Taux de consommation budgétaire : '+(budget?((spent/budget)*100).toFixed(1):'0.0')+' %','Engagements approuvés : '+money(committed),'Nombre de dépenses validées : '+validExpenses.length,'Nombre de lignes budgétaires : '+lines.length,'Écart favorable / défavorable : '+(variance>=0?'favorable ':'défavorable ')+money(Math.abs(variance))];
   summary.forEach(t=>{doc.text('• '+t,16,y);y+=6});
   y+=4;doc.setTextColor(24,42,67);doc.setFont('helvetica','bold');doc.setFontSize(10);doc.text('Performance par centre de coûts',14,y);y+=3;
   autoTable(doc,{startY:y+2,head:[['Centre de coûts','Budget révisé','Dépenses','Écart','Engagements']],body:byCost.map(x=>[x.name,money(x.budget),money(x.spent),money(x.variance),money(x.engaged)]),theme:'grid',styles:{font:'helvetica',fontSize:7,cellPadding:2.5,textColor:[55,67,84],lineColor:[228,232,238]},headStyles:{fillColor:navy,textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:[248,249,251]},margin:{left:14,right:14,top:65,bottom:20},didDrawPage:(d)=>{drawHeader(d.pageNumber);}});
  }else{
   autoTable(doc,{startY:y,head:[columns],body:rows.length?rows:[['Aucune donnée sur la période']],theme:'grid',styles:{font:'helvetica',fontSize:report==='ledger'?6.5:8,cellPadding:2.6,textColor:[55,67,84],lineColor:[228,232,238]},headStyles:{fillColor:navy,textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:[248,249,251]},margin:{left:14,right:14,top:65,bottom:20},didDrawPage:(d)=>{drawHeader(d.pageNumber);}});
  }
  const total=doc.getNumberOfPages();for(let p=1;p<=total;p++){doc.setPage(p);drawFooter(p,total)}
  doc.save('Carelis_'+report+'_'+year+'.pdf');
 }
 if(!companyId)return <section className="fr-empty"><FileText size={26}/><h3>Aucun espace entreprise actif</h3><p>Connectez-vous à votre organisation pour générer des rapports financiers.</p></section>;
 return <section className="fr-workspace">
  <div className="fr-intro"><div><span>FINANCE · ANALYSE & RESTITUTION</span><h2>Reporting financier</h2><p>Des rapports structurés pour les directions financières, les contrôleurs de gestion et les décideurs.</p></div><button onClick={()=>void load()}><RefreshCw size={15}/> Actualiser</button></div>
  <div className="fr-filters"><label>Type de rapport<select value={report} onChange={e=>setReport(e.target.value)}><option value="executive">Rapport exécutif</option><option value="cost">Analyse par centre de coûts</option><option value="supplier">Exposition fournisseurs</option><option value="monthly">Performance mensuelle</option><option value="ledger">Registre détaillé des dépenses</option></select></label><label>Exercice<select value={year} onChange={e=>{const selectedYear=Number(e.target.value);setYear(selectedYear);setStart(selectedYear+'-01-01');setEnd(selectedYear+'-12-31')}}>{[year-1,year,year+1].map(y=><option key={y}>{y}</option>)}</select></label><label>Du<input type="date" value={start} onChange={e=>setStart(e.target.value)}/></label><label>Au<input type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label></div>
  <div className="fr-actions"><button onClick={exportCsv}><Download size={15}/> Exporter CSV</button><button className="primary" onClick={exportPdf}><FileDown size={15}/> Générer le rapport PDF</button></div>
  <div className="fr-kpis"><article><small>Budget révisé</small><b>{money(budget)}</b><span>{lines.length} postes</span></article><article><small>Dépenses validées</small><b>{money(spent)}</b><span>{validExpenses.length} opérations</span></article><article><small>Montants payés</small><b>{money(paid)}</b><span>Suivi de trésorerie</span></article><article><small>Engagements approuvés</small><b>{money(committed)}</b><span>{validEngagements.length} engagements</span></article></div>
  <div className="fr-report-sheet"><div className="fr-sheet-head"><div className="fr-mark"><i/><b/></div><div><b>CARELIS</b><small>FINANCIAL PERFORMANCE & CONTROL</small></div><span>CONFIDENTIEL</span></div><div className="fr-sheet-title"><small>{companyName.toUpperCase()} · {year}</small><h3>{title}</h3><p>Période du {dateLabel(start)} au {dateLabel(end)} · Devise : {currency}</p></div>
   {loading?<div className="fr-empty">Chargement des données…</div>:<><div className="fr-table-wrap"><SmartTable columns={columns} rows={rows.map((r,i)=>({id:String(i),cells:r,values:r.map(v=>String(v??''))}))} emptyLabel="Aucune donnée validée pour cette sélection."/></div><div className="fr-sheet-note"><ShieldCheck size={15}/><span>Les chiffres présentés proviennent des registres Carelis et des écritures validées. Les engagements et les paiements sont présentés séparément pour éviter tout double comptage.</span></div></>}
   <div className="fr-sheet-footer"><span>CARELIS · RAPPORT DE GESTION</span><span>DOCUMENT CONFIDENTIEL · {year}</span></div>
  </div>
  {notice&&<p className="fr-notice">{notice}</p>}
  <div className="fr-disclaimer"><BarChart3 size={16}/><span><b>Règles de restitution</b> Seules les dépenses et les engagements approuvés ou clôturés sont intégrés. Les exports reflètent les données présentes dans la base au moment de leur génération.</span></div>
 </section>;
}
