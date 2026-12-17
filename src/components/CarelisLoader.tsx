import{useEffect,useRef}from'react';
import lottie from'lottie-web';

import'./carelis-loader.css';
export default function CarelisLoader({label='Chargement des opérations…',compact=false}:{label?:string;compact?:boolean}){
 const host=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!host.current)return;const animation=lottie.loadAnimation({container:host.current,renderer:'svg',loop:true,autoplay:true,path:'/carelis-loader.json'});return()=>animation.destroy()},[]);
 return <div className={compact?'carelis-loader compact':'carelis-loader'} role="status" aria-live="polite"><div className="carelis-loader-mark" ref={host}/><b>{label}</b></div>
}