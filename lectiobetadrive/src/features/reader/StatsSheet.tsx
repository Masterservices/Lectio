import { BookOpen, Clock, Gauge, ListChecks, Timer } from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { useLibrary, type BookMeta } from '@/app/library';
import { usePref } from '@/app/prefs';
import type { ReadingEngine } from '@/core/engine';
import { GOOD_SCORE, totals, type Check } from '@/core/stats';
import { useI18n } from '@/i18n';
import { Segments } from '@/ui/controls';
import { Ring } from '@/ui/Ring';
import { Sheet } from '@/ui/Sheet';

export const scoreOf = (checks: readonly Check[]): number | null => {
  const asked = checks.reduce((sum, check) => sum + check.asked, 0);
  return asked > 0 ? checks.reduce((sum, check) => sum + check.correct, 0) / asked : null;
};

export function Figure({ icon, label, detail, value }: { icon: ReactNode; label: string; detail?: string; value: string }) {
  return (
    <div className="figure-row">
      <span className="figure-icon">{icon}</span>
      <span className="grow">
        {label}
        {detail && <small>{detail}</small>}
      </span>
      <strong className="numbers">{value}</strong>
    </div>
  );
}

interface Props {
  engine: ReadingEngine;
  book: BookMeta;
  checks: Check[];
  onCheck: () => void;
  onClose: () => void;
}

export function StatsSheet({ engine, book, checks, onCheck, onClose }: Props) {
  const i18n = useI18n();
  const { t, number, percent, duration } = i18n;
  const [tab, setTab] = useState<'now' | 'all'>('now');
  const wpm = usePref('wpm');
  const sessions = useLibrary((state) => state.sessions);
  const mine = sessions.filter((session) => session.book === book.id).reverse();
  const share = scoreOf(checks);
  const real = engine.realSpeed;

  return (
    <Sheet title={t('statistics')} onClose={onClose}>
      <Segments
        label={t('statistics')}
        value={tab}
        onChange={setTab}
        options={[
          { value: 'now', label: t('thisReading') },
          { value: 'all', label: t('history') },
        ]}
      />
      {tab === 'now' ? (
        <>
          <div className="stats-ring">
            <Ring share={share}>
              <strong className="numbers">{share === null ? '—' : percent(share)}</strong>
              <small>{t('comprehension')}</small>
            </Ring>
          </div>
          <Figure icon={<Gauge size={20} />} label={t('chosenSpeed')} value={t('wpm', { n: wpm })} />
          <Figure
            icon={<Timer size={20} />}
            label={t('realSpeed')}
            detail={t('realSpeedDetail')}
            value={real === null ? '—' : t('wpm', { n: Math.round(real) })}
          />
          <Figure icon={<Clock size={20} />} label={t('readingTime')} value={duration(engine.elapsedMs)} />
          <Figure icon={<BookOpen size={20} />} label={t('wordsRead')} value={number(engine.wordsRead)} />
          <div className={`advice ${share !== null && share >= GOOD_SCORE ? 'good' : ''}`}>
            <p>{t(share === null ? 'checkLead' : share >= 0.99 ? 'checkGreat' : share >= GOOD_SCORE ? 'checkGood' : 'checkLow')}</p>
            <button type="button" className="button primary wide" onClick={onCheck}>
              <ListChecks size={20} /> {t('check')}
            </button>
          </div>
        </>
      ) : mine.length === 0 ? (
        <p className="empty-note">{t('noHistory')}</p>
      ) : (
        <ul className="history">
          {mine.map((session) => {
            const sum = totals([session]);
            return (
              <li key={session.id}>
                <span className="grow">
                  <strong>{i18n.day(session.startedAt)}</strong>
                  <small className="muted">
                    {i18n.minutes(session.elapsedMs)} · {t('words', { n: session.words })}
                  </small>
                </span>
                <span className="numbers history-numbers">
                  {sum.speed === null ? '—' : t('wpm', { n: Math.round(sum.speed) })}
                  <small className="muted">
                    {t('comprehension')} {sum.comprehension === null ? '—' : percent(sum.comprehension)}
                  </small>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Sheet>
  );
}
