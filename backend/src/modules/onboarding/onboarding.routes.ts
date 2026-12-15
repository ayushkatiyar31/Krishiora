import type { AuthConfig } from "../../config/auth.ts";
import { browserRouter, requireAuth } from "../auth/auth.routes.ts";
import { auditDenial, limit } from "../auth/security.ts";
import { AppError } from "../../utils/errors.ts";
import { selectRole } from "./onboarding.service.ts";
import { parseRole } from "./onboarding.validation.ts";

export function onboardingRoutes(origin: string, c: AuthConfig) {
  const router = browserRouter(origin, ["/select-role"]);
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
