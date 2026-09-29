import React, { useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  TextInput,
  FlatList,
  Pressable,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Feather from "@react-native-vector-icons/feather";

import { api, BotSummary, Category } from "@/src/api";
import { colors, fontFamily, spacing } from "@/src/theme";

export default function BrowseScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams<{ category_id?: string; category_name?: string }>();

  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [categoryId, setCategoryId] = useState<string | undefined>(params.category_id);
  const [deep, setDeep] = useState(false);

  useEffect(() => {
    setCategoryId(params.category_id);
  }, [params.category_id]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  const catsQ = useQuery({ queryKey: ["categories"], queryFn: api.categories });
  const botsQ = useQuery({
    queryKey: ["bots", categoryId ?? null, debounced, deep],
    queryFn: () =>
      api.bots({ category_id: categoryId, search: debounced || undefined, deep, limit: 60 }),
  });
  const countQ = useQuery({
    queryKey: ["bots-count", categoryId ?? null, debounced, deep],
    queryFn: () =>
      api.botsCount({ category_id: categoryId, search: debounced || undefined, deep }),
  });

  const chips = useMemo<Category[]>(() => catsQ.data ?? [], [catsQ.data]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="browse-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>&gt; BROWSE_BOTS</Text>
        <Text style={styles.headerCount} testID="browse-count">
          {countQ.data?.total ?? "…"}_MATCHES
        </Text>
      </View>

      <View style={styles.searchWrap}>
        <Feather name="search" size={14} color={colors.brandPrimary} />
        <TextInput
          testID="browse-search-input"
          value={search}
          onChangeText={setSearch}
          placeholder="grep bots…"
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
          autoCapitalize="none"
          autoCorrect={false}
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch("")} hitSlop={12}>
            <Feather name="x" size={14} color={colors.muted} />
          </Pressable>
        )}
        <Pressable
          testID="deep-toggle"
          onPress={() => setDeep((v) => !v)}
          hitSlop={8}
          style={[styles.deepBtn, deep && styles.deepBtnActive]}
        >
          <Feather
            name="crosshair"
            size={12}
            color={deep ? colors.onBrandSecondary : colors.brandPrimary}
          />
          <Text style={[styles.deepText, deep && { color: colors.onBrandSecondary }]}>
            DEEP
          </Text>
        </Pressable>
      </View>

      <View style={styles.chipRowWrap}>
        <FlatList
          data={[{ id: "all", name: "ALL", bot_count: 0 } as any, ...chips]}
          horizontal
          keyExtractor={(c: any) => c.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm, paddingHorizontal: spacing.lg }}
          renderItem={({ item }: { item: any }) => {
            const active =
              (item.id === "all" && !categoryId) || item.id === categoryId;
            return (
              <Pressable
                testID={`chip-${item.id}`}
                onPress={() => setCategoryId(item.id === "all" ? undefined : item.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {item.name.split(",")[0]}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>

      {botsQ.isLoading ? (
        <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: spacing.xl }} />
      ) : (
        <FlatList
          data={botsQ.data ?? []}
          keyExtractor={(b: BotSummary) => b.id}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: spacing.xxxl,
          }}
          ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
          ListEmptyComponent={
            <Text style={styles.empty}>0_RECORDS_FOUND</Text>
          }
          renderItem={({ item }) => (
            <Pressable
              testID={`bot-row-${item.id}`}
              style={styles.row}
              onPress={() => router.push({ pathname: "/bot/[id]", params: { id: item.id } })}
            >
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>
                  {item.name.slice(0, 2).toUpperCase()}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.rowCat} numberOfLines={1}>
                  {item.category_name}
                </Text>
                <Text style={styles.rowDesc} numberOfLines={4}>
                  {item.description}
                </Text>
              </View>
              <Feather name="chevron-right" size={18} color={colors.brandPrimary} />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  headerTitle: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 14,
    letterSpacing: 1,
  },
  headerCount: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
  },
  searchWrap: {
    marginHorizontal: spacing.lg,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    padding: 0,
  },
  deepBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    backgroundColor: colors.surface,
  },
  deepBtnActive: {
    backgroundColor: colors.brandSecondary,
    borderColor: colors.brandSecondary,
  },
  deepText: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  chipRowWrap: {
    height: 56,
    justifyContent: "center",
    borderBottomWidth: 1,
    borderColor: colors.border,
    marginTop: spacing.md,
  },
  chip: {
    height: 36,
    flexShrink: 0,
    paddingHorizontal: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: "center",
    backgroundColor: colors.surfaceSecondary,
  },
  chipActive: {
    borderColor: colors.brandPrimary,
    backgroundColor: colors.brandTertiary,
  },
  chipText: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 1,
  },
  chipTextActive: { color: colors.brandPrimary },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  avatar: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  avatarText: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 14,
  },
  rowName: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 14,
  },
  rowCat: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: 2,
    letterSpacing: 1,
  },
  rowDesc: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    marginTop: 4,
    lineHeight: 15,
  },
  empty: {
    textAlign: "center",
    marginTop: spacing.xxl,
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    letterSpacing: 1,
  },
});
