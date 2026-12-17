import{useEffect,useState}from'react';
import{supabase}from'./supabase';
export function useCompanyCurrency(companyId:string|null|undefined){const[currency,setCurrency]=useState('XAF');useEffect(()=>{let active=true;if(!supabase||!companyId){setCurrency('XAF');return()=>{active=false}}supabase.from('companies').select('currency').eq('id',companyId).maybeSingle().then(({data})=>{if(active)setCurrency(data?.currency||'XAF')});return()=>{active=false}},[companyId]);return currency}
export function formatCompanyMoney(value:number,currency='XAF'){const amount=new Intl.NumberFormat('fr-FR',{maximumFractionDigits:0}).format(Number(value)||0);return amount+' '+(currency||'XAF')}
