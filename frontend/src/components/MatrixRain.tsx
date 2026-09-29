// A lightweight Matrix "digital rain" background using Reanimated.
// Renders a grid of columns; each column drops a randomized code stream.
import React, { useEffect, useMemo, useRef } from "react";
import { View, Text, Dimensions, StyleSheet } from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  cancelAnimation,
} from "react-native-reanimated";

import { colors, fontFamily } from "@/src/theme";

const GLYPHS = "01ﾊﾐﾋｰｳｼﾅﾓﾆｻﾜﾂｵﾘｱﾎﾃﾏｹﾒｴｶｷﾑﾕﾗｾﾈｽﾀﾇﾍ";

function pickGlyph() {
  return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
}

type ColProps = {
  x: number;
  height: number;
  delay: number;
  duration: number;
  fontSize: number;
  columnLen: number;
  opacity: number;
};

const RainColumn = React.memo(function RainColumn({
  x,
  height,
  delay,
  duration,
  fontSize,
  columnLen,
  opacity,
}: ColProps) {
  const y = useSharedValue(-columnLen * fontSize);
  const glyphs = useMemo(
    () => Array.from({ length: columnLen }, () => pickGlyph()),
    [columnLen],
  );

  useEffect(() => {
    y.value = -columnLen * fontSize;
    y.value = withRepeat(
      withTiming(height + columnLen * fontSize, {
        duration,
        easing: Easing.linear,
      }),
      -1,
      false,
    );
    return () => cancelAnimation(y);
  }, [y, height, duration, columnLen, fontSize]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: y.value }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", left: x, top: 0, width: fontSize + 4 },
        style,
      ]}
    >
      {glyphs.map((g, i) => {
        const isHead = i === glyphs.length - 1;
        const fade = i / glyphs.length;
        return (
          <Text
            key={i}
            style={{
              color: isHead ? "#CFFFDB" : colors.brandPrimary,
              opacity: opacity * (0.15 + fade * 0.85),
              fontFamily: fontFamily.mono,
              fontSize,
              lineHeight: fontSize + 2,
              textAlign: "center",
              textShadowColor: colors.brandPrimary,
              textShadowRadius: isHead ? 6 : 2,
            }}
          >
            {g}
          </Text>
        );
      })}
    </Animated.View>
  );
});

type Props = {
  height?: number;
  columns?: number;
  fontSize?: number;
  opacity?: number;
};

export function MatrixRain({
  height,
  columns,
  fontSize = 14,
  opacity = 0.55,
}: Props) {
  const win = Dimensions.get("window");
  const H = height ?? 320;
  const W = win.width;
  const colCount = columns ?? Math.floor(W / (fontSize + 4));
  const cols = useRef(
    Array.from({ length: colCount }, (_, i) => ({
      x: i * (fontSize + 4) + Math.random() * 4,
      delay: Math.random() * 2000,
      duration: 3500 + Math.random() * 5000,
      columnLen: 10 + Math.floor(Math.random() * 14),
    })),
  ).current;

  return (
    <View
      pointerEvents="none"
      style={[styles.wrap, { height: H, width: W, backgroundColor: colors.surface }]}
    >
      {cols.map((c, i) => (
        <RainColumn
          key={i}
          x={c.x}
          height={H}
          delay={c.delay}
          duration={c.duration}
          fontSize={fontSize}
          columnLen={c.columnLen}
          opacity={opacity}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden" },
});
