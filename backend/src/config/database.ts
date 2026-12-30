import mongoose from "mongoose";
import {CropBudget,BudgetScenario,BudgetEvent} from "../modules/profit/budget.model.ts";
import { FinancialRecord, FinancialAudit } from "../modules/profit/model.ts";
import { initActivities } from "../modules/farms/activity.model.ts";
import { initCrops } from "../modules/farms/crop.model.ts";
import { ParcelRecord } from "../modules/farms/records.model.ts";
import { Farm, LandParcel } from "../modules/farms/farm.model.ts";
import { RetailerProfile } from "../modules/onboarding/retailer.model.ts";
import { RetailerShop } from "../modules/onboarding/retailer-shop.model.ts";
import { FarmerProfile } from "../modules/onboarding/farmer.model.ts";
import { createAuthIndexes } from "../modules/auth/models.ts";
import { UserModel } from "../modules/users/user.model.ts";
import { AppError } from "../utils/errors.ts";
import { MandiPrice } from "../modules/markets/market.model.ts";
import { FarmerAlert } from "../modules/alerts/alert.model.ts";
import { SaathiConversation, SaathiOperation } from "../modules/saathi/model.ts";
import { KnowledgeSource, KnowledgeHead, KnowledgeDocument, KnowledgeChunk } from "../modules/rag/model.ts";
import { CropHealthImage } from "../modules/crop-health/model.ts";
import { CropHealthAssessment } from "../modules/crop-health/assessment.model.ts";
import { SpeechDraft } from "../modules/speech/model.ts";
import { TtsAudio } from "../modules/tts/model.ts";
import { initTwins } from "../modules/twins/model.ts";

const connection = mongoose.connection;
let startup: Promise<void> | undefined;
let initialized = false;
let probe: Promise<boolean> | undefined;

connection.on("disconnected", () => console.warn("Database disconnected"));
connection.on("reconnected", () => console.info("Database reconnected"));
connection.on("error", () => console.error("Database connection error"));

async function hasPhoneIndex() {
  const indexes = await UserModel.collection
    .listIndexes({ timeoutMS: 1500 })
    .toArray();
  return indexes.some(
    (index) =>
      index.unique === true &&
      index.key.phoneNumber === 1 &&
      Object.keys(index.key).length === 1 &&
      !index.partialFilterExpression &&
      !index.sparse,
  );
}

async function open(uri: string) {
  try {
    await mongoose.connect(uri, {
      autoCreate: false,
      autoIndex: false,
      serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 5000,
      socketTimeoutMS: 15000,
      heartbeatFrequencyMS: 2000,
      maxPoolSize: 10,
    });
  } catch {
    throw new AppError("DATABASE_UNAVAILABLE");
  }
  try {
    // Never sync or drop indexes. Accept an equivalent index with a custom name.
    const exists = await connection
      .db!.listCollections({ name: UserModel.collection.name })
      .hasNext();
    if (!exists || !(await hasPhoneIndex())) await UserModel.createIndexes();
    if (!(await hasPhoneIndex())) throw new AppError("DATABASE_INDEX_ERROR");
    await createAuthIndexes();
    await FarmerProfile.createIndexes();
    await RetailerProfile.createIndexes();
    await RetailerShop.createIndexes();
    await Farm.createIndexes();
    await LandParcel.createIndexes();
    await ParcelRecord.createIndexes();
    await initCrops();
    await initActivities();
    await FinancialRecord.createIndexes();
    await FinancialAudit.createIndexes();
    await CropBudget.createIndexes();
    await BudgetScenario.createIndexes();
    await BudgetEvent.createIndexes();
    await MandiPrice.createIndexes();
    await FarmerAlert.createIndexes();
    await SaathiConversation.createIndexes();
    await SaathiOperation.createIndexes();
    await KnowledgeSource.createIndexes();
    await KnowledgeHead.createIndexes();
    await KnowledgeDocument.createIndexes();
    await KnowledgeChunk.createIndexes();
    await CropHealthImage.createIndexes();
    await CropHealthAssessment.createIndexes();
    await SpeechDraft.createIndexes();
    await TtsAudio.createIndexes();
    await initTwins();
    initialized = true;
  } catch {
    throw new AppError("DATABASE_INDEX_ERROR");
  }
}

export function connectDatabase(uri: string) {
  startup ??= open(uri).catch(async (error) => {
    await mongoose
      .disconnect()
      .catch(() => console.error("Database cleanup failed"));
    startup = undefined;
    throw error;
  });
  return startup;
}

async function check() {
  if (!initialized || connection.readyState !== 1 || !connection.db)
    return false;
  try {
    await connection.db.command({ ping: 1 }, { timeoutMS: 1500 });
    return (
      (await hasPhoneIndex()) && initialized && connection.readyState === 1
    );
  } catch {
    return false;
  }
}

// Coalesce simultaneous probes, but never cache a successful probe across requests.
export async function isDatabaseReady() {
  probe ??= check().finally(() => {
    probe = undefined;
  });
  // Driver server selection can outlast the command timeout during an outage.
  // Keep sharing the underlying check while bounding each HTTP caller's wait.
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      probe,
      new Promise<false>((resolve) => {
        timer = setTimeout(() => resolve(false), 2000);
        timer.unref();
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

export async function requireDatabase() {
  if (!(await isDatabaseReady())) throw new AppError("DATABASE_UNAVAILABLE");
}

export async function disconnectDatabase() {
  initialized = false;
  await mongoose.disconnect();
  startup = undefined;
}
