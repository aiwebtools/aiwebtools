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
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import Feather from "@react-native-vector-icons/feather";

import { api, BotSummary, Room, RoomBot, saveRoom, newRoomId } from "@/src/api";
import { themeForCategory } from "@/src/categoryTheme";
import { colors, fontFamily, spacing } from "@/src/theme";

const MAX_BOTS = 3;

export default function RoomComposer() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<RoomBot[]>([]);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const botsQ = useQuery({
    queryKey: ["room-bots", debounced],
    queryFn: () => api.bots({ search: debounced || undefined, limit: 40 }),
  });

  const selectedIds = useMemo(() => new Set(selected.map((b) => b.id)), [selected]);

  const toggle = (b: BotSummary) => {
    setSelected((prev) => {
      const has = prev.find((x) => x.id === b.id);
      if (has) return prev.filter((x) => x.id !== b.id);
      if (prev.length >= MAX_BOTS) return prev;
      return [...prev, { id: b.id, name: b.name, category_name: b.category_name }];
    });
  };

  const create = async () => {
    if (selected.length < 2) return;
    setCreating(true);
    try {
      const id = newRoomId();
      const room: Room = {
        id,
        name: selected.map((b) => b.name.split(" ")[0]).join(" × "),
        bots: selected,
        model: "gpt-5.4",
        messages: [],
        updated_at: Date.now(),
      };
      await saveRoom(room);
      router.replace({ pathname: "/room/[id]", params: { id } });
    } finally {
      setCreating(false);
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="room-composer">
      <View style={styles.topbar}>
        <Pressable testID="back-btn" onPress={() => router.back()} hitSlop={12} style={styles.backBtn}>
          <Feather name="chevron-left" size={22} color={colors.brandPrimary} />
          <Text style={styles.backText}>BACK</Text>
        </Pressable>
        <Text style={styles.title}>&gt; MULTI_BOT_ROOM</Text>
      </View>

      {/* Selected chips */}
      <View style={styles.selectedRow}>
        {Array.from({ length: MAX_BOTS }).map((_, i) => {
          const b = selected[i];
          if (b) {
            const t = themeForCategory(b.category_name);
            return (
              <Pressable
                key={i}
                testID={`selected-${i}`}
                onPress={() => toggle({ ...b, description: "", category_id: "", category_slug: "" } as any)}
                style={[styles.slot, styles.slotFull, { borderColor: t.accent }]}
              >
                <Text style={[styles.slotName, { color: t.accent }]} numberOfLines={2}>
                  {b.name}
                </Text>
                <Feather name="x" size={12} color={colors.error} />
              </Pressable>
            );
          }
          return (
            <View key={i} style={styles.slot}>
              <Text style={styles.slotEmpty}>SLOT_{i + 1}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.search}>
        <Feather name="search" size={14} color={colors.brandPrimary} />
        <TextInput
          testID="room-search"
          value={search}
          onChangeText={setSearch}
          placeholder="grep bots to add…"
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
      </View>

      {botsQ.isLoading ? (
        <ActivityIndicator color={colors.brandPrimary} style={{ marginTop: spacing.xl }} />
      ) : (
        <FlatList
          data={botsQ.data ?? []}
          keyExtractor={(b) => b.id}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: 140,
            gap: 6,
          }}
          renderItem={({ item }) => {
            const active = selectedIds.has(item.id);
            const t = themeForCategory(item.category_name);
            return (
              <Pressable
                testID={`add-bot-${item.id}`}
                onPress={() => toggle(item)}
                style={[
                  styles.row,
                  active && { borderColor: t.accent, backgroundColor: colors.surface },
                ]}
              >
                <View style={[styles.check, active && { backgroundColor: t.accent, borderColor: t.accent }]}>
                  {active && <Feather name="check" size={12} color={colors.onBrandSecondary} />}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.rowName, active && { color: t.accent }]} numberOfLines={1}>
                    {item.name}
                  </Text>
                  <Text style={styles.rowCat} numberOfLines={1}>
                    {item.category_name}
                  </Text>
                </View>
              </Pressable>
            );
          }}
        />
      )}

      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + spacing.md }]}>
        <Text style={styles.count}>
          {selected.length}/{MAX_BOTS} SELECTED{selected.length < 2 ? " · PICK AT LEAST 2" : ""}
        </Text>
        <Pressable
          testID="create-room-btn"
          disabled={selected.length < 2 || creating}
          onPress={create}
          style={[styles.cta, (selected.length < 2 || creating) && { opacity: 0.4 }]}
        >
          <Feather name="users" size={16} color={colors.onBrandSecondary} />
          <Text style={styles.ctaText}>[ ENTER_ROOM ]</Text>
        </Pressable>
      </View>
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
  title: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    letterSpacing: 1,
  },
  selectedRow: {
    flexDirection: "row",
    gap: spacing.sm,
    padding: spacing.md,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  slot: {
    flex: 1,
    height: 60,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  slotFull: {
    flexDirection: "column",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  slotName: {
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
    textAlign: "center",
  },
  slotEmpty: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 2,
  },
  search: {
    marginHorizontal: spacing.lg,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  searchInput: {
    flex: 1,
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    padding: 0,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  check: {
    width: 22,
    height: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  rowName: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 12,
  },
  rowCat: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: 2,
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
  count: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
    marginBottom: spacing.sm,
    textAlign: "center",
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
