import React from "react";
import { View, Text, Pressable, ScrollView, StyleSheet, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Feather from "@react-native-vector-icons/feather";

import { clearAllSessions } from "@/src/api";
import { openAiWebTools } from "@/src/voice";
import { colors, fontFamily, spacing } from "@/src/theme";

export default function MeScreen() {
  const insets = useSafeAreaInsets();

  const rows: {
    icon: any;
    label: string;
    value: string;
    onPress?: () => void;
    danger?: boolean;
    testID?: string;
  }[] = [
    { icon: "cpu", label: "APP", value: "AIWEBTOOLS.APP GPT CENTRAL" },
    { icon: "hash", label: "VERSION", value: "0.1.0-matrix" },
    { icon: "database", label: "BOT_LIBRARY", value: "1,749 operational GPTs" },
    { icon: "grid", label: "CATEGORIES", value: "42 domains" },
    { icon: "zap", label: "MODELS", value: "GPT-5.4 · Claude 5 · Gemini 3 Pro" },
    { icon: "image", label: "IMAGE_ENGINE", value: "Nano Banana (Gemini)" },
    {
      icon: "external-link",
      label: "FIND MORE AI TOOLS",
      value: "VIEW AIWEBTOOLS DIRECTORY — aiwebtools.app",
      onPress: () => openAiWebTools(),
      testID: "row-website",
    },
    {
      icon: "trash-2",
      label: "CLEAR_DATA",
      value: "Delete all local sessions",
      danger: true,
      testID: "row-clear",
      onPress: () =>
        Alert.alert("Clear local data", "Delete all chat sessions?", [
          { text: "Cancel", style: "cancel" },
          {
            text: "Delete",
            style: "destructive",
            onPress: async () => {
              await clearAllSessions();
              Alert.alert("Cleared", "All sessions removed.");
            },
          },
        ]),
    },
  ];

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="me-screen">
      <ScrollView contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxxl }}>
        <Text style={styles.title}>&gt; SYSTEM_INFO</Text>
        <View style={styles.card}>
          <Text style={styles.blockTitle}>SESSION</Text>
          <Text style={styles.mono}>USER = anonymous_neo</Text>
          <Text style={styles.mono}>MODE = local_first / no_auth</Text>
          <Text style={styles.mono}>STATE = jacked_in</Text>
        </View>

        <Text style={[styles.title, { marginTop: spacing.xl }]}>&gt; CONFIG</Text>
        {rows.map((r, i) => (
          <Pressable
            key={i}
            testID={r.testID}
            style={[styles.row, r.danger && { borderColor: colors.error }]}
            onPress={r.onPress}
            disabled={!r.onPress}
          >
            <Feather
              name={r.icon}
              size={16}
              color={r.danger ? colors.error : colors.brandPrimary}
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowLabel, r.danger && { color: colors.error }]}>
                {r.label}
              </Text>
              <Text style={styles.rowValue}>{r.value}</Text>
            </View>
            {r.onPress && (
              <Feather
                name="chevron-right"
                size={16}
                color={r.danger ? colors.error : colors.muted}
              />
            )}
          </Pressable>
        ))}

        <Text style={styles.footer}>
          &gt; &quot;There is no spoon.&quot;{"\n"}&gt; POWERED_BY: EMERGENT_UNIVERSAL_KEY
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  title: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    letterSpacing: 1,
    marginBottom: spacing.md,
  },
  card: {
    borderWidth: 1,
    borderColor: colors.borderStrong,
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    gap: 4,
  },
  blockTitle: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 2,
    marginBottom: 4,
  },
  mono: {
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    lineHeight: 18,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    marginBottom: spacing.sm,
  },
  rowLabel: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 1,
  },
  rowValue: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    marginTop: 2,
  },
  footer: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    lineHeight: 18,
    marginTop: spacing.xxl,
    textAlign: "center",
  },
});
