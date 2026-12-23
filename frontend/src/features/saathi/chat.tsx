"use client";
import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import { House, LandPlot, MessagesSquare, UserRound, Plus, Send, Trash2, Sprout, ShieldAlert, Mic } from "lucide-react";
import { RequireAccess, AccessDenied, hasAnyRole } from "@/features/auth/access";
import { DashboardLayout } from "@/features/dashboard/dashboard-layout";
import { Button } from "@/components/ui/button";
import { Checkbox, Select, Textarea } from "@/components/ui/forms";
import { ConfirmationDialog } from "@/components/ui/interactive";
import { Skeleton } from "@/components/ui/display";
import type { Locale } from "@/i18n/locales";
import { useChat } from "./use-chat";
import { ContextDetails, Reply } from "./response";
import { categories, type Topic } from "./types";
import { VoiceComposer, SpokenReply, useVoiceServices } from "./voice";
import { focusVoiceControl } from "./voice-focus";
const topics: Topic[] = ["RECORD_TERMS", "PLATFORM_HELP", "AGRICULTURAL_KNOWLEDGE", "FARM_CONTEXT"];
const panel = "min-w-0 rounded-panel border border-border bg-card p-4 sm:p-6";
export function FarmerSaathi({ locale }: { locale: Locale }) {
  return <RequireAccess locale={locale} permission="saathi:use:self">{(user) => hasAnyRole(user, ["FARMER"]) ? <Chat key={user.id} locale={locale} /> : <AccessDenied locale={locale} />}</RequireAccess>;
}
function Chat({ locale }: { locale: Locale }) {
  const t = useTranslations("saathi"), c = useChat(locale);
  const voice = useVoiceServices();
  const latestReply = useRef<HTMLElement>(null);
  const latestId = c.current?.turns.at(-1)?.requestId;
  useEffect(() => { if (latestId) latestReply.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }, [latestId]);
  const formLocked = c.busy || Boolean(c.pending), locked = formLocked || c.voiceBusy, conversationLanguage = c.current?.language ?? c.language;
  const format = (date: string) => new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(date));
  const contextSelected = c.pending?.payload.personalization?.categories ?? c.selected;
  function changeTopic(value: Topic) { c.clearPreview(); c.setTopic(value); c.setContextConsent(false); c.setWeatherConsent(false); }
  const retryRead = () => { if (c.failure?.action === "init") void c.initialize(); else if (c.failure?.action === "list") void c.list(c.page); else if (c.targetId) void c.read(c.targetId); };
  return <DashboardLayout locale={locale} language={t("language")} links={[{ href: `/${locale}/farmer/dashboard`, label: t("home"), icon: House }, { href: `/${locale}/farmer/farms`, label: t("farms"), icon: LandPlot }, { href: `/${locale}/farmer/saathi`, label: t("title"), icon: MessagesSquare }, { href: `/${locale}/account`, label: t("account"), icon: UserRound }]}>
    <header className="flex flex-wrap items-center justify-between gap-3"><div><p className="mb-1 flex items-center gap-2 text-sm font-semibold text-primary"><Sprout size={19} aria-hidden />{t("intro")}</p><h1 className="page-title">{t("title")}</h1></div><div className="flex flex-wrap gap-2"><Button variant="outline" className="min-h-12" disabled={c.loading || !c.caps} aria-controls="saathi-voice" onClick={() => focusVoiceControl("saathi-voice")}><Mic aria-hidden size={20} />{t("voice.openVoice")}</Button><Button variant="outline" onClick={c.newChat} disabled={locked}><Plus aria-hidden size={18} />{t("newChat")}</Button></div></header>
    <aside aria-label={t("safetyLabel")} className="flex gap-3 rounded-control border border-border bg-secondary p-4 text-sm leading-relaxed"><ShieldAlert aria-hidden size={22} className="shrink-0 text-primary" /><div><p>{t("safety")}</p><p className="mt-2 font-medium">{t("private")}</p></div></aside>
    {c.loading ? <Skeleton label={t("loading")} /> : <div className="grid min-w-0 items-start gap-5 xl:grid-cols-[13rem_minmax(0,1fr)]">
      <aside className={panel} aria-label={t("history")}>
        <details open className="group"><summary className="min-h-11 cursor-pointer content-center font-semibold focus-visible:outline-2 focus-visible:outline-offset-2">{t("history")}</summary>
          {!c.history.length && <p className="my-3 text-sm text-muted-foreground">{t("noHistory")}</p>}
          <ol className="mt-2 grid max-h-64 gap-2 overflow-y-auto xl:max-h-[32rem]">{c.history.map((item) => <li key={item.id} className="min-w-0 rounded-control border border-border">
            <button type="button" disabled={locked} onClick={() => void c.read(item.id)} aria-current={c.current?.id === item.id ? "true" : undefined} className="grid min-h-11 w-full gap-1 rounded-control p-3 text-left text-sm transition-colors hover:bg-secondary aria-[current=true]:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 disabled:opacity-60"><strong>{t("chat", { date: format(item.createdAt) })}</strong><span>{t(item.language)} · {t("turns", { count: item.turnCount })}</span></button>
            <ConfirmationDialog lang={locale} title={t("deleteTitle")} description={t("deleteBody")} closeLabel={t("cancel")} confirmLabel={t("delete")} onConfirm={() => void c.remove(item.id)} trigger={<Button variant="ghost" disabled={locked} className="w-full text-sm"><Trash2 size={16} aria-hidden />{t("delete")}</Button>} />
          </li>)}</ol>
          <div className="mt-3 flex flex-wrap gap-2"><Button variant="ghost" disabled={locked || c.page <= 1} onClick={() => void c.list(c.page - 1)}>{t("previous")}</Button><Button variant="ghost" disabled={locked || c.page * 20 >= c.total} onClick={() => void c.list(c.page + 1)}>{t("next")}</Button></div>
        </details>
      </aside>
      <div className="grid min-w-0 gap-5">
        {c.caps && !c.canChat && <p role="status" className={panel}>{t("serviceUnavailable")}</p>}
        {c.caps && !c.caps.available && c.caps.personalization.available && <p className="text-sm text-muted-foreground">{t("recordsOnly")}</p>}
        {c.current && <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><p>{t("conversationLanguage")}: <strong>{t(c.current.language)}</strong></p><Button variant="ghost" onClick={() => void c.read(c.current!.id)} disabled={locked}>{t("refresh")}</Button></div>}
        <section aria-label={t("reply")} aria-busy={c.busy} className="grid min-w-0 gap-4">
          {!c.current?.turns.length && <div className={panel}><h2 className="card-title">{t("welcome")}</h2><p className="mt-2 text-muted-foreground">{t("suggestionHint")}</p><div className="mt-4 grid gap-2">{(["suggestTerms", "suggestCrops", "suggestSoil"] as const).map((key) => <Button className="justify-start whitespace-normal text-left" variant="outline" key={key} disabled={locked || Boolean(c.speechDraft) || !c.canChat || (key === "suggestTerms" ? !c.caps?.available : !c.caps?.personalization.available)} onClick={() => { c.setMessage(t(key)); changeTopic(key === "suggestTerms" ? "RECORD_TERMS" : "FARM_CONTEXT"); }}>{t(key)}</Button>)}</div></div>}
          {c.current?.turns.map((turn, i) => <article ref={i === c.current!.turns.length - 1 ? latestReply : undefined} className="grid min-w-0 gap-3" key={turn.requestId}>
            <div className="ml-3 rounded-panel bg-secondary p-4 sm:ml-12" lang={conversationLanguage}><h2 className="mb-2 text-sm font-semibold text-primary">{t("you")}</h2><p className="whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere]">{turn.message}</p></div>
            <div className={panel}><h2 className="mb-3 flex items-center gap-2 font-semibold text-primary"><MessagesSquare size={19} aria-hidden />{t("reply")}</h2><Reply answer={turn.response} locale={locale} now={c.now} /><SpokenReply key={`${c.current!.id}:${turn.requestId}`} voice={voice} conversationId={c.current!.id} requestId={turn.requestId} answer={turn.response} locale={locale} now={c.now} /></div>
          </article>)}
          {c.busy && <Skeleton label={t("sending")} />}
        </section>
        {c.failure && <div className="grid gap-2 rounded-control border border-border bg-card p-4"><p role="alert" className="text-destructive">{t(`error.${c.failure.key}`)}</p>{c.failure.until > c.now && <p role="status">{t("cooldown", { seconds: Math.ceil((c.failure.until - c.now) / 1000) })}</p>}{!["send", "preview", "remove"].includes(c.failure.action) && <Button variant="outline" disabled={c.busy} onClick={retryRead}>{t("retry")}</Button>}</div>}
        {c.caps && <form className={panel} onSubmit={(e) => { e.preventDefault(); void c.send(Boolean(c.pending)); }}>
          <div className="grid gap-4 sm:grid-cols-2"><Select label={t("mode")} value={c.pending?.payload.topic ?? c.topic} disabled={locked || !c.canChat} onChange={(e) => changeTopic(e.target.value as Topic)}>{topics.filter((topic) => c.caps!.topics.includes(topic)).map((topic) => <option value={topic} key={topic} disabled={topic !== "FARM_CONTEXT" && !c.caps!.available}>{t(`topics.${topic}`)}</option>)}</Select><Select label={t("conversationLanguage")} value={conversationLanguage} disabled={locked || Boolean(c.current)} onChange={(e) => c.setLanguage(e.target.value as Locale)}><option value="hi">{t("hi")}</option><option value="en">{t("en")}</option></Select></div>
          <p className="my-2 text-sm text-muted-foreground">{t("fixedLanguage")}</p>
          {c.needsContext && <fieldset className="my-4 grid min-w-0 gap-3 rounded-control border border-border p-3"><legend className="px-1 font-semibold">{t("topics.FARM_CONTEXT")}</legend>
            <Select label={t("farm")} value={c.pending?.payload.personalization?.farmId ?? c.farmId} disabled={locked} onChange={(e) => { c.setFarmId(e.target.value); c.setContextConsent(false); c.setWeatherConsent(false); }}><option value="">{t("chooseFarm")}</option>{c.farmData?.items.map((farm) => <option key={farm.id} value={farm.id}>{farm.name} · {farm.district}</option>)}</Select>
            {c.farmError ? <div><p role="alert">{t("farmFailed")}</p><Button variant="outline" disabled={locked} onClick={() => void c.loadFarms()}>{t("retry")}</Button></div> : c.farmData?.items.length === 0 && <p>{t("noFarms")}</p>}
            {c.farmData && c.farmData.items.length < c.farmData.total && <Button variant="ghost" disabled={locked} onClick={() => void c.loadFarms(c.farmData!.page + 1)}>{t("moreFarms")}</Button>}
            <fieldset className="grid gap-2 sm:grid-cols-2"><legend className="mb-2 text-sm font-semibold">{t("categories")}</legend>{categories.filter((cat) => c.caps!.personalization.categories.includes(cat)).map((category) => <Checkbox key={category} label={t(`category.${category}`)} disabled={locked} checked={contextSelected.includes(category)} onChange={(e) => { c.setSelected(e.target.checked ? [...c.selected, category] : c.selected.filter((v) => v !== category)); c.setContextConsent(false); c.setWeatherConsent(false); }} />)}</fieldset>
            <p className="text-sm leading-relaxed text-muted-foreground">{t("contextDisclosure")}</p>
            <Checkbox label={t("contextConsent")} checked={c.contextConsent} disabled={c.busy} onChange={(e) => c.setContextConsent(e.target.checked)} />
            {contextSelected.includes("WEATHER") && <Checkbox label={t("weatherConsent")} checked={c.weatherConsent} disabled={c.busy} onChange={(e) => c.setWeatherConsent(e.target.checked)} />}
            <Button variant="outline" onClick={() => void c.previewContext()} disabled={locked || !c.contextConsent || !c.farmId || !c.selected.length || !c.message.trim() || (c.selected.includes("WEATHER") && !c.weatherConsent)}>{t("preview")}</Button>
          </fieldset>}
          {c.preview && <section className="my-4 grid gap-3" aria-label={t("previewTitle")}><h2 className="font-semibold">{t("previewTitle")}</h2><p className="text-sm">{t("previewHint")}</p>{Date.parse(c.preview.expiresAt) > c.now && c.preview.facts.map((f) => <p lang={c.preview!.language} key={f.id}>{f.text}</p>)}<ContextDetails context={c.preview} locale={locale} now={c.now} /></section>}
          <VoiceComposer voice={voice} locale={locale} draft={c.speechDraft} message={c.message} locked={formLocked} now={c.now} onDraft={c.receiveSpeech} onClear={c.clearSpeech} onBusy={c.setVoiceBusy} />
          <div className="my-4"><Textarea label={t("question")} id="saathi-question" rows={3} maxLength={1500} value={c.pending?.payload.message ?? c.message} readOnly={locked || Boolean(c.speechDraft?.confirmed)} disabled={!c.canChat} lang={conversationLanguage} placeholder={t("placeholder")} onChange={(e) => c.setMessage(e.target.value)} aria-describedby={c.speechDraft ? "saathi-length saathi-voice-status" : "saathi-length"} /><p id="saathi-length" className="mt-1 text-sm text-muted-foreground">{t("characters", { count: (c.pending?.payload.message ?? c.message).length })}</p></div>
          <div className="grid gap-3 border-t border-border pt-4 text-sm"><p>{c.caps.provider ? t("provider", { provider: c.caps.provider }) : t("providerNone")}</p><p className="text-muted-foreground">{t("processing")}</p>{c.caps.retentionDays !== null && <p className="text-muted-foreground">{t("retention", { days: c.caps.retentionDays })}</p>}
            {!c.current && <Checkbox label={t("storageConsent")} checked={c.storageConsent} disabled={c.busy || !c.canChat} onChange={(e) => c.setStorageConsent(e.target.checked)} />}
            <Checkbox label={t("providerConsent")} checked={c.providerConsent} disabled={c.busy || !c.canChat} onChange={(e) => c.setProviderConsent(e.target.checked)} />
            <p className="text-muted-foreground">{t("consentEach")}</p>
          </div>
          {c.pending && <div className="my-4 grid gap-2 text-sm"><p>{t("pendingHint")}</p><p className="text-muted-foreground">{t("retryHint")}</p><Button variant="ghost" disabled={c.busy} onClick={c.discard}>{t("discard")}</Button><p className="text-muted-foreground">{t("discardHint")}</p></div>}
          <Button className="mt-4 w-full sm:w-auto" type="submit" loading={c.busy} disabled={!c.canSend}><Send size={18} aria-hidden />{t(c.pending ? "retry" : "send")}</Button>
        </form>}
        <p aria-live="polite" className="sr-only">{c.busy ? t("sending") : c.current?.turns.length ? t("responseReady") : ""}</p>
      </div>
    </div>}
    {!c.loading && !c.caps && c.failure && <div role="alert" className={panel}><p>{t(`error.${c.failure.key}`)}</p><Button className="mt-3" onClick={() => void c.initialize()}>{t("retry")}</Button></div>}
  </DashboardLayout>;
}
