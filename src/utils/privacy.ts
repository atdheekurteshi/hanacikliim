import {createHenaStorage,STORAGE_KEYS,DELETION_KEY} from './storage';
export function createHenaPrivacy(storage:Pick<Storage,'getItem'|'setItem'|'removeItem'>){
 return{
  exportJson(){
   const keys=[...Object.values(STORAGE_KEYS),DELETION_KEY];
   const snapshot=new Map(keys.map(key=>[key,storage.getItem(key)]));
   if(snapshot.get(DELETION_KEY)!==null)throw Error('Fshirja lokale nuk ka përfunduar.');
   const store=createHenaStorage({getItem:key=>snapshot.get(key)??null,setItem:()=>{throw Error('Eksporti nuk shkruan të dhëna.');}}),settings=store.loadSettings();
   const allowed=['username','cycleLength','periodLength','lastPeriodStart','remindPeriod','remindFertile','remindDaily','remindWater','remindPill','pillTime','discreetNotifications','discreetText','isOnboardingCompleted','appGoal','baselineSymptoms'];
   const safe=Object.fromEntries(Object.entries(settings).filter(([key])=>allowed.includes(key)||key.startsWith('water_ml_')));
   const fields=(value:object,keys:string[])=>Object.fromEntries(Object.entries(value).filter(([k])=>keys.includes(k)));
   const days=store.loadPeriodDays().map(day=>fields(day,['dateString','flow','pain','mood','symptoms','notes','bbtTemp','cervicalMucus','sexualActivity','ovulationTest']));
   const cycles=store.loadCyclePeriods().map(cycle=>fields(cycle,['id','startDateString','endDateString']));
   const json=JSON.stringify({format:'hena-personal-export',version:1,settings:safe,periodDays:days,cyclePeriods:cycles},null,2);
   if(keys.some(key=>storage.getItem(key)!==snapshot.get(key)))throw Error('Të dhënat ndryshuan gjatë eksportit. Provoni përsëri.');
   return json;
  },
  deleteLocal(confirmation:string){
   if(confirmation!=='FSHI')throw Error('Shkruani FSHI për të konfirmuar.');
   // Marker commits before any removal; interrupted attempts can resume without
   // parsing corrupt records. Normal readers/writers refuse while it exists.
   storage.setItem(DELETION_KEY,'pending');
   if(storage.getItem(DELETION_KEY)!=='pending')throw Error('Fshirja nuk filloi. Të dhënat nuk u hoqën.');
   for(const key of Object.values(STORAGE_KEYS))storage.removeItem(key);
   for(const key of Object.values(STORAGE_KEYS))if(storage.getItem(key)!==null)throw Error('Fshirja nuk u konfirmua. Provoni përsëri.');
   storage.removeItem(DELETION_KEY);
   if(storage.getItem(DELETION_KEY)!==null)throw Error('Fshirja nuk u konfirmua. Provoni përsëri.');
  }
 };
}
