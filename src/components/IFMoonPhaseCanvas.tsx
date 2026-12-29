import React from 'react';

interface IFMoonPhaseCanvasProps {
  /** 0 when no cycle is known. */
  cycleDay: number;
  cycleLength: number;
  phaseColor: string;
}

const RADIUS = 48;

/** The lit part of the moon: new at the start of the cycle, full halfway through. */
function litPath(cycleDay: number, cycleLength: number): string {
  const progress = (cycleDay - 1) / cycleLength;
  const terminator = Math.cos(2 * Math.PI * progress) * RADIUS;
  const waxing = progress <= 0.5;
  const outerSweep = waxing ? 1 : 0;
  const innerSweep = terminator > 0 === waxing ? 0 : 1;
  return `M50 2A${RADIUS} ${RADIUS} 0 0 ${outerSweep} 50 98A${Math.abs(terminator).toFixed(2)} ${RADIUS} 0 0 ${innerSweep} 50 2Z`;
}

export const IFMoonPhaseCanvas: React.FC<IFMoonPhaseCanvasProps> = ({ cycleDay, cycleLength, phaseColor }) => (
  <svg aria-hidden="true" className="w-24 h-24 shrink-0" viewBox="0 0 100 100">
    <circle cx="50" cy="50" r={RADIUS} fill="#2A2734" />
    {cycleDay > 0 && <path d={litPath(cycleDay, cycleLength)} fill={phaseColor} />}
  </svg>
);
