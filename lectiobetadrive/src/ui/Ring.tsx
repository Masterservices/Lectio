import type { ReactNode } from 'react';

/** A share of a whole. Without a value it stays empty rather than showing a guess. */
export function Ring({ share, size = 148, children }: { share: number | null; size?: number; children: ReactNode }) {
  const radius = 42;
  const length = 2 * Math.PI * radius;
  return (
    <div className="ring" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="var(--line)" strokeWidth="8" />
        {share !== null && share > 0 && (
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="var(--good-fill)"
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={`${length * share} ${length}`}
            transform="rotate(-90 50 50)"
          />
        )}
      </svg>
      <div className="ring-text">{children}</div>
    </div>
  );
}
