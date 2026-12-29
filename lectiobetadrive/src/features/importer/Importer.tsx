import { FileUp } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { wavePath } from '@/core/wave';
import { useI18n, type MessageKey } from '@/i18n';
import type { ImportErrorCode } from '@/import/types';
import { PasswordForm } from '@/ui/PasswordForm';
import { Sheet } from '@/ui/Sheet';

import { chooseFile, closeImport, FILE_INPUT, importFiles, importText, isImporting, useImport } from './importer';

import './importer.css';

const accepted = '.pdf,.epub,.fb2,.zip,.docx,.odt,.txt,.md,.html,.htm';

const reasons: Record<ImportErrorCode, MessageKey> = {
  empty: 'errorEmpty',
  unsupported: 'errorUnsupported',
  kindle: 'errorKindle',
  invalid: 'errorInvalid',
  protected: 'errorProtected',
  password: 'errorPassword',
  scanned: 'errorScanned',
  garbled: 'errorGarbled',
  'too-large': 'errorTooLarge',
  cancelled: 'errorCancelled',
};

/** Always present: the file input, the drop zone and the panels of the import. */
export function Importer() {
  const { t } = useI18n();
  const state = useImport();
  const over = useDropZone();
  const slow = useSlow(state.step === 'working');
  return (
    <>
      <input
        id={FILE_INPUT}
        type="file"
        hidden
        multiple
        // Phones hide the formats they do not know: there, Lectio sorts the files itself.
        accept={matchMedia('(pointer: fine)').matches ? accepted : undefined}
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          void importFiles(files);
        }}
      />
      {over && (
        <div className="drop-zone">
          <div>
            <FileUp size={52} strokeWidth={1.5} />
            <p>{t('dropHere')}</p>
            <small>{t('importFormats')}</small>
          </div>
        </div>
      )}
      {state.step === 'working' && slow && (
        <Sheet
          title={t('importing')}
          onClose={closeImport}
          foot={
            <button type="button" className="button" onClick={closeImport}>
              {t('cancel')}
            </button>
          }
        >
          <p className="truncate" dir="auto">
            {state.name}
          </p>
          <WaveProgress value={state.progress} />
          <p className="muted" role="status">
            {t(state.progress === 0 ? 'stepOpening' : state.progress < 1 ? 'stepPages' : 'stepShaping')}
          </p>
        </Sheet>
      )}
      {state.step === 'password' && (
        <Sheet title={t('passwordTitle')} onClose={() => state.answer(null)}>
          <PasswordForm key={String(state.wrong)} wrong={state.wrong} onAnswer={state.answer} />
        </Sheet>
      )}
      {state.step === 'error' && (
        <Sheet
          title={t('importFailed')}
          onClose={closeImport}
          foot={
            <>
              <button type="button" className="button" onClick={closeImport}>
                {t('close')}
              </button>
              <button
                type="button"
                className="button primary"
                onClick={() => {
                  closeImport();
                  chooseFile();
                }}
              >
                {t('anotherFile')}
              </button>
            </>
          }
        >
          <p className="muted truncate" dir="auto">
            {state.name}
          </p>
          <p className="import-error" role="alert">
            {t(reasons[state.code])}
          </p>
        </Sheet>
      )}
      {state.step === 'paste' && <PasteSheet />}
    </>
  );
}

function PasteSheet() {
  const { t } = useI18n();
  const [text, setText] = useState('');
  return (
    <Sheet
      title={t('pasteText')}
      onClose={closeImport}
      foot={
        <button type="button" className="button primary" disabled={!text.trim()} onClick={() => void importText(text)}>
          {t('pasteRead')}
        </button>
      }
    >
      <textarea
        className="field paste-field"
        dir={text ? 'auto' : undefined}
        data-focus
        value={text}
        placeholder={t('pasteHint')}
        aria-label={t('pasteText')}
        onChange={(event) => setText(event.target.value)}
      />
    </Sheet>
  );
}

/** The wave of Lectio fills up with the pages already read. */
function WaveProgress({ value }: { value: number }) {
  const { percent } = useI18n();
  const path = useMemo(() => wavePath([1], { width: 480, middle: 20, amplitude: 11, period: 40, floor: 1 }), []);
  return (
    <div className="wave-progress" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <svg viewBox="0 0 480 40" preserveAspectRatio="none" aria-hidden="true">
        <path d={path} className="timeline-rest" />
        <path d={path} className="timeline-done" style={{ clipPath: `inset(-4px ${100 - value * 100}% -4px 0)` }} />
      </svg>
      <strong className="numbers">{percent(value)}</strong>
    </div>
  );
}

/** Quick imports finish before a panel would have time to appear. */
function useSlow(active: boolean): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => setSlow(true), 250);
    return () => {
      window.clearTimeout(timer);
      setSlow(false);
    };
  }, [active]);
  return slow;
}

/** Files can be dropped anywhere, or pasted. */
function useDropZone(): boolean {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  useEffect(() => {
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files');
    const enter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth.current += 1;
      setOver(true);
    };
    const leave = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth.current = Math.max(depth.current - 1, 0);
      if (depth.current === 0) setOver(false);
    };
    const move = (event: DragEvent) => {
      if (hasFiles(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth.current = 0;
      setOver(false);
      void importFiles(event.dataTransfer?.files ?? []);
    };
    const paste = (event: ClipboardEvent) => {
      if ((event.target as Element).closest?.('input, textarea') || document.querySelector('dialog[open]') || isImporting()) return;
      const files = event.clipboardData?.files;
      if (files?.length) return void importFiles(files);
      const text = event.clipboardData?.getData('text/plain') ?? '';
      if (text.trim().length > 200) void importText(text);
    };
    window.addEventListener('dragenter', enter);
    window.addEventListener('dragleave', leave);
    window.addEventListener('dragover', move);
    window.addEventListener('drop', drop);
    window.addEventListener('paste', paste);
    return () => {
      window.removeEventListener('dragenter', enter);
      window.removeEventListener('dragleave', leave);
      window.removeEventListener('dragover', move);
      window.removeEventListener('drop', drop);
      window.removeEventListener('paste', paste);
    };
  }, []);
  return over;
}
