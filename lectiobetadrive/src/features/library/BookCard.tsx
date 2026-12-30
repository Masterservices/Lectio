import {
  BookMarked,
  BookOpen,
  CircleCheck,
  EllipsisVertical,
  GraduationCap,
  Info,
  Pencil,
  RotateCcw,
  ScanText,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';

import { removeBook, unfinished, updateBook, type BookMeta } from '@/app/library';
import { go } from '@/app/navigation';
import { useScans } from '@/app/scans';
import { i18n, useI18n } from '@/i18n';
import { Cover, forgetCover } from '@/ui/Cover';
import { Sheet } from '@/ui/Sheet';
import { toast } from '@/ui/toast';

import { DetailsSheet } from './DetailsSheet';

import './library.css';

type Panel = 'menu' | 'rename' | 'details' | 'remove';

export function BookCard({ book }: { book: BookMeta }) {
  const { t, percent } = useI18n();
  const [panel, setPanel] = useState<Panel | null>(null);
  const done = book.finishedAt !== null && (book.progress >= 1 || book.progress === 0);
  const started = book.progress > 0 && !done;
  const close = () => setPanel(null);
  return (
    <article className="book">
      <button type="button" className="book-open" aria-label={t('openBook', { title: book.title })} onClick={() => go('read', book.id)}>
        <Cover book={book} />
        {started && (
          <span className="book-progress" aria-hidden="true">
            <span style={{ width: `${Math.max(book.progress * 100, 3)}%` }} />
          </span>
        )}
      </button>
      <div className="book-foot">
        <div className="grow">
          <h3 className="clamp-2" dir="auto">
            {book.title}
          </h3>
          <p className="muted numbers">
            {done ? (
              <>
                <CircleCheck size={15} aria-hidden="true" /> {t('finished')}
              </>
            ) : book.scan && unfinished(book) ? (
              <ScanShare book={book} />
            ) : started ? (
              percent(book.progress)
            ) : (
              t(book.realPages ? 'pages' : 'aboutPages', { n: book.pages })
            )}
          </p>
        </div>
        <button type="button" className="icon-button" aria-label={t('bookMenu', { title: book.title })} onClick={() => setPanel('menu')}>
          <EllipsisVertical size={20} />
        </button>
      </div>
      {panel === 'menu' && <Menu book={book} onClose={close} onPanel={setPanel} />}
      {panel === 'rename' && <Rename book={book} onClose={close} />}
      {panel === 'details' && <DetailsSheet book={book} onClose={close} />}
      {panel === 'remove' && (
        <Sheet
          title={t('removeTitle')}
          onClose={close}
          foot={
            <>
              <button type="button" className="button" onClick={close}>
                {t('cancel')}
              </button>
              <button
                type="button"
                className="button danger"
                onClick={() => {
                  close();
                  forgetCover(book.id);
                  void removeBook(book.id).then(() => toast(i18n().t('removed')));
                }}
              >
                {t('remove')}
              </button>
            </>
          }
        >
          <p>{t('removeDetail', { title: book.title })}</p>
        </Sheet>
      )}
    </article>
  );
}

/** How much of a scan has been recognised, or that the work waits for its reader. */
function ScanShare({ book }: { book: BookMeta }) {
  const { t, percent } = useI18n();
  const live = useScans(({ id, done, total }) => (id === book.id ? done / Math.max(total, 1) : null));
  const { done, total, stopped } = book.scan!;
  return (
    <>
      <ScanText size={15} aria-hidden="true" />
      {live === null && stopped ? t('scanHalted') : t('scanShare', { share: percent(live ?? done / Math.max(total, 1)) })}
    </>
  );
}

function Menu({ book, onClose, onPanel }: { book: BookMeta; onClose: () => void; onPanel: (panel: Panel) => void }) {
  const { t } = useI18n();
  const run = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <Sheet title={book.title} onClose={onClose}>
      <button type="button" className="menu-item" onClick={run(() => go('read', book.id))}>
        <BookOpen size={22} /> {t('open')}
      </button>
      <button type="button" className="menu-item" onClick={() => onPanel('rename')}>
        <Pencil size={22} /> {t('rename')}
      </button>
      <button type="button" className="menu-item" onClick={run(() => updateBook(book.id, { study: !book.study }))}>
        <GraduationCap size={22} /> {t(book.study ? 'removeFromStudy' : 'addToStudy')}
      </button>
      {book.progress < 1 && (
        <button type="button" className="menu-item" onClick={run(() => updateBook(book.id, { progress: 1, page: book.pages, finishedAt: Date.now() }))}>
          <BookMarked size={22} /> {t('markFinished')}
        </button>
      )}
      {book.progress > 0 && (
        <button
          type="button"
          className="menu-item"
          onClick={run(() => updateBook(book.id, { progress: 0, page: 1, position: { block: 0, offset: 0 }, finishedAt: null }))}
        >
          <RotateCcw size={22} /> {t('restart')}
        </button>
      )}
      <button type="button" className="menu-item" onClick={() => onPanel('details')}>
        <Info size={22} /> {t('details')}
      </button>
      <button type="button" className="menu-item danger" onClick={() => onPanel('remove')}>
        <Trash2 size={22} /> {t('remove')}
      </button>
    </Sheet>
  );
}

function Rename({ book, onClose }: { book: BookMeta; onClose: () => void }) {
  const { t } = useI18n();
  const [title, setTitle] = useState(book.title);
  const save = () => {
    if (title.trim()) updateBook(book.id, { title: title.trim() });
    onClose();
  };
  return (
    <Sheet
      title={t('rename')}
      onClose={onClose}
      foot={
        <button type="button" className="button primary" disabled={!title.trim()} onClick={save}>
          {t('save')}
        </button>
      }
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save();
        }}
      >
        <input
          className="field"
          dir="auto"
          data-focus
          value={title}
          maxLength={200}
          aria-label={t('bookTitle')}
          onChange={(event) => setTitle(event.target.value)}
        />
      </form>
    </Sheet>
  );
}
