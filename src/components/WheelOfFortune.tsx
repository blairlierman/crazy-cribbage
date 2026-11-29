import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Svg, { Circle, Path, Text as SvgText } from 'react-native-svg';
import { WheelEffect, WHEEL_EFFECTS } from '../game/abilityScoring';

interface WheelOfFortuneProps {
  effect: WheelEffect;
  handNumber: number;
  visible: boolean;
  onContinue: () => void;
}

const SIZE = 240;
const CENTER = SIZE / 2;
const RADIUS = 112;
const COLORS = ['#1976D2', '#C62828', '#388E3C', '#AD1457', '#6A1B9A', '#E65100'];
const ICONS: Record<WheelEffect['id'], string> = {
  fortune_plus_two: '+2',
  fortune_minus_two: '-2',
  pair_bonus: 'P+',
  pair_penalty: 'P-',
  fifteen_bonus: '15+',
  fifteen_penalty: '15-',
};

function point(angle: number, radius: number) {
  const radians = (angle * Math.PI) / 180;
  return {
    x: CENTER + radius * Math.cos(radians),
    y: CENTER + radius * Math.sin(radians),
  };
}

export default function WheelOfFortune({
  effect,
  handNumber,
  visible,
  onContinue,
}: WheelOfFortuneProps) {
  const rotation = useRef(new Animated.Value(0)).current;
  const [finished, setFinished] = useState(false);
  const index = WHEEL_EFFECTS.findIndex((option) => option.id === effect.id);

  useEffect(() => {
    if (!visible) return;
    setFinished(false);
    rotation.setValue(0);
    const animation = Animated.timing(rotation, {
      toValue: 1440 + index * (360 / WHEEL_EFFECTS.length),
      duration: 2200,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished: completed }) => {
      if (completed) setFinished(true);
    });
    return () => animation.stop();
  }, [handNumber, index, rotation, visible]);

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={() => undefined}>
      <View style={styles.overlay}>
        <View style={styles.dialog} accessibilityViewIsModal>
          <Text style={styles.title}>Wheel of Fortune</Text>
          <Text style={styles.subtitle}>Spinning for hand {handNumber}</Text>
          <View style={styles.wheel} accessibilityLabel="Wheel of Fortune options">
            <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
              {WHEEL_EFFECTS.map((option, i) => {
                const centerAngle = -90 + i * (360 / WHEEL_EFFECTS.length);
                const start = point(centerAngle - 180 / WHEEL_EFFECTS.length, RADIUS);
                const end = point(centerAngle + 180 / WHEEL_EFFECTS.length, RADIUS);
                const label = point(centerAngle, RADIUS * 0.69);
                return (
                  <React.Fragment key={option.id}>
                    <Path
                      d={`M ${CENTER} ${CENTER} L ${start.x} ${start.y} A ${RADIUS} ${RADIUS} 0 0 1 ${end.x} ${end.y} Z`}
                      fill={COLORS[i]}
                      stroke="#fff"
                      strokeWidth={2}
                    />
                    <SvgText
                      x={label.x}
                      y={label.y}
                      fill="#fff"
                      fontSize={20}
                      fontWeight="bold"
                      textAnchor="middle"
                      alignmentBaseline="middle"
                    >
                      {ICONS[option.id]}
                    </SvgText>
                  </React.Fragment>
                );
              })}
              <Circle
                cx={CENTER}
                cy={CENTER}
                r={RADIUS}
                fill="none"
                stroke="#FFD700"
                strokeWidth={4}
              />
            </Svg>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.arrow,
                {
                  transform: [
                    {
                      rotate: rotation.interpolate({
                        inputRange: [0, 1800],
                        outputRange: ['0deg', '1800deg'],
                      }),
                    },
                  ],
                },
              ]}
            >
              <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`}>
                <Path
                  d={`M ${CENTER - 8} ${CENTER + 12} L ${CENTER} ${CENTER - 97} L ${CENTER + 8} ${CENTER + 12} Z`}
                  fill="#FFD700"
                  stroke="#4E342E"
                  strokeWidth={2}
                />
                <Circle
                  cx={CENTER}
                  cy={CENTER}
                  r={9}
                  fill="#FFD700"
                  stroke="#4E342E"
                  strokeWidth={2}
                />
              </Svg>
            </Animated.View>
          </View>
          {finished ? (
            <>
              <Text style={styles.result} accessibilityLiveRegion="polite">
                {effect.name} — {effect.description}
              </Text>
              <ScrollView style={styles.options} contentContainerStyle={styles.optionList}>
                {WHEEL_EFFECTS.map((option, i) => (
                  <Text
                    key={option.id}
                    style={[styles.option, option.id === effect.id && styles.selected]}
                  >
                    {ICONS[option.id]} · {option.name}: {option.description}
                  </Text>
                ))}
              </ScrollView>
              <TouchableOpacity
                style={styles.button}
                onPress={onContinue}
                accessibilityRole="button"
              >
                <Text style={styles.buttonText}>Continue</Text>
              </TouchableOpacity>
            </>
          ) : (
            <Text style={styles.result} accessibilityLiveRegion="polite">
              Spinning...
            </Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  dialog: {
    width: '100%',
    maxWidth: 430,
    maxHeight: '95%',
    backgroundColor: '#1a237e',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#90CAF9',
  },
  title: { color: '#FFD700', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  subtitle: { color: '#E3F2FD', marginTop: 4, textAlign: 'center' },
  wheel: { width: SIZE, height: SIZE, marginVertical: 8 },
  arrow: { position: 'absolute', top: 0, left: 0, width: SIZE, height: SIZE },
  result: {
    color: '#FFD700',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    marginVertical: 6,
  },
  options: { alignSelf: 'stretch', flexGrow: 0 },
  optionList: { paddingVertical: 4 },
  option: { color: '#E3F2FD', fontSize: 13, paddingVertical: 2 },
  selected: { color: '#FFD700', fontWeight: '700' },
  button: {
    backgroundColor: '#4CAF50',
    borderRadius: 24,
    paddingVertical: 10,
    paddingHorizontal: 32,
    marginTop: 10,
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
