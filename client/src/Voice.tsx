// Voice input UI, two paths feeding the exact same parser/preview flow:
//
// 1. Browser Web Speech API (SpeechRecognition) — Chrome/Edge desktop and
//    Android. Free, no key; audio is handled by the browser vendor's
//    speech service and FinTrack stores/sends nothing.
// 2. Recording fallback — iOS Safari has no SpeechRecognition but does
//    have MediaRecorder + getUserMedia. The clip (audio/mp4 on Safari,
//    webm/opus elsewhere) is sent to FinTrack's authenticated
//    /api/voice/transcribe endpoint, which transcribes it with Gemini
//    and returns only the transcript. The server never stores the audio.
//
// If neither is available the dialog falls back to typing the same
// command (identical parser). Nothing is ever auto-saved: the user
// previews and confirms every record.
import React, { useEffect, useRef, useState } from "react";
import MicIcon from "@mui/icons-material/Mic";
import MicOffIcon from "@mui/icons-material/MicOff";
import StopCircleIcon from "@mui/icons-material/StopCircle";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { parseVoiceCommand, VOICE_EXAMPLES, type VoiceCommand } from "./voice";

export const VOICE_LANGUAGES = [
  { value: "en-IN", label: "English (India)" },
  { value: "hi-IN", label: "Hindi" },
  { value: "te-IN", label: "Telugu" },
];

// Keep in step with the server (logic.js MAX_TRANSCRIBE_AUDIO_BYTES):
// 1.2 MB of audio is ~1.6 MB of base64, inside the 2 MB JSON limit.
const MAX_RECORDING_BYTES = 1_200_000;
const MAX_RECORDING_SECONDS = 30;

type SpeechRecognitionLike = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: SpeechResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type SpeechResultEvent = {
  resultIndex: number;
  results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
};

function recognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as Record<string, unknown>;
  const ctor = (w.SpeechRecognition || w.webkitSpeechRecognition) as
    | (new () => SpeechRecognitionLike)
    | undefined;
  return ctor || null;
}

export const speechRecognitionSupported = () =>
  typeof window !== "undefined" && recognitionCtor() !== null;

export const recordingSupported = () =>
  typeof window !== "undefined" &&
  typeof MediaRecorder !== "undefined" &&
  !!navigator.mediaDevices?.getUserMedia;

/** Which voice path this browser will use. */
export const voiceMode = (): "speech" | "recording" | "none" =>
  speechRecognitionSupported() ? "speech" : recordingSupported() ? "recording" : "none";

// True when any voice path works (browser speech recognition, or the
// record-and-transcribe fallback). Callers only use this to enable/disable
// mic UI, so it covers both paths.
export const voiceSupported = () => voiceMode() !== "none";

// Safari records audio/mp4 (AAC); Chrome/Firefox prefer webm/opus. The
// server strips codec parameters and maps audio/mp4 -> audio/m4a for
// Gemini. If none match, let the browser pick its default and send
// whatever mimeType the recorder reports.
const RECORDING_MIME_CANDIDATES = [
  "audio/mp4",
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "audio/aac",
  "audio/wav",
];
function pickRecordingMime(): string | undefined {
  return RECORDING_MIME_CANDIDATES.find((mime) => MediaRecorder.isTypeSupported(mime));
}

const ERROR_MESSAGES: Record<string, string> = {
  "not-allowed":
    "Microphone permission was denied. Allow microphone access for this site in your browser settings, or type the command below.",
  "service-not-allowed":
    "Speech recognition is blocked by the browser. Type the command below instead.",
  "no-speech": "No speech was heard. Tap the mic and try again, a little closer.",
  "audio-capture":
    "No microphone was found. Check your device mic, or type the command below.",
  network:
    "The browser speech service could not be reached. Check your connection, or type the command below.",
  aborted: "Listening stopped.",
};

function recordingErrorMessage(error: unknown): string {
  const name = (error as { name?: string })?.name || "";
  if (name === "NotAllowedError" || name === "SecurityError")
    return "Microphone permission was denied. Allow microphone access for this site in your browser settings, or type the command below.";
  if (name === "NotFoundError" || name === "OverconstrainedError")
    return "No microphone was found. Check your device mic, or type the command below.";
  if (name === "NotReadableError")
    return "The microphone is busy or unavailable (another app may be using it). Try again, or type the command below.";
  return "Could not start recording. Type the command below instead.";
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize)
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  return btoa(binary);
}

export function useVoiceLanguage() {
  const [lang, setLang] = useState(
    () => localStorage.getItem("fintrack-voice-lang") || "en-IN",
  );
  const change = (next: string) => {
    setLang(next);
    localStorage.setItem("fintrack-voice-lang", next);
  };
  return { lang, change };
}

