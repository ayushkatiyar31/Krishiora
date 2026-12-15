"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  ArrowRight,
  LockKeyhole,
  MessageSquareText,
  Smartphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextInput, PhoneInput } from "@/components/ui/forms";
import { LanguageSwitcher } from "@/components/language-switcher";
import { audienceHint } from "./audience";
import type { Locale } from "@/i18n/locales";
import { AuthError, mask, normalizePhone } from "@/services/auth";
import { useSession } from "./session";

const messages = [
  "INVALID_PHONE_NUMBER",
  "INVALID_OTP",
  "OTP_EXPIRED",
  "OTP_ATTEMPTS_EXCEEDED",
  "OTP_RESEND_COOLDOWN",
  "RATE_LIMIT_EXCEEDED",
  "SMS_DELIVERY_FAILED",
  "SMS_PROVIDER_UNAVAILABLE",
  "ACCOUNT_SUSPENDED",
  "SMS_AUTH_NOT_ALLOWED",
  "TIMEOUT",
  "NETWORK",
] as const;
export function Login({
  locale,
  labels,
  language,
  expired,
}: {
  locale: Locale;
  labels: Record<Locale, string>;
  language: string;
  expired: boolean;
}) {
  const { store } = useSession();
  const router = useRouter();
  const query = useSearchParams();
  const t = useTranslations("auth");
  const [phone, setPhone] = useState(() => store.draft?.phone ?? "");
  const [challenge, setChallenge] = useState(() => store.draft?.challenge);
  const [retryAt, setRetry] = useState(() => store.draft?.retryAt ?? 0);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<
    (typeof messages)[number] | "" | "FORMAT" | "UNAVAILABLE"
  >("");
  const [resent, setResent] = useState(false);
  const [busy, setBusy] = useState<"send" | "verify" | "switch" | null>(null);
  const locked = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  const mobile = useRef<HTMLInputElement>(null);
  useEffect(() => {
    function clearCode() {
      if (input.current) input.current.value = "";
    }
    window.addEventListener("pagehide", clearCode);
    return () => window.removeEventListener("pagehide", clearCode);
  }, []);
  const until = Math.max(
    retryAt,
    challenge ? Date.parse(challenge.resendAt) : 0,
  );
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  useEffect(() => {
    store.draft = undefined;
    if (challenge) input.current?.focus();
  }, [challenge, store]);
  useEffect(() => {
    if (!seconds) return;
    const timer = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  function change() {
    if (locked.current) return;
    setChallenge(undefined);
    setError("");
    setPhone("");
    setRetry(0);
    setResent(false);
    requestAnimationFrame(() => mobile.current?.focus());
  }
  function switchLanguage(next: Locale) {
    if (locked.current) return;
    store.draft = { phone, challenge, retryAt };
    setBusy("switch");
    locked.current = true;
    router.replace("/" + next + "/login" + audienceHint());
  }
  async function submit(action: "send" | "verify") {
    if (locked.current || (action === "send" && seconds > 0)) return;
    const normalized = normalizePhone(phone);
    if (!normalized) {
      setError("INVALID_PHONE_NUMBER");
      mobile.current?.focus();
      return;
    }
    const code = input.current?.value ?? "";
    if (action === "verify" && !/^\d{6}$/.test(code)) {
      setError("FORMAT");
      input.current?.focus();
      return;
    }
    locked.current = true;
    setBusy(action);
    setError("");
    setResent(false);
    try {
      if (action === "send") {
        const replacement = await store.send(normalized, locale);
        setPhone(normalized.slice(3));
        setChallenge(replacement);
        setRetry(0);
        setNow(Date.now());
        setResent(!!challenge);
      } else if (challenge) {
        await store.verify(normalized, challenge.challengeId, code);
      }
    } catch (e) {
      const issue = e instanceof AuthError ? e : new AuthError("UNAVAILABLE");
      setError(messages.find((key) => key === issue.message) ?? "UNAVAILABLE");
      if (issue.retry) {
        const now = Date.now();
        setNow(now);
        setRetry(now + issue.retry * 1000);
      }
      if (
        challenge &&
        action === "send" &&
        issue.message === "SMS_DELIVERY_FAILED"
      )
        setChallenge(undefined);
      requestAnimationFrame(() => (input.current ?? mobile.current)?.focus());
    } finally {
      if (input.current) input.current.value = "";
      locked.current = false;
      setBusy(null);
    }
  }
  const wait = seconds ? t("wait", { seconds }) : "";
  return (
    <section className="grid min-w-0 content-center gap-6 p-5 sm:p-10 lg:min-h-[32rem]">
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-secondary p-3 text-primary">
          {challenge ? (
            <MessageSquareText aria-hidden />
          ) : (
            <Smartphone aria-hidden />
          )}
        </span>
        <LanguageSwitcher
          value={locale}
          labels={labels}
          label={language}
          onSwitch={switchLanguage}
        />
      </div>
      <div>
        <h1 className="section-title font-bold">
          {t(challenge ? "codeTitle" : "welcome")}
        </h1>
        <p className="secondary-copy mt-2">
          {challenge ? (
            <>
              {t("sent")}{" "}
              <strong className="whitespace-nowrap text-foreground">
                {mask(normalizePhone(phone))}
              </strong>
            </>
          ) : (
            t("intro")
          )}
        </p>
        {!challenge && (expired || query.get("expired") === "1") && (
          <p role="status" className="mt-2">
            {t("expired")}
          </p>
        )}
        {resent && <p role="status">{t("resent")}</p>}
      </div>
      <form
        className="grid min-w-0 gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void submit(challenge ? "verify" : "send");
        }}
      >
        {challenge ? (
          <TextInput
            key={challenge.challengeId}
            ref={input}
            label={t("otp")}
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            readOnly={!!busy}
            error={error ? t(error) : undefined}
            className="text-center text-2xl tracking-[0.28em] tabular-nums"
            onChange={() => setError("")}
          />
        ) : (
          <PhoneInput
            ref={mobile}
            label={t("phone")}
            maxLength={40}
            autoComplete="tel-national"
            inputMode="numeric"
            value={phone}
            readOnly={!!busy}
            required
            error={error ? t(error) : undefined}
            className="text-lg tracking-wide"
            onChange={(e) => {
              setPhone(e.target.value.replace(/^\+91[ -]?/, ""));
              setError("");
              setRetry(0);
            }}
          />
        )}
        <Button
          size="lg"
          type="submit"
          disabled={
            !!busy ||
            (!challenge && seconds > 0) ||
            (!!challenge && error === "RATE_LIMIT_EXCEEDED" && seconds > 0)
          }
          loading={busy === (challenge ? "verify" : "send")}
        >
          {t(challenge ? "verify" : "send")}
          <ArrowRight aria-hidden />
        </Button>
        {challenge ? (
          <div className="grid gap-1 text-center">
            {seconds > 0 ? (
              <p className="caption py-3 tabular-nums">{wait}</p>
            ) : (
              <Button
                variant="secondary"
                disabled={!!busy}
                loading={busy === "send"}
                onClick={() => submit("send")}
              >
                {t("resend")}
              </Button>
            )}
            <Button variant="ghost" disabled={!!busy} onClick={change}>
              {t("change")}
            </Button>
          </div>
        ) : (
          <>
            {wait && <p className="caption">{wait}</p>}
            <p className="caption flex items-start gap-2">
              <LockKeyhole aria-hidden size={17} className="mt-0.5 shrink-0" />
              {t("privacy")}
            </p>
          </>
        )}
      </form>
    </section>
  );
}
