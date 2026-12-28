import type { ReactNode } from 'react';
import { Platform, View, type ViewStyle } from 'react-native';

import type { Direction } from '@/i18n/languages';

interface Props {
  direction: Direction;
  style?: ViewStyle;
  testID?: string;
  children: ReactNode;
}

/** Sets layout direction for everything inside. React Native Web needs the `dir` attribute. */
export function DirectionView({ direction, style, testID, children }: Props) {
  const webProps = Platform.OS === 'web' ? { dir: direction } : null;
  return (
    <View testID={testID} {...webProps} style={[style, { direction }]}>
      {children}
    </View>
  );
}
