const text=(v:any,max=4000,empty=false)=>{if(typeof v!=='string'||(!empty&&!v.trim())||v.length>max)throw Error('Të dhënat nuk janë të vlefshme.');return v;};
export const AI_PATHS=['chat','daily-insight','recommendations','analyze-symptoms'];
export function validateAiOutput(path:string,value:any):any{
 if(!value||typeof value!=='object'||Array.isArray(value))throw Error();
 const fields=(v:any,keys:string[])=>Object.fromEntries(keys.map(k=>[k,text(v?.[k])]));
 const list=(v:any,parse:(v:any)=>any)=>{if(!Array.isArray(v)||!v.length||v.length>10)throw Error();return v.map(parse);};
 switch(path){
 case 'chat':return{text:text(value.text,8000)};
 case 'daily-insight':return fields(value,['title','hormoneStatus','dailyTip','energyLevel','affirmation']);
 case 'recommendations':return{recipes:list(value.recipes,v=>({...fields(v,['name','prepTime','benefits','instructions']),ingredients:list(v.ingredients,v=>text(v,500))})),exercises:list(value.exercises,v=>fields(v,['title','duration','intensity','description']))};
 case 'analyze-symptoms':return{...fields(value,['summary','patternObserved']),recommendations:list(value.recommendations,v=>text(v)),medicalAlert:text(value.medicalAlert??'',4000,true)};
 default:throw Error();
 }
}
export class AiRequestCancelled extends Error {
 constructor(){super('Kërkesa u anulua.');this.name='AiRequestCancelled';}
}
export function createPrivateAiRequester(send:typeof fetch){
 const running=new Map<string,AbortController>();let generation=0;
 const cancelPending=()=>{generation++;for(const controller of running.values())controller.abort();running.clear();};
 const request=async(path:string,payload:any,consent:boolean)=>{
  if(!consent)throw Error('Jepni pëlqimin për dërgimin e të dhënave përpara kërkesës.');
  if(!AI_PATHS.includes(path))throw Error('Ky funksion pret verifikimin e sigurisë së medias.');
  if(running.has(path))throw Error('Kërkesa po përpunohet.');
  const controller=new AbortController(),epoch=generation;running.set(path,controller);
  const current=()=>{if(epoch!==generation||controller.signal.aborted)throw new AiRequestCancelled();};
  try{
   const response=await send('/api/ai/'+path,{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json','X-Hena-Consent':'true'},body:JSON.stringify(payload)});
   current();
   if(!response.ok)throw Error('Shërbimi AI nuk është i disponueshëm. Shënimet dhe pyetja juaj ruhen; provoni përsëri më vonë.');
   let value;try{value=await response.json();}catch{current();throw Error('Përgjigjja AI nuk mund të lexohej. Provoni përsëri.');}
   current();try{return validateAiOutput(path,value);}catch{throw Error('Përgjigjja AI nuk mund të lexohej. Provoni përsëri.');}
  }catch(error){
   current();
   if(error instanceof Error&&error.message==='Përgjigjja AI nuk mund të lexohej. Provoni përsëri.')throw error;
   throw Error('Shërbimi AI nuk është i disponueshëm. Shënimet dhe pyetja juaj ruhen; provoni përsëri më vonë.');
  }finally{if(running.get(path)===controller)running.delete(path);}
 };
 return Object.assign(request,{cancelPending});
}
