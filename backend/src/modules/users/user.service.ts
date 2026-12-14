import * as repository from "./user.repository.ts";
import {
  normalizePhoneNumber,
  parsePendingUser,
  parseUserId,
} from "./user.validation.ts";

export async function createPendingUser(input: unknown) {
  return repository.insertPendingUser(parsePendingUser(input));
}

export async function findUserByPhoneNumber(input: unknown) {
  return repository.findByPhoneNumber(normalizePhoneNumber(input));
}

export async function findUserById(input: unknown) {
  return repository.findById(parseUserId(input));
}
