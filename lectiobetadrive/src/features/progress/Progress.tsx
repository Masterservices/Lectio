import { useMemo, useState, type ReactNode } from 'react';

import { useLibrary } from '@/app/library';
import { go } from '@/app/navigation';
import { usePref } from '@/app/prefs';
import { followedSpeed, GOOD_SCORE, lastDays, streak, totals } from '@/core/stats';
import { useI18n } from '@/i18n';
import { ProgressWave } from '@/ui/ProgressWave';

import { ChecksChart, DaysChart, groupChecks } from './charts';

import './progress.css';

/** Checks needed before saying which speed the reader can follow. */
const ENOUGH = 3;

export function Progress() {
  const i18n = useI18n();
  const { t, number, percent, minutes } = i18n;
  const sessions = useLibrary((state) => state.sessions);
  const finished = useLibrary((state) => state.books.filter((book) => book.finishedAt !== null).length);
  const goal = usePref('goalMinutes');
  const now = useMemo(() => new Date(), []);
  const days = useMemo(() => lastDays(sessions, 14, now), [sessions, now]);
  const sum = useMemo(() => totals(sessions), [sessions]);
  const checks = useMemo(() => sessions.flatMap((session) => session.checks), [sessions]);
  const groups = useMemo(() => groupChecks(checks), [checks]);

  if (sessions.length === 0) {
    return (
      <div className="page empty-page">
        <div className="empty-wave" aria-hidden="true">
          <ProgressWave profile={[0.1, 0.2, 0.35, 0.5, 0.65, 0.85, 1]} value={0} />
        </div>
        <h1 className="page-title">{t('progressEmpty')}</h1>
        <p className="muted">{t('progressEmptyDetail')}</p>
        <button type="button" className="button primary" onClick={() => go('library')}>
          {t('startReading')}
        </button>
      </div>
    );
  }

  const followed = followedSpeed(checks);
  const verdict =
    checks.length < ENOUGH
      ? t('followedUnknown', { n: ENOUGH - checks.length })
      : followed
        ? t('followed', { wpm: t('wpm', { n: followed.speed }) })
        : t('followedNone', { score: percent(GOOD_SCORE) });

  return (
    <div className="page progress-page">
      <h1 className="page-title">{t('progress')}</h1>
      <dl className="tiles">
        <Tile label={t('timeTotal')} value={minutes(sum.elapsedMs)} />
        <Tile label={t('wordsTotal')} value={number(sum.words)} />
        <Tile
          label={t('realSpeed')}
          value={sum.speed === null ? '—' : number(Math.round(sum.speed))}
          unit={sum.speed === null ? undefined : t('wpmUnit')}
        />
        <Tile label={t('comprehension')} value={sum.comprehension === null ? '—' : percent(sum.comprehension)} />
        <Tile label={t('streak')} value={number(streak(sessions, now))} />
        <Tile label={t('booksFinished')} value={number(finished)} />
      </dl>

      <div className="charts">
        <ChartCard
          title={t('last14')}
          legend={
            <p className="legend">
              <span className="legend-line">{t('goalLine', { n: goal })}</span>
              <span className="legend-sun">{t('goalDone')}</span>
            </p>
          }
          chart={<DaysChart days={days} goal={goal} />}
          columns={[t('dayColumn'), t('minutesColumn')]}
          rows={[...days].reverse().map((day) => [i18n.date(day.date.getTime(), { weekday: 'short', day: 'numeric', month: 'short' }), number(Math.round(day.minutes))])}
        />
        <ChartCard
          title={t('speedAndUnderstanding')}
          detail={verdict}
          note={groups.length > 0 ? t('speedAndUnderstandingDetail') : undefined}
          chart={groups.length > 0 ? <ChecksChart groups={groups} /> : null}
          columns={[t('chosenSpeed'), t('scoreColumn'), t('checksColumn')]}
          rows={groups.map((group) => [t('wpm', { n: group.wpm }), percent(group.score), number(group.count)])}
        />
      </div>

      <section className="card last-readings">
        <h2 className="section-title">{t('lastReadings')}</h2>
        <ul className="history">
          {[...sessions]
            .reverse()
            .slice(0, 10)
            .map((session) => {
              const one = totals([session]);
              return (
                <li key={session.id}>
                  <span className="grow">
                    <strong className="truncate" dir="auto">
                      {session.title}
                    </strong>
                    <small className="muted">
                      {i18n.day(session.startedAt)} · {minutes(session.elapsedMs)}
                    </small>
                  </span>
                  <span className="numbers history-numbers">
                    {one.speed === null ? '—' : t('wpm', { n: Math.round(one.speed) })}
                    {one.comprehension !== null && (
                      <small className="muted">
                        {t('comprehension')} {percent(one.comprehension)}
                      </small>
                    )}
                  </span>
                </li>
              );
            })}
        </ul>
      </section>
    </div>
  );
}

function Tile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="card tile">
      <dt>{label}</dt>
      <dd>
        {value} {unit && <small>{unit}</small>}
      </dd>
    </div>
  );
}

/** Each chart can also be read as a table. */
function ChartCard({
  title,
  detail,
  note,
  legend,
  chart,
  columns,
  rows,
}: {
  title: string;
  detail?: string;
  note?: string;
  legend?: ReactNode;
  chart: ReactNode;
  columns: string[];
  rows: string[][];
}) {
  const { t } = useI18n();
  const [table, setTable] = useState(false);
  return (
    <section className="card chart-card">
      <h2 className="section-title">{title}</h2>
      {detail && <p>{detail}</p>}
      {!table && legend}
      {table ? (
        <div className="chart-table">
          <table>
            <thead>
              <tr>
                {columns.map((column) => (
                  <th key={column} scope="col">
                    {column}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j} className="numbers">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        chart
      )}
      {chart && note && !table && <p className="muted chart-note">{note}</p>}
      {chart && (
        <button type="button" className="link" onClick={() => setTable(!table)}>
          {t(table ? 'asChart' : 'asTable')}
        </button>
      )}
    </section>
  );
}
