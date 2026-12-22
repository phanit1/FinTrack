// Voice input UI: browser Web Speech API (SpeechRecognition).
//
// Free, no API key. Works in Chrome/Edge on desktop and Android.
// iOS Safari does not expose SpeechRecognition, so support is detected
// and the dialog falls back to typing the same command (the parser is
// identical) with a plain explanation. Audio is handled by the browser
// vendor's speech service; FinTrack stores no audio and sends nothing
// to Gemini — only the parsed draft reaches the record preview, and
// the user confirms before anything is saved.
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

export const voiceSupported = () =>
  typeof window !== "undefined" && recognitionCtor() !== null;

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

/**
 * One-shot dictation hook. `onFinal` receives the finished transcript;
 * interim words stream into `interim` for live feedback.
 */
export function useDictation(lang: string, onFinal: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalRef = useRef("");
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const stop = () => {
    recognitionRef.current?.stop();
  };

  const start = () => {
    const Ctor = recognitionCtor();
    if (!Ctor) {
      setError(
        "Voice input is not supported in this browser (iPhone Safari does not offer it). Type the command instead — it works the same. Chrome on Android/desktop supports voice.",
      );
      return;
    }
    setError("");
    setInterim("");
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
      setListening(false);
      setInterim("");
      const text = finalRef.current.trim();
      if (text) onFinalRef.current(text);
    };
    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setError("Could not start the microphone. Type the command instead.");
    }
  };

  useEffect(
    () => () => {
      recognitionRef.current?.abort();
    },
    [],
  );

  return { listening, interim, error, setError, start, stop, supported: voiceSupported() };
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
  const { listening, error, setError, start, stop, supported } = useDictation(lang, onText);
  return (
    <>
      <IconButton
        size={size}
        aria-label={listening ? "Stop listening" : label}
        title={
          supported
            ? listening
              ? "Listening… tap to stop"
              : label
            : "Voice not supported in this browser (try Chrome)"
        }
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
        {listening ? <StopCircleIcon fontSize="small" /> : supported ? <MicIcon fontSize="small" /> : <MicOffIcon fontSize="small" />}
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
  const supported = voiceSupported();

  const run = (value: string) => {
    const command = parseVoiceCommand(value, { month });
    if (command.action === "unknown") {
      setParseError(command.message);
      return;
    }
    setParseError("");
    onCommand(command);
  };

  const { listening, interim, error, start, stop } = useDictation(lang, (heard) => {
    setText(heard);
    run(heard);
  });

  useEffect(() => {
    if (open) {
      setText("");
      setParseError("");
    } else {
      stop();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open ]);

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="voice-command-title">
      <DialogTitle id="voice-command-title">Voice command</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {!supported && (
            <Alert severity="info">
              Voice input is not supported in this browser — iPhone Safari does not offer speech
              recognition. You can type the same command below and it works identically, or open
              FinTrack in Chrome (Android/desktop) for voice.
            </Alert>
          )}
          <Stack direction="row" spacing={2} alignItems="center">
            <IconButton
              aria-label={listening ? "Stop listening" : "Start voice command"}
              onClick={listening ? stop : start}
              disabled={!supported}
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
              {listening ? <StopCircleIcon sx={{ fontSize: 36 }} /> : <MicIcon sx={{ fontSize: 36 }} />}
            </IconButton>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography fontWeight={800}>
                {listening ? "Listening… speak now" : "Tap the mic and say a command"}
              </Typography>
              <Typography variant="body2" color="text.secondary" aria-live="polite">
                {listening
                  ? interim || "Waiting for your voice…"
                  : "Nothing is saved automatically — you will preview and confirm every record."}
              </Typography>
            </Box>
            {listening && <CircularProgress size={22} />}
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
            Privacy: speech is converted to text by your browser&apos;s speech service (for Chrome,
            Google&apos;s). FinTrack stores no audio and does not send the transcript to Gemini AI.
            Only the record you confirm is saved.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancel</Button>
        <Button variant="contained" disabled={!text.trim() || listening} onClick={() => run(text)}>
          Preview command
        </Button>
      </DialogActions>
    </Dialog>
  );
}
