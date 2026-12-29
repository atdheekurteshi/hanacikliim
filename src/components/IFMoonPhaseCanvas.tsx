import React from 'react';

interface IFMoonPhaseCanvasProps {
  /** 0 when no cycle is known. */
  cycleDay: number;
  cycleLength: number;
  phaseColor: string;
}

const RADIUS = 55;

/** The lit part of the moon: new at the start of the cycle, full halfway through. */
function litPath(cycleDay: number, cycleLength: number): string {
  const progress = (cycleDay - 1) / cycleLength;
  const terminator = Math.cos(2 * Math.PI * progress) * RADIUS;
  const waxing = progress <= 0.5;
  const outerSweep = waxing ? 1 : 0;
  const innerSweep = terminator > 0 === waxing ? 0 : 1;
  return `M70 15A${RADIUS} ${RADIUS} 0 0 ${outerSweep} 70 125A${Math.abs(terminator).toFixed(2)} ${RADIUS} 0 0 ${innerSweep} 70 15Z`;
}

export const IFMoonPhaseCanvas: React.FC<IFMoonPhaseCanvasProps> = ({
  cycleDay,
  cycleLength,
  phaseColor
}) => {
  const halfCycle = cycleLength / 2;
  const isFullMoon = cycleDay >= Math.floor(halfCycle) - 1 && cycleDay <= Math.ceil(halfCycle) + 1;

  return (
    <div className="relative w-36 h-36 flex items-center justify-center">
      {/* Ambient Radial Glow */}
      <div
        className="absolute inset-0 rounded-full blur-xl opacity-40 transition-colors duration-500"
        style={{ backgroundColor: phaseColor }}
      />

      <svg aria-hidden="true" className="w-36 h-36 relative z-10" viewBox="0 0 140 140">
        <defs>
          <radialGradient id="fullMoonGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FFB800" stopOpacity="1" />
            <stop offset="60%" stopColor="#FF3366" stopOpacity="0.8" />
            <stop offset="100%" stopColor={phaseColor} stopOpacity="0.4" />
          </radialGradient>
          <clipPath id="moonClip">
            <circle cx="70" cy="70" r="55" />
          </clipPath>
        </defs>

        {/* Outer Ring */}
        <circle
          cx="70"
          cy="70"
          r="62"
          fill="none"
          stroke={phaseColor}
          strokeOpacity="0.4"
          strokeWidth="1.5"
          strokeDasharray="4 3"
        />

        {/* Backing Moon Sphere Base */}
        <circle cx="70" cy="70" r="55" fill="#18122B" />

        {/* Lit Area */}
        <g clipPath="url(#moonClip)">
          {cycleDay > 0 && (
            <path d={litPath(cycleDay, cycleLength)} fill={isFullMoon ? 'url(#fullMoonGlow)' : phaseColor} />
          )}

          {/* Craters */}
          <circle cx="55" cy="55" r="11" fill="#FFFFFF" fillOpacity="0.08" />
          <circle cx="90" cy="85" r="7" fill="#FFFFFF" fillOpacity="0.08" />
          <circle cx="65" cy="95" r="5" fill="#FFFFFF" fillOpacity="0.08" />
        </g>
      </svg>
    </div>
  );
};
