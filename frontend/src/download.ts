// Build and export a Matrix-themed HTML transcript of a chat session or room.
// Cross-platform: on web, downloads via anchor; on native, writes to cache and shares.
import { Platform, Share } from "react-native";
import * as Sharing from "expo-sharing";
import * as Print from "expo-print";
import { File, Paths } from "expo-file-system";

type Msg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  images?: string[];
  bot_name?: string;
  ts: number;
};

type Meta = {
  title: string; // main title like bot name or room name
  subtitle?: string; // e.g. category or bot list
  model?: string;
  extraLines?: string[];
};

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function buildTranscriptHtml(meta: Meta, messages: Msg[]): string {
  const now = new Date().toISOString();
  const rows = messages
    .map((m) => {
      const time = new Date(m.ts).toLocaleString();
      const prefix =
        m.role === "user"
          ? "USER"
          : (m.bot_name ? m.bot_name.toUpperCase() : "SYSTEM");
      const prefixColor = m.role === "user" ? "#FFB000" : "#00FF41";
      const borderColor = m.role === "user" ? "#FFB000" : "#00FF41";
      const bg = m.role === "user" ? "#141414" : "#000000";
      const imgs = (m.images || [])
        .map(
          (uri) =>
            `<div class="img-wrap"><img src="${uri}" alt="image" /></div>`,
        )
        .join("");
      const content = escapeHtml(m.content || "");
      return `
      <div class="msg">
        <div class="prefix" style="color:${prefixColor}">${escapeHtml(prefix)}&gt; <span class="ts">${escapeHtml(time)}</span></div>
        <div class="bubble" style="border-color:${borderColor};background:${bg}">
          <pre>${content}</pre>
          ${imgs}
        </div>
      </div>`;
    })
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(meta.title)} — Transcript · AIWEBTOOLS.APP GPT CENTRAL</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #000;
    color: #E0FCE5;
    font-family: "JetBrains Mono", "SF Mono", Menlo, Consolas, monospace;
    font-size: 13px;
    line-height: 1.55;
    padding: 32px 20px 60px;
    min-height: 100vh;
    background-image:
      linear-gradient(rgba(0,0,0,0.9), rgba(0,0,0,0.9)),
      repeating-linear-gradient(0deg, rgba(0,255,65,0.03) 0 1px, transparent 1px 3px);
  }
  .container { max-width: 780px; margin: 0 auto; }
  h1 {
    color: #00FF41;
    font-family: inherit;
    font-size: 22px;
    margin: 0 0 4px;
    text-shadow: 0 0 8px rgba(0,255,65,0.6);
  }
  .sub { color: #FFB000; font-size: 12px; letter-spacing: 1px; }
  .meta {
    border: 1px solid #1A4D24;
    background: #0A0A0A;
    padding: 12px;
    margin: 20px 0 28px;
  }
  .meta div { margin-bottom: 4px; }
  .meta .k { color: #FFB000; }
  .msg { margin-bottom: 18px; }
  .prefix { font-size: 11px; letter-spacing: 1px; margin-bottom: 4px; }
  .ts { color: #4B7355; font-size: 10px; margin-left: 8px; }
  .bubble {
    border: 1px solid #00FF41;
    padding: 12px;
  }
  .bubble pre {
    margin: 0;
    font-family: inherit;
    font-size: 13px;
    color: #E0FCE5;
    white-space: pre-wrap;
    word-wrap: break-word;
  }
  .img-wrap { margin-top: 10px; }
  .img-wrap img {
    max-width: 100%;
    display: block;
    border: 1px solid #00FF41;
  }
  .footer {
    margin-top: 36px;
    padding-top: 18px;
    border-top: 1px dashed #1A4D24;
    color: #4B7355;
    font-size: 10px;
    letter-spacing: 1px;
    text-align: center;
  }
  a.aiwt {
    color: #FFB000;
    text-decoration: none;
    border: 1px solid #FFB000;
    padding: 8px 14px;
    display: inline-block;
    margin-top: 12px;
    letter-spacing: 1px;
  }
  a.aiwt:hover { background: #FFB000; color: #000; }
</style>
</head>
<body>
  <div class="container">
    <h1>&gt; ${escapeHtml(meta.title)}</h1>
    <div class="sub">${escapeHtml(meta.subtitle || "")}</div>
    <div class="meta">
      <div><span class="k">EXPORTED</span> = ${escapeHtml(now)}</div>
      ${meta.model ? `<div><span class="k">MODEL</span> = ${escapeHtml(meta.model)}</div>` : ""}
      <div><span class="k">MESSAGES</span> = ${messages.length}</div>
      ${(meta.extraLines || []).map((l) => `<div>${escapeHtml(l)}</div>`).join("")}
    </div>
    ${rows}
    <div class="footer">
      &gt; AIWEBTOOLS.APP · GPT CENTRAL · OPERATIONAL LIBRARY<br />
      <a class="aiwt" href="https://aiwebtools.app" target="_blank" rel="noopener">FIND MORE AI TOOLS &raquo;</a>
    </div>
  </div>
</body>
</html>`;
}

function sanitize(name: string): string {
  return name.replace(/[^a-zA-Z0-9_-]+/g, "_").slice(0, 60) || "chat";
}

export async function downloadTranscript(
  meta: Meta,
  messages: Msg[],
  format: "html" | "pdf" = "html",
): Promise<{ ok: boolean; error?: string }> {
  if (!messages.length) return { ok: false, error: "No messages to download" };

  const html = buildTranscriptHtml(meta, messages);
  const filename = `aiwt-${sanitize(meta.title)}-${Date.now()}.${format}`;

  if (format === "pdf") {
    if (Platform.OS === "web") {
      // Open printable window; user hits browser's Save as PDF.
      try {
        const win = window.open("", "_blank");
        if (!win) return { ok: false, error: "Popup blocked — allow popups to save as PDF" };
        win.document.write(html);
        win.document.close();
        setTimeout(() => {
          try {
            win.focus();
            win.print();
          } catch {}
        }, 400);
        return { ok: true };
      } catch (e: any) {
        return { ok: false, error: String(e?.message || e) };
      }
    }
    try {
      const result = await Print.printToFileAsync({ html, base64: false });
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(result.uri, {
          mimeType: "application/pdf",
          dialogTitle: "Save or share PDF transcript",
          UTI: "com.adobe.pdf",
        });
      } else {
        await Share.share({ url: result.uri, message: `${meta.title} transcript` });
      }
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: String(e?.message || e) };
    }
  }

  if (Platform.OS === "web") {
    try {
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { ok: true };
    } catch (e: any) {
      return { ok: false, error: String(e?.message || e) };
    }
  }

  // Native path: write to cache then share via OS sheet
  try {
    const file = new File(Paths.cache, filename);
    if (file.exists) file.delete();
    file.create();
    file.write(html);
    const available = await Sharing.isAvailableAsync();
    if (available) {
      await Sharing.shareAsync(file.uri, {
        mimeType: "text/html",
        dialogTitle: "Save or share transcript",
        UTI: "public.html",
      });
    } else {
      await Share.share({ message: html });
    }
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e) };
  }
}

export async function shareBotCard(bot: {
  name: string;
  category_name: string;
  description: string;
  id: string;
}): Promise<{ ok: boolean; error?: string }> {
  const line = (bot.description || "").split("\n")[0].slice(0, 220);
  const message = `🤖 ${bot.name}
Category: ${bot.category_name}

${line}

Chat with ${bot.name} and 1,700+ other custom GPTs at AIWEBTOOLS.APP GPT CENTRAL.
👉 https://aiwebtools.app`;

  if (Platform.OS === "web") {
    try {
      // Try Web Share API first
      if (typeof navigator !== "undefined" && (navigator as any).share) {
        await (navigator as any).share({
          title: bot.name,
          text: message,
          url: "https://aiwebtools.app",
        });
        return { ok: true };
      }
      // Fallback: copy to clipboard
      if (typeof navigator !== "undefined" && (navigator as any).clipboard?.writeText) {
        await (navigator as any).clipboard.writeText(message);
        return { ok: true };
      }
      return { ok: false, error: "Sharing not supported" };
    } catch (e: any) {
      return { ok: false, error: String(e?.message || e) };
    }
  }

  try {
    await Share.share({ message, title: bot.name });
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: String(e?.message || e) };
  }
}
