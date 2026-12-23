"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Mic, Square, Play, Pause, RotateCcw, Volume2, Keyboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Select } from "@/components/ui/forms";
import { useSession } from "@/features/auth/session";
import { AuthError } from "@/services/auth";
import { voiceApi, type Draft, type SpeechCaps, type TtsCaps, type SpeechLanguage, type Speed, type AudioMeta } from "@/services/voice";
import type { Locale } from "@/i18n/locales";
import type { Answer } from "./types";
import { recordPcm, type Recording } from "./recorder";
import { focusVoiceControl } from "./voice-focus";
export function useVoiceServices() {
  const { store } = useSession(), api = useMemo(() => voiceApi(store.voice), [store]);
  const [speech, setSpeech] = useState<SpeechCaps>(), [tts, setTts] = useState<TtsCaps>();
  const [failed, setFailed] = useState(false);
  const [online, setOnline] = useState(true);
  const playback = useRef<(() => void) | undefined>(undefined);
  useEffect(() => { const update = () => { setOnline(navigator.onLine); if (!navigator.onLine) playback.current?.(); }; update(); window.addEventListener("online", update); window.addEventListener("offline", update); return () => { window.removeEventListener("online", update); window.removeEventListener("offline", update); }; }, []);
  const refresh = useCallback(async () => { const results = await Promise.allSettled([api.speechCaps(), api.ttsCaps()]); setFailed(results.some((r) => r.status === "rejected")); if (results[0].status === "fulfilled") setSpeech(results[0].value as SpeechCaps); if (results[1].status === "fulfilled") setTts(results[1].value as TtsCaps); }, [api]);
  useEffect(() => { let live = true; void Promise.allSettled([api.speechCaps(), api.ttsCaps()]).then(([s, t]) => { if (!live) return; setFailed(s.status === "rejected" || t.status === "rejected"); if (s.status === "fulfilled") setSpeech(s.value); if (t.status === "fulfilled") setTts(t.value); }); return () => { live = false; playback.current?.(); }; }, [api]);
  return { api, store, speech, tts, failed, refresh, online, claim: (stop: () => void) => { if (playback.current !== stop) playback.current?.(); playback.current = stop; } };
}
type Services = ReturnType<typeof useVoiceServices>;
function failure(error: unknown) {
  if (error instanceof DOMException && ["NotAllowedError", "PermissionDeniedError", "NotFoundError"].includes(error.name)) return "permission";
  if (error instanceof AuthError && error.status === 429) return "rate";
  if (error instanceof AuthError && /CONFIRMATION|NOT_FOUND|SOURCE_CHANGED|RESPONSE_NOT_VALIDATED|CONSENT/.test(error.message)) return "changed";
  return "failure";
}
export function VoiceComposer({ voice, locale, draft, message, locked, now, onDraft, onClear, onBusy }: { voice: Services; locale: Locale; draft?: Draft; message: string; locked: boolean; now: number; onDraft: (v: Draft) => void; onClear: () => void; onBusy: (v: boolean) => void }) {
  const t = useTranslations("saathi.voice");
  const [language, setLanguage] = useState<SpeechLanguage>(locale), [consent, setConsent] = useState(false), [state, setState] = useState<"idle" | "permission" | "recording" | "processing" | "confirming">("idle"), [error, setError] = useState<string>(), [until, setUntil] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const stopButton = useRef<HTMLButtonElement>(null), status = useRef<HTMLParagraphElement>(null);
  const recorder = useRef<Recording | undefined>(undefined), request = useRef<AbortController | undefined>(undefined), epoch = useRef(0), live = useRef(true);
  const callbacks = useRef({ onDraft, onClear, onBusy }); useEffect(() => { callbacks.current = { onDraft, onClear, onBusy }; });
  const cancel = useCallback(() => { epoch.current++; recorder.current?.cancel(); recorder.current = undefined; request.current?.abort(); request.current = undefined; if (live.current) { setState("idle"); setConsent(false); callbacks.current.onBusy(false); } }, []);
  const active = useRef(false); active.current = state !== "idle";
  useEffect(() => { live.current = true; const interrupt = () => { const wasActive = active.current; cancel(); if (wasActive) setError("interrupted"); }; const hidden = () => { if (document.hidden) interrupt(); }; document.addEventListener("visibilitychange", hidden); window.addEventListener("offline", interrupt); window.addEventListener("pagehide", cancel); return () => { live.current = false; cancel(); document.removeEventListener("visibilitychange", hidden); window.removeEventListener("offline", interrupt); window.removeEventListener("pagehide", cancel); }; }, [cancel]);
  useEffect(() => { const id = draft?.id; return () => { if (id) void voice.api.removeDraft(id).catch(() => undefined); }; }, [draft?.id, voice.api]);
  const expired = Boolean(draft && Date.parse(draft.expiresAt) <= now), busy = state !== "idle";
  useEffect(() => { if (expired) { cancel(); setError("expired"); callbacks.current.onClear(); } }, [expired, cancel]);
  useEffect(() => { if (state === "recording") stopButton.current?.focus(); else if (state !== "idle") status.current?.focus({ preventScroll: true }); }, [state]);
  useEffect(() => { if (draft?.id && draft.text) focusVoiceControl("saathi-question"); }, [draft?.id, draft?.confirmed]);
  const typeInstead = () => { if (busy || draft) { cancel(); if (draft) callbacks.current.onClear(); } focusVoiceControl("saathi-question"); };
  async function start() {
    if (!consent || !voice.speech?.available || !voice.online || locked || busy || now < until) return;
    cancel(); voice.claim(cancel); setError(undefined); setState("permission"); callbacks.current.onBusy(true); const version = epoch.current;
    const capture = new AbortController(); request.current = capture;
    try {
      const recording = await recordPcm(voice.speech.maxSeconds, (audio) => { if (live.current && epoch.current === version) void transcribe(audio, version); }, (reason) => { if (live.current && epoch.current === version) { setError(reason ?? "unclear"); cancel(); } }, capture.signal);
      if (!live.current || epoch.current !== version) { recording.cancel(); return; }
      recorder.current = recording; setStartedAt(Date.now()); setState("recording");
    } catch (e) { if (live.current && epoch.current === version) { setError(e instanceof Error && e.message === "UNSUPPORTED" ? "unsupported" : failure(e)); cancel(); } }
  }
  async function transcribe(audio: string, version: number) {
    setState("processing"); recorder.current = undefined; const controller = new AbortController(); request.current = controller;
    try {
      const result = await voice.api.transcribe(audio, language, controller.signal);
      if (!live.current || version !== epoch.current) { void voice.api.removeDraft(result.id).catch(() => undefined); return; }
      callbacks.current.onDraft(result); setError(undefined);
    } catch (e) { if (live.current && version === epoch.current) { setError(failure(e)); if (e instanceof AuthError) setUntil(Date.now() + e.retry * 1000); } }
    finally { if (live.current && version === epoch.current) { request.current = undefined; setState("idle"); setConsent(false); callbacks.current.onBusy(false); } }
  }
  async function confirm() {
    if (!draft || expired || locked || busy || !voice.online || !message.trim() || ["UNCLEAR", "NO_SPEECH"].includes(draft.quality)) return;
    const controller = new AbortController(), version = epoch.current; request.current = controller; setState("confirming"); callbacks.current.onBusy(true); setError(undefined);
    try { const result = await voice.api.confirm(draft, message, controller.signal); if (live.current && version === epoch.current) callbacks.current.onDraft(result); }
    catch (e) { if (live.current && version === epoch.current) setError(failure(e)); }
    finally { if (live.current && version === epoch.current) { request.current = undefined; setState("idle"); callbacks.current.onBusy(false); } }
  }
  return <fieldset id="saathi-voice" tabIndex={-1} aria-describedby="saathi-voice-help" onKeyDown={(e) => { if (e.key === "Escape" && busy) { e.preventDefault(); typeInstead(); } }} className="my-5 grid min-w-0 scroll-mt-6 gap-4 rounded-panel border border-primary/30 bg-background p-4 sm:p-5 [&_button]:min-h-12"><legend className="px-2 text-lg font-semibold text-primary"><Mic className="mr-2 inline" size={23} aria-hidden />{t("title")}</legend>
    <p id="saathi-voice-help" className="leading-relaxed">{t("shortHelp")}</p>
    <ol aria-label={t("steps")} className="grid gap-2 border-y border-border py-3 text-sm sm:grid-cols-3">{(["stepRecord", "stepCheck", "stepSend"] as const).map((key, index) => <li key={key} className="flex items-start gap-2"><span className="font-bold text-primary" aria-hidden>{index + 1}.</span><span>{t(key)}</span></li>)}</ol>
    <details className="text-sm leading-relaxed"><summary className="min-h-12 cursor-pointer content-center font-semibold text-primary">{t("privacyDetails")}</summary><p className="mt-2 text-muted-foreground">{t("privacy")}</p></details>
    {!voice.speech ? <p role="status">{t(voice.failed ? "failure" : "loading")}</p> : !voice.speech.available && <p role="status">{t("sttDisabled")}</p>}
    {voice.failed && <Button variant="ghost" disabled={busy || locked || !voice.online} onClick={() => void voice.refresh()}>{t("retryAvailability")}</Button>}
    {!voice.tts?.available && <p className="text-sm text-muted-foreground">{t("ttsDisabled")}</p>}
    {!voice.online && <p role="status" className="text-warning">{t("offline")}</p>}
    <Select label={t("questionLanguage")} value={language} disabled={busy || locked || Boolean(draft)} onChange={(e) => setLanguage(e.target.value as SpeechLanguage)}><option value="hi">{t("hi")}</option><option value="en">{t("en")}</option><option value="hi-en">{t("mixed")}</option></Select>
    {!draft && <><Checkbox label={t("recordConsent")} checked={consent} disabled={busy || locked || !voice.speech?.available || !voice.online} onChange={(e) => setConsent(e.target.checked)} /><Button size="lg" className="min-h-16 w-full whitespace-normal" aria-describedby="saathi-voice-help saathi-voice-status" disabled={busy || locked || !consent || !voice.speech?.available || !voice.online || now < until} onClick={() => void start()}><Mic aria-hidden />{t("record")}</Button></>}
    <p id="saathi-voice-status" ref={status} tabIndex={-1} role="status" aria-atomic="true" className="rounded-control text-sm leading-relaxed">{state === "permission" ? t("requestingPermission") : state !== "idle" ? t(state) : draft ? t(expired ? "expired" : draft.confirmed ? "confirmed" : ["UNCLEAR", "NO_SPEECH"].includes(draft.quality) ? "unclear" : "review") : t("textFallback")}</p>
    {state === "recording" && <div className="grid gap-3"><p role="timer" aria-live="off" className="flex flex-wrap items-center gap-2 font-semibold text-primary"><span aria-hidden className="size-3 rounded-full bg-primary" />{t("recordingTime", { elapsed: Math.max(0, Math.floor((now - startedAt) / 1000)), limit: voice.speech?.maxSeconds ?? 30 })}</p><Button size="lg" className="min-h-14 w-full whitespace-normal" ref={stopButton} onClick={() => recorder.current?.stop()}><Square size={21} aria-hidden />{t("stopRecording")}</Button><p className="text-sm text-muted-foreground">{t("escapeHint")}</p></div>}
    {draft?.quality === "BACKGROUND_NOISE" && <p className="text-warning">{t("noise")}</p>}
    {draft && !draft.confirmed && <Button variant="outline" aria-controls="saathi-question" disabled={locked || busy || expired || !voice.online || !message.trim() || ["UNCLEAR", "NO_SPEECH"].includes(draft.quality)} onClick={() => void confirm()}>{t("confirm")}</Button>}
    {(busy || draft) && <Button variant="ghost" disabled={locked} onClick={typeInstead}>{t("cancel")}</Button>}
    <Button variant="ghost" disabled={locked} onClick={typeInstead} aria-controls="saathi-question"><Keyboard size={20} aria-hidden />{t("typeInstead")}</Button>
    {error && <p role="alert" className="text-destructive">{t(error as "failure")}</p>}
    <details open={error === "permission" || undefined} className="text-sm leading-relaxed"><summary className="min-h-12 cursor-pointer content-center font-semibold text-primary">{t("permissionHelp")}</summary><p>{t("permissionSteps")}</p></details>
    <details className="text-sm leading-relaxed"><summary className="min-h-12 cursor-pointer content-center font-semibold text-primary">{t("connectionHelp")}</summary><p>{t("connectionSteps")}</p></details>
  </fieldset>;
}
export function SpokenReply({ voice, conversationId, requestId, answer, locale, now }: { voice: Services; conversationId: string; requestId: string; answer: Answer; locale: Locale; now: number }) {
  const t = useTranslations("saathi.voice"), eligible = answer.verification === "PLATFORM_POLICY" && ["REFUSED", "EXPERT_REQUIRED", "ABSTAIN", "INSUFFICIENT_KNOWLEDGE"].includes(answer.status) && !answer.context && !answer.knowledge && !answer.citations?.length;
  const [language, setLanguage] = useState<Locale>(answer.language), [speed, setSpeed] = useState<Speed>(1), [consent, setConsent] = useState(false), [state, setState] = useState<"idle" | "processing" | "ready" | "playing" | "paused">("idle"), [error, setError] = useState<string>();
  const [meta, setMeta] = useState<AudioMeta>(); const audio = useRef<HTMLAudioElement>(null), url = useRef<string | undefined>(undefined), request = useRef<AbortController | undefined>(undefined), epoch = useRef(0), current = useRef<AudioMeta | undefined>(undefined), live = useRef(true);
  const [position, setPosition] = useState(0);
  const playButton = useRef<HTMLButtonElement>(null), pauseButton = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (state === "playing") pauseButton.current?.focus({ preventScroll: true }); else if (meta && ["ready", "paused"].includes(state)) playButton.current?.focus({ preventScroll: true }); }, [state, meta?.id]);
  const cleanup = useRef<Promise<unknown>>(Promise.resolve());
  const stop = useCallback(() => { epoch.current++; request.current?.abort(); audio.current?.pause(); if (audio.current) { audio.current.removeAttribute("src"); audio.current.load(); } if (url.current) URL.revokeObjectURL(url.current); url.current = undefined; if (current.current) { const id = current.current.id; cleanup.current = cleanup.current.then(() => voice.api.removeAudio(id)).catch(() => undefined); current.current = undefined; } if (live.current) { setMeta(undefined); setState("idle"); setConsent(false); } }, [voice.api]);
  useEffect(() => { live.current = true; const hidden = () => { if (document.hidden) stop(); }; document.addEventListener("visibilitychange", hidden); return () => { live.current = false; stop(); document.removeEventListener("visibilitychange", hidden); }; }, [stop]);
  useEffect(() => { if ((!eligible || (meta && Date.parse(meta.expiresAt) <= now)) && meta) stop(); }, [eligible, meta, now, stop]);
  async function prepare() {
    if (!consent || !eligible || !voice.tts?.available || !voice.online || state === "processing") return;
    stop(); voice.claim(stop); const version = epoch.current, controller = new AbortController(); request.current = controller; setState("processing"); setError(undefined);
    try { await cleanup.current; if (!live.current || epoch.current !== version) return; const result = await voice.api.generate(conversationId, requestId, language, speed, controller.signal); if (!live.current || epoch.current !== version) { void voice.api.removeAudio(result.id).catch(() => undefined); return; } current.current = result; setMeta(result); setState("ready"); }
    catch (e) { if (live.current && epoch.current === version) { setError(failure(e)); setState("idle"); } }
  }
  async function play(replay = false) {
    if (!meta || !voice.online || Date.parse(meta.expiresAt) <= Date.now() || state === "processing") return;
    voice.claim(stop); const version = epoch.current, controller = new AbortController(); request.current = controller; setState("processing"); setError(undefined);
    try { const blob = await voice.store.voiceAudio(meta.id, controller.signal); if (!live.current || epoch.current !== version || !audio.current) return;
      if (!url.current) { url.current = URL.createObjectURL(blob); audio.current.src = url.current; } else if (replay) audio.current.currentTime = 0;
      await audio.current.play(); if (live.current && epoch.current === version) setState("playing");
    } catch (e) { if (live.current && epoch.current === version) { setError(failure(e)); stop(); } }
  }
  return <section lang={locale} aria-label={t("spokenTitle")} className="grid gap-4 border-t border-border pt-4 text-sm [&_button]:min-h-12">
    <h3 ref={heading} tabIndex={-1} className="flex items-center gap-2 text-base font-semibold text-primary"><Volume2 size={21} aria-hidden />{t("spokenTitle")}</h3>
    {!eligible ? <p>{t("ineligible")}</p> : !voice.tts?.available ? <p>{t("ttsDisabled")}</p> : <><p>{t("disclosure")}</p><div className="grid gap-3 sm:grid-cols-2"><Select label={t("playLanguage")} value={language} disabled={state === "processing"} onChange={(e) => { stop(); setLanguage(e.target.value as Locale); }}><option value="hi">{t("hi")}</option><option value="en">{t("en")}</option></Select><Select label={t("speed")} value={speed} disabled={state === "processing"} onChange={(e) => { stop(); setSpeed(Number(e.target.value) as Speed); }}><option value="0.75">{t("slow")}</option><option value="1">{t("normal")}</option><option value="1.25">{t("fast")}</option></Select></div>
      {!voice.online && <p role="status" className="text-warning">{t("offline")}</p>}
      {!meta && <Checkbox label={t("playConsent")} checked={consent} disabled={state === "processing" || !voice.online} onChange={(e) => setConsent(e.target.checked)} />}
      <div className="flex flex-wrap gap-2">{!meta && <Button variant="outline" disabled={!consent || !voice.online || state === "processing"} onClick={() => void prepare()}>{t("prepare")}</Button>}{meta && <><Button ref={playButton} className="min-w-32" disabled={!voice.online || state === "processing" || state === "playing"} onClick={() => void play()}><Play size={20} aria-hidden />{t("play")}</Button><Button ref={pauseButton} variant="outline" disabled={state !== "playing"} onClick={() => { audio.current?.pause(); setState("paused"); }}><Pause size={20} aria-hidden />{t("pause")}</Button><Button variant="outline" disabled={!voice.online || state === "processing"} onClick={() => void play(true)}><RotateCcw size={20} aria-hidden />{t("replay")}</Button></>}{(meta || state === "processing") && <Button variant="ghost" onClick={() => { stop(); heading.current?.focus({ preventScroll: true }); }}>{t("stopPlayback")}</Button>}</div>
      {meta && <div><progress className="h-2 w-full accent-primary" aria-label={t("audioProgress")} aria-valuetext={t("playbackTime", { elapsed: position, total: Math.ceil(meta.durationSeconds) })} max={meta.durationSeconds} value={Math.min(position, meta.durationSeconds)} /><p aria-live="off" className="mt-1 tabular-nums text-muted-foreground">{t("playbackTime", { elapsed: position, total: Math.ceil(meta.durationSeconds) })}</p></div>}
      <p role="status" aria-atomic="true">{t(state === "idle" ? "readyHint" : state)}</p>
    </>}
    <audio ref={audio} hidden preload="none" onTimeUpdate={() => setPosition(Math.floor(audio.current?.currentTime ?? 0))} onEmptied={() => setPosition(0)} onEnded={() => setState("ready")} onError={() => { setError("failure"); stop(); }} />
    {error && <p role="alert" className="text-destructive">{t(error as "failure")}</p>}
  </section>;
}
