import React from 'react';

/** The pictures used in the design. Labels and saved values never contain them. */
export const PICTURES = {
  moon: '🌙',
  water: '💧',
  book: '📖',
  search: '🔍',
  sparkles: '✨',
  flow: '🩸',
  pain: '⚡'
};

export const MOOD_PICTURES: Record<string, string> = {
  'E qetë': '🌸',
  'E lumtur': '😊',
  'E lodhur': '😴',
  'Nën tension': '⚡',
  'Me dhimbje': '🩹',
  'E ndjeshme': '🥺',
  Energjike: '🔥',
  'E pikëlluar': '🌧️'
};

export const PHASE_PICTURES: Record<string, string> = {
  MENSTRUALE: '🩸',
  FOLIKULARE: '🌸',
  OVULUESE: '✨',
  LUTEALE: '🌙'
};

/** Decoration only: screen readers skip it, so the text beside it must say everything. */
export const Emoji: React.FC<{ symbol?: string }> = ({ symbol }) =>
  symbol ? <span aria-hidden="true">{symbol}</span> : null;
