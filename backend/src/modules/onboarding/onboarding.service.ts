import type { AuthConfig } from "../../config/auth.ts";
import { AppError } from "../../utils/errors.ts";
import type { Identity } from "../auth/session.service.ts";
import { audit } from "../auth/security.ts";
import { permissions } from "../authorization/policy.ts";
import { assignInitialRole, findById } from "../users/user.repository.ts";
import type { publicRegistrationRoles } from "../users/user.types.ts";

export async function selectRole(
  c: AuthConfig,
  user: Identity,
  role: (typeof publicRegistrationRoles)[number],
) {
  if (user.accountStatus !== "PENDING")
    throw new AppError("ACCOUNT_NOT_PENDING");
  if (user.roles.length) throw new AppError("ROLE_ALREADY_SELECTED");
  if (
    user.scope !== "onboarding" ||
    !user.permissions.includes(permissions.selectRole)
  )
    throw new AppError("ONBOARDING_NOT_ELIGIBLE");

  const result = await assignInitialRole(user.id, role);
  if (result.modifiedCount !== 1) {
    const current = await findById(user.id);
    throw new AppError(
      current?.roles.length
        ? "ROLE_ALREADY_SELECTED"
        : "ONBOARDING_NOT_ELIGIBLE",
    );
  }
  await audit(c, "ROLE_SELECTED");
}
