import React from "react";
import { View, StyleSheet } from "react-native";
import { colors } from "@/src/theme";

export function Scanline() {
  return (
    <View pointerEvents="none" style={styles.wrap}>
      {Array.from({ length: 200 }).map((_, i) => (
        <View
          key={i}
          style={{
            height: 1,
            marginBottom: 2,
            backgroundColor: colors.brandPrimary,
            opacity: 0.03,
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { ...StyleSheet.absoluteFillObject },
});
