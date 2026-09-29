import React from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Feather from "@react-native-vector-icons/feather";

import { api } from "@/src/api";
import { colors, fontFamily, spacing } from "@/src/theme";

export default function BotDetailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["bot", id], queryFn: () => api.bot(id!), enabled: !!id });

  const bot = q.data;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="bot-detail-screen">
      <View style={styles.topbar}>
        <Pressable
          testID="back-btn"
          onPress={() => router.back()}
          hitSlop={12}
          style={styles.backBtn}
        >
          <Feather name="chevron-left" size={22} color={colors.brandPrimary} />
          <Text style={styles.backText}>BACK</Text>
        </Pressable>
        <Text style={styles.topTag}>&gt; BOT_PROFILE</Text>
      </View>

      {q.isLoading || !bot ? (
        <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: spacing.xxl }} />
      ) : (
        <>
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingBottom: 140,
            }}
          >
            <View style={styles.avatarWrap}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {bot.name.slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.category}>{bot.category_name}</Text>
                <Text style={styles.name}>{bot.name}</Text>
                {bot.is_image_bot && (
                  <Text style={styles.badge}>◈ IMAGE_GENERATION_BOT</Text>
                )}
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>PROFILE</Text>
              <Text style={styles.cardBody}>{bot.description}</Text>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>
                OPERATIONAL_INSTRUCTIONS (VERBATIM · {bot.instructions.length}_CHARS)
              </Text>
              <Text style={styles.instructions} selectable>
                {bot.instructions}
              </Text>
            </View>

            <Text style={styles.hint}>
              &gt; This bot follows every word of its operational instructions during chat — verbatim, unaltered.
            </Text>
          </ScrollView>

          <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.md }]}>
            <Pressable
              testID="start-chat-btn"
              style={styles.cta}
              onPress={() =>
                router.push({
                  pathname: "/chat/[botId]",
                  params: { botId: bot.id },
                })
              }
            >
              <Feather name="terminal" size={16} color={colors.onBrandSecondary} />
              <Text style={styles.ctaText}>[ START_CHAT ]</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  topbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  backText: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    letterSpacing: 1,
  },
  topTag: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 1,
  },
  avatarWrap: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.lg,
  },
  avatar: {
    width: 72,
    height: 72,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 22,
  },
  category: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 2,
  },
  name: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 20,
    marginTop: 4,
    lineHeight: 24,
  },
  badge: {
    color: colors.info,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: 6,
    letterSpacing: 1,
  },
  card: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
    marginTop: spacing.lg,
  },
  cardTitle: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 2,
    marginBottom: spacing.sm,
  },
  cardBody: {
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    lineHeight: 17,
  },
  instructions: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    lineHeight: 15,
  },
  hint: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: spacing.md,
    lineHeight: 15,
  },
  bottomBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  cta: {
    backgroundColor: colors.brandSecondary,
    borderColor: colors.brandSecondary,
    borderWidth: 1,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  ctaText: {
    color: colors.onBrandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    letterSpacing: 2,
  },
});
