import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Plus, Pencil, Trash2, X, Save, RefreshCw, Search, Wallet, TrendingUp, AlertTriangle } from 'lucide-react';
import { supabase } from '../lib/supabase';
import SmartTable from '../components/SmartTable';
import './budget-workspace.css';
import{requireOnline}from'../lib/offlineSync';
import{useCompanyCurrency,formatCompanyMoney}from'../lib/companyCurrency';

type BudgetLine = {
  id: string; code: string; label: string; cost_center: string; fiscal_year: number;
  initial_amount: number; revised_amount: number; actual_amount: number; notes: string;
};
type Draft = Omit<BudgetLine, 'id'>;
const blank: Draft = { code: '', label: '', cost_center: '', fiscal_year: new Date().getFullYear(), initial_amount: 0, revised_amount: 0, actual_amount: 0, notes: '' };

const number = (v: string) => Number(v) || 0;

export default function BudgetWorkspace({ companyId }: { companyId?: string | null }) {
  const currency=useCompanyCurrency(companyId);
  const money=(n:number)=>formatCompanyMoney(n,currency);
  const [lines, setLines] = useState<BudgetLine[]>([]);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [draft, setDraft] = useState<Draft>(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [modal, setModal] = useState(false);
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);

  async function load() {
    if (!supabase || !companyId) { setLines([]); return; }
    setLoading(true);
    const { data, error } = await supabase.from('budget_lines').select('*').eq('company_id', companyId).eq('fiscal_year', year).order('code');
    if (error) setNotice('Lecture Supabase impossible : ' + error.message);
    else setLines((data as BudgetLine[]) ?? []);
    setLoading(false);
  }
  useEffect(() => { load(); }, [companyId, year]);

  const visible = useMemo(() => lines.filter(x => x.fiscal_year === year && [x.code, x.label, x.cost_center].join(' ').toLowerCase().includes(query.toLowerCase())), [lines, year, query]);
  const totals = visible.reduce((a, x) => ({ budget: a.budget + x.revised_amount, actual: a.actual + x.actual_amount }), { budget: 0, actual: 0 });
  const variance = totals.budget - totals.actual;
  const pct = totals.budget ? totals.actual / totals.budget * 100 : 0;

  function openNew() { setEditing(null); setDraft({ ...blank, fiscal_year: year }); setModal(true); }
  function openEdit(x: BudgetLine) { setEditing(x.id); setDraft({ code: x.code, label: x.label, cost_center: x.cost_center, fiscal_year: x.fiscal_year, initial_amount: x.initial_amount, revised_amount: x.revised_amount, actual_amount: x.actual_amount, notes: x.notes ?? '' }); setModal(true); }
  async function save(e: FormEvent) {
    e.preventDefault(); if(!companyId||!requireOnline('enregistrer une ligne budgétaire'))return; setSaving(true);
    const payload = { ...draft, code: draft.code.trim(), label: draft.label.trim(), cost_center: draft.cost_center.trim(), company_id: companyId };
    if (supabase && companyId) {
      const result = editing
        ? await supabase.from('budget_lines').update(payload).eq('id', editing).eq('company_id', companyId)
        : await supabase.from('budget_lines').insert(payload);
      if (result.error) { setNotice('Enregistrement impossible : ' + result.error.message); setSaving(false); return; }
      await load();
    }
    setSaving(false); setModal(false); setNotice('Ligne budgétaire enregistrée.');
  }
  async function remove(id: string) {
    if (!window.confirm('Supprimer cette ligne budgétaire ?')) return;
    if(!companyId||!requireOnline('supprimer une ligne budgétaire'))return;
    if (supabase && companyId) {
      const { error } = await supabase.from('budget_lines').delete().eq('id', id).eq('company_id', companyId);
      if (error) { setNotice('Suppression impossible : ' + error.message); return; }
      await load();
    }
    setNotice('Ligne supprimée.');
  }

  return <section className="budget-workspace">
    <div className="budget-toolbar"><div><span className="budget-eyebrow">CONSTRUCTION ET SUIVI</span><h2>Gestion budgétaire</h2><p>Structurez les enveloppes, révisez les prévisions et suivez les consommations.</p></div><div className="budget-actions"><select value={year} onChange={e => setYear(Number(e.target.value))}>{[year-1,year,year+1].map(y => <option key={y} value={y}>Exercice {y}</option>)}</select><button className="budget-primary" onClick={openNew}><Plus size={16}/> Nouvelle ligne</button></div></div>
    <div className="budget-kpis">
      <article><span><Wallet size={17}/> Budget révisé</span><strong>{money(totals.budget)}</strong><small>Enveloppe des lignes affichées</small></article>
      <article><span><TrendingUp size={17}/> Réalisé</span><strong>{money(totals.actual)}</strong><small>{pct.toFixed(1)} % du budget consommé</small><div className="budget-progress"><i style={{ width: Math.min(pct,100)+'%' }}/></div></article>
      <article><span><AlertTriangle size={17}/> Solde disponible</span><strong className={variance < 0 ? 'is-negative' : ''}>{money(variance)}</strong><small>{variance < 0 ? 'Dépassement budgétaire' : 'Budget restant à consommer'}</small></article>
    </div>
    <div className="budget-table-card"><div className="budget-table-head"><div><h3>Lignes budgétaires</h3><p>{visible.length} ligne(s) · {supabase && companyId ? 'Synchronisé avec Supabase' : 'Mode aperçu local'}</p></div><button className="budget-refresh" onClick={load} title="Actualiser"><RefreshCw size={16}/></button></div>
      <SmartTable columns={['Code','Poste budgétaire','Centre de coûts','Budget initial','Budget révisé','Réalisé','Écart','Consommation','Actions']} rows={visible.map(x=>{const diff=x.revised_amount-x.actual_amount;const ratio=x.revised_amount?x.actual_amount/x.revised_amount*100:0;return{id:x.id,cells:[<b>{x.code}</b>,x.label,x.cost_center||'—',money(x.initial_amount),money(x.revised_amount),money(x.actual_amount),<span className={diff<0?'is-negative':'is-positive'}>{money(diff)}</span>,<span className={'budget-status '+(ratio>100?'over':ratio>85?'warn':'good')}>{ratio.toFixed(1)} %</span>,<div className="budget-row-actions"><button onClick={()=>openEdit(x)} title="Modifier"><Pencil size={15}/></button><button onClick={()=>remove(x.id)} title="Supprimer"><Trash2 size={15}/></button></div>],values:[x.code,x.label,x.cost_center,x.initial_amount,x.revised_amount,x.actual_amount,diff,ratio,'Modifier Supprimer']}})} emptyLabel={loading?'Chargement des données…':'Aucune ligne pour cet exercice.'}/>
    </div>
    {notice && <button className="budget-notice" onClick={()=>setNotice('')}>{notice} <X size={13}/></button>}
    {modal && <div className="budget-modal-backdrop" onClick={()=>setModal(false)}><form className="budget-modal" onSubmit={save} onClick={e=>e.stopPropagation()}><header><div><h3>{editing?'Modifier la ligne':'Créer une ligne budgétaire'}</h3><p>Les montants sont exprimés en FCFA.</p></div><button type="button" onClick={()=>setModal(false)}><X/></button></header><div className="budget-form-grid"><label>Code budgétaire<input required value={draft.code} onChange={e=>setDraft({...draft,code:e.target.value})} placeholder="CH-001"/></label><label>Poste budgétaire<input required value={draft.label} onChange={e=>setDraft({...draft,label:e.target.value})} placeholder="Ex. Charges de personnel"/></label><label>Centre de coûts<input value={draft.cost_center} onChange={e=>setDraft({...draft,cost_center:e.target.value})} placeholder="Ex. Ressources humaines"/></label><label>Exercice<input type="number" min="2000" max="2100" required value={draft.fiscal_year} onChange={e=>setDraft({...draft,fiscal_year:number(e.target.value)})}/></label><label>Budget initial (FCFA)<input type="number" min="0" required value={draft.initial_amount} onChange={e=>setDraft({...draft,initial_amount:number(e.target.value)})}/></label><label>Budget révisé (FCFA)<input type="number" min="0" required value={draft.revised_amount} onChange={e=>setDraft({...draft,revised_amount:number(e.target.value)})}/></label><label>Réalisé (FCFA)<input type="number" min="0" required value={draft.actual_amount} onChange={e=>setDraft({...draft,actual_amount:number(e.target.value)})}/></label><label className="budget-notes">Commentaire<input value={draft.notes} onChange={e=>setDraft({...draft,notes:e.target.value})} placeholder="Justification ou précision"/></label></div><footer><button type="button" className="budget-cancel" onClick={()=>setModal(false)}>Annuler</button><button className="budget-primary" disabled={saving}><Save size={15}/>{saving?'Enregistrement…':'Enregistrer'}</button></footer></form></div>}
  </section>;
}
