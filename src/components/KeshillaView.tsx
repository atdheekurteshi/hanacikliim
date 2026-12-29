import React, { useState } from 'react';
import { Dumbbell, HeartPulse, Search, Sparkles, Utensils, X } from 'lucide-react';
import { Emoji, PHASE_PICTURES, PICTURES } from './Emoji';
import { AppSettings } from '../types';
import { CyclePhase, getCycleState, getPhaseDays, getTodayISO } from '../utils/cycle';

interface PhaseAdvice {
  key: CyclePhase;
  name: string;
  color: string;
  overview: string;
  sections: { title: string; items: string[] }[];
}

const SECTION_ICONS: Record<string, { Icon: typeof Utensils; color: string }> = {
  Ushqimi: { Icon: Utensils, color: 'text-gold' },
  Lëvizja: { Icon: Dumbbell, color: 'text-lilac' },
  Kujdesi: { Icon: HeartPulse, color: 'text-rose-soft' }
};

const ADVICE: PhaseAdvice[] = [
  {
    key: 'MENSTRUALE',
    name: 'Menstruale',
    color: '#FF3366',
    overview: 'Estrogjeni dhe progesteroni janë në nivelin më të ulët. Lodhja dhe dhimbjet e lehta janë të zakonshme.',
    sections: [
      { title: 'Ushqimi', items: ['Ushqime me hekur: mish i kuq, spinaq, thjerrëza, bizele', 'Ujë dhe çaj i ngrohtë, sipas dëshirës'] },
      { title: 'Lëvizja', items: ['Ecje, joga e lehtë ose shtrirje, nëse ju bëjnë mirë', 'Mund të stërviteni si zakonisht kur ndiheni mirë'] },
      { title: 'Kujdesi', items: ['Ngrohtësi te barku për dhimbjet', 'Ndërroni tamponin çdo 4 deri në 8 orë dhe pecetën kur lagët', 'Lani duart para dhe pas ndërrimit'] }
    ]
  },
  {
    key: 'FOLIKULARE',
    name: 'Folikulare',
    color: '#A88BFF',
    overview: 'Estrogjeni rritet dhe vezorja përgatit një vezë. Disa veta kanë më shumë energji në këto ditë.',
    sections: [
      { title: 'Ushqimi', items: ['Vakte të rregullta me perime, drithëra dhe proteina', 'Vazhdoni me ushqime me hekur pas menstruacioneve të shumta'] },
      { title: 'Lëvizja', items: ['Vrap, çiklizëm, kërcim ose forcë, sipas dëshirës'] },
      { title: 'Kujdesi', items: ['Sekrecionet bëhen gradualisht më të lëngshme; kjo është normale'] }
    ]
  },
  {
    key: 'OVULUESE',
    name: 'Ovuluese',
    color: '#FFB800',
    overview: 'Vezorja lëshon një vezë. Këto janë ditët kur shtatzënia ka më shumë gjasa. Data është vlerësim dhe mund të lëvizë nga muaji në muaj.',
    sections: [
      { title: 'Ushqimi', items: ['Vazhdoni me vakte të rregullta dhe mjaftueshëm ujë'] },
      { title: 'Lëvizja', items: ['Çdo ushtrim që bëni zakonisht'] },
      { title: 'Kujdesi', items: ['Sekrecionet e tejdukshme, si e bardha e vezës, janë normale', 'Mund të ndieni një dhimbje të lehtë në njërën anë të barkut', 'Mos u mbështetni te kjo datë si kontracepsion'] }
    ]
  },
  {
    key: 'LUTEALE',
    name: 'Luteale',
    color: '#FF66B2',
    overview: 'Progesteroni rritet pas ovulimit. Para menstruacioneve mund të shfaqen fryrje, gjoks i ndjeshëm ose ndryshime humori.',
    sections: [
      { title: 'Ushqimi', items: ['Më pak kripë nëse fryheni', 'Më pak kafeinë nëse flini keq ose ndiheni në ankth'] },
      { title: 'Lëvizja', items: ['Ecje, not ose biçikletë me ritëm që ju përshtatet'] },
      { title: 'Kujdesi', items: ['Gjumë në orar të rregullt', 'Shënoni simptomat, që të shihni nëse përsëriten çdo muaj'] }
    ]
  }
];

const ALL = 'TGJITHA';

