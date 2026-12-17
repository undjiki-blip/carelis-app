export type OfflineMutation={id:string;table:string;operation:'insert'|'update'|'delete';payload:Record<string,unknown>;recordId?:string;companyId:string;createdAt:string};
const DB_NAME='carelis-offline',STORE='mutations',SNAPSHOTS='snapshots',DB_VERSION=2;
function openDb():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const req=indexedDB.open(DB_NAME,DB_VERSION);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'id'});if(!db.objectStoreNames.contains(SNAPSHOTS))db.createObjectStore(SNAPSHOTS,{keyPath:'key'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
export async function queueOfflineMutation(item:Omit<OfflineMutation,'id'|'createdAt'>){const db=await openDb();const row:OfflineMutation={...item,id:crypto.randomUUID(),createdAt:new Date().toISOString()};await new Promise<void>((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(row);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});db.close();window.dispatchEvent(new CustomEvent('carelis:offline-queue'));return row;}
export async function listOfflineMutations():Promise<OfflineMutation[]>{const db=await openDb();const rows=await new Promise<OfflineMutation[]>((resolve,reject)=>{const req=db.transaction(STORE,'readonly').objectStore(STORE).getAll();req.onsuccess=()=>resolve(req.result as OfflineMutation[]);req.onerror=()=>reject(req.error);});db.close();return rows.sort((a,b)=>a.createdAt.localeCompare(b.createdAt));}
export async function pendingOfflineCount(){return (await listOfflineMutations()).length;}
let flushInProgress=false;
export async function flushOfflineMutations(client:any){
 if(!navigator.onLine||!client||flushInProgress)return{synced:0,failed:0};
 flushInProgress=true;
 let db:IDBDatabase|undefined,synced=0,failed=0;
 try{
  const {data:{session}}=await client.auth.getSession();
  if(!session)return{synced:0,failed:0};
  db=await openDb();
  for(const item of await listOfflineMutations()){
   try{
    let query=client.from(item.table);
    if(item.operation==='insert')query=query.insert(item.payload);
    else if(item.operation==='update')query=query.update(item.payload).eq('id',item.recordId).eq('company_id',item.companyId);
    else query=query.delete().eq('id',item.recordId).eq('company_id',item.companyId);
    const result=await query;if(result.error)throw result.error;
    await new Promise<void>((resolve,reject)=>{const tx=db!.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(item.id);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});
    synced++;
   }catch{failed++;}
  }
  window.dispatchEvent(new CustomEvent('carelis:offline-queue'));
  return{synced,failed};
 }finally{db?.close();flushInProgress=false;}
}

export async function saveOfflineSnapshot(key:string,data:unknown){const db=await openDb();await new Promise<void>((resolve,reject)=>{const tx=db.transaction(SNAPSHOTS,'readwrite');tx.objectStore(SNAPSHOTS).put({key,data,savedAt:new Date().toISOString()});tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});db.close();}
export async function readOfflineSnapshot<T>(key:string):Promise<T|null>{const db=await openDb();const row=await new Promise<any>((resolve,reject)=>{const req=db.transaction(SNAPSHOTS,'readonly').objectStore(SNAPSHOTS).get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});db.close();return row?.data as T??null;}

export function requireOnline(operation:string){if(typeof navigator!=='undefined'&&!navigator.onLine){if(typeof window!=='undefined')window.dispatchEvent(new CustomEvent('carelis:network-required',{detail:{operation}}));return false;}return true;}
