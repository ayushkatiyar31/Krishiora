import express, {
  Router,
  type RequestHandler,
  type Request,
  type Response,
  type ErrorRequestHandler,
} from "express";
import { parse } from "cookie";
import { requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { retailerStatus } from "../onboarding/retailer.repository.ts";
import type { AuthConfig } from "../../config/auth.ts";
import { requireDatabase } from "../../config/database.ts";
import { AppError } from "../../utils/errors.ts";
import { fields, parseRequest, parseVerification } from "./auth.validation.ts";
import { audit, limit } from "./security.ts";
import { selectProvider, type SmsProvider } from "./sms.ts";
import { requestOtp, verifyOtp } from "./otp.service.ts";
import {
  authenticate,
  login,
  logout,
  logoutAll,
  rotate,
  type Identity,
} from "./session.service.ts";

declare module "express-serve-static-core" {
  interface Request {
    identity?: Identity;
  }
}
const paths = { kr_access: "/api/v1", kr_refresh: "/api/v1/auth" };
function cookies(req: Request) {
  return parse(req.headers.cookie ?? "");
}
export function setCookies(
  res: Response,
  c: AuthConfig,
  tokens?: Awaited<ReturnType<typeof login>>,
) {
  for (const [name, path] of Object.entries(paths)) {
    const options = {
      httpOnly: true,
      secure: c.production,
      sameSite: "strict" as const,
      path,
    };
    if (!tokens) res.clearCookie(name, options);
    else {
      const access = name === "kr_access";
      const remaining = tokens.expiresAt.getTime() - Date.now();
      const maxAge = Math.max(
        0,
        access ? Math.min(remaining, c.accessSeconds * 1000) : remaining,
      );
      res.cookie(name, access ? tokens.access : tokens.refresh, {
        ...options,
        maxAge,
      });
    }
  }
}
export function requireAuth(c: AuthConfig): RequestHandler {
  return async (req, _res, next) => {
    req.identity = await authenticate(c, cookies(req).kr_access);
    next();
  };
}
export function browserRouter(
  origin: string,
  posts: string[],
  reads: string[] = [],
  puts: string[] = [],
  deferParsing = false,
) {
  const router = Router();
  router.use((req, res, next) => {
    res.set("Cache-Control", "no-store");
    const path = req.path.toLowerCase().replace(/\/$/, "");
    const matches = (patterns: string[]) =>
      patterns.some((pattern) => {
        if (!pattern.includes(":")) return pattern === path;
        const expression = pattern
          .split("/")
          .map((segment) =>
            segment.startsWith(":")
              ? "[^/]+"
              : segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          )
          .join("/");
        return new RegExp("^" + expression + "$").test(path);
      });
    const allowed = [
      ...(matches(reads) ? ["GET", "HEAD"] : []),
      ...(matches(posts) ? ["POST"] : []),
      ...(puts.includes(path) ? ["PUT"] : []),
    ];
    if (allowed.length && !allowed.includes(req.method)) {
      res.set("Allow", allowed.join(", "));
      throw new AppError("METHOD_NOT_ALLOWED");
    }
    const write = req.method === "POST" || req.method === "PUT";
    if (
      write &&
      (req.get("origin") !== origin || req.get("X-Krishiora-CSRF") !== "1")
    )
      throw new AppError("CSRF_REJECTED");
    // express.json skips unrecognized media types. Never treat a skipped
    // payload as an empty, valid refresh or logout request.
    const body =
      req.headers["transfer-encoding"] !== undefined ||
      Number(req.headers["content-length"]) > 0;
    if (body && !req.is("application/json"))
      throw new AppError("UNSUPPORTED_MEDIA_TYPE");
    if (body && !write) throw new AppError("VALIDATION_FAILED");
    next();
  });
  if (!deferParsing) router.use(express.json({ limit: "4kb", inflate: false }));
  router.use(async (_req, _res, next) => {
    await requireDatabase();
    next();
  });
  return router;
}
export function authRoutes(
  origin: string,
  c: AuthConfig,
  injected?: SmsProvider,
) {
  const sms = selectProvider(c, injected);
  const router = browserRouter(
    origin,
    ["/request-otp", "/verify-otp", "/refresh", "/logout", "/logout-all"],
    ["/me"],
  );
  const noFields: RequestHandler = (req, _res, next) => {
    fields(req.body === undefined ? {} : req.body, []);
    next();
  };
  const throttle =
    (kind: string, max: number): RequestHandler =>
    async (req, _res, next) => {
      await limit(c, kind, req.ip ?? "unknown", max);
      next();
    };
  router.post(
    "/request-otp",
    throttle("request", c.requestIp),
    async (req, res) => {
      res.json(await requestOtp(c, sms, parseRequest(req.body)));
    },
  );
  router.post(
    "/verify-otp",
    throttle("verify", c.verifyIp),
    async (req, res) => {
      const verified = await verifyOtp(c, parseVerification(req.body)).catch(
        async (error) => {
          await audit(c, "OTP_FAILED");
          throw error;
        },
      );
      setCookies(res, c, await login(c, verified));
      res.sendStatus(204);
    },
  );
  router.post(
    "/refresh",
    throttle("refresh", c.refreshIp),
    noFields,
    async (req, res) => {
      setCookies(res, c, await rotate(c, cookies(req).kr_refresh));
      res.sendStatus(204);
    },
  );
  router.get(
    "/me",
    requireAuth(c),
    requirePermission(permissions.readAccount),
    async (req, res) => {
      const user = req.identity!;
      const businessVerificationStatus = user.permissions.includes(
        permissions.readRetailer,
      )
        ? await retailerStatus(user.id)
        : undefined;
      res.json({ ...user, businessVerificationStatus });
    },
  );
  router.post("/logout", noFields, async (req, res) => {
    const { kr_access, kr_refresh } = cookies(req);
    await logout(c, kr_access, kr_refresh);
    setCookies(res, c);
    res.sendStatus(204);
  });
  router.post(
    "/logout-all",
    noFields,
    requireAuth(c),
    requirePermission(permissions.revokeSessions),
    async (req, res) => {
      await logoutAll(c, req.identity!.id);
      setCookies(res, c);
      res.sendStatus(204);
    },
  );
  const onError: ErrorRequestHandler = async (
    error: unknown,
    _req,
    _res,
    next,
  ) => {
    if (error instanceof AppError && error.status === 429)
      await audit(c, "THROTTLED");
    next(error);
  };
  router.use(onError);
  return router;
}
