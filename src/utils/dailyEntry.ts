import type {PeriodDay} from '../types';
export function dailyEntry(input:PeriodDay):PeriodDay {
 const log={...input};
 for(const key of ['bbtTemp','cervicalMucus','sexualActivity','ovulationTest'] as const){if(!log[key]?.trim())delete log[key];}
 if(log.bbtTemp!==undefined&&(!/^\d+(\.\d+)?$/.test(log.bbtTemp)||Number(log.bbtTemp)<35||Number(log.bbtTemp)>40))throw Error('Kontrolloni temperaturën e shkruar (35–40 °C), ose lini fushën bosh.');
 return log;
}
export function createDailySave(){let busy=false;return async(input:PeriodDay,save:(log:PeriodDay)=>unknown)=>{
 if(busy)return false;busy=true;
 try{const confirmed=await save(dailyEntry(input));if(confirmed===false)throw Error('Ruajtja nuk u konfirmua. Shënimet mbeten në formular.');return true;}finally{busy=false;}
};}
export class DailyEntryConflict extends Error {
 constructor(){super('Kjo ditë ka ndryshuar që kur u hap formulari. Shënimet tuaja mbeten këtu. Kontrolloni versionin e ruajtur.');this.name='DailyEntryConflict';}
}
export function daySnapshot(log:PeriodDay|null):string {
 return JSON.stringify(log===null?null:Object.fromEntries(Object.entries(log).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b))));
}
export function assertDailyBaseline(date:string,current:PeriodDay|null,expected:PeriodDay|null){
 if(expected!==null&&expected.dateString!==date)throw new DailyEntryConflict();
 if(daySnapshot(current)!==daySnapshot(expected))throw new DailyEntryConflict();
}
