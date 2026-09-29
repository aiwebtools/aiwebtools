// API client + local chat storage for AIWEBTOOLS.APP GPT CENTRAL
import AsyncStorage from "@react-native-async-storage/async-storage";

export const API_BASE =
  (process.env.EXPO_PUBLIC_BACKEND_URL || "").replace(/\/$/, "") + "/api";

export type Category = {
  id: string;
  name: string;
  slug: string;
  bot_count: number;
  order: number;
};

export type BotSummary = {
  id: string;
  name: string;
  category_id: string;
  category_name: string;
  category_slug: string;
  description: string;
  is_image_bot?: boolean;
};

export type BotDetail = BotSummary & { instructions: string };

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: string[];
  ts: number;
};

export type ChatSession = {
  id: string;
  bot_id: string;
  bot_name: string;
  category_name: string;
  model: string;
  messages: ChatMessage[];
  updated_at: number;
};

export type RoomBot = {
  id: string;
  name: string;
  category_name: string;
};

export type RoomMessage = {
  id: string;
  role: "user" | "assistant";
  bot_id?: string; // present on assistant messages, absent on user messages
  bot_name?: string;
  content: string;
  ts: number;
};

export type Room = {
  id: string;
  name: string;
  bots: RoomBot[];
  model: string;
  messages: RoomMessage[];
  updated_at: number;
};

export const MODELS: { key: string; label: string; short: string }[] = [
  { key: "gpt-5.4", label: "OpenAI GPT-5.4", short: "GPT" },
  { key: "claude-sonnet-5", label: "Claude Sonnet 5", short: "CLAUDE" },
  { key: "gemini-3-pro", label: "Gemini 3 Pro", short: "GEMINI" },
];

export const VOICES = [
  { key: "nova", label: "NOVA" },
  { key: "onyx", label: "ONYX" },
  { key: "shimmer", label: "SHIMMER" },
  { key: "fable", label: "FABLE" },
  { key: "alloy", label: "ALLOY" },
  { key: "sage", label: "SAGE" },
];

async function jget<T>(path: string): Promise<T> {
  const r = await fetch(`${API_BASE}${path}`);
  if (!r.ok) throw new Error(`GET ${path} failed: ${r.status}`);
  return (await r.json()) as T;
}

export const api = {
  categories: () => jget<Category[]>("/categories"),
  featured: (limit = 12) => jget<BotSummary[]>(`/bots/featured?limit=${limit}`),
  bots: (opts: { category_id?: string; search?: string; deep?: boolean; limit?: number; offset?: number }) => {
    const p = new URLSearchParams();
    if (opts.category_id) p.set("category_id", opts.category_id);
    if (opts.search) p.set("search", opts.search);
    if (opts.deep) p.set("deep", "true");
    p.set("limit", String(opts.limit ?? 40));
    p.set("offset", String(opts.offset ?? 0));
    return jget<BotSummary[]>(`/bots?${p.toString()}`);
  },
  botsCount: (opts: { category_id?: string; search?: string; deep?: boolean }) => {
    const p = new URLSearchParams();
    if (opts.category_id) p.set("category_id", opts.category_id);
    if (opts.search) p.set("search", opts.search);
    if (opts.deep) p.set("deep", "true");
    return jget<{ total: number }>(`/bots/count?${p.toString()}`);
  },
  bot: (id: string) => jget<BotDetail>(`/bots/${id}`),
  imageGenerate: async (bot_id: string | null, prompt: string) => {
    const r = await fetch(`${API_BASE}/images/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ bot_id, prompt }),
    });
    if (!r.ok) throw new Error(`Image gen failed: ${r.status}`);
    return (await r.json()) as {
      text: string;
      images: { mime_type: string; data_uri: string }[];
    };
  },
  uploadExtract: async (uri: string, name: string, mime: string) => {
    // On web, RN's { uri, name, type } shape fails — need a real Blob/File.
    // On native, sending a Blob fails — need the RN shape.
    const form = new FormData();
    const isWeb = typeof window !== "undefined" && typeof window.document !== "undefined";
    if (isWeb) {
      const blob = await (await fetch(uri)).blob();
      const file =
        typeof File !== "undefined"
          ? new File([blob], name, { type: mime || blob.type || "application/octet-stream" })
          : blob;
      form.append("file", file as any, name);
    } else {
      // @ts-ignore RN FormData accepts { uri, name, type }
      form.append("file", { uri, name, type: mime || "application/octet-stream" });
    }
    const r = await fetch(`${API_BASE}/uploads/extract`, {
      method: "POST",
      body: form as any,
    });
    if (!r.ok) {
      let msg = `Upload failed: ${r.status}`;
      try {
        const j = await r.json();
        if (j?.detail) msg = String(j.detail);
      } catch {}
      throw new Error(msg);
    }
    return (await r.json()) as
      | { kind: "image"; filename: string; mime_type: string; data_uri: string }
      | { kind: "text"; filename: string; chars: number; text: string };
  },
  uploadImageDataUri: async (dataUri: string, name = "image.jpg", mime = "image/jpeg") => {
    // Web fallback: send blob via FormData
    const blob = await (await fetch(dataUri)).blob();
    const form = new FormData();
    form.append("file", blob, name);
    const r = await fetch(`${API_BASE}/uploads/extract`, {
      method: "POST",
      body: form as any,
    });
    if (!r.ok) throw new Error(`Upload failed: ${r.status}`);
    return await r.json();
  },
  chatStream: (
    body: {
      bot_id: string;
      model: string;
      session_id: string;
      message: string;
      web_search?: boolean;
      attachments?: { type: "image"; data_uri: string }[];
      file_text?: string;
    },
    onDelta: (t: string) => void,
    onDone: () => void,
    onError: (msg: string) => void,
  ) => {
    const controller = new AbortController();
    (async () => {
      try {
        const r = await fetch(`${API_BASE}/chat/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "text/event-stream" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (!r.ok || !r.body) {
          onError(`Chat failed: ${r.status}`);
          return;
        }
        const reader = r.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split("\n\n");
          buffer = parts.pop() || "";
          for (const part of parts) {
            const line = part.trim();
            if (!line.startsWith("data:")) continue;
            const json = line.slice(5).trim();
            try {
              const evt = JSON.parse(json);
              if (evt.type === "delta") onDelta(evt.content);
              else if (evt.type === "done") {
                onDone();
                return;
              } else if (evt.type === "error") {
                onError(evt.message || "stream error");
                return;
              }
            } catch {}
          }
        }
        onDone();
      } catch (e: any) {
        if (e.name !== "AbortError") onError(String(e?.message || e));
      }
    })();
    return () => controller.abort();
  },
};

