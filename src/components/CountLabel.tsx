import React from 'react';
import { StyleSheet, Text } from 'react-native';

export default function CountLabel({ label }: { label: string }) {
  return (
    <Text accessibilityLiveRegion="polite" style={styles.label}>
      {label}
    </Text>
  );
}

const styles = StyleSheet.create({
  label: {
    color: '#FFD700',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 4,
  },
});
