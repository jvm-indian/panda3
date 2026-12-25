import "dotenv/config";
import http from "node:http";
import path from "node:path";
import fs from "node:fs";
import express from "express";
import { WebSocketServer, WebSocket } from "ws";
import { GoogleGenAI, LiveServerMessage, Modality } from "@google/genai";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === "production";

// Dedicated module-scope v1beta client for Gemini Live API (gemini-4-live-translate).
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ALLOWED_LANGUAGES = new Set([
  "en",
  "hi",
  "kn",
  "ta",
  "te",
  "ml",
  "es",
  "fr",
  "de",
  "ja",
  "ko",
  "zh",
  "pt",
  "ar",
  "it",
]);

const ALLOWED_VOICES = new Set(["Kore", "Puck", "Charon", "Fenrir", "Zephyr"]);

type LiveSession = Awaited<ReturnType<typeof liveAi.live.connect>>;

interface ClientControlMessage {
  type: "start" | "audio" | "stop";
  targetLanguageCode?: string;
  voiceName?: string;
  audio?: string;
}

const app = express();
app.use(express.json());

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

// Check if Gemini API key is configured server-side (never expose the key value).
app.get("/api/translate/status", (_req, res) => {
  res.json({
    configured: Boolean(process.env.GEMINI_API_KEY),
    model: "gemini-4-live-translate",
  });
});

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

async function startServer() {
  if (IS_PROD) {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (req, res, next) => {
        if (req.path.startsWith("/api/") || req.path.startsWith("/ws/")) {
          return next();
        }
        res.sendFile(path.join(distPath, "index.html"));
      });
    }
  } else {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: "/ws/translate" });

  wss.on("connection", (clientWs) => {
    let sessionPromise: Promise<LiveSession> | null = null;
    let activeSession: LiveSession | null = null;
    let closing = false;

    const closeActiveSession = () => {
      const current = activeSession;
      activeSession = null;
      sessionPromise = null;
      if (current) {
        try {
          current.close();
        } catch {
          // Ignore close errors if upstream already terminated.
        }
      }
    };

    clientWs.on("message", async (raw) => {
      let msg: ClientControlMessage;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        safeSend(clientWs, { type: "error", message: "Invalid message format." });
        return;
      }

      if (msg.type === "stop") {
        closeActiveSession();
        safeSend(clientWs, { type: "stopped" });
        return;
      }

      if (msg.type === "start") {
        if (!process.env.GEMINI_API_KEY) {
          safeSend(clientWs, {
            type: "error",
            message:
              "Translation service is unavailable. Please configure GEMINI_API_KEY in Settings > Secrets.",
          });
          return;
        }

        const langCode = String(msg.targetLanguageCode || "en").toLowerCase();
        if (!ALLOWED_LANGUAGES.has(langCode)) {
          safeSend(clientWs, {
            type: "error",
            message: `Unsupported target language: ${langCode}.`,
          });
          return;
        }

        const voice =
          msg.voiceName && ALLOWED_VOICES.has(msg.voiceName)
            ? msg.voiceName
            : undefined;

        closeActiveSession();
        closing = false;

        try {
          const connectPromise = liveAi.live.connect({
            model: "gemini-4-live-translate",
            config: {
              responseModalities: [Modality.AUDIO],
              inputAudioTranscription: {},
              outputAudioTranscription: {},
              translationConfig: {
                targetLanguageCode: langCode,
                echoTargetLanguage: false,
              },
              ...(voice
                ? {
                    speechConfig: {
                      voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } },
                    },
                  }
                : {}),
            },
            callbacks: {
              onopen: () => {
                safeSend(clientWs, {
                  type: "ready",
                  targetLanguageCode: langCode,
                  voiceName: voice || null,
                });
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (content?.inputTranscription?.text) {
                  safeSend(clientWs, {
                    type: "inputTranscript",
                    text: content.inputTranscription.text,
                  });
                }
                if (content?.outputTranscription?.text) {
                  safeSend(clientWs, {
                    type: "outputTranscript",
                    text: content.outputTranscription.text,
                  });
                }
                for (const part of content?.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend(clientWs, {
                      type: "audio",
                      data: part.inlineData.data,
                    });
                  }
                }
                if (content?.interrupted) {
                  safeSend(clientWs, { type: "interrupted" });
                }
              },
              onerror: (event) => {
                const message =
                  event instanceof Error
                    ? event.message
                    : "Live translation connection error.";
                safeSend(clientWs, { type: "error", message });
              },
              onclose: (event) => {
                if (!closing) {
                  const reason =
                    event?.reason || "Live translation session ended.";
                  safeSend(clientWs, { type: "closed", reason });
                }
                activeSession = null;
                sessionPromise = null;
              },
            },
          });

          sessionPromise = connectPromise;
          const session = await connectPromise;
          if (closing || clientWs.readyState !== WebSocket.OPEN) {
            session.close();
            return;
          }
          activeSession = session;
        } catch (err) {
          const message =
            err instanceof Error
              ? err.message
              : "Failed to connect to live translation.";
          safeSend(clientWs, { type: "error", message });
          closeActiveSession();
        }
        return;
      }

      if (msg.type === "audio") {
        if (typeof msg.audio !== "string" || msg.audio.length === 0) return;
        if (msg.audio.length > 100_000) return; // Reject oversized frames.
        const pending = sessionPromise;
        if (!pending) return;
        try {
          const session = await pending;
          if (!closing && activeSession === session) {
            session.sendRealtimeInput({
              audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
            });
          }
        } catch {
          // Session may have just closed during stream teardown.
        }
      }
    });

    clientWs.on("close", () => {
      closing = true;
      closeActiveSession();
    });

    clientWs.on("error", () => {
      closing = true;
      closeActiveSession();
    });
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
