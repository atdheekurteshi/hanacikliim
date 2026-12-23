import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {HenaAiView} from '../src/components/HenaAiView';
const settings:any={username:'Fixture',cycleLength:28,periodLength:5,lastPeriodStart:'2026-11-01',isPinEnabled:false,pinCode:'',dailyWaterGoal:2000};
function Harness(){const[date,setDate]=useState('2026-11-12'),[mood,setMood]=useState('First');return <><button onClick={()=>setDate('2026-11-13')}>Change fixture date</button><button onClick={()=>setMood('Changed')}>Change fixture source</button><HenaAiView settings={settings} selectedDateStr={date} periodDays={[{dateString:date,flow:1,pain:1,mood,symptoms:'Fixture symptoms'}] as any}/></>;}
createRoot(document.getElementById('root')!).render(<Harness/>);
