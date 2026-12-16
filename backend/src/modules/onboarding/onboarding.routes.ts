import type { AuthConfig } from "../../config/auth.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { auditDenial, limit } from "../auth/security.ts";
import { AppError } from "../../utils/errors.ts";
import { selectRole } from "./onboarding.service.ts";
import { parseRole } from "./onboarding.validation.ts";
import { requirePermission } from "../../middleware/authorization.ts";
import { permissions } from "../authorization/policy.ts";
import { readProfile, saveProfile } from "./farmer.repository.ts";
import { parseProfile } from "./farmer.validation.ts";
import type { RequestHandler } from "express";

export function onboardingRoutes(origin: string, c: AuthConfig) {
  const path = "/farmer";
  const router = browserRouter(origin, ["/select-role", path], [path], [path]);
  router.get(
    path,
    requireAuth(c),
    requirePermission(permissions.readFarmer),
    async (req, res) => {
      res.json(await readProfile(req.identity!.id));
    },
  );
  const write: RequestHandler = async (req, res) => {
    const user = req.identity!;
    await limit(c, "farmer-profile", user.id, 30);
    await saveProfile(user.id, parseProfile(req.body, req.method === "PUT"));
    res.sendStatus(204);
  };
  router.post(
    path,
    requireAuth(c),
    requirePermission(permissions.createFarmer),
    write,
  );
  router.put(
    path,
    requireAuth(c),
    requirePermission(permissions.updateFarmer),
    write,
  );
  router.post("/select-role", requireAuth(c), async (req, res) => {
    const user = req.identity!;
    try {
      await limit(c, "role-selection", user.id, 20);
      await selectRole(c, user, parseRole(req.body));
    } catch (error) {
      if (error instanceof AppError && error.status < 500)
        await auditDenial(c, "ROLE_SELECTION_DENIED", user.id);
      throw error;
    }
    res.sendStatus(204);
  });
  return router;
}
