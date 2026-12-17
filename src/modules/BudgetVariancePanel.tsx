import { useMemo } from 'react';
import {formatCompanyMoney} from '../lib/companyCurrency';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { applyCarelisPageChrome } from '../lib/pdfBranding';
import SmartTable from '../components/SmartTable';
import { Download, FileDown, TrendingUp, TrendingDown, Wallet, ClipboardCheck } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

type LineItem = { id:string; code:string; label:string; revised_amount:number; initial_amount:number };
type Engagement = { id:string; budget_line_id:string|null; amount:number; engaged_on:string|null; status:string };
type Expense = { id:string; budget_line_id:string|null; engagement_id:string|null; amount:number; expense_date:string; paid_amount:number; paid_on:string|null; status:string };
type MonthRow = { key:string; month:string; budget:number; actual:number; paid:number; committed:number; variance:number; rate:number };
const MONTHS=['Jan','Fév','Mar','Avr','Mai','Juin','Juil','Août','Sep','Oct','Nov','Déc'];
const valid=(s:string)=>s==='approved'||s==='closed';
const amount=(n:number)=>Number(n)||0;

const csvCell=(v:string|number)=>'"'+String(v??'').replace(/"/g,'""')+'"';

export default function BudgetVariancePanel({lines,engagements,expenses,year,currency='XAF'}:{lines:LineItem[];engagements:Engagement[];expenses:Expense[];year:number;currency?:string}){
  const money=(n:number)=>formatCompanyMoney(n,currency);
  const analysis=useMemo(()=>{
    const approvedExpenses=expenses.filter(x=>valid(x.status));
    const approvedEngagements=engagements.filter(x=>valid(x.status));
    const annualBudget=lines.reduce((s,x)=>s+amount(x.revised_amount),0);
    const today=new Date().toISOString().slice(0,10);
    const currentYear=new Date().getFullYear();
    const cutoff=year<currentYear?`${year}-12-31`:year===currentYear?today:`${year}-01-01`;
    const elapsed=year<currentYear?12:year===currentYear?new Date().getMonth()+1:0;
    const months:MonthRow[]=MONTHS.map((month,i)=>{
      const key=`${year}-${String(i+1).padStart(2,'0')}`;
      const actual=approvedExpenses.filter(x=>x.expense_date?.slice(0,7)===key).reduce((s,x)=>s+amount(x.amount),0);
      const paid=approvedExpenses.filter(x=>x.paid_on?.slice(0,7)===key).reduce((s,x)=>s+amount(x.paid_amount),0);
      const committed=approvedEngagements.filter(x=>x.engaged_on?.slice(0,7)===key).reduce((s,x)=>s+amount(x.amount),0);
      const budget=annualBudget/12;
      return {key,month,budget,actual,paid,committed,variance:budget-actual,rate:budget?actual/budget*100:0};
    });
    const actualYtd=approvedExpenses.filter(x=>x.expense_date<=cutoff).reduce((s,x)=>s+amount(x.amount),0);
    const paidYtd=approvedExpenses.filter(x=>x.paid_on&&x.paid_on<=cutoff).reduce((s,x)=>s+amount(x.paid_amount),0);
    const coveredByExpenses=new Map<string,number>();
    for(const expense of approvedExpenses){if(expense.engagement_id)coveredByExpenses.set(expense.engagement_id,(coveredByExpenses.get(expense.engagement_id)||0)+amount(expense.amount));}
    const openCommitments=approvedEngagements.reduce((s,x)=>s+Math.max(0,amount(x.amount)-(coveredByExpenses.get(x.id)||0)),0);
    const runRate=elapsed?actualYtd/elapsed*12:0;
    const committedForecast=actualYtd+openCommitments;
    const forecast=elapsed?Math.max(runRate,committedForecast):0;
    const varianceForecast=annualBudget-forecast;
    return {months,annualBudget,actualYtd,paidYtd,openCommitments,runRate,forecast,varianceForecast,elapsed};
  },[lines,engagements,expenses,year]);

  function exportCsv(){
    const rows=[['Mois','Budget mensuel estimé ('+currency+')','Dépenses validées ('+currency+')','Écart favorable ('+currency+')','Taux de consommation (%)','Engagements approuvés ('+currency+')','Paiements ('+currency+')'],...analysis.months.map(x=>[x.month,Math.round(x.budget),Math.round(x.actual),Math.round(x.variance),x.rate.toFixed(1),Math.round(x.committed),Math.round(x.paid)])];
    const csv='\uFEFF'+rows.map(row=>row.map(csvCell).join(';')).join('\n');
    const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8;'}));
    const link=document.createElement('a');link.href=url;link.download=`carelis-analyse-budgetaire-${year}.csv`;link.click();URL.revokeObjectURL(url);
  }

  function exportPdf(){
    const doc=new jsPDF({orientation:'landscape',unit:'mm',format:'a4'});
    doc.setTextColor(35,51,74);doc.setFont('helvetica','bold');doc.setFontSize(10);
    doc.text('Synthèse de l’exécution budgétaire',14,66);
    doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(100,113,132);
    doc.text('Budget révisé : '+money(analysis.annualBudget)+'   Dépenses validées : '+money(analysis.actualYtd)+'   Engagements ouverts : '+money(analysis.openCommitments),14,73);
    autoTable(doc,{startY:80,head:[['Mois','Budget estimé','Dépenses validées','Écart','Consommation','Engagements','Paiements']],body:analysis.months.map(x=>[x.month,money(x.budget),money(x.actual),money(x.variance),x.rate.toFixed(1)+' %',money(x.committed),money(x.paid)]),theme:'grid',styles:{font:'helvetica',fontSize:7,cellPadding:2.5,textColor:[55,67,84],lineColor:[228,232,238]},headStyles:{fillColor:[24,42,67],textColor:255,fontStyle:'bold'},alternateRowStyles:{fillColor:[248,249,251]},margin:{left:14,right:14,top:65,bottom:20}});
    applyCarelisPageChrome(doc,{title:'Analyse des écarts & prévisions',period:'Exercice '+year,reference:'BUD-'+year+'-'+Date.now().toString().slice(-6)});
    doc.save('Carelis_analyse_budgetaire_'+year+'.pdf');
  }

  return <div className="bva-workspace">
    <div className="bva-heading"><div><h3>Analyse des écarts & prévisions</h3><p>Lecture mensuelle de l’exécution et estimation de l’atterrissage budgétaire.</p></div><div className="bva-actions"><button onClick={exportCsv}><Download size={15}/> Exporter CSV</button><button onClick={exportPdf}><FileDown size={15}/> Générer PDF</button></div></div>
    <div className="bva-method"><b>Méthode de calcul :</b> le budget annuel révisé est réparti à parts égales sur 12 mois, faute de ventilation mensuelle saisie. Les écarts comparent ce budget mensuel estimé aux dépenses approuvées. La prévision retient la valeur la plus élevée entre la tendance annuelle et les dépenses constatées augmentées des engagements encore non couverts.</div>
    <div className="bva-kpis">
      <article><span><Wallet size={16}/> Budget révisé annuel</span><strong>{money(analysis.annualBudget)}</strong><small>Base de comparaison · {year}</small></article>
      <article><span><TrendingUp size={16}/> Dépenses validées à date</span><strong>{money(analysis.actualYtd)}</strong><small>{analysis.elapsed} mois pris en compte</small></article>
      <article><span><ClipboardCheck size={16}/> Engagements restant à couvrir</span><strong>{money(analysis.openCommitments)}</strong><small>Après déduction des dépenses liées</small></article>
      <article><span>{analysis.varianceForecast<0?<TrendingDown size={16}/>:<TrendingUp size={16}/>} Atterrissage prévisionnel</span><strong className={analysis.varianceForecast<0?'bva-negative':''}>{money(analysis.forecast)}</strong><small className={analysis.varianceForecast<0?'bva-negative':''}>{analysis.varianceForecast<0?'Dépassement estimé : ':'Marge estimée : '}{money(Math.abs(analysis.varianceForecast))}</small></article>
    </div>
    <div className="bva-card">
      <div className="bva-card-head"><div><h4>Budget mensuel vs dépenses validées</h4><p>Montants en {currency} · comparaison mensuelle</p></div></div>
      <div className="bva-chart"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={analysis.months} margin={{top:10,right:12,left:8,bottom:0}}><CartesianGrid strokeDasharray="3 3" vertical={false}/><XAxis dataKey="month" tick={{fontSize:11}}/><YAxis tick={{fontSize:10}} tickFormatter={(v)=>v>=1000000?`${(v/1000000).toFixed(0)} M`:String(v)}/><Tooltip formatter={(v:any)=>money(Number(v)||0)}/><Bar dataKey="budget" name="Budget estimé" fill="#d9e0e9" radius={[4,4,0,0]}/><Line dataKey="actual" name="Dépenses validées" stroke="#d89b25" strokeWidth={2.5} dot={{r:3}}/></ComposedChart></ResponsiveContainer></div>
      <div className="bva-legend"><span><i className="bva-dot budget"/> Budget mensuel estimé</span><span><i className="bva-dot actual"/> Dépenses validées</span></div>
    </div>
    <div className="bva-card">
      <div className="bva-card-head"><div><h4>Détail mensuel des écarts</h4><p>Un écart positif indique une consommation inférieure au budget estimé.</p></div></div>
      <SmartTable columns={['Mois','Budget estimé','Dépenses validées','Écart','Consommation','Engagements','Payé']} rows={analysis.months.map(x=>({id:x.key,cells:[<b>{x.month}</b>,money(x.budget),money(x.actual),<span className={x.variance<0?'bva-negative':'bva-positive'}>{x.variance<0?'−':''}{money(Math.abs(x.variance))}</span>,<span className={'bva-rate '+(x.rate>100?'over':'')}>{x.rate.toFixed(1)} %</span>,money(x.committed),money(x.paid)],values:[x.month,x.budget,x.actual,x.variance,x.rate,x.committed,x.paid]}))} emptyLabel="Aucune donnée mensuelle."/>
    </div>
    <div className="bva-footnote">Les engagements sont rapprochés des dépenses approuvées associées par identifiant. Les paiements sont suivis séparément et ne sont pas additionnés aux dépenses pour calculer la consommation, afin d’éviter un double comptage. Prévision indicative : elle suppose que la tendance observée reste représentative de la fin d’exercice.</div>
  </div>;
}
