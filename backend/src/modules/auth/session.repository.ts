import type { Types } from "mongoose";
import { Session } from "./models.ts";

export type Stored = InstanceType<typeof Session>;
export function insert(input: {
  _id: string;
  userId: Types.ObjectId;
  scope: "regular" | "onboarding";
  authenticatedAt: Date;
  refreshDigest: string;
  expiresAt: Date;
}) {
  return Session.create({
    ...input,
    method: "SMS",
    lastActivityAt: input.authenticatedAt,
  });
}
export function byUser(sid: string, userId: string) {
  return Session.findOne({ _id: sid, userId });
}
export function byDigest(hash: string) {
  return Session.findOne({ $or: [{ refreshDigest: hash }, { history: hash }] });
}
export function replaceDigest(sid: string, hash: string, replacement: string) {
  const now = new Date();
  return Session.updateOne(
    { _id: sid, refreshDigest: hash, revokedAt: null, expiresAt: { $gt: now } },
    {
      $push: { history: hash },
      $set: { refreshDigest: replacement, lastActivityAt: now },
    },
  );
}
export function revoke(id: string, reason: string) {
  return Session.updateOne(
    { _id: id, revokedAt: null },
    { $set: { revokedAt: new Date(), reason } },
  );
}
export function revokeAll(userId: string) {
  return Session.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date(), reason: "logout_all" } },
  );
}
