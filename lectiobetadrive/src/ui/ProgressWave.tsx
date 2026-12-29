import { useMemo } from 'react';

import { waveY, wavePath } from '@/core/wave';

const shape = { width: 260, middle: 13, amplitude: 8, period: 26, floor: 0.3 };

/** The wave of a book, filled up to the current place, with the orange point on it. */
export function ProgressWave({ profile, value, rtl }: { profile: number[]; value: number; rtl?: boolean }) {
  const path = useMemo(() => wavePath(profile, shape), [profile]);
  const x = 6 + (shape.width - 12) * Math.min(Math.max(value, 0), 1);
  return (
    <svg className="progress-wave" viewBox={`0 0 ${shape.width} 26`} aria-hidden="true" style={rtl ? { transform: 'scaleX(-1)' } : undefined}>
      <path d={path} className="rest" />
      <path d={path} className="done" style={{ clipPath: `inset(-4px ${100 - (x / shape.width) * 100}% -4px 0)` }} />
      <circle cx={x} cy={waveY(profile, x, shape)} r="5" />
    </svg>
  );
}
