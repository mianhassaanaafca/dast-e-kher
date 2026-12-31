import { useEffect, useState } from 'react';
import { Animated, Platform, View, type DimensionValue } from 'react-native';
import { useApp } from '../lib/app';
import { C, styles } from './ui';

const SHAPE = '#EAE3E9';
const Bar = ({ width, height = 14 }: { width: DimensionValue; height?: number }) => <View style={{ width, height, borderRadius: 6, backgroundColor: SHAPE }} />;

/** Grey shapes where the content will be, so that the screen is never empty while it loads. */
export function Skeleton({ kind, columns = 2 }: { kind: 'grid' | 'rows' | 'post' | 'chat'; columns?: number }) {
  const { t } = useApp();
  const [glow] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const native = Platform.OS !== 'web';
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 0.5, duration: 700, useNativeDriver: native }),
      Animated.timing(glow, { toValue: 1, duration: 700, useNativeDriver: native }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [glow]);

  return (
    <Animated.View role="progressbar" accessibilityLabel={t('loading')} style={{ opacity: glow }}>
      {kind === 'grid' && [0, 1].map((row) => (
        <View key={row} style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingBottom: 18 }}>
          {Array.from({ length: columns }, (_, i) => (
            <View key={i} style={{ flex: 1, gap: 8 }}>
              <View style={{ width: '100%', aspectRatio: 1, borderRadius: 12, backgroundColor: SHAPE }} />
              <Bar width="80%" />
              <Bar width="50%" height={11} />
            </View>
          ))}
        </View>
      ))}
      {kind === 'rows' && [0, 1, 2, 3].map((row) => (
        <View key={row} style={[styles.row, { padding: 16, borderTopWidth: 1, borderTopColor: C.line }]}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: SHAPE }} />
          <View style={{ flex: 1, gap: 8 }}><Bar width="60%" /><Bar width="85%" height={11} /></View>
        </View>
      ))}
      {kind === 'post' && (
        <View style={{ gap: 14 }}>
          <View style={{ width: 300, height: 300, maxWidth: '100%', borderRadius: 14, backgroundColor: SHAPE }} />
          <Bar width="70%" height={22} /><Bar width="45%" /><Bar width="90%" /><Bar width="80%" />
        </View>
      )}
      {kind === 'chat' && (
        <View style={{ gap: 10, padding: 16 }}>
          {([['55%', 'flex-start'], ['40%', 'flex-end'], ['65%', 'flex-start'], ['50%', 'flex-end']] as const).map(([width, side]) => (
            <View key={width} style={{ alignSelf: side, width, height: 44, borderRadius: 14, backgroundColor: SHAPE }} />
          ))}
        </View>
      )}
    </Animated.View>
  );
}
