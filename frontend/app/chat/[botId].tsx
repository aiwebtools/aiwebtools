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
import * as ImagePicker from "expo-image-picker";
import * as DocumentPicker from "expo-document-picker";
import * as Haptics from "expo-haptics";
import ConfettiCannon from "react-native-confetti-cannon";

import {
  api,
  MODELS,
  VOICES,
  ChatMessage,
  ChatSession,
  saveSession,
  loadSessions,
  newSessionId,
} from "@/src/api";
import { cleanBotText } from "@/src/format";
import { speak, stopSpeaking, useVoiceRecorder, openAiWebTools } from "@/src/voice";
import { themeForCategory } from "@/src/categoryTheme";
import { downloadTranscript } from "@/src/download";
import { DownloadPicker } from "@/src/components/DownloadPicker";
import { colors, fontFamily, spacing } from "@/src/theme";

function mid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function ChatScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { botId, sessionId: incomingSessionId, initial } = useLocalSearchParams<{
    botId: string;
    sessionId?: string;
    initial?: string;
  }>();

  const botQ = useQuery({
    queryKey: ["bot", botId],
    queryFn: () => api.bot(botId!),
    enabled: !!botId,
  });

  const [sessionId] = useState<string>(incomingSessionId || newSessionId());
  const [model, setModel] = useState<string>("gpt-5.4");
  const [voice, setVoice] = useState<string>("nova");
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [webSearch, setWebSearch] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [imgLoading, setImgLoading] = useState(false);
  const [attachment, setAttachment] = useState<
    | { kind: "image"; data_uri: string; name: string }
    | { kind: "file"; text: string; name: string; chars: number }
    | null
  >(null);
  const [confettiKey, setConfettiKey] = useState(0);
  const [showVoicePicker, setShowVoicePicker] = useState(false);
  const [showDownload, setShowDownload] = useState(false);

  const scrollRef = useRef<ScrollView>(null);
  const abortRef = useRef<null | (() => void)>(null);
  const spokenRef = useRef<Set<string>>(new Set());

  // Voice recorder
  const rec = useVoiceRecorder((text) => {
    setInput((prev) => (prev ? prev + " " + text : text));
  });

  // Load existing session (if any)
  useEffect(() => {
    (async () => {
      if (!incomingSessionId) return;
      const all = await loadSessions();
      const found = all.find((s) => s.id === incomingSessionId);
      if (found) {
        setMessages(found.messages);
        setModel(found.model);
        found.messages.forEach((m) => spokenRef.current.add(m.id));
      }
    })();
  }, [incomingSessionId]);

  // Auto-speak newest completed assistant messages
  useEffect(() => {
    if (!autoSpeak || streaming) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== "assistant") return;
    if (spokenRef.current.has(last.id)) return;
    if (!last.content?.trim()) return;
    spokenRef.current.add(last.id);
    void speak(cleanBotText(last.content), voice);
  }, [messages, autoSpeak, streaming, voice]);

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

  const pickImage = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
      base64: true,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    const b64 = asset.base64 || "";
    const mime = asset.mimeType || "image/jpeg";
    const data_uri = `data:${mime};base64,${b64}`;
    setAttachment({ kind: "image", data_uri, name: asset.fileName || "image.jpg" });
  };

  const pickFile = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
    if (result.canceled || !result.assets?.[0]) return;
    const asset = result.assets[0];
    try {
      const uploaded = await api.uploadExtract(asset.uri, asset.name, asset.mimeType || "application/octet-stream");
      if (uploaded.kind === "image") {
        setAttachment({ kind: "image", data_uri: uploaded.data_uri, name: uploaded.filename });
      } else {
        setAttachment({ kind: "file", text: uploaded.text, name: uploaded.filename, chars: uploaded.chars });
      }
    } catch (e: any) {
      const err: ChatMessage = {
        id: mid(),
        role: "assistant",
        content: `UPLOAD_ERROR: ${e?.message || e}`,
        ts: Date.now(),
      };
      setMessages((prev) => [...prev, err]);
    }
  };

  const send = () => {
    const text = input.trim();
    if ((!text && !attachment) || streaming || !botQ.data) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
    setConfettiKey((k) => k + 1);

    const userMsg: ChatMessage = {
      id: mid(),
      role: "user",
      content:
        text +
        (attachment
          ? `\n[attached: ${attachment.kind === "image" ? "🖼 " : "📄 "}${attachment.name}]`
          : ""),
      images: attachment?.kind === "image" ? [attachment.data_uri] : undefined,
      ts: Date.now(),
    };
    const assistantId = mid();
    const assistantMsg: ChatMessage = {
      id: assistantId,
      role: "assistant",
      content: "",
      ts: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);
    setInput("");
    const usedAttachment = attachment;
    setAttachment(null);
    setStreaming(true);
    scrollToEnd();

    let acc = "";
    abortRef.current = api.chatStream(
      {
        bot_id: botQ.data.id,
        model,
        session_id: sessionId,
        message: text || "(see attachment)",
        web_search: webSearch,
        attachments:
          usedAttachment?.kind === "image"
            ? [{ type: "image", data_uri: usedAttachment.data_uri }]
            : undefined,
        file_text: usedAttachment?.kind === "file" ? usedAttachment.text : undefined,
      },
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
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch {}
    const userMsg: ChatMessage = {
      id: mid(),
      role: "user",
      content: `🎨 ${text}`,
      ts: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setImgLoading(true);
    setConfettiKey((k) => k + 1);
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

  useEffect(
    () => () => {
      abortRef.current?.();
      stopSpeaking();
    },
    [],
  );

  const bot = botQ.data;
  const catTheme = bot ? themeForCategory(bot.category_name) : { accent: colors.brandPrimary, label: "MATRIX" };

  // Prefill starter prompt from bot detail
  useEffect(() => {
    if (initial && bot && !incomingSessionId) {
      setInput(String(initial));
    }
  }, [initial, bot, incomingSessionId]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]} testID="chat-screen">
      {/* Header */}
      <View style={[styles.header, { borderColor: catTheme.accent }]}>
        <Pressable testID="back-btn" onPress={() => router.back()} hitSlop={12}>
          <Feather name="chevron-left" size={22} color={catTheme.accent} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: catTheme.accent }]} numberOfLines={1}>
            {bot?.name ?? "…"}
          </Text>
          <Text style={styles.headerCat} numberOfLines={1}>
            {bot?.category_name ?? ""} · ◈ {catTheme.label}
          </Text>
        </View>
        <Pressable
          testID="download-btn"
          onPress={() => setShowDownload(true)}
          hitSlop={10}
          style={styles.muteBtn}
        >
          <Feather name="download" size={16} color={colors.brandPrimary} />
        </Pressable>
        <Pressable
          testID="mute-btn"
          onPress={() => {
            setAutoSpeak((v) => {
              if (v) stopSpeaking();
              return !v;
            });
          }}
          hitSlop={10}
          style={styles.muteBtn}
        >
          <Feather
            name={autoSpeak ? "volume-2" : "volume-x"}
            size={16}
            color={autoSpeak ? colors.brandPrimary : colors.muted}
          />
        </Pressable>
        <View style={styles.dot} />
      </View>

      {/* Model + toggles row */}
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

      <View style={styles.togglesRow}>
        <Pressable
          testID="web-toggle"
          onPress={() => setWebSearch((v) => !v)}
          style={[styles.toggle, webSearch && styles.toggleActive]}
        >
          <Feather name="globe" size={12} color={webSearch ? colors.onBrandSecondary : colors.brandPrimary} />
          <Text style={[styles.toggleText, webSearch && { color: colors.onBrandSecondary }]}>
            WEB
          </Text>
        </Pressable>
        <Pressable
          testID="voice-picker"
          onPress={() => setShowVoicePicker((v) => !v)}
          style={styles.toggle}
        >
          <Feather name="mic" size={12} color={colors.brandPrimary} />
          <Text style={styles.toggleText}>VOICE: {voice.toUpperCase()}</Text>
        </Pressable>
        <Pressable
          testID="aiwt-link"
          onPress={() => openAiWebTools()}
          style={[styles.toggle, { borderColor: colors.brandSecondary }]}
        >
          <Feather name="external-link" size={12} color={colors.brandSecondary} />
          <Text style={[styles.toggleText, { color: colors.brandSecondary }]}>
            AIWEBTOOLS.APP
          </Text>
        </Pressable>
      </View>

      {showVoicePicker && (
        <View style={styles.voicePickerWrap}>
          {VOICES.map((v) => (
            <Pressable
              key={v.key}
              testID={`voice-${v.key}`}
              onPress={() => {
                setVoice(v.key);
                setShowVoicePicker(false);
                void speak("Voice selected. Ready to speak.", v.key);
              }}
              style={[
                styles.voiceChip,
                voice === v.key && { borderColor: colors.brandPrimary, backgroundColor: colors.brandTertiary },
              ]}
            >
              <Text
                style={[
                  styles.voiceChipText,
                  voice === v.key && { color: colors.brandPrimary },
                ]}
              >
                {v.label}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* Messages */}
      <ScrollView
        ref={scrollRef}
        testID="chat-scroll"
        contentContainerStyle={{ padding: spacing.md, paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        {messages.length === 0 && (
          <Text style={styles.emptyPrompt}>
            &gt; AWAITING_INPUT_{"\n"}&gt; SYSTEM_READY // {bot?.name}
            {"\n"}&gt; MODEL = {model} · VOICE = {voice}
            {"\n"}&gt; TAP 🎤 TO SPEAK · 📎 TO ATTACH · 🎨 TO GENERATE IMAGE
          </Text>
        )}
        {messages.map((m) => {
          const displayText =
            m.role === "assistant" ? cleanBotText(m.content) : m.content;
          return (
            <View key={m.id} style={styles.msgBlock}>
              <View style={styles.msgHeaderRow}>
                <Text style={m.role === "user" ? styles.userPrefix : styles.botPrefix}>
                  {m.role === "user" ? "USER>" : "SYSTEM>"}
                </Text>
                {m.role === "assistant" && m.content.trim().length > 0 && (
                  <Pressable
                    testID={`speak-${m.id}`}
                    onPress={() => speak(cleanBotText(m.content), voice)}
                    hitSlop={10}
                    style={styles.playBtn}
                  >
                    <Feather name="play" size={12} color={colors.brandPrimary} />
                    <Text style={styles.playText}>PLAY</Text>
                  </Pressable>
                )}
              </View>
              <View
                style={[
                  styles.bubble,
                  m.role === "user" ? styles.userBubble : styles.botBubble,
                ]}
              >
                <Text
                  style={m.role === "user" ? styles.userText : styles.botText}
                  testID={`msg-${m.id}`}
                >
                  {displayText || (streaming ? "▊" : "")}
                </Text>
                {(m.images ?? []).map((uri, i) => (
                  <Image key={i} source={{ uri }} style={styles.msgImage} resizeMode="cover" />
                ))}
              </View>
            </View>
          );
        })}
        {(streaming || imgLoading) && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <ActivityIndicator color={colors.brandPrimary} size="small" />
            <Text style={styles.streamingLabel}>
              {imgLoading ? "RENDERING_IMAGE…" : "STREAMING…"}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* Sticky input bar (follows keyboard) */}
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        {attachment && (
          <View style={styles.attachmentPreview}>
            {attachment.kind === "image" ? (
              <Image source={{ uri: attachment.data_uri }} style={styles.attImg} />
            ) : (
              <Feather name="file-text" size={20} color={colors.brandPrimary} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={styles.attName} numberOfLines={1}>
                {attachment.name}
              </Text>
              <Text style={styles.attMeta}>
                {attachment.kind === "image"
                  ? "READY_FOR_VISION_ANALYSIS"
                  : `${attachment.chars}_CHARS_READY`}
              </Text>
            </View>
            <Pressable testID="rm-attachment" onPress={() => setAttachment(null)} hitSlop={8}>
              <Feather name="x" size={16} color={colors.error} />
            </Pressable>
          </View>
        )}
        <View style={styles.actionRow}>
          <Pressable
            testID="attach-image-btn"
            onPress={pickImage}
            style={styles.actionBtn}
          >
            <Feather name="image" size={16} color={colors.brandPrimary} />
          </Pressable>
          <Pressable testID="attach-file-btn" onPress={pickFile} style={styles.actionBtn}>
            <Feather name="paperclip" size={16} color={colors.brandPrimary} />
          </Pressable>
          <Pressable
            testID="gen-image-btn"
            onPress={generateImage}
            disabled={!input.trim() || imgLoading || streaming}
            style={[
              styles.actionBtn,
              { borderColor: colors.brandSecondary },
              (!input.trim() || imgLoading || streaming) && { opacity: 0.4 },
            ]}
          >
            <Feather name="feather" size={16} color={colors.brandSecondary} />
          </Pressable>
          <Pressable
            testID="mic-btn"
            onPress={() => (rec.recording ? rec.stop() : rec.start())}
            style={[
              styles.actionBtn,
              rec.recording && { backgroundColor: colors.error, borderColor: colors.error },
              rec.transcribing && { opacity: 0.6 },
            ]}
            disabled={rec.transcribing}
          >
            {rec.transcribing ? (
              <ActivityIndicator size="small" color={colors.brandPrimary} />
            ) : (
              <Feather
                name={rec.recording ? "square" : "mic"}
                size={16}
                color={rec.recording ? colors.onError : colors.brandPrimary}
              />
            )}
          </Pressable>
          <View style={{ flex: 1 }} />
          {rec.recording && (
            <Text style={styles.recIndicator}>● REC</Text>
          )}
        </View>
        <View style={[styles.inputBar, { paddingBottom: insets.bottom + 8 }]}>
          <TextInput
            testID="chat-input"
            value={input}
            onChangeText={setInput}
            placeholder={
              streaming ? "streaming…" : rec.recording ? "listening…" : "type or 🎤 speak…"
            }
            placeholderTextColor={colors.muted}
            style={styles.input}
            multiline
            editable={!streaming && !imgLoading}
            onSubmitEditing={send}
          />
          {streaming ? (
            <Pressable testID="stop-btn" onPress={stop} style={styles.stopBtn}>
              <Feather name="square" size={14} color={colors.onError} />
            </Pressable>
          ) : (
            <Pressable
              testID="send-btn"
              onPress={send}
              disabled={(!input.trim() && !attachment) || imgLoading}
              style={[
                styles.sendBtn,
                (!input.trim() && !attachment) || imgLoading ? { opacity: 0.5 } : null,
              ]}
            >
              <Feather name="corner-up-right" size={16} color={colors.onBrand} />
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* Confetti burst */}
      {confettiKey > 0 && Platform.OS !== "web" && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <ConfettiCannon
            key={confettiKey}
            count={40}
            origin={{ x: -10, y: 300 }}
            fadeOut
            explosionSpeed={280}
            fallSpeed={2200}
            colors={[colors.brandPrimary, colors.brandSecondary, colors.success, colors.info]}
          />
        </View>
      )}

      <DownloadPicker
        visible={showDownload}
        onDismiss={() => setShowDownload(false)}
        onPick={async (fmt) => {
          if (!bot) return;
          await downloadTranscript(
            {
              title: bot.name,
              subtitle: bot.category_name,
              model,
              extraLines: [`SESSION_ID = ${sessionId}`, `VOICE = ${voice}`],
            },
            messages.map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              images: m.images,
              bot_name: m.role === "assistant" ? bot.name : undefined,
              ts: m.ts,
            })),
            fmt,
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
  muteBtn: {
    borderWidth: 1,
    borderColor: colors.border,
    padding: 6,
    backgroundColor: colors.surfaceSecondary,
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
    paddingBottom: 4,
    borderBottomWidth: 0,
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
  togglesRow: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  toggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  toggleActive: {
    backgroundColor: colors.brandSecondary,
    borderColor: colors.brandSecondary,
  },
  toggleText: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  voicePickerWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    padding: spacing.sm,
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  voiceChip: {
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.surface,
  },
  voiceChipText: {
    color: colors.onSurfaceSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
    letterSpacing: 1,
  },
  emptyPrompt: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 12,
    lineHeight: 18,
    marginTop: spacing.lg,
  },
  msgBlock: { marginBottom: spacing.md },
  msgHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  userPrefix: {
    color: colors.brandSecondary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  botPrefix: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 1,
  },
  playBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    backgroundColor: colors.surfaceSecondary,
  },
  playText: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 9,
    letterSpacing: 1,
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
    lineHeight: 20,
  },
  botText: {
    color: colors.onSurface,
    fontFamily: fontFamily.mono,
    fontSize: 13,
    lineHeight: 20,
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
  attachmentPreview: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: 8,
    borderTopWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  attImg: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderColor: colors.brandPrimary,
  },
  attName: {
    color: colors.brandPrimary,
    fontFamily: fontFamily.mono,
    fontSize: 11,
  },
  attMeta: {
    color: colors.muted,
    fontFamily: fontFamily.mono,
    fontSize: 9,
    letterSpacing: 1,
    marginTop: 2,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 8,
    paddingTop: 8,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  actionBtn: {
    width: 40,
    height: 40,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceSecondary,
  },
  recIndicator: {
    color: colors.error,
    fontFamily: fontFamily.mono,
    fontSize: 10,
    letterSpacing: 2,
  },
  inputBar: {
    flexDirection: "row",
    gap: 8,
    padding: spacing.sm,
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
