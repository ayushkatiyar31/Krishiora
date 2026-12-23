"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSession } from "@/features/auth/session";
import { saathiApi } from "@/services/saathi";
import { AuthError } from "@/services/auth";
import type { Draft } from "@/services/voice";
import type { Locale } from "@/i18n/locales";
import type { Farm, Listing } from "@/features/farms/types";
import type { Capabilities, Category, Conversation, FarmContext, Message, Metadata, Pending, Topic, Turn } from "./types";
type ErrorKey = "generic" | "network" | "unavailable" | "rate" | "busy" | "changed" | "failed" | "limit" | "invalid" | "session";
type Failure = { key: ErrorKey; until: number; action: "init" | "list" | "read" | "send" | "preview" | "remove" };
function errorKey(error: unknown): ErrorKey {
  if (!(error instanceof AuthError)) return "generic";
  const code = error.message;
  if (["NETWORK", "TIMEOUT", "INVALID_RESPONSE"].includes(code)) return "network";
  if (error.status === 401 || error.status === 403) return "session";
  if (/SOURCE_CHANGED|CONTEXT_CHANGED|CONTEXT_NOT_FOUND|CONVERSATION_NOT_FOUND|REQUEST_CONFLICT/.test(code)) return "changed";
  if (/IN_PROGRESS|SAATHI_BUSY|RAG_INDEX_BUSY/.test(code)) return "busy";
  if (error.status === 429) return "rate";
  if (/REQUEST_FAILED/.test(code)) return "failed";
  if (/CONVERSATION_FULL|CONTEXT_LIMIT|CAPACITY_LIMIT/.test(code)) return "limit";
  if (error.status === 400) return "invalid";
  if (error.status >= 500) return "unavailable";
  return "generic";
}
export function useChat(locale: Locale) {
  const { store } = useSession();
  const api = useMemo(() => saathiApi(store.saathi), [store]);
  const [caps, setCaps] = useState<Capabilities>();
  const [history, setHistory] = useState<Metadata[]>([]), [page, setPage] = useState(1), [total, setTotal] = useState(0);
  const [current, setCurrent] = useState<Conversation>();
  const [targetId, setTargetId] = useState<string>();
  const [loading, setLoading] = useState(true), [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure>();
  const [message, setMessage] = useState(""), [language, setLanguage] = useState<Locale>(locale), [topic, setTopic] = useState<Topic>("RECORD_TERMS");
  const [speechDraft, setSpeechDraft] = useState<Draft>(), [voiceBusy, setVoiceBusy] = useState(false);
  const [farmData, setFarmData] = useState<Listing<Farm>>(), [farmError, setFarmError] = useState(false), [farmId, setFarmId] = useState("");
  const [selected, setSelected] = useState<Category[]>([]);
  const [storageConsent, setStorageConsent] = useState(false), [providerConsent, setProviderConsent] = useState(false), [contextConsent, setContextConsent] = useState(false), [weatherConsent, setWeatherConsent] = useState(false);
  const [preview, setPreview] = useState<FarmContext>(), [pending, setPending] = useState<Pending>();
  const lock = useRef(false), epoch = useRef(0), alive = useRef(true);
  const historyRevision = useRef(0), farmLoading = useRef(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { alive.current = true; const timer = setInterval(() => setNow(Date.now()), 1000); return () => { alive.current = false; epoch.current++; clearInterval(timer); }; }, []);
  const fail = useCallback((error: unknown, action: Failure["action"]) => {
    const key = errorKey(error), seconds = error instanceof AuthError ? error.retry : 0;
    setFailure({ key, action, until: Date.now() + Math.max(seconds, key === "busy" ? 3 : 0) * 1000 });
  }, []);
  const readList = useCallback(async (next = 1) => { const revision = ++historyRevision.current; const v = await api.list(next); if (alive.current && revision === historyRevision.current) { setHistory(v.items); setTotal(v.total); setPage(next); } }, [api]);
  const loadFarms = useCallback(async (next = 1) => {
    if (farmLoading.current) return; farmLoading.current = true;
    try { const v = await store.farms<Listing<Farm>>(`?status=ACTIVE&page=${next}`); if (alive.current) { setFarmData((old) => ({ ...v, items: next === 1 ? v.items : [...new Map([...(old?.items ?? []), ...v.items].map((f) => [f.id, f])).values()] })); setFarmError(false); } }
    catch { if (alive.current) setFarmError(true); }
    finally { farmLoading.current = false; }
  }, [store]);
  const initialize = useCallback(async () => {
    setLoading(true); setFailure(undefined);
    try { const c = await api.capabilities(); if (!alive.current) return; setCaps(c); if (!c.available && c.personalization.available) setTopic("FARM_CONTEXT"); if (c.available || c.personalization.available) await readList(); else { setHistory([]); setTotal(0); } }
    catch (e) { if (alive.current) fail(e, "init"); }
    finally { if (alive.current) setLoading(false); }
  }, [api, fail, readList]);
  useEffect(() => { void initialize(); void loadFarms(); }, [initialize, loadFarms]);
  function resetConsents() { setProviderConsent(false); setContextConsent(false); setWeatherConsent(false); }
  function newChat() { if (lock.current) return; epoch.current++; setCurrent(undefined); setTargetId(undefined); setPending(undefined); setPreview(undefined); setMessage(""); setSpeechDraft(undefined); setLanguage(locale); setStorageConsent(false); setFailure(undefined); resetConsents(); }
  async function read(id: string) {
    if (lock.current) return;
    lock.current = true; setBusy(true); setFailure(undefined); setTargetId(id); const version = ++epoch.current;
    try { const v = await api.read(id); if (alive.current && version === epoch.current) { setCurrent(v); setLanguage(v.language); setPending(undefined); setPreview(undefined); setMessage(""); setSpeechDraft(undefined); resetConsents(); } }
    catch (e) { if (alive.current && version === epoch.current) { setCurrent(undefined); fail(e, "read"); } }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }
  const activeId = current?.id;
  useEffect(() => {
    if (!activeId) return;
    const visible = () => { const revision = epoch.current; if (document.visibilityState === "visible" && !lock.current) void api.read(activeId).then((v) => { if (alive.current && epoch.current === revision) setCurrent(v); }).catch((e) => { if (alive.current && epoch.current === revision) { setCurrent(undefined); fail(e, "read"); } }); };
    document.addEventListener("visibilitychange", visible);
    return () => document.removeEventListener("visibilitychange", visible);
  }, [activeId, api, fail]);
  const effective = pending?.payload;
  const needsContext = (effective?.topic ?? topic) === "FARM_CONTEXT";
  const needsWeather = effective?.personalization?.categories.includes("WEATHER") ? effective.personalization.weatherConsent : selected.includes("WEATHER");
  const consentReady = providerConsent && (!needsContext || (contextConsent && Boolean(effective?.personalization?.farmId ?? farmId) && (effective?.personalization?.categories ?? selected).length > 0 && (!needsWeather || weatherConsent)));
  const canChat = Boolean(caps?.available || caps?.personalization.available);
  const speechReady = !speechDraft || (speechDraft.confirmed && Date.parse(speechDraft.expiresAt) > now && speechDraft.text === message.trim());
  const canSend = canChat && consentReady && Boolean((effective?.message ?? message).trim()) && (effective?.message ?? message).length <= 1500 && Boolean(current || storageConsent) && !busy && !voiceBusy && (pending?.uncertain || speechReady) && now >= (failure?.until ?? 0) && (needsContext || caps?.available);
  async function send(retry = false) {
    if (lock.current || !canSend || (pending && !retry)) return;
    lock.current = true; setBusy(true); setFailure(undefined); const version = ++epoch.current;
    let attempt: Pending | undefined = pending;
    const accept = (turn: Turn, candidate: Pending) => {
      setCurrent((old) => old?.id === candidate.conversationId ? { ...old, turns: [...old.turns.filter((t) => t.requestId !== turn.requestId), { ...turn, message: candidate.payload.message }], version: old.version + 1, turnCount: old.turns.some((t) => t.requestId === turn.requestId) ? old.turnCount : old.turnCount + 1 } : old);
      setPending(undefined); setMessage(""); setSpeechDraft(undefined); setPreview(undefined); void readList(page).catch((e) => fail(e, "list"));
    };
    try {
      if (attempt?.uncertain) {
        const latest = await api.read(attempt.conversationId);
        if (!alive.current || version !== epoch.current) return;
        setCurrent(latest);
        const recovered = latest.turns.find((t) => t.requestId === attempt!.payload.requestId);
        if (recovered) { setPending(undefined); setMessage(""); setSpeechDraft(undefined); setPreview(undefined); void readList(page).catch((e) => fail(e, "list")); return; }
      }
      if (!attempt) {
        let conversation = current;
        if (!conversation) { const meta = await api.create(language); conversation = { ...meta, turns: [] }; if (!alive.current || version !== epoch.current) return; setCurrent(conversation); setTargetId(conversation.id); setStorageConsent(false); }
        const payload: Message = { requestId: crypto.randomUUID(), message: message.trim(), language: conversation.language, topic, providerConsent: true, ...(speechDraft ? { speechDraftId: speechDraft.id } : {}), ...(needsContext ? { personalization: { consent: true, consentVersion: caps!.personalization.consentVersion, farmId, categories: selected, weatherConsent: selected.includes("WEATHER") && weatherConsent } } : {}) };
        attempt = { conversationId: conversation.id, payload, uncertain: false };
      } else if (!attempt.uncertain) attempt = { ...attempt, payload: { ...attempt.payload, requestId: crypto.randomUUID() } };
      if (!alive.current || version !== epoch.current) return;
      setPending(attempt);
      const turn = await api.send(attempt.conversationId, attempt.payload);
      if (alive.current && version === epoch.current) accept(turn, attempt);
    } catch (e) {
      if (!alive.current || version !== epoch.current) return;
      if (attempt) setPending({ ...attempt, uncertain: !(e instanceof AuthError) || ["NETWORK", "TIMEOUT", "INVALID_RESPONSE", "UNAVAILABLE", "DATABASE_UNAVAILABLE", "DATABASE_OPERATION_FAILED", "SAATHI_REQUEST_IN_PROGRESS", "SAATHI_BUSY"].includes(e.message) });
      fail(e, "send");
    } finally { lock.current = false; if (alive.current) { setBusy(false); resetConsents(); } }
  }
  async function previewContext() {
    if (lock.current || pending || !contextConsent || !selected.length || !farmId || !message.trim() || (selected.includes("WEATHER") && !weatherConsent)) return;
    lock.current = true; setBusy(true); setFailure(undefined);
    try { const v = await api.preview({ message: message.trim(), language: current?.language ?? language, personalization: { consent: true, consentVersion: caps!.personalization.consentVersion, categories: selected, farmId, weatherConsent } }); if (alive.current) setPreview(v); }
    catch (e) { if (alive.current) fail(e, "preview"); }
    finally { lock.current = false; if (alive.current) { setBusy(false); setContextConsent(false); setWeatherConsent(false); } }
  }
  async function remove(id: string) {
    if (lock.current) return; epoch.current++; lock.current = true; setBusy(true); setFailure(undefined);
    try { await api.remove(id); if (alive.current) { if (current?.id === id) { setCurrent(undefined); setPending(undefined); setMessage(""); setSpeechDraft(undefined); setPreview(undefined); resetConsents(); } await readList(page > 1 && history.length === 1 ? page - 1 : page); } }
    catch (e) { if (alive.current) fail(e, "remove"); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }
  async function list(next: number) {
    if (lock.current) return; lock.current = true; setBusy(true); setFailure(undefined);
    try { await readList(next); } catch (e) { if (alive.current) fail(e, "list"); }
    finally { lock.current = false; if (alive.current) setBusy(false); }
  }
  return { caps, history, page, total, current, targetId, loading, busy, failure, now, message, setMessage: (v: string) => { setMessage(v); setPreview(undefined); }, language, setLanguage: (v: Locale) => { setLanguage(v); setPreview(undefined); }, topic, setTopic, farmData, farmError, farmId, setFarmId: (v: string) => { setFarmId(v); setPreview(undefined); }, selected, setSelected: (v: Category[]) => { setSelected(v); setPreview(undefined); }, storageConsent, setStorageConsent, providerConsent, setProviderConsent, contextConsent, setContextConsent, weatherConsent, setWeatherConsent, preview, pending, canChat, canSend, needsContext, initialize, loadFarms, newChat, read, list, send, previewContext, remove,
    speechDraft, voiceBusy, setVoiceBusy,
    receiveSpeech: (draft: Draft) => { setSpeechDraft(draft); setMessage(draft.text); setPreview(undefined); resetConsents(); },
    clearSpeech: () => { setSpeechDraft(undefined); setMessage(""); setPreview(undefined); resetConsents(); },
    clearPreview: () => setPreview(undefined),
    discard: () => { if (!lock.current) { setPending(undefined); setPreview(undefined); setFailure(undefined); resetConsents(); } },
  };
}
