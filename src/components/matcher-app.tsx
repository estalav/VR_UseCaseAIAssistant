"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useTransition } from "react";

import { demoCatalog } from "@/lib/demo-catalog";
import type { CatalogEntry, MatchResponse, UseCaseInput } from "@/lib/types";

type RecognitionInstance = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechRecognitionEventLike = {
  results: ArrayLike<{
    0: {
      transcript: string;
    };
    isFinal: boolean;
  }>;
};

type RecognitionCtor = new () => RecognitionInstance;
type AvatarMode = "standard" | "portrait";
type VoiceStyle = "female" | "male";

const seniorAdvisorPortrait = "/senior-coinnovation-advisor.jpeg";

declare global {
  interface Window {
    SpeechRecognition?: RecognitionCtor;
    webkitSpeechRecognition?: RecognitionCtor;
  }
}

const exampleUseCase: UseCaseInput = {
  processToImprove:
    "Manual matching is time intensive and adds delays to accounts receivable processing. The team wants faster reconciliation and lower manual effort.",
  improvementReason:
    "We need to match open receivables with incoming payments efficiently to reduce unreconciled funds.",
  affectedRoles: "Accounts receivable clerk, finance operations lead, shared services team",
  howToImprove:
    "Use an AI-assisted workflow that can process incoming payments, propose receivable matches automatically, and help exception handling.",
  focusArea: "Accounts Receivable",
  freeformBrief:
    "The customer wants to reduce manual AR reconciliation work and understand whether SAP already offers an AI capability or agent that can automate payment-to-receivable matching.",
};

const emptyUseCase: UseCaseInput = {
  processToImprove: "",
  improvementReason: "",
  affectedRoles: "",
  howToImprove: "",
  focusArea: "",
  freeformBrief: "",
};

const recommendationLabel: Record<MatchResponse["recommendation"], string> = {
  "enable-existing": "Enable existing SAP AI",
  "customize-existing": "Customize existing SAP AI",
  "build-custom": "Build custom solution",
};

const slug = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const parseCsv = (content: string) => {
  const rows: string[][] = [];
  let current = "";
  let row: string[] = [];
  let quoted = false;

  for (let index = 0; index < content.length; index += 1) {
    const char = content[index];
    const next = content[index + 1];

    if (char === '"') {
      if (quoted && next === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }

      continue;
    }

    if (char === "," && !quoted) {
      row.push(current);
      current = "";
      continue;
    }

    if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") {
        index += 1;
      }

      row.push(current);
      if (row.some((cell) => cell.trim().length > 0)) {
        rows.push(row);
      }

      current = "";
      row = [];
      continue;
    }

    current += char;
  }

  if (current.length > 0 || row.length > 0) {
    row.push(current);
    if (row.some((cell) => cell.trim().length > 0)) {
      rows.push(row);
    }
  }

  if (rows.length < 2) {
    return [];
  }

  const headers = rows[0].map((header) => header.trim().toLowerCase());
  const findIndex = (...needles: string[]) =>
    headers.findIndex((header) => needles.some((needle) => header.includes(needle)));

  const titleIndex = findIndex("solution name", "title", "name");
  const categoryIndex = findIndex("category", "business area", "line of business");
  const summaryIndex = findIndex("description", "summary", "use case");
  const valueIndex = findIndex("business value", "benefit", "value");
  const idIndex = findIndex("solution id", "id");

  return rows.slice(1).flatMap((cells) => {
    const title = cells[titleIndex] ?? "";
    const summary = cells[summaryIndex] ?? "";

    if (!title.trim() || !summary.trim()) {
      return [];
    }

    return [
      {
        id: (cells[idIndex] ?? slug(title)).trim(),
        title: title.trim(),
        category: (cells[categoryIndex] ?? "SAP AI Catalog").trim(),
        summary: summary.trim(),
        businessValue: (cells[valueIndex] ?? "See imported SAP catalog record for business value details.").trim(),
        source: "Imported SAP AI catalog CSV",
      } satisfies CatalogEntry,
    ];
  });
};

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the selected file."));
    reader.readAsDataURL(file);
  });

const femaleVoiceHints = ["samantha", "ava", "victoria", "karen", "allison", "serena", "female"];
const maleVoiceHints = ["daniel", "alex", "jorge", "diego", "fred", "tom", "male"];

const chooseVoice = (voices: SpeechSynthesisVoice[], style: VoiceStyle) => {
  const hints = style === "female" ? femaleVoiceHints : maleVoiceHints;
  const englishVoices = voices.filter((voice) => voice.lang.toLowerCase().startsWith("en"));
  const preferredPool = englishVoices.length > 0 ? englishVoices : voices;

  return (
    preferredPool.find((voice) => hints.some((hint) => voice.name.toLowerCase().includes(hint))) ??
    preferredPool[0] ??
    null
  );
};