// --------------- Local chat storage ---------------
const SESSIONS_KEY = "aiwt.sessions.v1";

export async function loadSessions(): Promise<ChatSession[]> {
  try {
    const raw = await AsyncStorage.getItem(SESSIONS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as ChatSession[];
  } catch {
    return [];
  }
}

export async function saveSession(s: ChatSession) {
  const all = await loadSessions();
  const idx = all.findIndex((x) => x.id === s.id);
  if (idx >= 0) all[idx] = s;
  else all.unshift(s);
  all.sort((a, b) => b.updated_at - a.updated_at);
  await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(all.slice(0, 100)));
}

export async function deleteSession(id: string) {
  const all = (await loadSessions()).filter((x) => x.id !== id);
  await AsyncStorage.setItem(SESSIONS_KEY, JSON.stringify(all));
}

export async function clearAllSessions() {
  await AsyncStorage.removeItem(SESSIONS_KEY);
}

// --------------- Room storage ---------------
const ROOMS_KEY = "aiwt.rooms.v1";

export async function loadRooms(): Promise<Room[]> {
  try {
    const raw = await AsyncStorage.getItem(ROOMS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as Room[];
  } catch {
    return [];
  }
}

export async function saveRoom(r: Room) {
  const all = await loadRooms();
  const idx = all.findIndex((x) => x.id === r.id);
  if (idx >= 0) all[idx] = r;
  else all.unshift(r);
  all.sort((a, b) => b.updated_at - a.updated_at);
  await AsyncStorage.setItem(ROOMS_KEY, JSON.stringify(all.slice(0, 50)));
}

export async function deleteRoom(id: string) {
  const all = (await loadRooms()).filter((x) => x.id !== id);
  await AsyncStorage.setItem(ROOMS_KEY, JSON.stringify(all));
}

export function newRoomId() {
  return `room-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

// --------------- Favorites storage ---------------
const FAVS_KEY = "aiwt.favorites.v1";

export async function loadFavorites(): Promise<BotSummary[]> {
  try {
    const raw = await AsyncStorage.getItem(FAVS_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as BotSummary[];
  } catch {
    return [];
  }
}

export async function isFavorite(id: string): Promise<boolean> {
  const all = await loadFavorites();
  return all.some((b) => b.id === id);
}

export async function toggleFavorite(bot: BotSummary): Promise<boolean> {
  const all = await loadFavorites();
  const idx = all.findIndex((b) => b.id === bot.id);
  if (idx >= 0) {
    all.splice(idx, 1);
    await AsyncStorage.setItem(FAVS_KEY, JSON.stringify(all));
    return false;
  }
  const clean: BotSummary = {
    id: bot.id,
    name: bot.name,
    category_id: bot.category_id,
    category_name: bot.category_name,
    category_slug: bot.category_slug,
    description: bot.description,
    is_image_bot: bot.is_image_bot,
  };
  all.unshift(clean);
  await AsyncStorage.setItem(FAVS_KEY, JSON.stringify(all.slice(0, 50)));
  return true;
}

export function newSessionId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
