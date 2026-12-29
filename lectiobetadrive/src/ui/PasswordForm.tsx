import { useId, useState } from 'react';

import { useI18n } from '@/i18n';

/** The password goes to the PDF reader and is never kept. */
export function PasswordForm({ wrong, onAnswer }: { wrong: boolean; onAnswer: (password: string | null) => void }) {
  const { t } = useI18n();
  const [value, setValue] = useState('');
  const error = useId();
  return (
    <form
      className="password-form"
      onSubmit={(event) => {
        event.preventDefault();
        if (value) onAnswer(value);
      }}
    >
      <p>{t('passwordAsk')}</p>
      <input
        type="password"
        className="field"
        data-focus
        autoComplete="off"
        aria-label={t('password')}
        aria-invalid={wrong}
        aria-describedby={wrong ? error : undefined}
        placeholder={t('password')}
        value={value}
        onChange={(event) => setValue(event.target.value)}
      />
      {wrong && (
        <p id={error} role="alert" className="error-text">
          {t('passwordWrong')}
        </p>
      )}
      <button type="submit" className="button primary wide" disabled={!value}>
        {t('unlock')}
      </button>
    </form>
  );
}
