import React from 'react';import {renderToStaticMarkup} from 'react-dom/server';import {test} from 'node:test';import assert from 'node:assert/strict';import {SymptomLogModal} from '../src/components/SymptomLogModal';
test('real daily form uses a named native dialog, labeled notes and an explicit save action',()=>{const h=renderToStaticMarkup(<SymptomLogModal selectedDateStr="2026-11-13" onSaveLog={()=>{}} onClose={()=>{}}/>);assert.match(h,/<dialog[^>]*aria-labelledby="daily-entry-title"/);assert.match(h,/aria-label="Mbyll regjistrimin ditor"/);assert.match(h,/for="daily-notes"/);assert.match(h,/id="daily-notes"/);assert.doesNotMatch(h,/AUTO-SAVE READY/);assert.match(h,/Ruaj Logun Ditore/);});

import {DailyDeleteDialog} from '../src/components/DailyDeleteDialog';
import {DitariView} from '../src/components/DitariView';
import {KalendariView} from '../src/components/KalendariView';
import {DEFAULT_SETTINGS} from '../src/utils/storage';
import {formatToAlbanianDate} from '../src/utils/cycle';

test('daily delete dialog names the date and offers Cancel before explicit confirmation',()=>{
 const date='2026-11-13';
 const markup=renderToStaticMarkup(<DailyDeleteDialog date={date} onCancel={()=>{}} onConfirm={()=>{}}/>);
 assert.match(markup,/<dialog[^>]*aria-labelledby="daily-delete-title"[^>]*aria-describedby="daily-delete-description"/);
 assert.ok(markup.includes(formatToAlbanianDate(date)));
 assert.match(markup,/<button type="button"[^>]*>Anulo<\/button>.*<button type="button"[^>]*>Konfirmo fshirjen<\/button>/);
});

test('actual calendar and diary delete controls announce a confirmation dialog',()=>{
 const dateString='2026-11-13';
 const logs=[{dateString,flow:0,pain:0,mood:'',symptoms:'',notes:'Reviewed note'}];
 const onDeleteLog=()=>{};
 const calendar=renderToStaticMarkup(<KalendariView settings={DEFAULT_SETTINGS} selectedDateStr={dateString} periodDays={logs} onSelectDate={()=>{}} onSaveLog={()=>{}} onDeleteLog={onDeleteLog}/>);
 const diary=renderToStaticMarkup(<DitariView periodDays={logs} onDeleteLog={onDeleteLog}/>);
 assert.match(calendar,/aria-haspopup="dialog"/);
 assert.match(diary,/aria-haspopup="dialog" aria-label="Fshij logun:/);
});
