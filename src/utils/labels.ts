// Earlier versions saved these choices with English words or emoji in them. Saved entries keep
// the old text until they are edited, so every screen reads them through currentLabel.
const RENAMED_LABELS = new Map([
  ['Dhimbje menstruale (Cramps)', 'Dhimbje menstruale'],
  ['Puchrra (Acne)', 'Puçrra (akne)'],
  ['Me lëng (Watery)', 'I lëngshëm'],
  ['Krem (Creamy)', 'Kremoz'],
  ['E bardhë veze (Egg white / Fertile)', 'Si e bardha e vezës (pjellor)'],
  ['E trashë (Sticky)', 'Ngjitës'],
  ['🌸 E qetë', 'E qetë'],
  ['😊 E lumtur', 'E lumtur'],
  ['😴 E lodhur', 'E lodhur'],
  ['⚡ Nën tension', 'Nën tension'],
  ['🩹 Me dhimbje', 'Me dhimbje'],
  ['🥺 E ndjeshme', 'E ndjeshme'],
  ['🔥 Energjike', 'Energjike'],
  ['🌧️ E pikëlluar', 'E pikëlluar'],
]);

export function currentLabel(saved: string): string {
  return RENAMED_LABELS.get(saved) ?? saved;
}

/** The distinct symptoms in a saved comma-separated list. */
export function symptomLabels(saved: string): string[] {
  const names = saved.split(',').map(name => currentLabel(name.trim())).filter(Boolean);
  return [...new Set(names)];
}
