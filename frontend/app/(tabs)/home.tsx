import React, { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Feather from "@react-native-vector-icons/feather";

import { api, BotSummary, loadFavorites } from "@/src/api";
import { openAiWebTools } from "@/src/voice";
import { themeForCategory } from "@/src/categoryTheme";
import { colors, fontFamily, spacing } from "@/src/theme";
import { MatrixRain } from "@/src/components/MatrixRain";

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [favorites, setFavorites] = useState<BotSummary[]>([]);

  const refreshFavorites = useCallback(async () => {
    setFavorites(await loadFavorites());
  }, []);

  useFocusEffect(
    useCallback(() => {
      refreshFavorites();
    }, [refreshFavorites]),
  );

  useEffect(() => {
    refreshFavorites();
  }, [refreshFavorites]);

  const categoriesQ = useQuery({ queryKey: ["categories"], queryFn: api.categories });
  const featuredQ = useQuery({
    queryKey: ["featured"],
    queryFn: () => api.featured(8),
  });
  const countQ = useQuery({ queryKey: ["count"], queryFn: () => api.botsCount({}) });

  const total = countQ.data?.total ?? 0;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="home-screen">
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xxxl }}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero */}
        <View style={styles.hero}>
          <MatrixRain height={260} fontSize={13} opacity={0.55} />
          <View pointerEvents="none" style={styles.heroScrim} />
          <View style={styles.heroContent}>
            <Text style={styles.heroTag} testID="hero-tag">
              &gt; WAKE_UP_NEO.EXE
            </Text>
            <Text style={styles.heroTitle} testID="hero-title">
              AIWEBTOOLS.APP
            </Text>
            <Text style={styles.heroSub}>GPT CENTRAL // OPERATIONAL LIBRARY</Text>
            <View style={styles.heroStats}>
              <Text style={styles.heroStat}>
                {countQ.isLoading ? "…" : total} BOTS
              </Text>
              <Text style={styles.heroStatDot}>·</Text>
              <Text style={styles.heroStat}>
                {categoriesQ.data?.length ?? "…"} CATEGORIES
              </Text>
              <Text style={styles.heroStatDot}>·</Text>
              <Text style={styles.heroStat}>3 MODELS</Text>
            </View>

            <Pressable
              testID="cta-enter"
              style={styles.cta}
              onPress={() => router.push("/(tabs)/browse")}
            >
              <Text style={styles.ctaText}>[ ENTER_THE_MATRIX ]</Text>
              <Feather name="arrow-right" size={16} color={colors.onBrandSecondary} />
            </Pressable>
          </View>
        </View>

        {/* AIWEBTOOLS Directory banner */}
        <Pressable
          testID="aiwt-banner"
          onPress={() => openAiWebTools()}
          style={styles.aiwtBanner}
        >
          <Feather name="external-link" size={14} color={colors.brandSecondary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.aiwtTitle}>
              FIND MORE AI TOOLS — VIEW AIWEBTOOLS DIRECTORY
            </Text>
            <Text style={styles.aiwtSub}>
              &gt; Tap to open aiwebtools.app in a new window
            </Text>
          </View>
          <Feather name="chevron-right" size={14} color={colors.brandSecondary} />
        </Pressable>

        {/* Multi-Bot Room CTA */}
        <Pressable
          testID="room-cta"
          onPress={() => router.push("/room/new")}
          style={styles.roomCta}
        >
          <Feather name="users" size={16} color={colors.brandPrimary} />
          <View style={{ flex: 1 }}>
            <Text style={styles.roomCtaTitle}>MULTI_BOT_ROOM</Text>
            <Text style={styles.roomCtaSub}>
              &gt; Ask 2-3 bots the same question — get parallel expert-panel answers
            </Text>
          </View>
          <Feather name="chevron-right" size={14} color={colors.brandPrimary} />
        </Pressable>

        {/* Favorites row */}
        {favorites.length > 0 && (
          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>&gt; FAVORITES</Text>
              <Text style={styles.sectionCount}>{favorites.length}★</Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.md, paddingHorizontal: spacing.lg }}
            >
              {favorites.map((b) => {
                const t = themeForCategory(b.category_name);
                return (
                  <Pressable
                    key={b.id}
                    testID={`fav-bot-${b.id}`}
                    style={[styles.favCard, { borderColor: t.accent }]}
                    onPress={() => router.push({ pathname: "/bot/[id]", params: { id: b.id } })}
                  >
                    <View style={styles.favTop}>
                      <Text style={[styles.favCat, { color: t.accent }]} numberOfLines={1}>
                        ◈ {t.label}
                      </Text>
                      <Feather name="star" size={12} color={colors.brandSecondary} />
                    </View>
                    <Text style={styles.favName} numberOfLines={2}>
                      {b.name}
                    </Text>
                    <Text style={styles.favDesc} numberOfLines={3}>
                      {b.description}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {/* Featured */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>&gt; FEATURED_BOTS</Text>
            <Pressable onPress={() => featuredQ.refetch()} hitSlop={10}>
              <Feather name="refresh-cw" size={14} color={colors.brandPrimary} />
            </Pressable>
          </View>
          {featuredQ.isLoading ? (
            <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: spacing.md }} />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.md, paddingHorizontal: spacing.lg }}
            >
              {(featuredQ.data ?? []).map((b) => (
                <Pressable
                  key={b.id}
                  testID={`featured-bot-${b.id}`}
                  style={styles.featCard}
                  onPress={() => router.push({ pathname: "/bot/[id]", params: { id: b.id } })}
                >
                  <Text style={styles.featCat} numberOfLines={1}>
                    {b.category_name.split(",")[0].toUpperCase()}
                  </Text>
                  <Text style={styles.featName} numberOfLines={2}>
                    {b.name}
                  </Text>
                  <Text style={styles.featDesc} numberOfLines={3}>
                    {b.description}
                  </Text>
                  <View style={styles.featFooter}>
                    <Text style={styles.featOpen}>OPEN &gt;</Text>
                  </View>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>

        {/* Categories */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>&gt; CATEGORIES</Text>
            <Text style={styles.sectionCount}>
              {categoriesQ.data?.length ?? 0}
            </Text>
          </View>
          <View style={styles.catGrid}>
            {(categoriesQ.data ?? []).map((c) => (
              <Pressable
                key={c.id}
                testID={`category-${c.slug}`}
                style={styles.catTile}
                onPress={() =>
                  router.push({
                    pathname: "/(tabs)/browse",
                    params: { category_id: c.id, category_name: c.name },
                  })
                }
              >
                <Text style={styles.catNum}>
                  {c.order.toString().padStart(2, "0")}
                </Text>
                <Text style={styles.catName} numberOfLines={3}>
                  {c.name}
                </Text>
                <Text style={styles.catCount}>{c.bot_count} bots</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  hero: {
    borderBottomWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  heroScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  heroContent: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    padding: spacing.lg,
    justifyContent: "flex-end",
  },
  heroTag: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    letterSpacing: 2,
    fontSize: 11,
  },
  heroTitle: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 26,
    marginTop: spacing.xs,
    letterSpacing: 1,
    textShadowColor: colors.brandPrimary,
    textShadowRadius: 8,
  },
  heroSub: {
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    letterSpacing: 1,
    marginTop: 2,
  },
  heroStats: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: spacing.sm,
    gap: 6,
  },
  heroStat: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  heroStatDot: { color: colors.muted },
  cta: {
    marginTop: spacing.md,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.brandSecondary,
    borderColor: colors.brandSecondary,
    borderWidth: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  ctaText: {
    color: colors.onBrandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    letterSpacing: 1,
  },
  section: { paddingTop: spacing.xl },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  sectionTitle: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    letterSpacing: 1,
    fontSize: 13,
  },
  sectionCount: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 11,
  },
  featCard: {
    width: 220,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
  },
  featCat: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  featName: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 14,
    marginTop: 6,
  },
  featDesc: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    marginTop: 6,
    lineHeight: 15,
  },
  featFooter: {
    borderTopWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
  },
  featOpen: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 2,
  },
  catGrid: {
    paddingHorizontal: spacing.lg,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  catTile: {
    width: "48.5%",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
    minHeight: 96,
  },
  catNum: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  catName: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    marginTop: 4,
    lineHeight: 15,
  },
  catCount: {
    color: colors.onSurfaceTertiary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: 8,
  },
  aiwtBanner: {
    marginTop: spacing.lg,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.brandSecondary,
    backgroundColor: colors.surfaceSecondary,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  aiwtTitle: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 1,
  },
  aiwtSub: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: 2,
  },
  roomCta: {
    marginTop: spacing.md,
    marginHorizontal: spacing.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    backgroundColor: colors.surfaceSecondary,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  roomCtaTitle: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 2,
  },
  roomCtaSub: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: 2,
    lineHeight: 14,
  },
  favCard: {
    width: 180,
    borderWidth: 1,
    padding: spacing.md,
    backgroundColor: colors.surfaceSecondary,
  },
  favTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  favCat: {
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
    flex: 1,
  },
  favName: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    marginTop: 6,
    lineHeight: 16,
  },
  favDesc: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: 6,
    lineHeight: 14,
  },
});
