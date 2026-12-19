import { type RequestHandler, type Request, type Response } from "express";
import { parse } from "cookie";
import type { AdminAuthConfig } from "../../config/admin-auth.ts";
import type { AuthConfig } from "../../config/auth.ts";
import { AppError } from "../../utils/errors.ts";
import { browserRouter } from "../auth/auth.routes.ts";
import { limit } from "../auth/security.ts";
import { auditAdminDenial, authenticateAdmin, changeAdminPassword, listAdminSessions, loginAdmin, logoutAdmin, recordAdminAudit, revokeAdminSession, revokeAllAdminSessions, rotateAdmin, type AdminIdentity } from "./admin.service.ts";

declare module "express-serve-static-core" { interface Request { adminIdentity?: AdminIdentity } }
const paths = { kr_admin_access: "/api/v1", kr_admin_refresh: "/api/v1/admin-auth" };
const cookies = (req: Request) => parse(req.headers.cookie ?? "");
function setAdminCookies(res: Response, c: AdminAuthConfig, tokens?: { access: string; refresh: string; expiresAt: Date }) {
  for (const [name, path] of Object.entries(paths)) {
    const options = { httpOnly: true, secure: c.production, sameSite: "strict" as const, path };
    if (!tokens) res.clearCookie(name, options);
    else { const access = name === "kr_admin_access"; const remaining = Math.max(0, tokens.expiresAt.getTime() - Date.now()); res.cookie(name, access ? tokens.access : tokens.refresh, { ...options, maxAge: access ? Math.min(remaining, c.accessSeconds * 1000) : remaining }); }
  }
}
function fields(input: unknown, names: string[]) {
  if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input).some((key) => !names.includes(key))) throw new AppError("VALIDATION_FAILED");
  return input as Record<string, unknown>;
}
function sessionId(value: unknown) { if (typeof value !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value)) throw new AppError("VALIDATION_FAILED"); return value; }

export function adminAuthRoutes(origin: string, auth: AuthConfig, config: AdminAuthConfig) {
  const router = browserRouter(origin, ["/login", "/refresh", "/logout", "/logout-all", "/sessions/revoke", "/password"], ["/me", "/sessions"]);
  const noFields: RequestHandler = (req, _res, next) => { fields(req.body === undefined ? {} : req.body, []); next(); };
  const requireAdmin: RequestHandler = async (req, _res, next) => {
    try { req.adminIdentity = await authenticateAdmin(config, cookies(req).kr_admin_access); next(); }
    catch (error) { if (error instanceof AppError && (error.status === 401 || error.status === 403)) await auditAdminDenial(config, req.ip ?? "unknown"); throw error; }
  };
  router.post("/login", async (req, res) => {
    const body = fields(req.body, ["phoneNumber", "password", "totp"]);
    if (Object.keys(body).length !== 3) throw new AppError("VALIDATION_FAILED");
    const tokens = await loginAdmin(config, auth, { phoneNumber: body.phoneNumber, password: body.password, totp: body.totp }, req.ip ?? "unknown");
    setAdminCookies(res, config, tokens); res.json({ user: tokens.user });
  });
  router.post("/refresh", noFields, async (req, res) => { const tokens = await rotateAdmin(config, auth, cookies(req).kr_admin_refresh, req.ip ?? "unknown"); setAdminCookies(res, config, tokens); res.sendStatus(204); });
  router.post("/logout", noFields, async (req, res) => { const c = cookies(req); await logoutAdmin(config, c.kr_admin_access, c.kr_admin_refresh, req.ip ?? "unknown"); setAdminCookies(res, config); res.sendStatus(204); });
  router.get("/me", requireAdmin, (req, res) => res.json({ user: { id: req.adminIdentity!.id, fullName: req.adminIdentity!.fullName, preferredLanguage: req.adminIdentity!.preferredLanguage, role: "ADMIN" } }));
  router.get("/sessions", requireAdmin, async (req, res) => res.json({ items: await listAdminSessions(req.adminIdentity!.id, req.adminIdentity!.sessionId) }));
  router.post("/sessions/revoke", requireAdmin, async (req, res) => { const body = fields(req.body, ["sessionId"]); await revokeAdminSession(sessionId(body.sessionId), req.adminIdentity!, config, req.ip ?? "unknown"); res.sendStatus(204); });
  router.post("/logout-all", noFields, requireAdmin, async (req, res) => { await revokeAllAdminSessions(req.adminIdentity!, config, req.ip ?? "unknown"); setAdminCookies(res, config); res.sendStatus(204); });
  router.post("/password", requireAdmin, async (req, res) => {
    const body = fields(req.body, ["currentPassword", "newPassword", "totp"]);
    if (Object.keys(body).length !== 3) throw new AppError("VALIDATION_FAILED");
    await limit(auth, "admin-password-change", req.adminIdentity!.id, config.loginAccountLimit);
    await limit(auth, "admin-password-ip", req.ip ?? "unknown", config.loginIpLimit);
    await changeAdminPassword({ identity: req.adminIdentity!, currentPassword: body.currentPassword, newPassword: body.newPassword, totp: body.totp }, config, req.ip ?? "unknown");
    setAdminCookies(res, config); res.sendStatus(204);
  });
  router.use((error: unknown, _req: Request, _res: Response, next: (error?: unknown) => void) => {
    if (error instanceof AppError && error.status === 429) void recordAdminAudit(config, "ADMIN_RATE_LIMITED", null, _req.ip ?? "unknown").catch(() => undefined);
    next(error);
  });
  return router;
}