export function MatcherApp() {
  const [useCase, setUseCase] = useState<UseCaseInput>(exampleUseCase);
  const [catalog, setCatalog] = useState<CatalogEntry[]>(demoCatalog);
  const [catalogLabel, setCatalogLabel] = useState("Demo SAP starter catalog");
  const [result, setResult] = useState<MatchResponse | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [avatarMode, setAvatarMode] = useState<AvatarMode>("standard");
  const [mouthX, setMouthX] = useState(50);
  const [mouthY, setMouthY] = useState(49);
  const [mouthWidth, setMouthWidth] = useState(28);
  const [voicesReady, setVoicesReady] = useState(false);
  const [status, setStatus] = useState(
    "Use the example, speak your use case, or upload a template image. Then compare it against imported SAP AI catalog entries.",
  );
  const [pending, startTransition] = useTransition();

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<RecognitionInstance | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const enableCamera = async () => {
      if (!cameraEnabled || videoRef.current == null) {
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
          audio: false,
        });

        mediaStreamRef.current = stream;
        videoRef.current.srcObject = stream;
      } catch {
        setStatus("Camera access was blocked. The app still works with voice and form input.");
        setCameraEnabled(false);
      }
    };

    enableCamera();

    return () => {
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    };
  }, [cameraEnabled]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.speechSynthesis === "undefined") {
      return;
    }

    const loadVoices = () => {
      window.speechSynthesis.getVoices();
      setVoicesReady(true);
    };

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;

    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  const updateField = (field: keyof UseCaseInput, value: string) => {
    setUseCase((current) => ({ ...current, [field]: value }));
  };

  const speak = (message: string) => {
    if (typeof window === "undefined" || typeof window.speechSynthesis === "undefined") {
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(message);
    utterance.rate = 1;
    utterance.pitch = avatarMode === "standard" ? 1.16 : 0.94;
    const selectedVoice = chooseVoice(
      window.speechSynthesis.getVoices(),
      avatarMode === "standard" ? "female" : "male",
    );

    if (selectedVoice) {
      utterance.voice = selectedVoice;
      utterance.lang = selectedVoice.lang;
    }

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utterance);
  };

  const handleVoiceCapture = () => {
    const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;

    if (Recognition == null) {
      setStatus("This browser does not expose speech recognition. Chrome works best for this PoC.");
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new Recognition();
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    recognition.onresult = (event) => {
      const lines = Array.from(event.results)
        .map((result) => result[0].transcript)
        .join(" ");

      setTranscript(lines);
      updateField("freeformBrief", lines);
    };
    recognition.onend = () => setIsListening(false);
    recognition.start();

    recognitionRef.current = recognition;
    setIsListening(true);
    setStatus("Listening for your business use case. Speak naturally about the process, pain point, and desired improvement.");
  };

  const handleImageUpload = async (file: File | undefined) => {
    if (file == null) {
      return;
    }

    setStatus("Extracting the use case from the uploaded image with OpenAI vision.");

    const imageDataUrl = await readAsDataUrl(file);

    startTransition(async () => {
      const response = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageDataUrl }),
      });

      const payload = await response.json();

      if (!response.ok) {
        setStatus(payload.error ?? "Could not extract the screenshot.");
        return;
      }

      setUseCase(payload.useCase satisfies UseCaseInput);
      setTranscript(payload.useCase.freeformBrief);
      setStatus("Template fields were populated from the uploaded image.");
    });
  };

  const handleCsvUpload = async (file: File | undefined) => {
    if (file == null) {
      return;
    }

    const content = await file.text();
    const parsed = parseCsv(content);

    if (!parsed.length) {
      setStatus("I could not detect enough catalog fields in that CSV. Try exporting a richer SAP AI catalog file.");
      return;
    }

    setCatalog(parsed);
    setCatalogLabel(`${parsed.length} imported SAP catalog entries`);
    setStatus("SAP catalog entries imported. The next match will use your uploaded catalog instead of the demo seed.");
  };

  const handleMatch = () => {
    setStatus("Comparing the use case with the current SAP AI catalog data source.");

    startTransition(async () => {
      const response = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ useCase, catalog }),
      });

      const payload = await response.json();

      if (!response.ok) {
        setStatus(payload.error ?? "Matching failed.");
        return;
      }

      const nextResult = payload as MatchResponse;
      setResult(nextResult);
      setStatus(nextResult.shortAnswer);
      speak(nextResult.avatarReply);
    });
  };

  return (
    <main className="shell">
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">SAP AI matching PoC</p>
          <h1>Ask the SAP Co-Innovation Advisor if your customer use case already maps to SAP AI.</h1>
          <p className="hero-text">
            This proof of concept uses voice, camera, structured business inputs, and OpenAI reasoning to decide
            whether the customer should enable an existing SAP AI capability, customize one, or build something new.
          </p>
        </div>
        <div className="hero-badge">
          <span>Engine</span>
          <strong>{result?.engine ?? "OpenAI or demo heuristic fallback"}</strong>
        </div>
      </section>

      <section className="workspace">
        <div className="avatar-panel">
          <div className="panel-head">
            <div>
              <p className="panel-label">Conversational front door</p>
              <h2>{avatarMode === "standard" ? "Jr Advisor" : "Senior Co-Innovation Advisor"}</h2>
            </div>
            <div className="chip-stack">
              <div className="mode-toggle" aria-label="Avatar mode">
                <button
                  aria-pressed={avatarMode === "standard"}
                  className={`mode-button ${avatarMode === "standard" ? "active" : ""}`}
                  onClick={() => {
                    setAvatarMode("standard");
                    setStatus("Jr Advisor mode uses the blue avatar with a female voice preference.");
                  }}
                  type="button"
                >
                  Jr Advisor
                </button>
                <button
                  aria-pressed={avatarMode === "portrait"}
                  className={`mode-button ${avatarMode === "portrait" ? "active" : ""}`}
                  onClick={() => {
                    setAvatarMode("portrait");
                    setStatus("Senior Co-Innovation Advisor mode uses your photo with a male voice preference.");
                  }}
                  type="button"
                >
                  Senior Co-Innovation Advisor
                </button>
              </div>
              <button className="ghost-button" onClick={() => setCameraEnabled((current) => !current)} type="button">
                {cameraEnabled ? "Disable camera" : "Enable camera"}
              </button>
            </div>
          </div>

          <div className="avatar-stage">
            <div
              className={`avatar-core ${avatarMode === "portrait" ? "portrait" : ""} ${isListening ? "listening" : ""} ${isSpeaking ? "speaking" : ""}`}
            >
              <div className="avatar-ring" />
              {avatarMode === "portrait" ? (
                <>
                  <Image
                    alt="Senior Co-Innovation Advisor portrait"
                    className="avatar-photo"
                    fill
                    sizes="310px"
                    src={seniorAdvisorPortrait}
                    unoptimized
                  />
                  <div
                    className="avatar-mouth"
                    style={
                      {
                        left: `${mouthX}%`,
                        top: `${mouthY}%`,
                        width: `${mouthWidth}%`,
                      } as React.CSSProperties
                    }
                  >
                    <span className="mouth-shadow" />
                    <span className="mouth-lip" />
                    <span className="mouth-core" />
                  </div>
                </>
              ) : (
                <div className="avatar-face">
                  <span />
                  <span />
                  <span />
                </div>
              )}
            </div>
            <div className="camera-frame">
              {cameraEnabled ? <video autoPlay muted playsInline ref={videoRef} /> : <p>Camera preview stays optional for the PoC.</p>}
            </div>
          </div>

          <div className="control-row">
            <button className="primary-button" onClick={handleVoiceCapture} type="button">
              {isListening ? "Stop listening" : "Speak your use case"}
            </button>
            <button
              className="ghost-button"
              onClick={() => speak(result?.avatarReply ?? "I am ready to evaluate your SAP AI use case.")}
              type="button"
            >
              Replay avatar answer
            </button>
            <span className="voice-indicator">
              Voice: {avatarMode === "standard" ? "female preference" : "male preference"}
              {voicesReady ? "" : " (loading voices)"}
            </span>
          </div>

          <div className="transcript-box">
            <p className="panel-label">Voice brief</p>
            <p>{transcript || "Your spoken use-case summary will appear here."}</p>
          </div>

          <div className="avatar-tuning">
            <div className="panel-label-row">
              <p className="panel-label">Portrait mouth tuning</p>
              <button
                className="text-button"
                onClick={() => {
                  setAvatarMode("standard");
                  setMouthX(50);
                  setMouthY(49);
                  setMouthWidth(28);
                }}
                type="button"
              >
                Reset advisor
              </button>
            </div>
            <label>
              <span>Horizontal position</span>
              <input
                max={70}
                min={30}
                onChange={(event) => setMouthX(Number(event.target.value))}
                type="range"
                value={mouthX}
              />
            </label>
            <label>
              <span>Vertical position</span>
              <input
                max={86}
                min={24}
                onChange={(event) => setMouthY(Number(event.target.value))}
                type="range"
                value={mouthY}
              />
            </label>
            <label>
              <span>Mouth width</span>
              <input
                max={36}
                min={14}
                onChange={(event) => setMouthWidth(Number(event.target.value))}
                type="range"
                value={mouthWidth}
              />
            </label>
          </div>

          <div className="status-box">
            <p className="panel-label">Status</p>
            <p>{status}</p>
          </div>
        </div>

        <div className="form-panel">
          <div className="panel-head">
            <div>
              <p className="panel-label">Business use case template</p>
              <h2>Customer requirement intake</h2>
            </div>
            <div className="chip-stack">
              <span className="chip">{catalogLabel}</span>
              <span className="chip">Vercel-ready</span>
            </div>
          </div>

          <div className="action-strip">
            <button className="ghost-button" onClick={() => setUseCase(exampleUseCase)} type="button">
              Use example from screenshot
            </button>
            <button className="ghost-button" onClick={() => imageInputRef.current?.click()} type="button">
              Upload template image
            </button>
            <button className="ghost-button" onClick={() => csvInputRef.current?.click()} type="button">
              Import SAP AI catalog CSV
            </button>
            <button
              className="ghost-button"
              onClick={() => {
                setCatalog(demoCatalog);
                setCatalogLabel("Demo SAP starter catalog");
              }}
              type="button"
            >
              Reset catalog
            </button>
          </div>

          <input
            accept="image/*"
            hidden
            onChange={(event) => handleImageUpload(event.target.files?.[0])}
            ref={imageInputRef}
            type="file"
          />
          <input
            accept=".csv,text/csv"
            hidden
            onChange={(event) => handleCsvUpload(event.target.files?.[0])}
            ref={csvInputRef}
            type="file"
          />

          <div className="form-grid">
            <label>
              <span>Focus area</span>
              <input
                onChange={(event) => updateField("focusArea", event.target.value)}
                placeholder="Accounts Receivable"
                value={useCase.focusArea}
              />
            </label>
            <label>
              <span>Affected roles</span>
              <input
                onChange={(event) => updateField("affectedRoles", event.target.value)}
                placeholder="AR clerk, finance lead"
                value={useCase.affectedRoles}
              />
            </label>
            <label className="full-width">
              <span>Process to improve</span>
              <textarea
                onChange={(event) => updateField("processToImprove", event.target.value)}
                placeholder="Describe the current process pain."
                rows={4}
                value={useCase.processToImprove}
              />
            </label>
            <label>
              <span>Improvement reason</span>
              <textarea
                onChange={(event) => updateField("improvementReason", event.target.value)}
                placeholder="What business problem drives this?"
                rows={4}
                value={useCase.improvementReason}
              />
            </label>
            <label>
              <span>How to improve</span>
              <textarea
                onChange={(event) => updateField("howToImprove", event.target.value)}
                placeholder="Explain the desired AI-assisted future state."
                rows={4}
                value={useCase.howToImprove}
              />
            </label>
            <label className="full-width">
              <span>Freeform customer brief</span>
              <textarea
                onChange={(event) => updateField("freeformBrief", event.target.value)}
                placeholder="Use this for spoken notes, discovery-call quotes, or copied workshop text."
                rows={4}
                value={useCase.freeformBrief}
              />
            </label>
          </div>

          <div className="control-row">
            <button className="primary-button" disabled={pending} onClick={handleMatch} type="button">
              {pending ? "Matching..." : "Match solution"}
            </button>
            <button
              className="ghost-button"
              onClick={() => {
                setUseCase(emptyUseCase);
                setTranscript("");
                setResult(null);
              }}
              type="button"
            >
              Reset form
            </button>
          </div>
        </div>
      </section>

      <section className="results-panel">
        <div className="results-summary">
          <div>
            <p className="panel-label">Decision summary</p>
            <h2>{result ? recommendationLabel[result.recommendation] : "Run a match to get the recommendation."}</h2>
          </div>
          <div className="score-pill">{result?.confidence ?? 0}% confidence</div>
        </div>

        <p className="summary-text">
          {result?.shortAnswer ??
            "The result panel will explain whether the best next step is to enable an existing SAP AI capability, customize one, or build a new one."}
        </p>

        <div className="insight-grid">
          <article className="insight-card">
            <p className="panel-label">Avatar answer</p>
            <p>{result?.avatarReply ?? "The spoken answer will land here after the first evaluation."}</p>
          </article>
          <article className="insight-card">
            <p className="panel-label">Recommended next step</p>
            <p>{result?.nextStep ?? "Import the SAP AI catalog CSV export for the most realistic comparison set."}</p>
          </article>
        </div>

        <div className="match-list">
          {(result?.topMatches ?? []).map((match) => (
            <article className="match-card" key={match.id}>
              <div className="match-header">
                <div>
                  <p className="panel-label">{match.category}</p>
                  <h3>{match.title}</h3>
                </div>
                <div className="match-score">{match.score}%</div>
              </div>
              <p className="match-summary">{match.summary}</p>
              <p className="match-value">{match.businessValue}</p>
              <div className="progress-track">
                <span style={{ width: `${match.score}%` }} />
              </div>
              <p className="match-reason">{match.reasoning}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
