import{useMemo,useState,type FormEvent}from'react';
import{Activity,Calculator,Download,Save,TrendingUp,AlertTriangle}from'lucide-react';
import{supabase}from'../lib/supabase';
import{requireOnline}from'../lib/offlineSync';
import{useCompanyCurrency,formatCompanyMoney}from'../lib/companyCurrency';
import'./forecasting.css';

type Method='moving_average'|'weighted_moving_average'|'exponential_smoothing'|'linear_trend'|'seasonal_naive';
type Scenario='base'|'optimistic'|'pessimistic'|'stress';
const methods:[Method,string,string][]=[
 ['moving_average','Moyenne mobile','Moyenne des trois derniers mois'],
 ['weighted_moving_average','Moyenne mobile pondérée','Pondère davantage les mois récents'],
 ['exponential_smoothing','Lissage exponentiel','Réagit aux variations récentes'],
 ['linear_trend','Tendance linéaire','Prolonge la tendance observée'],
 ['seasonal_naive','Saisonnalité annuelle','Reprend le niveau du même mois de l’année précédente']
];
function forecast(values:number[],method:Method,horizon:number,alpha:number){
 const n=values.length;if(!n)return[];
 if(method==='moving_average'){const w=values.slice(-Math.min(3,n));return Array.from({length:horizon},()=>w.reduce((s,v)=>s+v,0)/w.length)}
 if(method==='weighted_moving_average'){const w=values.slice(-Math.min(3,n)),weights=w.map((_,i)=>i+1),d=weights.reduce((s,v)=>s+v,0),v=w.reduce((s,x,i)=>s+x*weights[i],0)/d;return Array(horizon).fill(v)}
 if(method==='exponential_smoothing'){let level=values[0];for(let i=1;i<n;i++)level=alpha*values[i]+(1-alpha)*level;return Array(horizon).fill(level)}
 if(method==='seasonal_naive'){if(n<12)return[];return Array.from({length:horizon},(_,i)=>values[n-12+(i%12)])}
 const xs=values.map((_,i)=>i),mx=(n-1)/2,my=values.reduce((s,v)=>s+v,0)/n,den=xs.reduce((s,x)=>s+(x-mx)**2,0),slope=den?xs.reduce((s,x,i)=>s+(x-mx)*(values[i]-my),0)/den:0;
 return Array.from({length:horizon},(_,i)=>my+slope*(n+i-mx));
}
const round=(v:number)=>Math.max(0,Number(v.toFixed(2)));
function backtest(values:number[],method:Method,alpha:number){
 const errors:number[]=[];const pct:number[]=[];
 for(let i=3;i<values.length;i++){const prediction=forecast(values.slice(0,i),method,1,alpha)[0];if(!Number.isFinite(prediction))continue;const error=Math.abs(values[i]-prediction);errors.push(error);if(values[i]!==0)pct.push(error/Math.abs(values[i])*100)}
 return{mae:errors.length?errors.reduce((s,v)=>s+v,0)/errors.length:null,mape:pct.length?pct.reduce((s,v)=>s+v,0)/pct.length:null,count:errors.length};
}
export default function ForecastingWorkspace({companyId,year}:{companyId:string|null|undefined;year:number}){
 const currency=useCompanyCurrency(companyId),money=(v:number)=>formatCompanyMoney(v,currency);
 const[method,setMethod]=useState<Method>('moving_average'),[series,setSeries]=useState(''),[alpha,setAlpha]=useState(.35),[scenario,setScenario]=useState<Scenario>('base'),[change,setChange]=useState(5),[assumptions,setAssumptions]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[budget,setBudget]=useState(0),[actualYtd,setActualYtd]=useState(0);
 const values=useMemo(()=>series.split(/[;,\n]/).map(x=>x.trim()).filter(x=>x.length>0).map(Number).filter(x=>Number.isFinite(x)&&x>=0),[series]);
 const elapsed=year<new Date().getFullYear()?12:year===new Date().getFullYear()?new Date().getMonth()+1:0;
 const horizon=Math.max(0,12-elapsed);
 const factor=scenario==='optimistic'?1-Math.abs(change)/100:scenario==='pessimistic'?1+Math.abs(change)/100:scenario==='stress'?1+Math.abs(change*2)/100:1;
 const raw=useMemo(()=>forecast(values,method,horizon,alpha),[values,method,horizon,alpha]);
 const projections=raw.map(v=>round(v*factor)),projectedRemaining=projections.reduce((s,v)=>s+v,0),landing=actualYtd+projectedRemaining,variance=budget-landing;
 const metrics=useMemo(()=>backtest(values,method,alpha),[values,method,alpha]);
 const fmt=(v:number)=>money(v);
 const load=async()=>{if(!supabase||!companyId||!requireOnline('charger les dépenses historiques'))return;setBusy(true);setNotice('');
  const futureYear=year>new Date().getFullYear(),historyYear=futureYear?year-1:year;
  const start=historyYear+'-01-01',end=historyYear+'-12-31';
  const[b,e]=await Promise.all([
   supabase.from('budget_lines').select('revised_amount').eq('company_id',companyId).eq('fiscal_year',year),
   supabase.from('expenses').select('expense_date,amount,status').eq('company_id',companyId).gte('expense_date',start).lte('expense_date',end).in('status',['approved','closed']).order('expense_date')
  ]);
  if(b.error||e.error){setNotice('Chargement impossible : '+(b.error?.message||e.error?.message));setBusy(false);return}
  const total=(b.data||[]).reduce((s:any,x:any)=>s+Number(x.revised_amount||0),0);
  const grouped=new Map<string,number>();for(const x of e.data||[]){const month=String(x.expense_date||'').slice(0,7);if(month)grouped.set(month,(grouped.get(month)||0)+Number(x.amount||0))}
  const monthCount=futureYear?12:Math.max(0,elapsed);const months=Array.from({length:monthCount},(_,i)=>{const key=historyYear+'-'+String(i+1).padStart(2,'0');return grouped.get(key)||0});
  setBudget(total);setActualYtd(futureYear?0:months.reduce((s,v)=>s+v,0));setSeries(months.join(', '));
  setNotice(months.length+' mois historiques chargés'+(futureYear?' depuis l’exercice précédent':' pour cet exercice')+'. Les mois sans dépense sont conservés à zéro.');setBusy(false);
 };
 const save=async(e:FormEvent)=>{e.preventDefault();if(!supabase||!companyId||!requireOnline('enregistrer la prévision budgétaire'))return;if(values.length<3){setNotice('Il faut au moins trois mois historiques.');return}if(method==='seasonal_naive'&&values.length<12){setNotice('La méthode saisonnière nécessite douze mois historiques.');return}
  setBusy(true);const r=await supabase.from('forecast_runs').insert({company_id:companyId,module_key:'budget',metric_key:'expenses',method,scenario,horizon,granularity:'month',input_series:values,forecast_values:projections,assumptions,accuracy_metrics:{alpha,scenario_change_percent:change,mae:metrics.mae,mape:metrics.mape,backtest_periods:metrics.count,budget_amount:budget,actual_ytd:actualYtd,projected_landing:landing,variance}});
  setBusy(false);setNotice(r.error?'Prévision non enregistrée : '+r.error.message:'Prévision budgétaire enregistrée dans l’historique.');
 };
 const exportCsv=()=>{const rows=[['Période','Dépenses projetées ('+currency+')'],...projections.map((v,i)=>['M+'+(i+1),String(v)])];const blob=new Blob(['\uFEFF'+rows.map(r=>r.join(';')).join('\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='carelis-prevision-budgetaire-'+year+'.csv';a.click();URL.revokeObjectURL(url)};
 return <div className="fc-workspace"><section className="fc-intro"><div><small>BUDGET · ANTICIPATION DES DÉPENSES</small><h2><TrendingUp size={20}/> Prévisions budgétaires</h2><p>Projetez les dépenses à partir des réalisations validées, comparez l’atterrissage au budget révisé et testez des hypothèses. Les méthodes sont intégrées au suivi budgétaire. {horizon===0?'Cet exercice est terminé : sélectionnez l’exercice suivant pour projeter les dépenses à venir.':''}</p></div><button className="fc-secondary" onClick={()=>void load()} disabled={busy}>Charger les données de l’exercice {year}</button></section>
 <div className="fc-kpi-grid"><article className="fc-panel"><small>Budget révisé</small><b>{fmt(budget)}</b></article><article className="fc-panel"><small>Dépenses validées à date</small><b>{fmt(actualYtd)}</b></article><article className="fc-panel"><small>Atterrissage estimé</small><b>{fmt(landing)}</b></article><article className="fc-panel"><small>{variance<0?'Dépassement potentiel':'Marge budgétaire estimée'}</small><b className={variance<0?'fc-negative':''}>{fmt(Math.abs(variance))}</b></article></div>
 <div className="fc-grid"><section className="fc-panel"><h3><Calculator size={16}/> Paramètres de prévision</h3><form className="fc-form" onSubmit={save}>
 <label>Méthode<select value={method} onChange={e=>setMethod(e.target.value as Method)}>{methods.map(([v,l])=><option value={v} key={v}>{l}</option>)}</select></label>
 <label>Scénario<select value={scenario} onChange={e=>setScenario(e.target.value as Scenario)}><option value="base">Central</option><option value="optimistic">Maîtrise des dépenses</option><option value="pessimistic">Hausse des dépenses</option><option value="stress">Stress budgétaire</option></select></label>
 <label>Variation scénario (%)<input type="number" step=".1" min="0" max="100" value={change} onChange={e=>setChange(Number(e.target.value))}/></label>
 {method==='exponential_smoothing'&&<label>Coefficient alpha<input type="number" min=".01" max="1" step=".01" value={alpha} onChange={e=>setAlpha(Number(e.target.value))}/></label>}
 <label className="fc-wide">Historique mensuel des dépenses validées (du mois le plus ancien au plus récent)<textarea rows={4} value={series} onChange={e=>{setSeries(e.target.value)}} placeholder="Ex. 125000, 132000, 118000…"/></label>
 {method==='seasonal_naive'&&<p className="fc-wide fc-disclaimer">La méthode saisonnière exige au moins 12 mois consécutifs. Elle reprend le montant observé au même mois de l’année précédente.</p>}
 <label className="fc-wide">Hypothèses de gestion<textarea rows={2} value={assumptions} onChange={e=>setAssumptions(e.target.value)} placeholder="Inflation, contrats à venir, économies prévues, nouvelles charges…"/></label>
 <button className="fc-primary" type="submit" disabled={busy||values.length<3||!projections.length}><Save size={15}/>{busy?'Enregistrement…':'Enregistrer la prévision'}</button></form></section>
 <section className="fc-panel fc-results"><h3><Activity size={16}/> Atterrissage et précision</h3><div className="fc-total"><small>Dépenses projetées sur les mois restants</small><b>{fmt(projectedRemaining)}</b><span>{horizon} mois · scénario {scenario}</span></div><div className="fc-bars">{projections.map((v,i)=><div className="fc-barrow" key={i}><span>M+{i+1}</span><div><i style={{width:Math.max(2,v/(Math.max(...projections,1))*100)+'%'}}/></div><b>{fmt(v)}</b></div>)}</div>
 <div className="fc-disclaimer"><b>Backtesting :</b> {metrics.count?<>MAE {fmt(metrics.mae||0)} · MAPE {metrics.mape===null?'—':metrics.mape.toFixed(1)+' %'} · {metrics.count} période(s) testée(s).</>:'Historique insuffisant pour mesurer la précision (minimum 4 mois).'} </div>
 <button className="fc-secondary" onClick={exportCsv} disabled={!projections.length}><Download size={14}/> Exporter les projections</button>
 {variance<0&&<p className="fc-notice"><AlertTriangle size={14}/> Dépassement potentiel de {fmt(Math.abs(variance))} par rapport au budget révisé.</p>}
 {notice&&<button className="fc-notice" onClick={()=>setNotice('')}>{notice} ×</button>}</section></div>
 <p className="fc-disclaimer">Les prévisions sont des estimations de gestion, non des engagements comptables. La fiabilité dépend de la qualité des dépenses historiques et des hypothèses retenues.</p></div>
}