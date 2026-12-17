import type { jsPDF } from 'jspdf';

export type CarelisPdfMeta = { companyName?:string; title:string; period:string; reference?:string };

export function applyCarelisPageChrome(doc:jsPDF,meta:CarelisPdfMeta){
 const total=doc.getNumberOfPages();
 for(let page=1;page<=total;page++){
  doc.setPage(page);
  const width=doc.internal.pageSize.getWidth(),height=doc.internal.pageSize.getHeight();
  doc.setFillColor(24,42,67);doc.rect(0,0,width,29,'F');
  doc.setFillColor(207,151,43);doc.rect(14,8,7,7,'F');
  doc.setFillColor(255,255,255);doc.rect(18,12,7,7,'F');
  doc.setTextColor(255,255,255);doc.setFont('helvetica','bold');doc.setFontSize(16);doc.text('carelis',29,16);
  doc.setFont('helvetica','normal');doc.setFontSize(6.5);doc.text('FINANCIAL PERFORMANCE & CONTROL',29,22);
  doc.setFontSize(7.5);doc.text((meta.companyName||'ORGANISATION').toUpperCase().slice(0,65),width-14,13,{align:'right'});
  doc.setTextColor(34,49,72);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.text(meta.title,14,40);
  doc.setTextColor(104,117,136);doc.setFont('helvetica','normal');doc.setFontSize(7.5);doc.text('Période : '+meta.period,14,46);
  if(meta.reference)doc.text('Référence : '+meta.reference,14,51);
  doc.setDrawColor(224,229,235);doc.line(14,55,width-14,55);
  doc.setDrawColor(220,225,232);doc.line(14,height-15,width-14,height-15);
  doc.setTextColor(104,117,136);doc.setFontSize(6.5);
  doc.text('CONFIDENTIEL · Document de gestion interne · Généré par Carelis',14,height-10);
  doc.text('Page '+page+' / '+total,width-14,height-10,{align:'right'});
 }
}
