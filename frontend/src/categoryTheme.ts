// Map bot categories to a Matrix-safe accent color and 3 starter prompts.
// Keeps the deep-black surface, only tints the accent (border/badge).
import { colors } from "@/src/theme";

type Theme = { accent: string; label: string };

const CATEGORY_ACCENTS: { keywords: string[]; theme: Theme }[] = [
  { keywords: ["afterlife", "divination", "spirit"], theme: { accent: "#B388FF", label: "ETHEREAL" } },
  { keywords: ["agriculture", "farming", "gardening"], theme: { accent: "#7CFC7C", label: "GROW" } },
  { keywords: ["ai tools", "gpt", "prompt"], theme: { accent: "#00F5FF", label: "META" } },
  { keywords: ["appraisal", "collectibles", "authentication"], theme: { accent: "#FFD54F", label: "APPRAISE" } },
  { keywords: ["automotive", "transportation"], theme: { accent: "#FF9E80", label: "DRIVE" } },
  { keywords: ["book writing", "publishing"], theme: { accent: "#FFB74D", label: "PROSE" } },
  { keywords: ["business", "startup", "entrepreneur"], theme: { accent: "#FFD54F", label: "HUSTLE" } },
  { keywords: ["cannabis", "hemp"], theme: { accent: "#8BC34A", label: "GREEN" } },
  { keywords: ["career", "job", "workplace"], theme: { accent: "#4FC3F7", label: "WORK" } },
  { keywords: ["coding", "web", "it"], theme: { accent: "#00FF41", label: "CODE" } },
  { keywords: ["coloring", "comic", "children"], theme: { accent: "#FF80AB", label: "PLAY" } },
  { keywords: ["data analysis", "research", "report"], theme: { accent: "#4FC3F7", label: "DATA" } },
  { keywords: ["education", "courses", "tutoring"], theme: { accent: "#4DD0E1", label: "LEARN" } },
  { keywords: ["energy", "oil", "gas", "environment"], theme: { accent: "#AED581", label: "EARTH" } },
  { keywords: ["finance", "taxes", "crypto", "trading"], theme: { accent: "#FFB000", label: "$$$" } },
  { keywords: ["food", "drink", "fitness", "nutrition"], theme: { accent: "#FF7043", label: "FUEL" } },
  { keywords: ["games", "trivia", "entertainment"], theme: { accent: "#F06292", label: "PLAY" } },
  { keywords: ["government", "politics", "civic"], theme: { accent: "#90A4AE", label: "CIVIC" } },
  { keywords: ["graphic design", "branding", "print"], theme: { accent: "#EA80FC", label: "DESIGN" } },
  { keywords: ["health", "medical", "mental"], theme: { accent: "#39FF14", label: "HEAL" } },
  { keywords: ["history", "time travel"], theme: { accent: "#D7CCC8", label: "TIME" } },
  { keywords: ["image generation", "visual art"], theme: { accent: "#EA80FC", label: "IMAGE" } },
  { keywords: ["infrastructure", "safety", "inspection"], theme: { accent: "#FFCC80", label: "BUILD" } },
  { keywords: ["law", "legal", "defense"], theme: { accent: "#7986CB", label: "LAW" } },
  { keywords: ["marketing", "ads", "social media"], theme: { accent: "#FF4081", label: "REACH" } },
  { keywords: ["music", "lyrics", "audio"], theme: { accent: "#CE93D8", label: "SOUND" } },
  { keywords: ["mysteries", "conspiracies", "investigation"], theme: { accent: "#FF8A65", label: "MYST" } },
  { keywords: ["mysticism", "esoteric", "ancient"], theme: { accent: "#B388FF", label: "GNOSIS" } },
  { keywords: ["pets", "animals", "nature"], theme: { accent: "#A5D6A7", label: "WILD" } },
  { keywords: ["philosophy", "free thought"], theme: { accent: "#B0BEC5", label: "THINK" } },
  { keywords: ["presentation", "documents"], theme: { accent: "#4FC3F7", label: "DOC" } },
  { keywords: ["real estate", "home", "diy"], theme: { accent: "#FFB74D", label: "HOME" } },
  { keywords: ["relationships", "parenting", "life"], theme: { accent: "#F48FB1", label: "LOVE" } },
  { keywords: ["religion", "scripture", "saints"], theme: { accent: "#FFF59D", label: "FAITH" } },
  { keywords: ["science", "space", "engineering"], theme: { accent: "#64B5F6", label: "COSMOS" } },
  { keywords: ["scripts", "stories", "creative"], theme: { accent: "#FFD54F", label: "STORY" } },
  { keywords: ["shopping", "fashion", "travel"], theme: { accent: "#F06292", label: "STYLE" } },
  { keywords: ["survival", "emergency", "off-grid"], theme: { accent: "#FF7043", label: "SURVIVE" } },
  { keywords: ["historical figures"], theme: { accent: "#D7CCC8", label: "LEGEND" } },
  { keywords: ["video", "film"], theme: { accent: "#EA80FC", label: "REEL" } },
  { keywords: ["writing tools", "editing", "copywriting"], theme: { accent: "#FFCC80", label: "PEN" } },
];

export function themeForCategory(categoryName: string): Theme {
  const c = (categoryName || "").toLowerCase();
  for (const entry of CATEGORY_ACCENTS) {
    if (entry.keywords.some((k) => c.includes(k))) return entry.theme;
  }
  return { accent: colors.brandPrimary, label: "MATRIX" };
}

// Craft 3 tap-to-send starter prompts from bot name + category.
export function starterPrompts(botName: string, categoryName: string, isImage: boolean): string[] {
  const n = botName.trim();
  if (isImage) {
    return [
      `As ${n}, describe your visual style in one sentence, then generate a sample image for a new user.`,
      `Give me three specific prompts I can use with you to make impressive images in your niche.`,
      `Show me what makes you different from other image bots — walk me through your process.`,
    ];
  }
  return [
    `As ${n}, introduce yourself in 3 short sentences: who you are, what you help with, and one power move I should try first.`,
    `Give me the top 3 things you can do that most people don't realize, in numbered bullets.`,
    `Walk me through a full example of your best skill, step by step, as if I'm brand new to ${categoryName.split(",")[0].trim().toLowerCase()}.`,
  ];
}
