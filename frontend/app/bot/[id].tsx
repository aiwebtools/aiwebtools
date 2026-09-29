import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
  ToastAndroid,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import Feather from "@react-native-vector-icons/feather";

import { api, isFavorite as apiIsFavorite, toggleFavorite as apiToggleFavorite } from "@/src/api";
import { openAiWebTools } from "@/src/voice";
import { themeForCategory, starterPrompts } from "@/src/categoryTheme";
import { shareBotCard } from "@/src/download";
import { colors, fontFamily, spacing } from "@/src/theme";

export default function BotDetailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useQuery({ queryKey: ["bot", id], queryFn: () => api.bot(id!), enabled: !!id });
  const [copied, setCopied] = useState(false);
  const [starred, setStarred] = useState(false);

  React.useEffect(() => {
    if (id) apiIsFavorite(id).then(setStarred);
  }, [id]);

  const bot = q.data;
  const theme = bot ? themeForCategory(bot.category_name) : { accent: colors.brandPrimary, label: "MATRIX" };
  const starters = bot ? starterPrompts(bot.name, bot.category_name, !!bot.is_image_bot) : [];

  const toggleStar = async () => {
    if (!bot) return;
    const on = await apiToggleFavorite(bot);
    setStarred(on);
  };

  const copyInstructions = async () => {
    if (!bot) return;
    // Flip state first so users see feedback even if the clipboard API rejects.
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
    const text = bot.instructions || "";
    try {
      await Clipboard.setStringAsync(text);
    } catch {
      // Web fallback for browsers/preview where expo-clipboard may throw
      try {
        if (typeof navigator !== "undefined" && (navigator as any).clipboard?.writeText) {
          await (navigator as any).clipboard.writeText(text);
        } else if (typeof document !== "undefined") {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try {
            document.execCommand("copy");
          } finally {
            document.body.removeChild(ta);
          }
        }
      } catch {}
    }
    if (Platform.OS === "android") {
      ToastAndroid.show("Instructions copied", ToastAndroid.SHORT);
    }
  };

  const startWithPrompt = (prompt: string) => {
    if (!bot) return;
    router.push({
      pathname: "/chat/[botId]",
      params: { botId: bot.id, initial: prompt },
    });
  };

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
        <View style={[styles.themePill, { borderColor: theme.accent }]}>
          <Text style={[styles.themePillText, { color: theme.accent }]}>
            ◈ {theme.label}
          </Text>
        </View>
        <Pressable
          testID="share-bot-btn"
          onPress={() => bot && shareBotCard(bot)}
          hitSlop={8}
          style={styles.shareBtn}
        >
          <Feather name="share-2" size={14} color={colors.brandPrimary} />
        </Pressable>
        <Pressable
          testID="star-bot-btn"
          onPress={toggleStar}
          hitSlop={8}
          style={[
            styles.shareBtn,
            starred && { borderColor: colors.brandSecondary, backgroundColor: colors.brandSecondary },
          ]}
        >
          <Feather
            name="star"
            size={14}
            color={starred ? colors.onBrandSecondary : colors.brandPrimary}
          />
        </Pressable>
      </View>

      {q.isLoading || !bot ? (
        <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: spacing.xxl }} />
      ) : (
        <>
          <ScrollView
            contentContainerStyle={{
              paddingHorizontal: spacing.lg,
              paddingBottom: 160,
            }}
          >
            <View style={styles.avatarWrap}>
              <View style={[styles.avatar, { borderColor: theme.accent }]}>
                <Text style={[styles.avatarText, { color: theme.accent }]}>
                  {bot.name.slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.category, { color: theme.accent }]}>
                  {bot.category_name}
                </Text>
                <Text style={styles.name}>{bot.name}</Text>
                {bot.is_image_bot && (
                  <Text style={styles.badge}>◈ IMAGE_GENERATION_BOT</Text>
                )}
              </View>
            </View>

            <View style={[styles.card, { borderColor: theme.accent }]}>
              <Text style={[styles.cardTitle, { color: theme.accent }]}>PROFILE</Text>
              <Text style={styles.cardBody}>{bot.description}</Text>
            </View>

            {/* Prompt starters */}
            <Text style={styles.starterHeader}>
              &gt; PROMPT_STARTERS · TAP TO START A CHAT
            </Text>
            {starters.map((p, i) => (
              <Pressable
                key={i}
                testID={`starter-${i}`}
                onPress={() => startWithPrompt(p)}
                style={[styles.starter, { borderColor: theme.accent }]}
              >
                <Text style={[styles.starterNum, { color: theme.accent }]}>
                  {String(i + 1).padStart(2, "0")}
                </Text>
                <Text style={styles.starterText}>{p}</Text>
                <Feather name="corner-up-right" size={14} color={theme.accent} />
              </Pressable>
            ))}

            <View style={styles.card}>
              <View style={styles.instrHeader}>
                <Text style={styles.cardTitle}>
                  OPERATIONAL_INSTRUCTIONS (VERBATIM · {bot.instructions.length}_CHARS)
                </Text>
                <Pressable
                  testID="copy-instructions-btn"
                  onPress={copyInstructions}
                  style={styles.copyBtn}
                  hitSlop={8}
                >
                  <Feather
                    name={copied ? "check" : "copy"}
                    size={12}
                    color={copied ? colors.success : colors.brandPrimary}
                  />
                  <Text
                    style={[
                      styles.copyText,
                      copied && { color: colors.success },
                    ]}
                  >
                    {copied ? "COPIED" : "COPY"}
                  </Text>
                </Pressable>
              </View>
              <Text style={styles.instructions} selectable>
                {bot.instructions}
              </Text>
            </View>

            <Pressable
              testID="aiwt-link-detail"
              onPress={() => openAiWebTools()}
              style={styles.aiwtBanner}
            >
              <Feather name="external-link" size={14} color={colors.brandSecondary} />
              <Text style={styles.aiwtText}>
                FIND MORE AI TOOLS — VIEW AIWEBTOOLS DIRECTORY
              </Text>
              <Feather name="chevron-right" size={14} color={colors.brandSecondary} />
            </Pressable>

            <Text style={styles.hint}>
              &gt; This bot follows every word of its operational instructions during chat — verbatim, unaltered.
            </Text>
          </ScrollView>

          <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.md }]}>
            <Pressable
              testID="start-chat-btn"
              style={[styles.cta, { backgroundColor: theme.accent, borderColor: theme.accent }]}
              onPress={() =>
                router.push({ pathname: "/chat/[botId]", params: { botId: bot.id } })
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
  themePill: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  themePillText: {
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  shareBtn: {
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    padding: 6,
    backgroundColor: colors.surfaceSecondary,
    marginLeft: 8,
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
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontFamily: fontFamily.mono,
    fontSize: 22,
  },
  category: {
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
    lineHeight: 18,
  },
  starterHeader: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 1,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  starter: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
    marginBottom: spacing.sm,
  },
  starterNum: {
    fontFamily: fontFamily.mono,
    fontSize: 12,
    letterSpacing: 1,
  },
  starterText: {
    flex: 1,
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    lineHeight: 17,
  },
  instrHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: colors.surface,
  },
  copyText: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  instructions: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    lineHeight: 16,
  },
  aiwtBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginTop: spacing.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.brandSecondary,
    backgroundColor: colors.surfaceSecondary,
  },
  aiwtText: {
    flex: 1,
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 1,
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
