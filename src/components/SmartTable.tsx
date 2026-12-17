import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDownAZ, ArrowUpAZ, Download, Filter, Search, X } from 'lucide-react';
import './smart-table.css';
export type SmartRow={id:string;cells:ReactNode[];values:(string|number|null|undefined)[]};
const numericValue=(v:unknown)=>{if(typeof v==='number')return v;if(typeof v!=='string'||! /^[+-]?\d[\d\s.,]*(?:\s*(?:FCFA|%))?$/i.test(v.trim()))return null;const n=Number(v.replace(/[^0-9,.-]/g,'').replace(/\s/g,'').replace(',','.'));return Number.isFinite(n)?n:null;};
export default function SmartTable({columns,rows,emptyLabel='Aucune donnée pour ces critères',pageSize=20}:{columns:string[];rows:SmartRow[];emptyLabel?:string;pageSize?:number}){
 const [query,setQuery]=useState(''),[field,setField]=useState('all'),[filter,setFilter]=useState(''),[dateTo,setDateTo]=useState(''),[minValue,setMinValue]=useState(''),[maxValue,setMaxValue]=useState(''),[sort,setSort]=useState(''),[direction,setDirection]=useState<'asc'|'desc'>('asc'),[page,setPage]=useState(0);
 const fieldIndex=columns.indexOf(field),isDate=fieldIndex>=0&&rows.some(r=>/^\d{4}-\d{2}-\d{2}$/.test(String(r.values[fieldIndex]??''))),isNumber=fieldIndex>=0&&rows.some(r=>numericValue(r.values[fieldIndex])!==null);
 const filtered=useMemo(()=>rows.filter(r=>{
  const hay=r.values.map(v=>String(v??'')).join(' ').toLocaleLowerCase();
  if(query&&!hay.includes(query.toLocaleLowerCase()))return false;
  if(fieldIndex>=0){const raw=r.values[fieldIndex],value=String(raw??'').toLocaleLowerCase();if(isDate){if(filter&&value<filter)return false;if(dateTo&&value>dateTo)return false;}else if(isNumber&&(minValue!==''||maxValue!=='')){const n=numericValue(raw);if(n===null)return false;if(minValue!==''&&n<Number(minValue))return false;if(maxValue!==''&&n>Number(maxValue))return false;}else if(!isNumber&&filter&&!value.includes(filter.toLocaleLowerCase()))return false;}
  return true;
 }).sort((a,b)=>{if(!sort)return 0;const i=columns.indexOf(sort),av=a.values[i],bv=b.values[i];const an=numericValue(av),bn=numericValue(bv);const cmp=an!==null&&bn!==null?an-bn:String(av??'').localeCompare(String(bv??''),'fr',{numeric:true,sensitivity:'base'});return direction==='asc'?cmp:-cmp;}),[rows,query,fieldIndex,filter,dateTo,minValue,maxValue,isDate,isNumber,sort,direction,columns]);
 const pages=Math.max(1,Math.ceil(filtered.length/pageSize)),visible=filtered.slice(page*pageSize,(page+1)*pageSize);
 const exportFiltered=()=>{const csv=[columns,...filtered.map(r=>r.values)].map(row=>row.map(v=>'\"'+String(v??'').replace(/\"/g,'\"\"')+'\"').join(';')).join('\n');const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='carelis-tableau-filtre.csv';a.click();URL.revokeObjectURL(url);};
 const clear=()=>{setQuery('');setField('all');setFilter('');setDateTo('');setMinValue('');setMaxValue('');setSort('');setPage(0)};
 const resetPage=()=>setPage(0);
 return <div className="smart-table"><div className="smart-table-tools">
  <label className="smart-search"><Search size={15}/><input value={query} onChange={e=>{setQuery(e.target.value);resetPage()}} placeholder="Rechercher dans ce tableau…"/></label>
  <label className="smart-filter"><Filter size={14}/><select value={field} onChange={e=>{setField(e.target.value);setFilter('');setDateTo('');setMinValue('');setMaxValue('');resetPage()}}><option value="all">Filtrer par colonne…</option>{columns.map(c=><option key={c}>{c}</option>)}</select></label>
  {field!=='all'&&isDate&&<><label className="smart-filter-value"><span>Du</span><input type="date" value={filter} onChange={e=>{setFilter(e.target.value);resetPage()}}/></label><label className="smart-filter-value"><span>Au</span><input type="date" value={dateTo} onChange={e=>{setDateTo(e.target.value);resetPage()}}/></label></>}
  {field!=='all'&&isNumber&&<><label className="smart-filter-value"><span>Min.</span><input type="number" value={minValue} onChange={e=>{setMinValue(e.target.value);resetPage()}} placeholder="Minimum"/></label><label className="smart-filter-value"><span>Max.</span><input type="number" value={maxValue} onChange={e=>{setMaxValue(e.target.value);resetPage()}} placeholder="Maximum"/></label></>}
  {field!=='all'&&!isDate&&!isNumber&&<label className="smart-filter-value"><input value={filter} onChange={e=>{setFilter(e.target.value);resetPage()}} placeholder={'Valeur de '+field}/></label>}
  <label className="smart-sort"><select value={sort} onChange={e=>{setSort(e.target.value);resetPage()}}><option value="">Trier par…</option>{columns.map(c=><option key={c}>{c}</option>)}</select></label>
  <button className="smart-sort-dir" type="button" onClick={()=>setDirection(x=>x==='asc'?'desc':'asc')} title={direction==='asc'?'Croissant':'Décroissant'}>{direction==='asc'?<ArrowUpAZ size={16}/>:<ArrowDownAZ size={16}/>}</button>
  <button className="smart-clear" type="button" onClick={exportFiltered}><Download size={14}/> CSV filtré</button>{(query||field!=='all'||filter||dateTo||minValue||maxValue||sort)&&<button className="smart-clear" type="button" onClick={clear}><X size={14}/> Effacer</button>}
  <span className="smart-count">{filtered.length} / {rows.length}</span></div>
  <div className="smart-table-scroll"><table><thead><tr>{columns.map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{visible.length?visible.map(r=><tr key={r.id}>{r.cells.map((cell,i)=><td key={i}>{cell??'—'}</td>)}</tr>):<tr><td colSpan={columns.length} className="smart-empty">{emptyLabel}</td></tr>}</tbody></table></div>
  <div className="smart-table-footer"><span>{filtered.length?'Lignes '+(page*pageSize+1)+'–'+Math.min((page+1)*pageSize,filtered.length)+' sur '+filtered.length:'Aucune ligne'}</span><div><button type="button" disabled={page===0} onClick={()=>setPage(p=>Math.max(0,p-1))}>Précédent</button><span>{page+1}/{pages}</span><button type="button" disabled={page>=pages-1} onClick={()=>setPage(p=>Math.min(pages-1,p+1))}>Suivant</button></div></div>
 </div>;
}
