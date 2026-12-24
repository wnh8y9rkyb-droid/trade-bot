import React from 'react';
import { Text, View } from 'react-native';
import { C, F } from '../theme';
import { FadeUp, T } from './ui';
import { Tip } from '../content/course';

export function TipCard({ tip, accent, animate = true }: { tip: Tip; accent: string; animate?: boolean }) {
  const Wrap = animate ? FadeUp : (View as any);
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 18 }}>
      <Text style={[T.h2, { marginBottom: 12 }]}>{tip.title}</Text>
      <View style={{ gap: 14 }}>
        {tip.points.map((pt, i) => (
          <Wrap key={i} delay={120 + i * 110}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ width: 24, height: 24, borderRadius: 7, backgroundColor: accent + '26', alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                <Text style={{ color: accent, fontFamily: F.bold, fontSize: 12.5 }}>{i + 1}</Text>
              </View>
              <Text style={[T.body, { flex: 1 }]}>{pt}</Text>
            </View>
          </Wrap>
        ))}
      </View>
    </View>
  );
}
