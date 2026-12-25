import { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, X, Volume2 } from "lucide-react";
import { CornerBrackets } from "./CornerBrackets";

const TARGET_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "Hindi" },
  { code: "kn", label: "Kannada" },
  { code: "ta", label: "Tamil" },
  { code: "te", label: "Telugu" },
  { code: "ml", label: "Malayalam" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Chinese" },
  { code: "pt", label: "Portuguese" },
  { code: "it", label: "Italian" },
  { code: "ar", label: "Arabic" },
];

const VOICE_OPTIONS = [
  { value: "", label: "Mirror speaker" },
  { value: "Kore", label: "Kore" },
  { value: "Puck", label: "Puck" },
  { value: "Zephyr", label: "Zephyr" },
  { value: "Charon", label: "Charon" },
  { value: "Fenrir", label: "Fenrir" },
];

function float32ToPcm16Base64(input: Float32Array): string {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const sample = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm16ToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(bytes.byteLength / 2);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const floats = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    floats[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return floats;
}

interface LiveTranslateDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function LiveTranslateDrawer({ open, onClose }: LiveTranslateDrawerProps) {
  const [targetLang, setTargetLang] = useState("kn");
  const [voiceName, setVoiceName] = useState("");
  const [phase, setPhase] = useState<"idle" | "connecting" | "live" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");
  const [outputText, setOutputText] = useState("");
  const [isConfigured, setIsConfigured] = useState<boolean | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const readyRef = useRef(false);

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources.
      }
    }
    activeSourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const stopSession = useCallback(() => {
    readyRef.current = false;

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      processorRef.current = null;
    }

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      sourceNodeRef.current = null;
    }

    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }

    stopPlaybackQueue();

    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }

    if (wsRef.current) {
      const ws = wsRef.current;
      wsRef.current = null;
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: "stop" }));
        }
        ws.close();
      } catch {
        // Ignore close errors.
      }
    }

    setPhase((prev) => (prev === "error" ? "error" : "idle"));
  }, [stopPlaybackQueue]);

  useEffect(() => {
    if (!open) {
      stopSession();
      return;
    }
    let cancelled = false;
    fetch("/api/translate/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data && typeof data.configured === "boolean") {
          setIsConfigured(data.configured);
        }
      })
      .catch(() => {
        // Leave unknown on network glitch.
      });
    return () => {
      cancelled = true;
    };
  }, [open, stopSession]);

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const schedulePcm24k = useCallback((base64Audio: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    const floats = base64Pcm16ToFloat32(base64Audio);
    if (floats.length === 0) return;

    const buffer = ctx.createBuffer(1, floats.length, 24000);
    buffer.getChannelData(0).set(floats);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
    };
  }, []);

  const startSession = async () => {
    stopSession();
    setErrorMsg(null);
    setInputText("");
    setOutputText("");
    setPhase("connecting");

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setErrorMsg("Microphone capture is not supported in this browser.");
      setPhase("error");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch {
      setErrorMsg("Microphone permission was denied. Please allow microphone access.");
      setPhase("error");
      return;
    }

    mediaStreamRef.current = stream;

    // Dedicated 16kHz input and 24kHz output AudioContexts per Live API PCM rules
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;

    const inputCtx = new AudioCtx({ sampleRate: 16000 });
    const outputCtx = new AudioCtx({ sampleRate: 24000 });
    inputCtxRef.current = inputCtx;
    outputCtxRef.current = outputCtx;

    if (inputCtx.state === "suspended") await inputCtx.resume().catch(() => {});
    if (outputCtx.state === "suspended") await outputCtx.resume().catch(() => {});

    const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/translate`);
    wsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: "start",
          targetLanguageCode: targetLang,
          ...(voiceName ? { voiceName } : {}),
        })
      );
    };

    ws.onmessage = (event) => {
      let msg: {
        type?: string;
        text?: string;
        data?: string;
        message?: string;
        reason?: string;
      };
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }

      if (msg.type === "ready") {
        readyRef.current = true;
        setPhase("live");
        return;
      }

      if (msg.type === "inputTranscript" && msg.text) {
        setInputText((prev) => (prev ? `${prev} ${msg.text}` : msg.text || ""));
        return;
      }

      if (msg.type === "outputTranscript" && msg.text) {
        setOutputText((prev) => (prev ? `${prev} ${msg.text}` : msg.text || ""));
        return;
      }

      if (msg.type === "audio" && msg.data) {
        schedulePcm24k(msg.data);
        return;
      }

      if (msg.type === "interrupted") {
        stopPlaybackQueue();
        return;
      }

      if (msg.type === "error") {
        setErrorMsg(msg.message || "Translation error occurred.");
        setPhase("error");
        stopSession();
        return;
      }

      if (msg.type === "closed") {
        if (readyRef.current) {
          stopSession();
        }
      }
    };

    ws.onerror = () => {
      setErrorMsg("Unable to reach the live translation server.");
      setPhase("error");
      stopSession();
    };

    ws.onclose = () => {
      readyRef.current = false;
    };

    const source = inputCtx.createMediaStreamSource(stream);
    const processor = inputCtx.createScriptProcessor(4096, 1, 1);
    sourceNodeRef.current = source;
    processorRef.current = processor;

    // Route through a silent gain node so local mic does not echo through speakers
    const silentGain = inputCtx.createGain();
    silentGain.gain.value = 0;

    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(inputCtx.destination);

    processor.onaudioprocess = (event) => {
      const socket = wsRef.current;
      if (!socket || socket.readyState !== WebSocket.OPEN || !readyRef.current) {
        return;
      }
      const channelData = event.inputBuffer.getChannelData(0);
      const base64 = float32ToPcm16Base64(channelData);
      socket.send(JSON.stringify({ type: "audio", audio: base64 }));
    };
  };

  if (!open) return null;

  const isRunning = phase === "live" || phase === "connecting";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#141414]/45"
      role="dialog"
      aria-modal="true"
      aria-label="Live speech-to-speech translation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-2xl bg-[#efece6] text-[#141414] border border-[#141414]/25 p-6 md:p-8 corner-brackets">
        <CornerBrackets />

        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#141414]/12">
          <div>
            <p className="font-mono-label text-[11px] text-[#141414]/55 mb-1">
              Real-time speech translation
            </p>
            <h2 className="text-2xl font-medium tracking-tight leading-tight">
              Live Translation
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 inline-flex items-center justify-center border border-[#141414]/20 hover:bg-[#141414] hover:text-[#efece6] transition-colors cursor-pointer"
            aria-label="Close live translation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5 border-b border-[#141414]/12">
          <label className="block">
            <span className="font-mono-label text-[11px] text-[#141414]/55 block mb-2">
              Target language
            </span>
            <select
              value={targetLang}
              disabled={isRunning}
              onChange={(e) => setTargetLang(e.target.value)}
              className="w-full h-10 px-3 bg-[#f7f5f0] border border-[#141414]/20 text-sm focus:outline-none focus:border-[#141414] disabled:opacity-50"
            >
              {TARGET_LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code}>
                  {lang.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="font-mono-label text-[11px] text-[#141414]/55 block mb-2">
              Output voice
            </span>
            <select
              value={voiceName}
              disabled={isRunning}
              onChange={(e) => setVoiceName(e.target.value)}
              className="w-full h-10 px-3 bg-[#f7f5f0] border border-[#141414]/20 text-sm focus:outline-none focus:border-[#141414] disabled:opacity-50"
            >
              {VOICE_OPTIONS.map((v) => (
                <option key={v.value || "mirror"} value={v.value}>
                  {v.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 py-5">
          <div className="border border-[#141414]/12 bg-[#f7f5f0] p-4 min-h-[140px] flex flex-col">
            <span className="font-mono-label text-[10px] text-[#141414]/50 mb-2">
              Spoken input
            </span>
            <p className="text-sm leading-relaxed text-[#141414]/85 flex-1">
              {inputText || (
                <span className="text-[#141414]/38">
                  {phase === "live"
                    ? "Listening on microphone..."
                    : "Your spoken words will appear here."}
                </span>
              )}
            </p>
          </div>

          <div className="border border-[#141414]/12 bg-[#f7f5f0] p-4 min-h-[140px] flex flex-col">
            <span className="font-mono-label text-[10px] text-[#141414]/50 mb-2 inline-flex items-center gap-1.5">
              <Volume2 className="w-3 h-3" />
              Translated output
            </span>
            <p className="text-sm leading-relaxed text-[#141414] flex-1">
              {outputText || (
                <span className="text-[#141414]/38">
                  {phase === "live"
                    ? "Translated speech plays automatically."
                    : "Live translation transcript appears here."}
                </span>
              )}
            </p>
          </div>
        </div>

        {isConfigured === false && (
          <p className="mb-4 text-xs text-[#8f2424] border border-[#8f2424]/25 bg-[#8f2424]/5 px-3 py-2">
            Translation requires a configured GEMINI_API_KEY in Settings &gt; Secrets.
          </p>
        )}

        {errorMsg && (
          <p className="mb-4 text-xs text-[#8f2424] border border-[#8f2424]/25 bg-[#8f2424]/5 px-3 py-2">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#141414]/12">
          <span className="font-mono-label text-[11px] text-[#141414]/55">
            {phase === "idle" && "Ready"}
            {phase === "connecting" && "Connecting..."}
            {phase === "live" && "Session active"}
            {phase === "error" && "Stopped"}
          </span>

          <div className="flex items-center gap-3">
            {(inputText || outputText) && !isRunning && (
              <button
                type="button"
                onClick={() => {
                  setInputText("");
                  setOutputText("");
                  setErrorMsg(null);
                  setPhase("idle");
                }}
                className="px-4 py-2 font-mono-label text-[11px] border border-[#141414]/20 hover:bg-[#141414]/5 transition-colors cursor-pointer"
              >
                Clear
              </button>
            )}
            {isRunning ? (
              <button
                type="button"
                onClick={stopSession}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#141414] text-[#efece6] font-mono-label text-[11px] hover:bg-[#2a2a2a] transition-colors cursor-pointer"
              >
                <MicOff className="w-3.5 h-3.5" />
                Stop Translation
              </button>
            ) : (
              <button
                type="button"
                onClick={startSession}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#141414] text-[#efece6] font-mono-label text-[11px] hover:bg-[#2a2a2a] transition-colors cursor-pointer"
              >
                <Mic className="w-3.5 h-3.5" />
                Start Translation
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
