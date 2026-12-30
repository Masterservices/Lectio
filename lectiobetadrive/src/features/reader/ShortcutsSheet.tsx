import { useI18n, type MessageKey } from '@/i18n';
import { Sheet } from '@/ui/Sheet';

export function ShortcutsSheet({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const space = t('keySpace');
  const keys: [string[], MessageKey][] = [
    [[space], 'shortcutPlay'],
    [[space], 'shortcutHold'],
    [['←', '→'], 'shortcutMove'],
    [['⇧ ←', '⇧ →'], 'shortcutParagraph'],
    [['↑', '↓'], 'shortcutSpeed'],
    [['M'], 'shortcutMode'],
    [['B'], 'shortcutMark'],
    [['S'], 'shortcutSearch'],
    [['F'], 'shortcutFull'],
  ];
  const gestures: MessageKey[] = ['gestureTap', 'gestureHold', 'gestureSwipe', 'gestureDrag', 'gestureWord', 'gestureFinger'];
  return (
    <Sheet title={t('shortcuts')} onClose={onClose}>
      <h3 className="section-title">{t('gestures')}</h3>
      <ul className="plain-list">
        {gestures.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ul>
      <h3 className="section-title">{t('keyboard')}</h3>
      <dl className="keys">
        {keys.map(([names, key]) => (
          <div key={key}>
            <dt>
              {names.map((name) => (
                <kbd key={name}>{name}</kbd>
              ))}
            </dt>
            <dd>{t(key)}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}
