import { useState } from 'react';

import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { Sheet } from '@/components/Sheet';
import { useI18n } from '@/i18n/I18nProvider';

/** Says plainly that import does not exist yet. L2 replaces the sheet with the file picker. */
export function ImportButton({ variant }: { variant?: 'primary' | 'secondary' }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <Button
        icon="import"
        variant={variant}
        label={t('import.action')}
        onPress={() => setOpen(true)}
      />
      <Sheet title={t('import.unavailable.title')} visible={open} onClose={close}>
        <AppText color="textMuted">{t('import.unavailable.body')}</AppText>
        <Button variant="secondary" label={t('common.close')} onPress={close} />
      </Sheet>
    </>
  );
}
