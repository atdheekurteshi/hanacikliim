import express from 'express';
import type {RequestHandler,ErrorRequestHandler} from 'express';
import {parseISODate} from '../src/utils/cycle';
import {validateAiOutput,AI_PATHS} from '../src/utils/aiPrivacy';
const str=(v:any,n=2000)=>{if(typeof v!=='string'||v.length>n)throw Error();return v;};
export function privateAiInput(path:string,b:any){
 if(!b||typeof b!=='object'||Array.isArray(b))throw Error();
 const context=(v:any)=>{if(!v||typeof v!=='object')throw Error();const o:any={};for(const k of ['phaseName','phaseDescription','recentSymptoms','mood'])if(v[k]!==undefined)o[k]=str(v[k]);if(v.cycleDay!==undefined){if(!Number.isInteger(v.cycleDay)||v.cycleDay<0||v.cycleDay>1000)throw Error();o.cycleDay=v.cycleDay;}return o;};
 if(path==='chat'){
  if(b.imageBase64||b.imageMime)throw Error();if(!Array.isArray(b.messages)||!b.messages.length||b.messages.length>20)throw Error();
  const messages=b.messages.map((m:any)=>{if(!m||!['user','assistant'].includes(m.role))throw Error();const value=str(m.text,8000);if(!value.trim())throw Error();return{role:m.role,text:value};});if(messages.at(-1).role!=='user')throw Error();return{messages,userContext:context(b.userContext)};
 }
 if(path==='daily-insight')return{userContext:context(b.userContext)};
 if(path==='recommendations'){const c=context(b);return{phaseName:c.phaseName,cycleDay:c.cycleDay};}
 if(path==='analyze-symptoms'){
  if(!Array.isArray(b.periodDaysLogs)||!b.periodDaysLogs.length||b.periodDaysLogs.length>31)throw Error();return{periodDaysLogs:b.periodDaysLogs.map((d:any)=>{parseISODate(d.dateString);for(const k of ['flow','pain'])if(!Number.isInteger(d[k])||d[k]<0||d[k]>3)throw Error();return{dateString:d.dateString,flow:d.flow,pain:d.pain,mood:str(d.mood,200),symptoms:str(d.symptoms)};})};
 }throw Error();
}
export function aiPrivacyMiddleware(env:()=>Record<string,string|undefined>){
 const gate:RequestHandler=(req,res,next)=>{const e=env();if(e.HENA_AI_ENABLED!=='true'||!e.GEMINI_API_KEY?.trim())return res.status(503).json({error:'Shërbimi AI nuk është aktiv.'});if(req.get('X-Hena-Consent')!=='true')return res.status(403).json({error:'Kërkohet pëlqimi për dërgimin e të dhënave.'});if(!AI_PATHS.includes(req.path.slice(1)))return res.status(503).json({error:'Ky funksion pret verifikimin e sigurisë së medias.'});next();};
 const errors:ErrorRequestHandler=(e,_q,r,_n)=>{r.status(e.status===413?413:400).json({error:'Përdorni të dhëna brenda kufijve.'});};
 const validate:RequestHandler=(req,res,next)=>{const path=req.path.slice(1);try{req.body=privateAiInput(path,req.body);}catch{return res.status(400).json({error:'Kontrolloni të dhënat dhe kufijtë përpara se të provoni përsëri.'});}
  const json=res.json.bind(res);res.json=((body:any)=>{if(res.statusCode>=400)return json({error:'Kërkesa AI nuk u përfundua. Provoni përsëri më vonë.'});try{return json(validateAiOutput(path,body));}catch{return res.status(502),json({error:'Nuk u kthye një përgjigje e lexueshme.'});}}) as typeof res.json;next();};
 return[gate,express.json({limit:200000}),errors,validate];
}
