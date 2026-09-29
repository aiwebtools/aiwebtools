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

import {
  loadSessions,
  deleteSession,
  loadRooms,
  deleteRoom,
  ChatSession,
  Room,
} from "@/src/api";
import { colors, fontFamily, spacing } from "@/src/theme";

type TabKey = "chats" | "rooms";

export default function HistoryScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("chats");
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [rooms, setRooms] = useState<Room[]>([]);

  const refresh = useCallback(async () => {
    setSessions(await loadSessions());
    setRooms(await loadRooms());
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
        <Text style={styles.headerCount}>
          {(tab === "chats" ? sessions.length : rooms.length)}_LOGS
        </Text>
      </View>

      <View style={styles.tabs}>
        <Pressable
          testID="tab-chats"
          onPress={() => setTab("chats")}
          style={[styles.tab, tab === "chats" && styles.tabActive]}
        >
          <Feather
            name="message-square"
            size={12}
            color={tab === "chats" ? colors.onBrandSecondary : colors.brandPrimary}
          />
          <Text
            style={[styles.tabText, tab === "chats" && styles.tabTextActive]}
          >
            CHATS ({sessions.length})
          </Text>
        </Pressable>
        <Pressable
          testID="tab-rooms"
          onPress={() => setTab("rooms")}
          style={[styles.tab, tab === "rooms" && styles.tabActive]}
        >
          <Feather
            name="users"
            size={12}
            color={tab === "rooms" ? colors.onBrandSecondary : colors.brandPrimary}
          />
          <Text
            style={[styles.tabText, tab === "rooms" && styles.tabTextActive]}
          >
            ROOMS ({rooms.length})
          </Text>
        </Pressable>
      </View>

      {tab === "chats" ? (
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
              </Pressable>
            );
          }}
        />
      ) : (
        <FlatList
          data={rooms}
          keyExtractor={(r) => r.id}
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: spacing.xxxl,
            gap: spacing.sm,
          }}
          ListHeaderComponent={
            <Pressable
              testID="new-room-btn"
              onPress={() => router.push("/room/new")}
              style={styles.newRoomBtn}
            >
              <Feather name="plus" size={14} color={colors.brandSecondary} />
              <Text style={styles.newRoomText}>NEW_MULTI_BOT_ROOM</Text>
            </Pressable>
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              NO_ROOMS_YET{"\n"}[ create a multi-bot room above ]
            </Text>
          }
          renderItem={({ item }) => {
            const last = item.messages[item.messages.length - 1];
            return (
              <Pressable
                testID={`room-row-${item.id}`}
                style={styles.row}
                onPress={() => router.push({ pathname: "/room/[id]", params: { id: item.id } })}
                onLongPress={() =>
                  Alert.alert("Delete room", item.name, [
                    { text: "Cancel", style: "cancel" },
                    {
                      text: "Delete",
                      style: "destructive",
                      onPress: async () => {
                        await deleteRoom(item.id);
                        refresh();
                      },
                    },
                  ])
                }
              >
                <View style={styles.rowHeader}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    ◈ {item.name}
                  </Text>
                  <Text style={styles.rowModel}>[{item.model}]</Text>
                </View>
                <Text style={styles.rowCat} numberOfLines={1}>
                  {item.bots.map((b) => b.name).join(" · ")}
                </Text>
                {last && (
                  <Text style={styles.rowLast} numberOfLines={2}>
                    {last.role === "user"
                      ? "USER> "
                      : `${(last.bot_name || "BOT").toUpperCase()}> `}
                    {last.content}
                  </Text>
                )}
                <Text style={styles.rowMeta}>
                  {new Date(item.updated_at).toLocaleString()} · {item.messages.length}
                  _MSGS · {item.bots.length}_BOTS
                </Text>
              </Pressable>
            );
          }}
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
  tabs: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    backgroundColor: colors.surfaceSecondary,
  },
  tabActive: {
    backgroundColor: colors.brandSecondary,
    borderColor: colors.brandSecondary,
  },
  tabText: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 1,
  },
  tabTextActive: { color: colors.onBrandSecondary },
  newRoomBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderWidth: 1,
    borderColor: colors.brandSecondary,
    paddingVertical: 10,
    backgroundColor: colors.surfaceSecondary,
    marginBottom: spacing.md,
  },
  newRoomText: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 2,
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
