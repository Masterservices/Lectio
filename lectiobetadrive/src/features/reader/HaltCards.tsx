import { ArrowRight, BookCheck, Coffee, ListChecks, ScanText } from 'lucide-react';

import type { BookMeta } from '@/app/library';
import { go } from '@/app/navigation';
import type { ReadingEngine } from '@/core/engine';
import { ScanStatus } from '@/features/scan/ScanStatus';
import { useI18n } from '@/i18n';

import { sectionTitle } from './Contents';
import type { Controls } from './controls';
import { useEngine } from './useEngine';

/** A table or a piece of code, whole: cutting it into words would destroy its meaning. */
export function WholeCard({ engine, controls }: { engine: ReadingEngine; controls: Controls }) {
  const { t } = useI18n();
  const block = engine.model.blocks[useEngine(engine, (e) => e.block)]!;
  return (
    <div className="whole-card" data-still>
      <p className="muted">{t(block.kind === 'table' ? 'wholeTable' : 'wholeCode')}</p>
      <div className="flow whole-content" dir={engine.model.direction}>
        {block.kind === 'table' ? (
          <div className="block-table">
            <table>
              <tbody>
                {block.text.split('\n').map((row, i) => (
                  <tr key={i}>
                    {row.split(' | ').map((cell, j) => (
                      <td key={j}>{cell}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <pre dir="ltr">{block.text}</pre>
        )}
      </div>
      <button type="button" className="button primary" onClick={controls.play}>
        {t('carryOn')} <ArrowRight size={20} className="flip" />
      </button>
    </div>
  );
}

interface HaltProps {
  engine: ReadingEngine;
  book: BookMeta;
  controls: Controls;
  onCheck: () => void;
}

/** The numbers of this reading, in three short columns. */
function Sum({ engine }: { engine: ReadingEngine }) {
  const { t, number, duration } = useI18n();
  const speed = engine.realSpeed;
  return (
    <dl className="sum numbers">
      <div>
        <dt>{t('readingTime')}</dt>
        <dd>{duration(engine.elapsedMs)}</dd>
      </div>
      <div>
        <dt>{t('wordsRead')}</dt>
        <dd>{number(engine.wordsRead)}</dd>
      </div>
      <div>
        <dt>{t('realSpeed')}</dt>
        <dd>{speed === null ? '—' : t('wpm', { n: Math.round(speed) })}</dd>
      </div>
    </dl>
  );
}

/** A moment to look away, at the end of a long section. */
export function BreakCard({ engine, controls, onCheck }: HaltProps) {
  const i18n = useI18n();
  const { t } = i18n;
  const finished = engine.sections[engine.sectionAt(Math.max(engine.word - 1, 0))];
  return (
    <div className="halt-card" data-still>
      <Coffee size={34} aria-hidden="true" />
      <h2>{t('breakTitle')}</h2>
      {finished && <p>{t('breakLead', { title: sectionTitle(finished, engine, i18n) })}</p>}
      <Sum engine={engine} />
      <div className="halt-actions">
        <button type="button" className="button primary" onClick={controls.play}>
          {t('carryOn')} <ArrowRight size={20} className="flip" />
        </button>
        <button type="button" className="button" onClick={onCheck}>
          <ListChecks size={20} /> {t('check')}
        </button>
      </div>
    </div>
  );
}

export function EndCard({ engine, book, onCheck }: HaltProps) {
  const { t } = useI18n();
  return (
    <div className="halt-card" data-still>
      <BookCheck size={34} aria-hidden="true" />
      <h2>{t('endTitle')}</h2>
      <p>{t('endLead', { title: book.title })}</p>
      <Sum engine={engine} />
      <div className="halt-actions">
        <button type="button" className="button primary" onClick={onCheck}>
          <ListChecks size={20} /> {t('check')}
        </button>
        <button type="button" className="button" onClick={() => go('library')}>
          {t('backToLibrary')}
        </button>
      </div>
    </div>
  );
}

/** Every page recognised so far has been read: the next ones are on their way. */
export function WaitCard({ book }: { book: BookMeta }) {
  const { t } = useI18n();
  return (
    <div className="halt-card wait-card" data-still>
      <ScanText size={34} aria-hidden="true" />
      <h2>{t(book.scan?.stopped ? 'waitStopped' : 'waitTitle')}</h2>
      <p>{t('waitLead')}</p>
      {book.scan && <ScanStatus book={book} />}
    </div>
  );
}
