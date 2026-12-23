import React, {useEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {FileText, Printer, Share2, X} from 'lucide-react';
import type {AppSettings, PeriodDay} from '../types';
import {createDoctorReportCopy, defaultDoctorReportFields, doctorReportSections} from '../utils/doctorReport';
import type {DoctorReportFields} from '../utils/doctorReport';

interface DoctorReportModalProps {
  settings: AppSettings;
  periodDays: PeriodDay[];
  onClose: () => void;
  opener?: HTMLButtonElement;
}

const writeReportText = createDoctorReportCopy(text => navigator.clipboard.writeText(text));
const title = 'Raporti i ciklit menstrual · Hëna';
const description = 'Bazuar në shënimet personale. Raporti nuk zëvendëson diagnozën mjekësore.';
const fieldLabels: Record<keyof DoctorReportFields, string> = {
  flow: 'Ditët me rrjedhje',
  pain: 'Mesatarja e dhimbjes',
  symptoms: 'Simptomat fizike',
  fertility: 'Temperatura bazale dhe mukusi',
  sexualActivity: 'Aktiviteti seksual',
};

export function DoctorReportModal({settings, periodDays, onClose, opener}: DoctorReportModalProps) {
  const [fields, setFields] = useState(defaultDoctorReportFields);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'pending' | 'copied' | 'failed' | 'timedOut' | 'waiting'>('idle');
  const copying = useRef(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    dialog.showModal();
    return () => { dialog.close(); };
  }, []);

  function closeReport() {
    const dialog = dialogRef.current;
    if (!dialog?.open) return;
    dialog.close();
    if (opener?.isConnected) opener.focus();
    onClose();
  }

  const sections = doctorReportSections(settings, periodDays, fields);

  async function copyReport() {
    if (copying.current || !dialogRef.current?.open) return;
    copying.current = true;
    setCopyStatus('pending');
    const text = [title, description, ...sections.map(section => [section.title, ...section.lines].join('\n'))].join('\n\n');
    try {
      const outcome = await writeReportText(text);
      if (dialogRef.current?.open) setCopyStatus(outcome);
    } finally {
      copying.current = false;
    }
  }

  const report = (
    <article className="space-y-4 break-words text-slate-900">
      <header>
        <h3 className="text-lg font-extrabold">{title}</h3>
        <p className="text-xs text-slate-600">{description}</p>
      </header>
      {sections.map(section => (
        <section key={section.title}>
          <h4 className="text-sm font-bold">{section.title}</h4>
          <ul className="text-xs">
            {section.lines.map((line, index) => <li key={index}>{line}</li>)}
          </ul>
        </section>
      ))}
    </article>
  );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="doctor-report-title"
      onCancel={event => { event.preventDefault(); closeReport(); }}
      className="hena-doctor-report m-auto max-h-[92vh] w-[calc(100%-2rem)] max-w-xl overflow-y-auto rounded-3xl border border-white/20 bg-[#18122B] p-6 text-white shadow-2xl backdrop:bg-black/80 backdrop:backdrop-blur-md"
    >
      <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div className="flex items-center gap-2.5">
          <FileText aria-hidden="true" className="h-5 w-5" />
          <h2 id="doctor-report-title" className="text-base font-extrabold text-white">Eksporto raportin për mjekun</h2>
        </div>
        <button type="button" aria-label="Mbyll raportin" onClick={closeReport}
          className="min-h-[44px] min-w-[44px] rounded-full bg-white/5 p-2">
          <X aria-hidden="true" className="mx-auto h-5 w-5" />
        </button>
      </div>

      <fieldset disabled={copyStatus === 'pending'} className="mb-4 space-y-2 rounded-2xl border border-white/10 bg-white/5 p-4">
        <legend className="px-1 text-xs font-bold text-[#A88BFF]">Të dhënat në raport</legend>
        <p className="text-xs text-[#AFA7CD]">Raporti përfshin emrin e profilit dhe të dhënat nga të gjitha ditët e regjistruara.</p>
        <div className="grid gap-1 text-xs sm:grid-cols-2">
          {(Object.keys(fieldLabels) as Array<keyof DoctorReportFields>).map(field => (
            <label key={field} className="flex min-h-[44px] cursor-pointer items-center gap-2">
              <input type="checkbox" checked={fields[field]} onChange={event => {
                const checked = event.target.checked;
                setFields(previous => ({...previous, [field]: checked}));
                setCopyStatus('idle');
              }} className="accent-[#A88BFF]" />
              {fieldLabels[field]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="rounded-2xl bg-white p-5">{report}</div>
      {typeof document !== 'undefined' && createPortal(
        <div className="hena-print-report">{report}</div>,
        document.body,
      )}

      <div className="mt-4 flex gap-2.5 border-t border-white/10 pt-4">
        <button type="button" onClick={copyReport} disabled={copyStatus === 'pending'}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-white/10 p-2 text-xs font-bold text-white disabled:opacity-50">
          <Share2 aria-hidden="true" className="h-3.5 w-3.5" />
          Kopjo tekstin
        </button>
        <button type="button" onClick={() => { if (dialogRef.current?.open) window.print(); }}
          className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#A88BFF] p-2 text-xs font-bold text-slate-950">
          <Printer aria-hidden="true" className="h-3.5 w-3.5" />
          Printo / Ruaj PDF
        </button>
      </div>
      <p role="status" className="mt-2 text-xs text-white">
        {copyStatus === 'pending' && 'Duke kopjuar…'}
        {copyStatus === 'copied' && 'Teksti i raportit u kopjua.'}
        {copyStatus === 'failed' && 'Teksti nuk u kopjua. Provoni përsëri.'}
        {copyStatus === 'timedOut' && 'Kopjimi nuk u konfirmua në kohë. Mund ta printoni raportin ose ta ruani si PDF.'}
        {copyStatus === 'waiting' && 'Kopjimi i mëparshëm është ende në pritje. Mund ta printoni raportin ose ta ruani si PDF.'}
      </p>
    </dialog>
  );
}
