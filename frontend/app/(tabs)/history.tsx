import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  Alert,
} from "react-native";
import { useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Feather from "@react-native-vector-icons/feather";

import { loadSessions, deleteSession, ChatSession } from "@/src/api";
import { colors, fontFamily, spacing } from "@/src/theme";

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [sessions, setSessions] = useState<ChatSession[]>([]);

  const refresh = useCallback(async () => {
    setSessions(await loadSessions());
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  useEffect(() => {
    refresh();
  }, [refresh]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="history-screen">
      <View style={styles.header}>
        <Text style={styles.headerTitle}>&gt; SESSION_HISTORY</Text>
        <Text style={styles.headerCount}>{sessions.length}_LOGS</Text>
      </View>
      <FlatList
        data={sessions}
        keyExtractor={(s) => s.id}
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xxxl,
          gap: spacing.sm,
        }}
        ListEmptyComponent={
          <Text style={styles.empty}>
            NO_SESSIONS_YET{"\n"}[ start a chat from Browse ]
          </Text>
        }
        renderItem={({ item }) => {
          const last = item.messages[item.messages.length - 1];
          return (
            <Pressable
              testID={`session-row-${item.id}`}
              style={styles.row}
              onPress={() =>
                router.push({
                  pathname: "/chat/[botId]",
                  params: { botId: item.bot_id, sessionId: item.id },
                })
              }
              onLongPress={() =>
                Alert.alert("Delete session", item.bot_name, [
                  { text: "Cancel", style: "cancel" },
                  {
                    text: "Delete",
                    style: "destructive",
                    onPress: async () => {
                      await deleteSession(item.id);
                      refresh();
                    },
                  },
                ])
              }
            >
              <View style={styles.rowHeader}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {item.bot_name}
                </Text>
                <Text style={styles.rowModel}>[{item.model}]</Text>
              </View>
              <Text style={styles.rowCat} numberOfLines={1}>
                {item.category_name}
              </Text>
              {last && (
                <Text style={styles.rowLast} numberOfLines={2}>
                  {last.role === "user" ? "USER> " : "SYSTEM> "}
                  {last.content}
                </Text>
              )}
              <Text style={styles.rowMeta}>
                {new Date(item.updated_at).toLocaleString()} · {item.messages.length}
                _MSGS
              </Text>
              <Feather
                name="chevron-right"
                size={18}
                color={colors.brandPrimary}
                style={{ position: "absolute", right: 8, top: 12 }}
              />
            </Pressable>
          );
        }}
      />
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
    borderBottomWidth: 1,
    borderColor: colors.border,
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
  row: {
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  rowHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingRight: spacing.lg,
  },
  rowName: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 14,
    flex: 1,
  },
  rowModel: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  rowCat: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: 2,
  },
  rowLast: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    marginTop: spacing.sm,
    lineHeight: 15,
  },
  rowMeta: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 9,
    marginTop: spacing.sm,
    letterSpacing: 1,
  },
  empty: {
    textAlign: "center",
    marginTop: spacing.xxxl,
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    letterSpacing: 1,
    lineHeight: 18,
  },
});
