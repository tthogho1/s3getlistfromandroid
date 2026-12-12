import { type ComponentRef, Fragment, useEffect, useMemo, useRef } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Text, TouchableRipple, useTheme } from 'react-native-paper';

import { TEST_IDS } from '@/constants/testIds';
import { toPathSegments } from '@/utils/s3Path';

interface Props {
  /** 先頭（ルート）に表示するラベル。バケット名 */
  rootLabel: string;
  prefix: string;
  onSelect: (prefix: string) => void;
}

/** パスバー（バケット名 / a / b）。末尾（現在の階層）は強調表示し、タップできない */
export function PathBar({ rootLabel, prefix, onSelect }: Props) {
  const theme = useTheme();
  const segments = useMemo(() => toPathSegments(prefix, rootLabel), [prefix, rootLabel]);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  // 深い階層でも現在の階層が見えるよう、右端までスクロールする
  useEffect(() => {
    scrollRef.current?.scrollToEnd({ animated: false });
  }, [prefix]);

  return (
    <ScrollView
      ref={scrollRef}
      testID={TEST_IDS.listPathBar}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={[styles.bar, { borderBottomColor: theme.colors.outlineVariant }]}
      contentContainerStyle={styles.content}
    >
      {segments.map((seg, i) => {
        const current = i === segments.length - 1;
        return (
          <Fragment key={seg.prefix}>
            {i > 0 && <Text style={styles.separator}>/</Text>}
            <TouchableRipple
              testID={TEST_IDS.listPathSegment(i)}
              accessibilityRole="button"
              accessibilityState={{ disabled: current }}
              disabled={current}
              onPress={() => onSelect(seg.prefix)}
              style={styles.segment}
            >
              <Text
                variant="labelLarge"
                style={{
                  color: current ? theme.colors.onSurface : theme.colors.primary,
                  fontWeight: current ? 'bold' : 'normal',
                }}
              >
                {seg.label}
              </Text>
            </TouchableRipple>
          </Fragment>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  bar: { flexGrow: 0, borderBottomWidth: StyleSheet.hairlineWidth },
  content: { alignItems: 'center', paddingHorizontal: 8 },
  segment: { paddingHorizontal: 8, paddingVertical: 10 },
  separator: { opacity: 0.6 },
});
