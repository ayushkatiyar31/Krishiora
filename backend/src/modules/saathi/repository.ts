import mongoose, { Types } from "mongoose";
import { SaathiConversation, SaathiOperation } from "./model.ts";
import { AppError } from "../../utils/errors.ts";
import { UserModel } from "../users/user.model.ts";
import type { Answer, Usage } from "./types.ts";
import { encrypt, decrypt } from "./privacy.ts";
import type { SaathiConfig } from "../../config/saathi.ts";
import { TtsAudio } from "../tts/model.ts";
export const consentVersion = "saathi-privacy-1";
type Conversation = InstanceType<typeof SaathiConversation>;
export function scope(owner: string, id: string) { return { _id: id, owner, expiresAt: { $gt: new Date() } }; }
export async function createConversation(owner: string, language: "hi" | "en", c: SaathiConfig) {
  const conversation = await SaathiConversation.create({ owner, language, consentVersion, expiresAt: new Date(Date.now() + c.retentionDays * 86400000) });
  return metadata(conversation);
}
function metadata(conversation: Conversation) {
  return { id: String(conversation._id), language: conversation.language, version: conversation.version, createdAt: conversation.createdAt, expiresAt: conversation.expiresAt, turnCount: conversation.turns.length };
}
export function turnView(conversation: Conversation, turn: Conversation["turns"][number], key: string) {
  const context = `${conversation.owner}:${conversation._id}`;
  try {
    return { requestId: turn.requestId, message: decrypt(turn.input, key, context), response: JSON.parse(decrypt(turn.output, key, context)) as Answer,
      usage: turn.inputTokens === null || turn.outputTokens === null ? null : { inputTokens: turn.inputTokens, outputTokens: turn.outputTokens }, createdAt: turn.createdAt };
  } catch { throw new AppError("SAATHI_STORAGE_UNAVAILABLE"); }
}
export async function readConversation(owner: string, id: string, key: string) {
  const conversation = await SaathiConversation.findOne(scope(owner, id)).exec();
  if (!conversation) throw new AppError("SAATHI_CONVERSATION_NOT_FOUND");
  return { ...metadata(conversation), turns: conversation.turns.map((turn) => turnView(conversation, turn, key)) };
}
export async function listConversations(owner: string, page: number) {
  const filter = { owner, expiresAt: { $gt: new Date() } };
  const [items, total] = await Promise.all([
    SaathiConversation.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * 20).limit(20).exec(),
    SaathiConversation.countDocuments(filter),
  ]);
  return { items: items.map(metadata), total, page, pageSize: 20 };
}
export async function deleteConversation(owner: string, id: string) {
  // In-flight completions must match this document; deletion prevents late writes/recreation.
  await SaathiConversation.deleteOne({ _id: id, owner });
  await TtsAudio.deleteMany({ conversationId: id, owner });
}
export async function confirmProcessingConsent(owner: string, id: string, lease: string) {
  const conversation = await SaathiConversation.findOne(scope(owner, id)).select("lease leaseUntil consentVersion").maxTimeMS(2000).lean().exec();
  if (!conversation) throw new AppError("SAATHI_CONVERSATION_NOT_FOUND");
  if (conversation.consentVersion !== consentVersion) throw new AppError("SAATHI_CONSENT_REQUIRED");
  if (conversation.lease !== lease || !conversation.leaseUntil || conversation.leaseUntil.getTime() <= Date.now()) throw new AppError("SAATHI_REQUEST_CONFLICT");
}
export async function findOperation(owner: string, requestId: string) {
  return SaathiOperation.findOne({ owner, requestId, expiresAt: { $gt: new Date() } }).exec();
}
export async function reserveOperation(data: { owner: string; conversationId: string; requestId: string; fingerprint: string; provider: string; model: string; promptVersion: string }, c: SaathiConfig) {
  try { return await SaathiOperation.create({ ...data, status: "PROCESSING", expiresAt: new Date(Date.now() + c.retentionDays * 86400000) }); }
  catch (error) { if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) throw new AppError("SAATHI_REQUEST_CONFLICT"); throw error; }
}
export async function acquire(owner: string, id: string, lease: string, c: SaathiConfig) {
  const conversation = await SaathiConversation.findOneAndUpdate({ ...scope(owner, id), $or: [{ leaseUntil: null }, { leaseUntil: { $lte: new Date() } }] },
    { $set: { lease, leaseUntil: new Date(Date.now() + c.timeoutMs + 15000) } }, { returnDocument: "after" }).exec();
  if (!conversation) {
    if (!(await SaathiConversation.exists(scope(owner, id)))) throw new AppError("SAATHI_CONVERSATION_NOT_FOUND");
    throw new AppError("SAATHI_BUSY");
  }
  return conversation;
}
export async function release(owner: string, id: string, lease: string) {
  await SaathiConversation.updateOne({ ...scope(owner, id), lease }, { $set: { lease: null, leaseUntil: null } });
}
export async function failOperation(owner: string, requestId: string, errorCode: string, usage: Usage) {
  await SaathiOperation.updateOne({ owner, requestId, status: "PROCESSING" }, { $set: { status: "FAILED", errorCode, inputTokens: usage?.inputTokens ?? null, outputTokens: usage?.outputTokens ?? null } });
}
export async function complete(owner: string, id: string, lease: string, requestId: string, input: string, answer: Answer, usage: Usage, provider: string, model: string, c: SaathiConfig, commitGuard?: (session: mongoose.ClientSession) => Promise<void>) {
  const context = `${owner}:${id}`;
  const turn = { requestId, input: encrypt(input, c.storageKey, context), output: encrypt(JSON.stringify(answer), c.storageKey, context), inputTokens: usage?.inputTokens ?? null, outputTokens: usage?.outputTokens ?? null, provider, model, promptVersion: answer.promptVersion, createdAt: new Date() };
  await mongoose.connection.transaction(async (session) => {
    if (commitGuard) await commitGuard(session);
    const eligible = await UserModel.updateOne({ _id: new Types.ObjectId(owner), roles: ["FARMER"], accountStatus: "ACTIVE", onboardingCompleted: true, phoneVerifiedAt: { $type: "date" } }, { $currentDate: { updatedAt: true } }, { session });
    if (!eligible.matchedCount) throw new AppError("ACCESS_DENIED");
    const update = await SaathiConversation.updateOne({ ...scope(owner, id), lease, leaseUntil: { $gt: new Date() }, $expr: { $lt: [{ $size: "$turns" }, c.maxTurns] } }, { $push: { turns: turn }, $inc: { version: 1 }, $set: { lease: null, leaseUntil: null } }, { session });
    if (!update.modifiedCount) throw new AppError("SAATHI_REQUEST_CONFLICT");
    const operation = await SaathiOperation.updateOne({ owner, requestId, status: "PROCESSING" }, { $set: { status: "SUCCEEDED", inputTokens: usage?.inputTokens ?? null, outputTokens: usage?.outputTokens ?? null } }, { session });
    if (!operation.modifiedCount) throw new AppError("SAATHI_REQUEST_CONFLICT");
  });
  return { requestId, response: answer, usage, createdAt: turn.createdAt };
}