export type VoicePhase = "idle" | "listening" | "recording" | "transcribing";

/**
 * One-shot dictation hook. `onFinal` receives the finished transcript;
 * interim words stream into `interim` for live feedback (speech path).
 * On the recording path, `stop()` ends the clip and transcription runs
 * (`phase === "transcribing"`) before `onFinal` fires. `cancel()`
 * discards everything without transcribing (dialog close / unmount).
 */
export function useDictation(lang: string, onFinal: (text: string) => void) {
  const [phase, setPhase] = useState<VoicePhase>("idle");
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const cancelledRef = useRef(false);
  // Generation counter: cancel()/start() bump it so a late onstop/fetch
  // from a previous session can never deliver into a new one.
  const generationRef = useRef(0);
  const startingRef = useRef(false);
  const finalRef = useRef("");
  const langRef = useRef(lang);
  langRef.current = lang;
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const clearTimers = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const finishRecording = async (blob: Blob, mimeType: string, generation: number) => {
    stopTracks();
    clearTimers();
    if (generation !== generationRef.current) return;
    if (blob.size > MAX_RECORDING_BYTES) {
      setPhase("idle");
      setError(
        `Recording is too large (${(blob.size / 1_000_000).toFixed(1)} MB; limit 1.2 MB). Keep it under about ${MAX_RECORDING_SECONDS} seconds and try again.`,
      );
      return;
    }
    if (blob.size < 100) {
      setPhase("idle");
      setError(ERROR_MESSAGES["no-speech"]);
      return;
    }
    setPhase("transcribing");
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const audioBase64 = await blobToBase64(blob);
      const response = await fetch("/api/voice/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64, mimeType, language: langRef.current }),
        signal: controller.signal,
      });
      const data = await response.json().catch(() => ({}));
      if (generation !== generationRef.current) return;
      if (!response.ok)
        throw new Error(data.error || `Transcription failed (${response.status}). Type the command instead.`);
      const text = String(data.transcript || "").trim();
      if (!text) {
        setError(ERROR_MESSAGES["no-speech"]);
        return;
      }
      onFinalRef.current(text);
    } catch (fetchError) {
      if (generation !== generationRef.current || (fetchError as { name?: string })?.name === "AbortError") return;
      setError(
        fetchError instanceof TypeError
          ? "Could not reach the FinTrack server to transcribe. Check your connection, or type the command below."
          : (fetchError as Error).message,
      );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      if (generation === generationRef.current) setPhase("idle");
    }
  };

  const startRecording = async (generation: number) => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (micError) {
      startingRef.current = false;
      if (generation === generationRef.current) setError(recordingErrorMessage(micError));
      return;
    }
    startingRef.current = false;
    if (generation !== generationRef.current) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    streamRef.current = stream;
    chunksRef.current = [];
    const mimeType = pickRecordingMime();
    let recorder: MediaRecorder;
    try {
      // A modest speech bitrate keeps a 30 s clip far under the size cap;
      // browsers that ignore it (Safari) still produce small AAC clips.
      recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 64_000 });
    } catch {
      try {
        recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      } catch (recorderError) {
        stopTracks();
        setError(recordingErrorMessage(recorderError));
        return;
      }
    }
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onerror = () => {
      stopTracks();
      clearTimers();
      setPhase("idle");
      if (!cancelledRef.current)
        setError("Recording failed. Tap the mic to try again, or type the command below.");
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || "" });
      chunksRef.current = [];
      recorderRef.current = null;
      void finishRecording(blob, recorder.mimeType || mimeType || blob.type, generation);
    };
    try {
      recorder.start();
    } catch (startError) {
      stopTracks();
      setError(recordingErrorMessage(startError));
      return;
    }
    setElapsedSeconds(0);
    setPhase("recording");
    const startedAt = Date.now();
    clearTimers();
    timerRef.current = window.setInterval(() => {
      const seconds = Math.floor((Date.now() - startedAt) / 1000);
      setElapsedSeconds(seconds);
      if (seconds >= MAX_RECORDING_SECONDS) stop();
    }, 250);
  };

  const start = () => {
    if (phase !== "idle" || startingRef.current) return;
    cancelledRef.current = false;
    const generation = ++generationRef.current;
    setError("");
    setInterim("");
    const Ctor = recognitionCtor();
    if (!Ctor) {
      if (recordingSupported()) {
        startingRef.current = true;
        void startRecording(generation);
        return;
      }
      setError(
        "Voice input is not supported in this browser — it offers neither speech recognition nor audio recording. Type the command instead — it works the same. Chrome on Android/desktop supports voice.",
      );
      return;
    }
    finalRef.current = "";
    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      let interimText = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) finalRef.current += result[0].transcript;
        else interimText += result[0].transcript;
      }
      setInterim(interimText);
    };
    recognition.onerror = (event) => {
      if (event.error !== "aborted")
        setError(ERROR_MESSAGES[event.error] || `Voice input failed (${event.error}). Type the command instead.`);
    };
    recognition.onend = () => {
      setPhase("idle");
      setInterim("");
      const text = finalRef.current.trim();
      if (text && generation === generationRef.current) onFinalRef.current(text);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setPhase("listening");
    } catch {
      setError("Could not start the microphone. Type the command instead.");
    }
  };

  const stop = () => {
    recognitionRef.current?.stop();
    if (recorderRef.current && recorderRef.current.state !== "inactive")
      recorderRef.current.stop();
  };

  /** Discard any capture/transcription without delivering a transcript. */
  const cancel = () => {
    cancelledRef.current = true;
    generationRef.current += 1;
    startingRef.current = false;
    clearTimers();
    recognitionRef.current?.abort();
    if (recorderRef.current && recorderRef.current.state !== "inactive")
      recorderRef.current.stop();
    stopTracks();
    abortRef.current?.abort();
    setPhase("idle");
    setInterim("");
  };

  useEffect(
    () => () => {
      cancelledRef.current = true;
      if (timerRef.current !== null) window.clearInterval(timerRef.current);
      recognitionRef.current?.abort();
      if (recorderRef.current && recorderRef.current.state !== "inactive")
        recorderRef.current.stop();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      abortRef.current?.abort();
    },
    [],
  );

  const listening = phase === "listening" || phase === "recording";
  return {
    phase,
    listening,
    recording: phase === "recording",
    transcribing: phase === "transcribing",
    elapsedSeconds,
    interim,
    error,
    setError,
    start,
    stop,
    cancel,
    supported: voiceSupported(),
    mode: voiceMode(),
  };
}

