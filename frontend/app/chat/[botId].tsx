import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  ScrollView,
  Image,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import Feather from "@react-native-vector-icons/feather";

import {
  api,
  MODELS,
  ChatMessage,
  ChatSession,
  saveSession,
  loadSessions,
  newSessionId,
} from "@/src/api";
import { colors, fontFamily, spacing } from "@/src/theme";

function mid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { botId, sessionId: incomingSessionId } = useLocalSearchParams<{
    botId: string;
    sessionId?: string;
  }>();

  const botQ = useQuery({
    queryKey: ["bot", botId],
    queryFn: () => api.bot(botId!),
    enabled: !!botId,
  });

  const [sessionId] = useState<string>(incomingSessionId || newSessionId());
  const [model, setModel] = useState<string>("gpt-5.4");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [imgLoading, setImgLoading] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const abortRef = useRef<null | (() => void)>(null);

  // Load existing session (if any)
  useEffect(() => {
    (async () => {
      if (!incomingSessionId) return;
      const all = await loadSessions();
      const found = all.find((s) => s.id === incomingSessionId);
      if (found) {
        setMessages(found.messages);
        setModel(found.model);
      }
    })();
  }, [incomingSessionId]);

  const persist = useCallback(
    async (msgs: ChatMessage[], usedModel: string) => {
      const bot = botQ.data;
      if (!bot) return;
      const session: ChatSession = {
        id: sessionId,
        bot_id: bot.id,
        bot_name: bot.name,
        category_name: bot.category_name,
        model: usedModel,
        messages: msgs,
        updated_at: Date.now(),
      };
      await saveSession(session);
    },
    [botQ.data, sessionId],
  );

  const scrollToEnd = () =>
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 40);

  const send = () => {
    const text = input.trim();
    if (!text || streaming || !botQ.data) return;
    const userMsg: ChatMessage = { id: mid(), role: "user", content: text, ts: Date.now() };
    const assistantId = mid();
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      ts: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    setStreaming(true);
    scrollToEnd();

    let acc = "";
    abortRef.current = api.chatStream(
      { bot_id: botQ.data.id, model, session_id: sessionId, message: text },
      (delta) => {
        acc += delta;
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, content: acc } : m)),
        );
        scrollToEnd();
      },
      () => {
        setStreaming(false);
        setMessages((prev) => {
          const final = prev.map((m) =>
            m.id === assistantId ? { ...m, content: acc || "(no response)" } : m,
          );
          persist(final, model);
          return final;
        });
      },
      (err) => {
        setStreaming(false);
        setMessages((prev) => {
          const final = prev.map((m) =>
            m.id === assistantId ? { ...m, content: `ERROR: ${err}` } : m,
          );
          persist(final, model);
          return final;
        });
      },
    );
  };

  const generateImage = async () => {
    const text = input.trim();
    if (!text || imgLoading || !botQ.data) return;
    const userMsg: ChatMessage = {
      id: mid(),
      role: "user",
      content: `[image] ${text}`,
      ts: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setImgLoading(true);
    scrollToEnd();
    try {
      const res = await api.imageGenerate(botQ.data.id, text);
      const asst: ChatMessage = {
        id: mid(),
        role: "assistant",
        content: res.text || "◈ image rendered",
        images: (res.images || []).map((i) => i.data_uri),
        ts: Date.now(),
      };
      setMessages((prev) => {
        const final = [...prev, asst];
        persist(final, model);
        return final;
      });
    } catch (e: any) {
      const asst: ChatMessage = {
        id: mid(),
        role: "assistant",
        content: `IMAGE_GEN_ERROR: ${e?.message || e}`,
        ts: Date.now(),
      };
      setMessages((prev) => [...prev, asst]);
    } finally {
      setImgLoading(false);
      scrollToEnd();
    }
  };

  const stop = () => {
    abortRef.current?.();
    setStreaming(false);
  };

  useEffect(() => () => abortRef.current?.(), []);

  const bot = botQ.data;
  const isImageBot = !!bot?.is_image_bot;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="chat-screen">
      {/* Header */}
      <View style={styles.header}>
        <Pressable testID="back-btn" onPress={() => router.back()} hitSlop={12}>
          <Feather name="chevron-left" size={22} color={colors.brandPrimary} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {bot?.name ?? "…"}
          </Text>
          <Text style={styles.headerCat} numberOfLines={1}>
            {bot?.category_name ?? ""}
          </Text>
        </View>
        <View style={styles.dot} />
      </View>

      {/* Model selector */}
      <View style={styles.modelRow}>
        {MODELS.map((m) => {
          const active = m.key === model;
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

      {/* Messages */}
      <ScrollView
        ref={scrollRef}
        testID="chat-scroll"
        contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxxl }}
        keyboardShouldPersistTaps="handled"
      >
        {messages.length === 0 && (
          <Text style={styles.emptyPrompt}>
            &gt; AWAITING_INPUT_{"\n"}&gt; SYSTEM_READY // {bot?.name}
            {"\n"}&gt; MODEL = {model}
            {isImageBot ? "\n> ◈ Use IMAGE button to generate visuals." : ""}
          </Text>
        )}
        {messages.map((m) => (
          <View key={m.id} style={styles.msgBlock}>
            <Text style={m.role === "user" ? styles.userPrefix : styles.botPrefix}>
              {m.role === "user" ? "USER>" : "SYSTEM>"}
            </Text>
            <View
              style={[
                styles.bubble,
                m.role === "user" ? styles.userBubble : styles.botBubble,
              ]}
            >
              <Text
                style={
                  m.role === "user" ? styles.userText : styles.botText
                }
                testID={`msg-${m.id}`}
              >
                {m.content || (streaming ? "▊" : "")}
              </Text>
              {(m.images ?? []).map((uri, i) => (
                <Image
                  key={i}
                  source={{ uri }}
                  style={styles.msgImage}
                  resizeMode="cover"
                />
              ))}
            </View>
          </View>
        ))}
        {(streaming || imgLoading) && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <ActivityIndicator color={colors.brandPrimary} size="small" />
            <Text style={styles.streamingLabel}>
              {imgLoading ? "RENDERING_IMAGE…" : "STREAMING…"}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Input */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
          <TextInput
            testID="chat-input"
            value={input}
            onChangeText={setInput}
            placeholder={
              streaming ? "streaming…" : isImageBot ? "prompt or image_prompt…" : "type_message…"
            }
            placeholderTextColor={colors.muted}
            style={styles.input}
            multiline
            editable={!streaming && !imgLoading}
            onSubmitEditing={send}
          />
          {isImageBot && (
            <Pressable
              testID="gen-image-btn"
              onPress={generateImage}
              disabled={imgLoading || !input.trim()}
              style={[
                styles.iconBtn,
                { backgroundColor: colors.brandSecondary, borderColor: colors.brandSecondary },
                (!input.trim() || imgLoading) && { opacity: 0.5 },
              ]}
            >
              <Feather name="image" size={16} color={colors.onBrandSecondary} />
            </Pressable>
          )}
          {streaming ? (
            <Pressable testID="stop-btn" onPress={stop} style={styles.stopBtn}>
              <Feather name="square" size={14} color={colors.onError} />
            </Pressable>
          ) : (
            <Pressable
              testID="send-btn"
              onPress={send}
              disabled={!input.trim() || imgLoading}
              style={[styles.sendBtn, (!input.trim() || imgLoading) && { opacity: 0.5 }]}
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
    borderColor: colors.border,
  },
  headerTitle: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 14,
  },
  headerCat: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    marginTop: 2,
  },
  dot: {
    width: 8,
    height: 8,
    backgroundColor: colors.success,
    borderRadius: 4,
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
  emptyPrompt: {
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
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
    marginBottom: 4,
  },
  bubble: {
    borderWidth: 1,
    padding: spacing.md,
  },
  userBubble: {
    borderColor: colors.brandSecondary,
    backgroundColor: colors.surfaceTertiary,
  },
  botBubble: {
    borderColor: colors.brandPrimary,
    backgroundColor: colors.surface,
  },
  userText: {
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    lineHeight: 18,
  },
  botText: {
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    lineHeight: 18,
  },
  msgImage: {
    marginTop: spacing.md,
    width: "100%",
    aspectRatio: 1,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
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
  iconBtn: {
    width: 44,
    height: 44,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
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
