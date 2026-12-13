import React from 'react';
import { Text, View } from 'react-native';
import { C, F } from '../theme';
import { FadeUp, T } from './ui';
import { Tip } from '../content/course';

export function TipCard({ tip, accent, animate = true }: { tip: Tip; accent: string; animate?: boolean }) {
  const Wrap = animate ? FadeUp : (View as any);
  return (
    <View style={{ backgroundColor: C.card, borderRadius: 22, borderWidth: 2, borderColor: C.line, padding: 18 }}>
      <Text style={[T.h2, { marginBottom: 12 }]}>{tip.title}</Text>
      <View style={{ gap: 14 }}>
        {tip.points.map((pt, i) => (
          <Wrap key={i} delay={120 + i * 110}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: accent, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                <Text style={{ color: '#fff', fontFamily: F.black, fontSize: 14 }}>{i + 1}</Text>
              </View>
              <Text style={[T.body, { flex: 1 }]}>{pt}</Text>
            </View>
          </Wrap>
        ))}
      </View>
    </View>
  );
}
