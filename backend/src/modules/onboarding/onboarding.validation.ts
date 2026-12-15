import { fields } from "../auth/auth.validation.ts";
import { AppError } from "../../utils/errors.ts";
import { publicRegistrationRoles } from "../users/user.types.ts";

export function parseRole(input: unknown) {
  const { role } = fields(input, ["role"]);
  const allowed = publicRegistrationRoles.find((value) => value === role);
  if (!allowed) throw new AppError("INVALID_ROLE_SELECTION");
  return allowed;
}
