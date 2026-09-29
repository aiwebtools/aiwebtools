// Voice hooks: TTS playback + STT recording via backend endpoints.
import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";
import {
  createAudioPlayer,
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  setAudioModeAsync,
  requestRecordingPermissionsAsync,
  getRecordingPermissionsAsync,
} from "expo-audio";
import { API_BASE } from "@/src/api";

// ---------------- TTS ----------------

let currentPlayer: ReturnType<typeof createAudioPlayer> | null = null;

export async function stopSpeaking() {
  try {
    if (currentPlayer) {
      currentPlayer.pause();
      currentPlayer.remove();
      currentPlayer = null;
    }
  } catch {}
}

export async function speak(text: string, voice = "nova"): Promise<void> {
  const clean = text?.trim();
  if (!clean) return;
  try {
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
    const res = await fetch(`${API_BASE}/tts`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: clean.slice(0, 3800), voice, model: "tts-1", speed: 1.0 }),
    });
    if (!res.ok) throw new Error(`TTS failed: ${res.status}`);
    const j = (await res.json()) as { key: string; url: string };
    const url = `${(process.env.EXPO_PUBLIC_BACKEND_URL || "").replace(/\/$/, "")}${j.url}`;
    await stopSpeaking();
    const player = createAudioPlayer({ uri: url });
    currentPlayer = player;
    player.play();
  } catch (e) {
    console.log("[speak] error", e);
  }
}

// ---------------- STT recorder hook ----------------

export function useVoiceRecorder(onTranscript: (text: string) => void) {
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const state = useAudioRecorderState(recorder, 200);
  const [recording, setRecording] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isPreparing = useRef(false);
  const watchdog = useRef<any>(null);

  const start = useCallback(async () => {
    if (isPreparing.current || recording) return;
    setError(null);
    isPreparing.current = true;
    try {
      let perm = await getRecordingPermissionsAsync();
      if (!perm.granted) perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        setError("Microphone permission denied");
        isPreparing.current = false;
        return;
      }
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      setRecording(true);
      // Max 45s watchdog
      watchdog.current = setTimeout(() => {
        stop().catch(() => {});
      }, 45000);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      isPreparing.current = false;
    }
  }, [recorder, recording]);

  const stop = useCallback(async () => {
    if (!recording) return;
    if (watchdog.current) clearTimeout(watchdog.current);
    try {
      await recorder.stop();
    } catch {}
    setRecording(false);
    const uri = recorder.uri;
    if (!uri) return;
    try {
      setTranscribing(true);
      const form = new FormData();
      const filename = `voice-${Date.now()}.m4a`;
      const isWeb = typeof window !== "undefined" && typeof window.document !== "undefined";
      if (isWeb) {
        const blob = await (await fetch(uri)).blob();
        const file =
          typeof File !== "undefined"
            ? new File([blob], filename, { type: blob.type || "audio/m4a" })
            : blob;
        form.append("audio", file as any, filename);
      } else {
        // @ts-ignore RN FormData accepts { uri, name, type }
        form.append("audio", { uri, name: filename, type: "audio/m4a" });
      }
      const res = await fetch(`${API_BASE}/stt`, {
        method: "POST",
        body: form as any,
      });
      if (!res.ok) throw new Error(`STT ${res.status}`);
      const j = (await res.json()) as { text: string };
      const text = (j.text || "").trim();
      if (text) onTranscript(text);
    } catch (e: any) {
      setError(String(e?.message || e));
    } finally {
      setTranscribing(false);
      try {
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      } catch {}
    }
  }, [recorder, recording, onTranscript]);

  useEffect(
    () => () => {
      if (watchdog.current) clearTimeout(watchdog.current);
      try {
        if (recorder.isRecording) recorder.stop().catch(() => {});
      } catch {}
    },
    [recorder],
  );

  return { start, stop, recording, transcribing, error, metering: state.metering };
}

// Web helper: open aiwebtools.app in a new tab / external browser without closing the app.
export function openAiWebTools(path = "") {
  const url = `https://aiwebtools.app${path.startsWith("/") ? path : path ? "/" + path : ""}`;
  if (Platform.OS === "web") {
    try {
      (window as any).open(url, "_blank", "noopener,noreferrer");
      return;
    } catch {}
  }
  // Import lazily to avoid pulling on web
  const { Linking } = require("react-native");
  Linking.openURL(url).catch(() => {});
}
