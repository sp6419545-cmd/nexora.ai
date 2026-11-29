# NEXORA AI — Master Repair, Multi-AI Integration, Security Audit & Free Publishing Walkthrough

## 1. Architecture & Master Repair Summary

NEXORA AI has been upgraded to a **Free-Tier-First Multi-AI Architecture** while preserving every existing feature, Firebase Authentication, Cloud Firestore schema/rules, student progress/XP ledger, and UI design.

### Cloud AI & Fallback Stack
- **Primary Free Tier (Text, Multimodal, Diagrams & TTS):** Official `@google/genai` SDK (`GEMINI_API_KEY`) using free-tier models:
  - `gemini-4-hydrogen` (Primary reasoning, chapter/study generation, multimodal vision)
  - `gemini-3.1-flash-lite` (Fast-path streaming & prompt enhancement)
  - `gemini-3.8-flash-lite-tts` (WAV audio narration with graceful model fallback)
- **Secondary Free Tier Failover & Default Free Image Studio:** Hugging Face Inference Router (`HF_TOKEN` / `HUGGINGFACE_API_KEY`):
  - Chat failover: `Qwen/Qwen2.5-72B-Instruct` → `meta-llama/Llama-3.1-8B-Instruct`
  - Image Studio default (`tier: 'free'`): `black-forest-labs/FLUX.1-schnell` → `stabilityai/stable-diffusion-xl-base-1.0`
- **Optional Paid Tertiary Failover:** Existing `OPENAI_API_KEY` (`gpt-4.1-mini`, `gpt-image-1`), `STABILITY_API_KEY` (`sd3.5-large`), and opt-in `gemini-3.1-flash-lite-image` (`tier: 'paid'`, never auto-selected by default on free tier).
- **Deterministic Offline STEM Core:** Instant `0ms` local Arithmetic, Algebra, and Equation solver (`naroxa-math-engine`) remains active even with zero cloud keys.
- **Honest Failure Handling:** When no provider key is set, cloud AI endpoints return structured `503 ALL_AI_PROVIDERS_UNCONFIGURED` responses without fabricating fake answers or SVG placeholders.

### Core Fixes Implemented
1. **Chat Visual Study Mode (`POST /api/generate-image`)**: Repaired so Visual Study cards/diagrams inside `NexoraChatbot` render crisp sanitized vector SVGs via `multiAiEngine` rather than failing with `400 USE_IMAGE_STUDIO_JOBS`.
2. **Modular Orchestrator (`server/nexoraMultiAiEngine.ts`)**: Introduced `AiProviderAdapter` abstraction (`GeminiProviderAdapter`, `HuggingFaceProviderAdapter`, `OpenAiProviderAdapter`), automatic failover, response TTL cache, and token/cost usage tracking.
3. **Frontend & Admin Multi-AI Alignment**: Updated `SettingsGoogleHubSection`, `AdminApiIntegrationCenter`, `AdminDashboard`, `ImageStudioView`, `AiStudioView`, `BioLabView`, `AiStudyWorkspace`, and `NexoraChatbot` to display free/paid tier readiness and pass `x-nexora-client-id` + Firebase Bearer tokens on background job polling/cancellation.
4. **Firebase Preservation**: Preserved `firebase-applet-config.json`, `firestore.rules`, and existing user/admin RBAC (`vermasantosh15885@gmail.com`).

---

## 2. Google AI Studio Starter Tier & Free Publishing Guide

- **Why `"No billing setup"` appears:** Deploying NEXORA directly as a standalone GCP Cloud Run service outside AI Studio's Starter Tier quota, or calling billing-locked Vertex/Imagen/Veo/Lyria models on a personal Gmail GCP project without a Cloud Billing account, triggers `"No billing setup"`.
- **How to Publish Free Without Activating the $300 Cloud Trial:**
  1. Keep your Personal Gmail GCP project (`gen-lang-client-0249649312`) linked in AI Studio — do **not** create duplicate projects or enable a $300 trial/Blaze plan.
  2. Use AI Studio's built-in **Publish / Share** flow under eligible **Starter Tier** regions (`us-central1` / `asia-southeast1`), which runs within free tier allowances.
  3. Set free-tier runtime secrets in AI Studio **Secrets**:
     - `GEMINI_API_KEY` (Free tier Google AI Studio key — already active in runtime)
     - `HF_TOKEN` (Optional free Hugging Face token for Qwen chat failover + free `FLUX.1-schnell` Image Studio generation — no credit card required)

---

# Security Summary

## Audit Coverage
- Audited `server.ts`, `server/nexoraMultiAiEngine.ts`, `server/naroxaImageEngine.ts`, `src/utils/aiRouter.ts`, `src/utils/aiDiagnostics.ts`, `src/utils/chatResilience.ts`, `src/services/authHeaders.ts`, `firestore.rules`, `storage.rules`, and frontend callers.

