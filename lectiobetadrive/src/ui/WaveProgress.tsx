import { useMemo } from 'react';

import { wavePath } from '@/core/wave';
import { useI18n } from '@/i18n';

/** The wave of Lectio fills up with the pages already read. `label` says it to those who cannot see it. */
export function WaveProgress({ value, label }: { value: number; label: string }) {
  const { percent } = useI18n();
  const path = useMemo(() => wavePath([1], { width: 480, middle: 20, amplitude: 11, period: 40, floor: 1 }), []);
  return (
    <div className="wave-progress" role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <svg viewBox="0 0 480 40" preserveAspectRatio="none" aria-hidden="true">
        <path d={path} className="timeline-rest" />
        <path d={path} className="timeline-done" style={{ clipPath: `inset(-4px ${100 - value * 100}% -4px 0)` }} />
      </svg>
      <strong className="numbers">{percent(value)}</strong>
    </div>
  );
}
