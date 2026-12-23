import assert from 'node:assert/strict';
import {test} from 'node:test';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {DoctorReportModal} from '../src/components/DoctorReportModal';
import {DEFAULT_SETTINGS} from '../src/utils/storage';
import type {PeriodDay} from '../src/types';
import {doctorReportSections} from '../src/utils/doctorReport';

export const day: PeriodDay = {
  dateString: '2026-11-22',
  flow: 1,
  pain: 2,
  mood: '',
  symptoms: 'Lodhje',
  notes: 'private note',
  bbtTemp: '36.6',
  cervicalMucus: 'sample mucus',
  sexualActivity: 'I_MBROJTUR'
};

test('doctor report identifies local records and keeps optional sensitive details off by default', () => {
  const html = renderToStaticMarkup(<DoctorReportModal
    settings={DEFAULT_SETTINGS}
    periodDays={[day]}
    onClose={() => {}}
  />);
  assert.doesNotMatch(html, /Verifikuar nga Hëna AI Engine/);
  assert.match(html, /Bazuar në shënimet/);
  assert.match(html, /Lodhje/);
  assert.doesNotMatch(html, /36\.6|sample mucus|I mbrojtur|private note/);
});

test('the shared report sections honor every selected field without including private notes', () => {
  const off = {flow: false, pain: false, symptoms: false, fertility: false, sexualActivity: false};
  function text(fields: typeof off, days = [day]) {
    return doctorReportSections(DEFAULT_SETTINGS, days, fields)
      .flatMap(section => [section.title, ...section.lines]).join('\n');
  }
  assert.doesNotMatch(text(off), /rrjedhje|dhimbjes|Lodhje|36\.6|sample mucus|I mbrojtur/);
  assert.match(text({...off, flow: true}), /Ditë me rrjedhje: 1/);
  assert.match(text({...off, pain: true}), /Mesatarja e dhimbjes: 2\.0 \/ 3/);
  assert.match(text({...off, symptoms: true}), /Lodhje: 1 ditë/);
  assert.match(text({...off, fertility: true}), /2026-11-22 · Temperatura bazale: 36\.6 · Mukusi: sample mucus/);
  assert.match(text({...off, sexualActivity: true}), /2026-11-22 · I mbrojtur/);
  assert.doesNotMatch(text({flow: true, pain: true, symptoms: true, fertility: true, sexualActivity: true}), /private note/);
  assert.match(text({...off, pain: true}, []), /Mesatarja e dhimbjes: Pa të dhëna/);
});

test('doctor report renders a named native dialog with an explicit close control', () => {
  const html = renderToStaticMarkup(<DoctorReportModal
    settings={DEFAULT_SETTINGS}
    periodDays={[day]}
    onClose={() => {}}
  />);
  assert.match(html, /<dialog\b[^>]*aria-labelledby="doctor-report-title"/);
  assert.match(html, /<h2\b[^>]*id="doctor-report-title"[^>]*>Eksporto raportin për mjekun/);
  assert.match(html, /<button\b[^>]*aria-label="Mbyll raportin"/);
});
