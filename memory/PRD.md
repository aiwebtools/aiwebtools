# AIWEBTOOLS.APP — GPT CENTRAL

## Overview
A React Native / Expo mobile app that hosts a directory of **1,749 custom
operational GPTs across 42 categories** with live multi-model chat, Matrix /
Neo / "Wake up Neo" theming, and Nano Banana image generation for image bots.

## Stack
- Frontend: Expo Router (file-based routing), React Native, Reanimated Matrix rain, SpaceMono font.
- Backend: FastAPI + Motor MongoDB, `emergentintegrations` LlmChat for GPT-5.4 / Claude Sonnet 5 / Gemini 3 Pro streaming, Nano Banana (gemini-3.1-flash-image-preview) for images.
- LLM key: Emergent Universal Key (`EMERGENT_LLM_KEY`).
- Local chat history in AsyncStorage — no auth for MVP.

## Backend endpoints
- `GET /api/health`
- `GET /api/categories` — 42 categories with bot counts.
- `GET /api/bots?category_id=&search=&limit=&offset=` — paginated.
- `GET /api/bots/count?...` — total for filter.
- `GET /api/bots/featured?limit=` — random sample.
- `GET /api/bots/{id}` — full bot with operational instructions.
- `POST /api/chat/stream` — SSE stream (`bot_id`, `model`, `session_id`, `message`).
- `POST /api/images/generate` — Nano Banana image generation.

## Ingestion
`backend/ingest_bots.py` reads `/tmp/aiwebtools/01_OPERATIONAL_INSTRUCTIONS/**/*.docx`
and seeds MongoDB `categories` + `bots` collections. Each bot stores its full
`instructions` text so its chat system prompt injects the operational
instructions verbatim.

## Screens
- `/(tabs)/home` — Matrix rain hero, featured bots, 42 categories grid.
- `/(tabs)/browse` — search + category chips + list (search across 1,749 bots).
- `/bot/[id]` — bot profile with operational instructions preview + Start Chat.
- `/chat/[botId]` — model selector (GPT-5.4 / Claude 5 / Gemini 3 Pro),
  streaming chat, image-gen button for image bots, sharp terminal bubbles.
- `/(tabs)/history` — recent local sessions (long-press to delete).
- `/(tabs)/me` — system info + Clear Data.

## Theming
Deep black (#000000) + neon green (#00FF41) Matrix rain accents, amber
(#FFB000) awakening CTAs, JetBrains-style SpaceMono monospace everywhere,
sharp 0-radius borders — no glassmorphism.
