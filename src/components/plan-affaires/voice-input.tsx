"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { cn } from "@/lib/cn";
import { UI_FR as UI } from "@/lib/plan-affaires/texts.fr";

/**
 * Saisie vocale (section 1.3) : API Web Speech du navigateur uniquement, en amélioration progressive. Le bouton
 * n'apparaît que si le navigateur propose la reconnaissance vocale ET si la politique d'autorisations du site
 * permet le micro. Aucun service extérieur n'est appelé par la plateforme ; le traitement local est demandé
 * quand le navigateur le permet (`processLocally`).
 */

interface RecognitionResultEvent {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  processLocally?: boolean;
  onresult: ((event: RecognitionResultEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  const ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
  if (!ctor) return null;
  const policy = (document as unknown as { featurePolicy?: { allowsFeature: (f: string) => boolean } }).featurePolicy;
  if (policy && !policy.allowsFeature("microphone")) return null;
  return ctor;
}

export function VoiceInput({ onText, language = "fr-FR", className }: { onText: (text: string) => void; language?: string; className?: string }) {
  const [supported, setSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const recognition = useRef<Recognition | null>(null);
  const onTextRef = useRef(onText);
  onTextRef.current = onText;

  useEffect(() => {
    setSupported(!!recognitionCtor());
    return () => recognition.current?.stop();
  }, []);

  if (!supported) return null;

  function toggle() {
    if (listening) {
      recognition.current?.stop();
      return;
    }
    const Ctor = recognitionCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = language;
    r.continuous = false;
    r.interimResults = false;
    if ("processLocally" in r) r.processLocally = true;
    r.onresult = (event) => {
      let text = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result?.isFinal && result[0]) text += result[0].transcript;
      }
      if (text.trim()) onTextRef.current(text.trim());
    };
    r.onerror = () => setListening(false);
    r.onend = () => setListening(false);
    recognition.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setListening(false);
    }
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={listening}
      className={cn(
        "focus-ring inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium transition-colors",
        listening ? "border-flame-300 bg-flame-50 text-flame-700" : "border-border bg-surface text-primary-700 hover:bg-primary-50",
        className,
      )}
    >
      {listening ? <MicOff className="h-4 w-4" aria-hidden /> : <Mic className="h-4 w-4" aria-hidden />}
      {listening ? UI.voiceStop : UI.voiceStart}
      <span className="sr-only" aria-live="polite">
        {listening ? UI.voiceListening : ""}
      </span>
    </button>
  );
}