## Security Hardening Applied
1. **IDOR Protection on Background Jobs (`server.ts`, `server/naroxaImageEngine.ts`, `src/services/authHeaders.ts`)**: Added `resolveRequesterOwnerKey(req)` binding every `/api/chat/jobs` and `/api/naroxa/image/jobs` record to its creator (`uid:<firebase_uid>` or `cid:<x-nexora-client-id>` / IP fallback). `GET` poll, `POST /cancel`, and `DELETE` endpoints verify ownership (`403 FORBIDDEN_JOB_ACCESS` on mismatch). Updated `NexoraChatbot.tsx` and `ImageStudioView.tsx` to include ownership headers.
2. **Firebase Storage Participant Isolation (`storage.rules`)**: Tightened `/private_chats/{chatId}/{userId}` and `/chats/{chatId}` so `read`, `create`/`update`, and `delete` enforce `isOwnerAdmin() || (request.auth != null && chatId.matches('.*' + request.auth.uid + '.*'))`.
3. **HTTP Security Headers & Cross-Origin Guard (`server.ts`)**: Disabled `X-Powered-By`, set `trust proxy = 1`, added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Opener-Policy: same-origin-allow-popups` (preserving Google Sign-In popups), and rejected cross-origin mutating `/api/*` requests (`403`).
4. **Secret Isolation & Redaction (`src/utils/aiDiagnostics.ts`, `.env.example`)**: Keys (`GEMINI_API_KEY`, `HF_TOKEN`, `OPENAI_API_KEY`, `STABILITY_API_KEY`) are read strictly on the server; `redactSecretStrings` masks `AIza...`, `hf_...`, `sk-...`, and Bearer tokens before logs or client error messages.
5. **Input Validation, Rate Limiting & SVG Sanitization (`server.ts`, `server/naroxaImageEngine.ts`, `src/utils/aiRouter.ts`)**: Enforced prompt/history byte/character caps, `PNG`/`JPEG`/`WEBP` `<= 8MB` image reference checks, dedicated `xpRateLimiter` on `/api/xp/*`, and stripped `<iframe>`, `<object>`, `<embed>`, `<applet>`, `<meta>`, `<link>`, external `<use>`, `<script>`, and `javascript:`/`vbscript:`/`data:text/html` vectors from rendered SVGs.

## Residual & Dependency Notes
- `bun audit` reported **2 transitive advisories** (`1 high`, `1 low`) inside `@grpc/grpc-js@1.9.16` (pulled via `firebase > @firebase/firestore-compat > @firebase/firestore > @grpc/grpc-js`). Neither `@grpc/grpc-js` nor Node gRPC is executed in the browser Vite bundle or by `server.ts` (which verifies Firebase ID tokens via HTTPS Identity Toolkit REST calls).

## PoC Verification
Executed live against `http://localhost:3000` (`restart_dev_server` after final `compile_applet` + `tsc --noEmit`), Playwright Chromium desktop (`1440x900`) & mobile (`390x844`), and `npx --yes tsx --test src/utils/*.test.ts`:

| Check | Expected | Observed Result |
| --- | --- | --- |
| Unit Tests (`src/utils/*.test.ts`) | All pass | `223/223` tests passing across `5` suites (`0` failures) |
| TypeScript & Production Build | Zero errors | `vite build` (`compile_applet`) succeeded; `tsc --noEmit` (`lint_applet`) exited `0` |
| `GET /api/health` & Security Headers | `200` + hardened headers | `200 OK`, `multiAiConfigured: true`, `X-Powered-By: null`, `X-Content-Type-Options: nosniff`, `COOP: same-origin-allow-popups` |
| Deterministic Math & Algebra (`/api/chat`) | `200` local solver | `"What is 2 + 4?"` → `6` (`naroxa-math-engine`); `"Solve x + 5 = 10"` → `x = 5` |
| Live Cloud AI Chat & Stream (`/api/chat`, `/api/chat/stream`) | `200` Gemini reply & SSE | `200 OK` via `gemini-3.1-flash-lite`; SSE stream delivered `event: done` |
| Visual Study Artwork & Diagrams (`/api/generate-image`, `/api/generate-diagram`) | `200` sanitized `<svg>` | `200 OK` (`1211` bytes & `1377` bytes valid `<svg>`) |
| Image Studio Config & Enhancement (`/api/naroxa/image/*`) | `4` providers (`free` first) + `400` bad MIME | `200 OK` (`huggingface_free:free` first); bad MIME reference image rejected with `400` |
| Admin Endpoint Unauthenticated (`GET /api/admin/ai/status`) | `401` | `401 Unauthorized` |
| Cross-Origin Mutation (`POST /api/chat` with `Origin: https://evil.example`) | `403` | `403 Forbidden` |
| Chat Job IDOR (`GET /api/chat/jobs/:id` mismatched client) | `200` owner / `403` attacker | Owner `200`, Mismatched client `403` |
| XP Validation (`POST /api/xp/calculate`) | `400` invalid / `200` valid | Invalid activity `400`; Valid `quiz_completed` → `200` (`115` XP) |
| Playwright Browser E2E (Desktop `1440x900` & Mobile `390x844`) | `0` console errors, no overflow | Verified Chatbot (`6`, `x=5`, Export Notes menu), Image Studio prompt enhancement, Video Studio badge, Settings Multi-AI Hub; `0` console errors, `mobileOverflow: false` |
