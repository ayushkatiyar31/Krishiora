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
import { parseRetailer } from "./retailer.validation.ts";
import { readRetailer, saveRetailer } from "./retailer.repository.ts";
import type { RequestHandler } from "express";

export function onboardingRoutes(origin: string, c: AuthConfig) {
  const paths = ["/farmer", "/retailer"];
  const router = browserRouter(
    origin,
    ["/select-role", ...paths],
    paths,
    paths,
  );
  for (const { path, read, save, grants } of [
    {
      path: "/farmer",
      read: readProfile,
      save: (id: string, body: unknown, update: boolean) =>
        saveProfile(id, parseProfile(body, update)),
      grants: [
        permissions.readFarmer,
        permissions.createFarmer,
        permissions.updateFarmer,
      ],
    },
    {
      path: "/retailer",
      read: readRetailer,
      save: (id: string, body: unknown, update: boolean) =>
        saveRetailer(id, parseRetailer(body, update)),
      grants: [
        permissions.readRetailer,
        permissions.createRetailer,
        permissions.updateRetailer,
      ],
    },
  ] as const) {
    router.get(
      path,
      requireAuth(c),
      requirePermission(grants[0]),
      async (req, res) => {
        res.json(await read(req.identity!.id));
      },
    );
    const write: RequestHandler = async (req, res) => {
      const user = req.identity!;
      await limit(c, path.slice(1) + "-profile", user.id, 30);
      await save(user.id, req.body, req.method === "PUT");
      res.sendStatus(204);
    };
    router.post(path, requireAuth(c), requirePermission(grants[1]), write);
    router.put(path, requireAuth(c), requirePermission(grants[2]), write);
  }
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