export const KeshillaView: React.FC<{ settings: AppSettings }> = ({ settings }) => {
  const phaseDays = getPhaseDays(settings.cycleLength, settings.periodLength);
  const today = getCycleState(getTodayISO(), settings).cycleDay;
  const isCurrent = (key: CyclePhase) => {
    const days = phaseDays[key];
    return !!days && today >= days.first && today <= days.last;
  };

  // Open on the phase that applies today. A search looks through all of them.
  const [selected, setSelected] = useState<string>(ADVICE.find(phase => isCurrent(phase.key))?.key ?? ALL);
  const [searchQuery, setSearchQuery] = useState('');

  const query = searchQuery.trim().toLowerCase();
  const shown = ADVICE.filter(phase => {
    if (!query) return selected === ALL || phase.key === selected;
    const text = [phase.name, phase.overview, ...phase.sections.flatMap(section => [section.title, ...section.items])];
    return text.some(line => line.toLowerCase().includes(query));
  });

  return (
    <div className="w-full max-w-xl mx-auto px-4 pt-5 pb-28">
      <h1 className="text-2xl font-bold text-white mb-4 flex items-center gap-2">
        <Sparkles aria-hidden="true" className="w-5 h-5 text-gold" />
        Këshilla
      </h1>

      <div className="relative mb-3">
        <Search aria-hidden="true" className="w-5 h-5 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          aria-label="Kërko këshilla"
          value={searchQuery}
          onChange={e => setSearchQuery(e.target.value)}
          placeholder="Kërko, p.sh. dhimbje"
          className="w-full pl-11 pr-11 rounded-2xl bg-white/5 border border-white/15 text-white text-sm placeholder-muted"
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery('')}
            aria-label="Pastro kërkimin"
            className="absolute right-0 top-0 w-11 h-11 flex items-center justify-center text-muted hover:text-white cursor-pointer"
          >
            <X aria-hidden="true" className="w-5 h-5" />
          </button>
        )}
      </div>

      {!query && (
        <div className="-mx-4 px-4 flex gap-2 overflow-x-auto no-scrollbar py-1 mb-4">
          {[...ADVICE.map(phase => ({ key: phase.key as string, label: phase.name })), { key: ALL, label: 'Të gjitha' }].map(option => (
            <button
              key={option.key}
              onClick={() => setSelected(option.key)}
              aria-pressed={selected === option.key}
              className={`px-4 rounded-xl text-sm font-bold whitespace-nowrap border transition cursor-pointer ${
                selected === option.key ? 'bg-rose-strong text-white border-transparent shadow-md' : 'surface text-muted hover:text-white'
              }`}
            >
              {option.label} <Emoji symbol={PHASE_PICTURES[option.key]} />
            </button>
          ))}
        </div>
      )}

      {shown.length === 0 && (
        <p className="surface rounded-3xl p-8 text-center text-sm text-muted">
          <span className="block text-3xl mb-2"><Emoji symbol={PICTURES.search} /></span>
          Asnjë këshillë nuk përmban “{searchQuery}”. Provoni një fjalë tjetër.
        </p>
      )}

      <div className="space-y-5">
        {shown.map(phase => {
          const days = phaseDays[phase.key];
          return (
            <article key={phase.key} className="surface rounded-3xl p-5 shadow-xl" style={{ borderColor: `${phase.color}40` }}>
              <div className="flex items-center gap-3">
                <span
                  className="w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center text-xl shadow-md"
                  style={{ backgroundColor: `${phase.color}25` }}
                >
                  <Emoji symbol={PHASE_PICTURES[phase.key]} />
                </span>
                <div>
                  <h2 className="font-bold text-lg text-white">Faza {phase.name.toLowerCase()}</h2>
                  <p className="text-xs text-muted">
                    {days && `Ditët ${days.first}–${days.last} të ciklit`}
                    {isCurrent(phase.key) && ', jeni këtu sot'}
                  </p>
                </div>
              </div>
              <p className="mt-3 p-3 rounded-2xl bg-white/5 text-sm">{phase.overview}</p>
              {phase.sections.map(section => {
                const { Icon, color } = SECTION_ICONS[section.title];
                return (
                <section key={section.title} className="mt-4">
                  <h3 className="font-bold text-white flex items-center gap-2">
                    <Icon aria-hidden="true" className={`w-4 h-4 ${color}`} />
                    {section.title}
                  </h3>
                  <ul className="mt-1 list-disc pl-5 space-y-1 text-sm marker:text-muted">
                    {section.items.map(item => <li key={item}>{item}</li>)}
                  </ul>
                </section>
                );
              })}
            </article>
          );
        })}
      </div>

      <p className="mt-5 px-1 text-xs text-muted">
        Informacion i përgjithshëm, jo këshillë mjekësore. Flisni me mjekun ose gjinekologun për dhimbje të forta, gjakderdhje shumë të madhe ose menstruacione që mungojnë.
      </p>
    </div>
  );
};
