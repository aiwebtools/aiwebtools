import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import Feather from "@react-native-vector-icons/feather";

import {
  api,
  MODELS,
  Room,
  RoomMessage,
  loadRooms,
  saveRoom,
} from "@/src/api";
import { cleanBotText } from "@/src/format";
import { themeForCategory } from "@/src/categoryTheme";
import { downloadTranscript } from "@/src/download";
import { colors, fontFamily, spacing } from "@/src/theme";

function mid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function RoomChat() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [room, setRoom] = useState<Room | null>(null);
  const [input, setInput] = useState("");
  const [streamingCount, setStreamingCount] = useState(0);
  const scrollRef = useRef<ScrollView>(null);
  const abortRefs = useRef<Set<() => void>>(new Set());

  useEffect(() => {
    (async () => {
      const all = await loadRooms();
      const found = all.find((r) => r.id === id) || null;
      setRoom(found);
    })();
  }, [id]);

  const persist = useCallback(
    async (msgs: RoomMessage[], model?: string) => {
      if (!room) return;
      const next: Room = {
        ...room,
        messages: msgs,
        model: model ?? room.model,
        updated_at: Date.now(),
      };
      setRoom(next);
      await saveRoom(next);
    },
    [room],
  );

  const scrollToEnd = () =>
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 40);

  const setModel = async (m: string) => {
    if (!room) return;
    const next = { ...room, model: m, updated_at: Date.now() };
    setRoom(next);
    await saveRoom(next);
  };

  const send = () => {
    const text = input.trim();
    if (!text || !room || streamingCount > 0) return;
    const userMsg: RoomMessage = {
      id: mid(),
      role: "user",
      content: text,
      ts: Date.now(),
    };

    // Create one placeholder assistant message per bot
    const assistantMsgs: RoomMessage[] = room.bots.map((b) => ({
      id: mid(),
      role: "assistant",
      bot_id: b.id,
      bot_name: b.name,
      content: "",
      ts: Date.now(),
    }));

    const startMsgs = [...room.messages, userMsg, ...assistantMsgs];
    setRoom({ ...room, messages: startMsgs });
    setInput("");
    setStreamingCount(room.bots.length);
    scrollToEnd();

    // Track accumulators per bot
    const acc: Record<string, string> = {};
    let doneCount = 0;
    const localMsgs = [...startMsgs];

    const finish = async () => {
      doneCount += 1;
      if (doneCount >= room.bots.length) {
        setStreamingCount(0);
        await persist(localMsgs);
      }
    };

    room.bots.forEach((bot, idx) => {
      const asstId = assistantMsgs[idx].id;
      acc[asstId] = "";
      const abort = api.chatStream(
        {
          bot_id: bot.id,
          model: room.model,
          session_id: `${room.id}-${bot.id}`,
          message: text,
        },
        (delta) => {
          acc[asstId] += delta;
          setRoom((prev) => {
            if (!prev) return prev;
            const updated = prev.messages.map((m) =>
              m.id === asstId ? { ...m, content: acc[asstId] } : m,
            );
            // keep localMsgs in sync
            const li = localMsgs.findIndex((m) => m.id === asstId);
            if (li >= 0) localMsgs[li] = { ...localMsgs[li], content: acc[asstId] };
            return { ...prev, messages: updated };
          });
          scrollToEnd();
        },
        () => {
          const li = localMsgs.findIndex((m) => m.id === asstId);
          if (li >= 0)
            localMsgs[li] = { ...localMsgs[li], content: acc[asstId] || "(no response)" };
          void finish();
        },
        (err) => {
          const li = localMsgs.findIndex((m) => m.id === asstId);
          if (li >= 0) localMsgs[li] = { ...localMsgs[li], content: `ERROR: ${err}` };
          setRoom((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              messages: prev.messages.map((m) =>
                m.id === asstId ? { ...m, content: `ERROR: ${err}` } : m,
              ),
            };
          });
          void finish();
        },
      );
      abortRefs.current.add(abort);
    });
  };

  const stop = () => {
    abortRefs.current.forEach((a) => {
      try {
        a();
      } catch {}
    });
    abortRefs.current.clear();
    setStreamingCount(0);
  };

  useEffect(
    () => () => {
      abortRefs.current.forEach((a) => {
        try {
          a();
        } catch {}
      });
    },
    [],
  );

  if (!room) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top, justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator color={colors.brandPrimary} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="room-chat">
      <View style={styles.header}>
        <Pressable testID="back-btn" onPress={() => router.back()} hitSlop={12}>
          <Feather name="chevron-left" size={22} color={colors.brandPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {room.name}
          </Text>
          <View style={{ flexDirection: "row", gap: 6, marginTop: 2 }}>
            {room.bots.map((b) => {
              const t = themeForCategory(b.category_name);
              return (
                <View key={b.id} style={[styles.botPill, { borderColor: t.accent }]}>
                  <Text style={[styles.botPillText, { color: t.accent }]} numberOfLines={1}>
                    {b.name.split(" ")[0]}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>
        <Pressable
          testID="download-btn"
          onPress={async () => {
            if (!room) return;
            await downloadTranscript(
              {
                title: room.name,
                subtitle: room.bots.map((b) => b.name).join(" · "),
                model: room.model,
                extraLines: [
                  `BOTS = ${room.bots.length}`,
                  ...room.bots.map((b) => `  ◈ ${b.name} (${b.category_name})`),
                ],
              },
              room.messages,
            );
          }}
          hitSlop={10}
          style={styles.iconBtn}
        >
          <Feather name="download" size={16} color={colors.brandPrimary} />
        </Pressable>
      </View>

      <View style={styles.modelRow}>
        {MODELS.map((m) => {
          const active = m.key === room.model;
          return (
            <Pressable
              key={m.key}
              testID={`model-${m.key}`}
              onPress={() => setModel(m.key)}
              style={[styles.modelBtn, active && styles.modelBtnActive]}
            >
              <Text style={[styles.modelText, active && styles.modelTextActive]}>
                {m.short}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={{ padding: spacing.md, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        {room.messages.length === 0 && (
          <Text style={styles.empty}>
            &gt; AWAITING_INPUT_{"\n"}&gt; {room.bots.length} BOTS READY TO RESPOND · MODEL = {room.model}
            {"\n"}&gt; SEND A MESSAGE AND ALL BOTS ANSWER SIMULTANEOUSLY
          </Text>
        )}
        {room.messages.map((m) => {
          if (m.role === "user") {
            return (
              <View key={m.id} style={styles.msgBlock}>
                <Text style={styles.userPrefix}>USER&gt;</Text>
                <View style={styles.userBubble}>
                  <Text style={styles.userText} testID={`msg-${m.id}`}>
                    {m.content}
                  </Text>
                </View>
              </View>
            );
          }
          const bot = room.bots.find((b) => b.id === m.bot_id);
          const t = bot ? themeForCategory(bot.category_name) : { accent: colors.brandPrimary, label: "MATRIX" };
          return (
            <View key={m.id} style={styles.msgBlock}>
              <Text style={[styles.botPrefix, { color: t.accent }]}>
                {(bot?.name || m.bot_name || "BOT").toUpperCase()} &gt;
              </Text>
              <View style={[styles.botBubble, { borderColor: t.accent }]}>
                <Text style={styles.botText} testID={`msg-${m.id}`}>
                  {cleanBotText(m.content) || (streamingCount > 0 ? "▊" : "")}
                </Text>
              </View>
            </View>
          );
        })}
        {streamingCount > 0 && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <ActivityIndicator color={colors.brandPrimary} size="small" />
            <Text style={styles.streamingLabel}>
              STREAMING_{streamingCount}_BOTS…
            </Text>
          </View>
        )}
      </ScrollView>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={0}>
        <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
          <TextInput
            testID="room-input"
            value={input}
            onChangeText={setInput}
            placeholder={streamingCount > 0 ? "streaming…" : "ask all bots at once…"}
            placeholderTextColor={colors.muted}
            style={styles.input}
            multiline
            editable={streamingCount === 0}
            onSubmitEditing={send}
          />
          {streamingCount > 0 ? (
            <Pressable testID="stop-btn" onPress={stop} style={styles.stopBtn}>
              <Feather name="square" size={14} color={colors.onError} />
            </Pressable>
          ) : (
            <Pressable
              testID="send-btn"
              onPress={send}
              disabled={!input.trim()}
              style={[styles.sendBtn, !input.trim() && { opacity: 0.5 }]}
            >
              <Feather name="corner-up-right" size={16} color={colors.onBrand} />
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderColor: colors.brandSecondary,
  },
  headerTitle: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    letterSpacing: 1,
  },
  botPill: {
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
    maxWidth: 90,
  },
  botPillText: {
    fontFamily: fontFamily.mono,
    fontSize: 9,
    letterSpacing: 1,
  },
  iconBtn: {
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    padding: 6,
    backgroundColor: colors.surfaceSecondary,
  },
  modelRow: {
    flexDirection: "row",
    gap: 6,
    padding: spacing.sm,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  modelBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    alignItems: "center",
    backgroundColor: colors.surfaceSecondary,
  },
  modelBtnActive: {
    borderColor: colors.brandSecondary,
    backgroundColor: colors.brandSecondary,
  },
  modelText: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 1,
  },
  modelTextActive: { color: colors.onBrandSecondary },
  empty: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.lg,
  },
  msgBlock: { marginBottom: spacing.md },
  userPrefix: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
    marginBottom: 4,
  },
  botPrefix: {
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
    marginBottom: 4,
  },
  userBubble: {
    borderWidth: 1,
    padding: spacing.md,
    borderColor: colors.brandSecondary,
    backgroundColor: colors.surfaceTertiary,
  },
  botBubble: {
    borderWidth: 1,
    padding: spacing.md,
    backgroundColor: colors.surface,
  },
  userText: {
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    lineHeight: 20,
  },
  botText: {
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    lineHeight: 20,
  },
  streamingLabel: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  inputBar: {
    flexDirection: "row",
    gap: 8,
    padding: spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "flex-end",
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 13,
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    backgroundColor: colors.brandPrimary,
    alignItems: "center",
    justifyContent: "center",
  },
  stopBtn: {
    width: 44,
    height: 44,
    borderWidth: 1,
    borderColor: colors.error,
    backgroundColor: colors.error,
    alignItems: "center",
    justifyContent: "center",
  },
});