/** Small mic button for dictating into a field (search, description, chat). */
export function DictationButton({
  lang,
  onText,
  label = "Dictate with voice",
  size = "small",
}: {
  lang: string;
  onText: (text: string) => void;
  label?: string;
  size?: "small" | "medium";
}) {
  const { listening, recording, transcribing, error, setError, start, stop, supported } =
    useDictation(lang, onText);
  return (
    <>
      <IconButton
        size={size}
        aria-label={transcribing ? "Transcribing" : listening ? "Stop listening" : label}
        title={
          transcribing
            ? "Transcribing…"
            : supported
              ? recording
                ? "Recording… tap to stop and transcribe"
                : listening
                  ? "Listening… tap to stop"
                  : label
              : "Voice not supported in this browser (try Chrome)"
        }
        disabled={transcribing}
        onClick={listening ? stop : start}
        sx={{
          color: listening ? "#fff" : "primary.main",
          bgcolor: listening ? "error.main" : "transparent",
          animation: listening ? "fintrackVoicePulse 1.2s ease-in-out infinite" : "none",
          "@keyframes fintrackVoicePulse": {
            "0%,100%": { boxShadow: "0 0 0 0 rgba(211,47,47,.45)" },
            "50%": { boxShadow: "0 0 0 8px rgba(211,47,47,0)" },
          },
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      >
        {transcribing ? (
          <CircularProgress size={18} />
        ) : listening ? (
          <StopCircleIcon fontSize="small" />
        ) : supported ? (
          <MicIcon fontSize="small" />
        ) : (
          <MicOffIcon fontSize="small" />
        )}
      </IconButton>
      {error && (
        <Alert severity="warning" sx={{ mt: 1 }} onClose={() => setError("")}>
          {error}
        </Alert>
      )}
    </>
  );
}

/**
 * Global voice-command dialog: speak (or type) a command, see the
 * transcript, and hand the parsed result to the caller. Record drafts
 * open in the normal record dialog for edit/confirm — never auto-saved.
 */
export function VoiceCommandDialog({
  open,
  onClose,
  month,
  onCommand,
}: {
  open: boolean;
  onClose: () => void;
  month: string;
  onCommand: (command: VoiceCommand) => void;
}) {
  const { lang, change } = useVoiceLanguage();
  const [text, setText] = useState("");
  const [parseError, setParseError] = useState("");
  const mode = voiceMode();
  const supported = mode !== "none";

  const run = (value: string) => {
    const command = parseVoiceCommand(value, { month });
    if (command.action === "unknown") {
      setParseError(command.message);
      return;
    }
    setParseError("");
    onCommand(command);
  };

  const { listening, recording, transcribing, elapsedSeconds, interim, error, start, stop, cancel } =
    useDictation(lang, (heard) => {
      setText(heard);
      run(heard);
    });

  useEffect(() => {
    if (open) {
      setText("");
      setParseError("");
    } else {
      // Closing discards any recording/transcription — never transcribe
      // (or preview a command) after the dialog is gone.
      cancel();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open ]);

  const statusTitle = transcribing
    ? "Transcribing…"
    : recording
      ? `Recording… ${elapsedSeconds}s — tap stop when done`
      : listening
        ? "Listening… speak now"
        : mode === "recording"
          ? "Tap the mic, say a command, tap stop"
          : "Tap the mic and say a command";
  const statusDetail = transcribing
    ? "Sending the recording to FinTrack to transcribe with Gemini AI…"
    : recording
      ? `Speak now. Recording stops automatically at ${MAX_RECORDING_SECONDS} seconds.`
      : listening
        ? interim || "Waiting for your voice…"
        : "Nothing is saved automatically — you will preview and confirm every record.";

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="voice-command-title">
      <DialogTitle id="voice-command-title">Voice command</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {!supported && (
            <Alert severity="info">
              Voice input is not supported in this browser — it offers neither speech recognition
              nor audio recording. You can type the same command below and it works identically, or
              open FinTrack in Chrome (Android/desktop) for voice.
            </Alert>
          )}
          <Stack direction="row" spacing={2} alignItems="center">
            <IconButton
              aria-label={transcribing ? "Transcribing" : listening ? "Stop listening" : "Start voice command"}
              onClick={listening ? stop : start}
              disabled={!supported || transcribing}
              sx={{
                width: 72,
                height: 72,
                flexShrink: 0,
                color: "#fff",
                background: listening
                  ? "linear-gradient(120deg,#c62828,#e2725b)"
                  : "linear-gradient(120deg,#0b8f6e 0%,#0ea5a4 52%,#d4a72c 130%)",
                boxShadow: "0 16px 36px rgba(11,143,110,.4)",
                animation: listening ? "fintrackVoicePulse 1.2s ease-in-out infinite" : "none",
                "@keyframes fintrackVoicePulse": {
                  "0%,100%": { boxShadow: "0 0 0 0 rgba(198,40,40,.5)" },
                  "50%": { boxShadow: "0 0 0 16px rgba(198,40,40,0)" },
                },
                "@media (prefers-reduced-motion: reduce)": { animation: "none" },
                "&:hover": { filter: "brightness(1.06)" },
                "&.Mui-disabled": { color: "rgba(255,255,255,.7)", background: "action.disabledBackground" },
              }}
            >
              {transcribing ? (
                <CircularProgress size={32} sx={{ color: "#fff" }} />
              ) : listening ? (
                <StopCircleIcon sx={{ fontSize: 36 }} />
              ) : (
                <MicIcon sx={{ fontSize: 36 }} />
              )}
            </IconButton>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography fontWeight={800}>{statusTitle}</Typography>
              <Typography variant="body2" color="text.secondary" aria-live="polite">
                {statusDetail}
              </Typography>
            </Box>
            {(listening || transcribing) && <CircularProgress size={22} />}
          </Stack>

          <TextField
            select
            label="Voice language"
            value={lang}
            onChange={(e) => change(e.target.value)}
            helperText="Recognition language. Amounts like “2 lakh” and “five hundred” are understood."
            sx={{ maxWidth: 280 }}
          >
            {VOICE_LANGUAGES.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            label={supported ? "Heard / type a command" : "Type a command"}
            value={listening && interim ? interim : text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && text.trim()) run(text);
            }}
            multiline
            minRows={2}
            placeholder="Add expense 500 rupees for groceries at BigBasket today"
          />

          {(error || parseError) && <Alert severity="warning">{error || parseError}</Alert>}

          <Box>
            <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 850 }}>
              Try saying…
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {VOICE_EXAMPLES.map((example) => (
                <Chip
                  key={example}
                  label={example}
                  variant="outlined"
                  onClick={() => {
                    setText(example);
                    setParseError("");
                  }}
                  sx={{ height: "auto", py: 0.6, "& .MuiChip-label": { whiteSpace: "normal" } }}
                />
              ))}
            </Stack>
          </Box>

          <Typography variant="caption" color="text.secondary">
            {mode === "recording" ? (
              <>
                Privacy: this browser (Safari) has no built-in speech recognition, so your short
                recording is sent to the FinTrack server and transcribed by Google Gemini AI. The
                recording is not stored by FinTrack — only the transcript comes back, and only the
                record you confirm is saved.
              </>
            ) : (
              <>
                Privacy: speech is converted to text by your browser&apos;s speech service (for
                Chrome, Google&apos;s). FinTrack stores no audio and does not send the transcript
                to Gemini AI. Only the record you confirm is saved.
              </>
            )}
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          variant="contained"
          disabled={!text.trim() || listening || transcribing}
          onClick={() => run(text)}
        >
          Preview command
        </Button>
      </DialogActions>
    </Dialog>
  );
}
