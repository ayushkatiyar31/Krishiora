"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { RequireAccess, canViewDashboard } from "@/features/auth/access";
import { useSession } from "@/features/auth/session";
import { Button } from "@/components/ui/button";
import { TextInput, Select } from "@/components/ui/forms";
import { Alert, Badge, Card } from "@/components/ui/display";
import type { Locale } from "@/i18n/locales";
import type { Identity } from "@/services/auth";
import { Store, ShieldCheck } from "lucide-react";
import { DashboardLayout } from "./dashboard-layout";

type Props = { locale: Locale; language: string };

export function RetailerVerificationPage(props: Props) {
  return (
    <RequireAccess locale={props.locale} permission="retailer-profile:update:self">
      {(user) =>
        canViewDashboard(user, "RETAILER") ? (
          <Verification user={user} {...props} />
        ) : null
      }
    </RequireAccess>
  );
}

function Verification({ user, locale, language }: Props & { user: Identity }) {
  const t = useTranslations("auth");
  const { store } = useSession(true);
  const [status, setStatus] = useState("UNVERIFIED");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [reviewNote, setReviewNote] = useState<string | null>(null);
  const [legalName, setLegalName] = useState(user.fullName ?? "");
  const [registrationNumber, setRegistrationNumber] = useState("");
  const [gstNumber, setGSTNumber] = useState("");
  const [licenceType, setLicenceType] = useState("GENERAL");
  const [licenceNumber, setLicenceNumber] = useState("");
  const [authority, setAuthority] = useState("");
  const [licenceState, setLicenceState] = useState("");
  const [expiry, setExpiry] = useState("");
  const [documents, setDocuments] = useState<{ kind: "BUSINESS_REGISTRATION" | "LICENCE"; filename: string; mimeType: "application/pdf" | "image/jpeg" | "image/png"; data: string }[]>([]);

  useEffect(() => {
    store.readRetailerVerification().then((result) => {
      setStatus(result.status);
      setReviewNote(result.reviewNote ?? null);
      if (result.legalName) setLegalName(result.legalName);
      if (result.registrationNumber) setRegistrationNumber(result.registrationNumber);
      if (result.gstNumber) setGSTNumber(result.gstNumber);
    }).catch((e) => setError(e instanceof Error ? e.message : "UNAVAILABLE"));
  }, [store]);

  async function readFile(file: File | undefined, kind: "BUSINESS_REGISTRATION" | "LICENCE") {
    if (!file) return;
    const mime = file.type as "application/pdf" | "image/jpeg" | "image/png";
    if (!["application/pdf", "image/jpeg", "image/png"].includes(mime) || file.size > 5_000_000) {
      setError(t("verificationFileInvalid"));
      return;
    }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",", 2)[1] ?? "");
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
    setDocuments((current) => [...current.filter((d) => d.kind !== kind), { kind, filename: file.name, mimeType: mime, data }]);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    const licenceStarted = [licenceNumber, authority, licenceState, expiry].some(Boolean);
    if (licenceStarted && [licenceNumber, authority, licenceState, expiry].some((v) => !v)) {
      setError(t("verificationLicenceIncomplete"));
      return;
    }
    if (!documents.some((d) => d.kind === "BUSINESS_REGISTRATION")) {
      setError(t("verificationDocumentRequired"));
      return;
    }
    setPending(true);
    try {
      await store.submitRetailerVerification({
        legalName,
        ...(registrationNumber ? { registrationNumber } : {}),
        ...(gstNumber ? { gstNumber } : {}),
        licences: licenceStarted ? [{ type: licenceType as "GENERAL", number: licenceNumber, authority, state: licenceState, expiry }] : [],
        documents,
      });
      setStatus("PENDING");
    } catch (e) {
      setError(e instanceof Error ? e.message : "UNAVAILABLE");
    } finally {
      setPending(false);
    }
  }

  const locked = status === "PENDING" || status === "VERIFIED";
  const root = "/" + locale + "/retailer";
  return (
    <DashboardLayout locale={locale} language={language} navigationLabel={t("shopDashboard")} links={[
      { href: root + "/dashboard", label: t("shopDashboard"), icon: Store },
      { href: root + "/verification", label: t("verificationTitle"), icon: ShieldCheck },
    ]}>
      <main className="grid gap-6">
        <header>
          <h1 className="page-title">{t("verificationTitle")}</h1>
          <p className="secondary-copy mt-2">{t("verificationIntro")}</p>
        </header>
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="card-title">{t("verificationStatus")}</h2>
            <Badge>{status === "PENDING" ? t("verificationStatus_PENDING") : status === "NEEDS_RESUBMISSION" ? t("verificationStatus_NEEDS_RESUBMISSION") : status === "REJECTED" ? t("verificationStatus_REJECTED") : status === "VERIFIED" ? t("verificationStatus_VERIFIED") : t("verificationStatus_UNVERIFIED")}</Badge>
          </div>
          {reviewNote && <p className="mt-3">{reviewNote}</p>}
        </Card>
        {error && <Alert tone="error">{t("UNAVAILABLE")}: {error}</Alert>}
        {locked ? (
          <Alert>{status === "VERIFIED" ? t("verificationVerified") : t("verificationPendingNote")}</Alert>
        ) : (
          <form onSubmit={submit} className="grid gap-5 rounded-panel border border-border bg-card p-5 sm:p-6">
            <TextInput label={t("verificationLegalName")} value={legalName} onChange={(e) => setLegalName(e.target.value)} required />
            <div className="grid gap-5 sm:grid-cols-2">
              <TextInput label={t("verificationRegistration")} value={registrationNumber} onChange={(e) => setRegistrationNumber(e.target.value)} />
              <TextInput label={t("verificationGST")} value={gstNumber} onChange={(e) => setGSTNumber(e.target.value)} />
            </div>
            <h2 className="card-title">{t("verificationLicence")}</h2>
            <div className="grid gap-5 sm:grid-cols-2">
              <Select label={t("verificationLicenceType")} value={licenceType} onChange={(e) => setLicenceType(e.target.value)}>
                {["PESTICIDE", "FERTILIZER", "SEEDS", "GENERAL", "OTHER"].map((type) => <option key={type} value={type}>{type === "PESTICIDE" ? t("verificationLicence_PESTICIDE") : type === "FERTILIZER" ? t("verificationLicence_FERTILIZER") : type === "SEEDS" ? t("verificationLicence_SEEDS") : type === "GENERAL" ? t("verificationLicence_GENERAL") : t("verificationLicence_OTHER")}</option>)}
              </Select>
              <TextInput label={t("verificationLicenceNumber")} value={licenceNumber} onChange={(e) => setLicenceNumber(e.target.value)} />
              <TextInput label={t("verificationAuthority")} value={authority} onChange={(e) => setAuthority(e.target.value)} />
              <TextInput label={t("verificationLicenceState")} value={licenceState} onChange={(e) => setLicenceState(e.target.value)} />
              <label className="field-label">
                {t("verificationExpiry")}
                <input className="mt-2 block w-full rounded-control border border-input px-3 py-3" type="date" value={expiry} onChange={(e) => setExpiry(e.target.value)} />
              </label>
            </div>
            <div className="grid gap-4">
              <label className="field-label">{t("verificationBusinessDocument")}<input className="mt-2 block w-full" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => void readFile(e.target.files?.[0], "BUSINESS_REGISTRATION")} /></label>
              <label className="field-label">{t("verificationLicenceDocument")}<input className="mt-2 block w-full" type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" onChange={(e) => void readFile(e.target.files?.[0], "LICENCE")} /></label>
            </div>
            <p className="caption">{t("verificationPrivacy")}</p>
            <Button type="submit" loading={pending} mobileFull>{t("verificationSubmit")}</Button>
          </form>
        )}
      </main>
    </DashboardLayout>
  );
}
