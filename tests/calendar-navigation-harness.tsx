// Prepared browser fixture, not a second app. Uses the actual calendar/storage.
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {KalendariView} from '../src/components/KalendariView';
import {createHenaStorage,DEFAULT_SETTINGS} from '../src/utils/storage';
function Harness(){const[date,setDate]=useState('2026-01-31'),[days,setDays]=useState(()=>createHenaStorage(localStorage).loadPeriodDays());return <KalendariView settings={{...DEFAULT_SETTINGS,lastPeriodStart:''}} periodDays={days} selectedDateStr={date} onSelectDate={setDate} onSaveLog={(log,expected)=>{setDays(createHenaStorage(localStorage).savePeriodDay(log,expected));return true;}} onDeleteLog={day=>setDays(createHenaStorage(localStorage).deletePeriodDay(day.dateString,day))}/>;}
createRoot(document.getElementById('root')!).render(<Harness/>);
