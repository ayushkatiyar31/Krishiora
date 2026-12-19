function key(env: NodeJS.ProcessEnv, name: string) {
  const value = env[name];
  if (!value || !/^[a-f\d]{64}$/i.test(value) || new Set(value.toLowerCase()).size < 10 || /^(..+)\1+$/.test(value))
    throw new Error(`Generate 32 random bytes as hex for ${name}`);
  return Buffer.from(value, "hex");
}

export function readAdminAuthConfig(env: NodeJS.ProcessEnv) {
  const production = env.NODE_ENV === "production";
  const names = ["ADMIN_JWT_ACCESS_SECRET", "ADMIN_MFA_ENCRYPTION_KEY"];
  const configured = names.filter((name) => Boolean(env[name]?.trim()));
  if (!configured.length) {
    if (env.NODE_ENV === "production") throw new Error("Configure dedicated administrator authentication secrets.");
    return undefined;
  }
  if (configured.length !== names.length) throw new Error("Configure both dedicated administrator authentication secrets.");
  const signing = key(env, names[0]!);
  const encryption = key(env, names[1]!);
  if (signing.equals(encryption)) throw new Error("Administrator signing and MFA encryption keys must differ.");
  for (const name of ["JWT_ACCESS_SECRET", "OTP_HMAC_SECRET"]) {
    if (env[name] && (signing.equals(key(env, name)) || encryption.equals(key(env, name)))) throw new Error("Administrator keys must differ from ordinary authentication keys.");
  }
  const positive = (name: string, fallback: number, max: number) => {
    const raw = env[name] ?? String(fallback);
    if (!/^[1-9]\d*$/.test(raw) || Number(raw) > max) throw new Error(`Invalid ${name}`);
    return Number(raw);
  };
  return {
    production,
    signing,
    encryption,
    issuer: "krishiora",
    audience: "krishiora-admin",
    accessSeconds: positive("ADMIN_ACCESS_TTL_MINUTES", 10, 15) * 60,
    sessionMs: positive("ADMIN_SESSION_TTL_HOURS", 12, 24) * 3600000,
    loginIpLimit: positive("ADMIN_LOGIN_PER_IP_HOUR", 20, 100),
    loginAccountLimit: positive("ADMIN_LOGIN_PER_ACCOUNT_HOUR", 10, 50),
    refreshIpLimit: positive("ADMIN_REFRESH_PER_IP_HOUR", 60, 300),
    refreshSessionLimit: positive("ADMIN_REFRESH_PER_SESSION_HOUR", 10, 60),
    auditMs: positive("ADMIN_AUDIT_DAYS", 180, 365) * 86400000,
    totpIssuer: "Krishiora",
  };
}

export type AdminAuthConfig = NonNullable<ReturnType<typeof readAdminAuthConfig>>;
