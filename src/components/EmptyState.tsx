import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme/tokens';

import { AppText } from './AppText';
import { PageIllustration } from './ReadingMark';

interface Props {
  title: string;
  body: string;
  children?: ReactNode;
}

export function EmptyState({ title, body, children }: Props) {
  return (
    <View style={styles.container}>
      <PageIllustration />
      <View style={styles.text}>
        <AppText variant="title" center>
          {title}
        </AppText>
        <AppText color="textMuted" center>
          {body}
        </AppText>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.lg,
  },
  text: { maxWidth: 360, gap: spacing.sm },
});
