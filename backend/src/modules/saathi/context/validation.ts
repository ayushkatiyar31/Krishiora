import { AppError } from "../../../utils/errors.ts";
import { fields, id } from "../validation.ts";
import { categories, contextConsentVersion, type Category, type ContextRequest } from "./types.ts";
export function parseContext(value: unknown): ContextRequest {
  const data = fields(value, ["consent", "consentVersion", "categories", "farmId", "parcelId", "weatherConsent"]);
  if (data.consent !== true || data.consentVersion !== contextConsentVersion) throw new AppError("SAATHI_CONTEXT_CONSENT_REQUIRED");
  if (!Array.isArray(data.categories) || !data.categories.length || data.categories.length > categories.length || new Set(data.categories).size !== data.categories.length || data.categories.some((c) => !categories.includes(c as Category)) || (data.weatherConsent !== undefined && typeof data.weatherConsent !== "boolean") || (data.parcelId !== undefined && data.farmId === undefined)) throw new AppError("VALIDATION_FAILED");
  return { consent: true, consentVersion: contextConsentVersion, categories: [...data.categories] as Category[], ...(data.farmId === undefined ? {} : { farmId: id(data.farmId) }), ...(data.parcelId === undefined ? {} : { parcelId: id(data.parcelId) }), weatherConsent: data.weatherConsent === true };
}
const intent: Record<Category, RegExp> = {
  PROFILE: /profile|farmer details|प्रोफ़ाइल|प्रोफाइल|किसान विवरण/i,
  FARMS: /farm|parcel|land|area|खेत|ज़मीन|जमीन|रकबा|क्षेत्रफल/i,
  CROPS: /crop|cultivat|season|harvest|फसल|कटाई/i,
  SOIL: /soil|\bpH\b|carbon|nitrogen|phosphorus|potassium|मिट्टी|मृदा|कार्बन|नाइट्रोजन|फास्फोरस|पोटैशियम/i,
  IRRIGATION: /irrigat|water source|water availability|सिंचाई|पानी का स्रोत|पानी की उपलब्धता/i,
  ACTIVITIES: /activit|task|work|overdue|कार्य|काम|गतिविधि|देरी/i,
  WEATHER: /weather|rain|temperature|humidity|wind|मौसम|बारिश|वर्षा|तापमान|नमी|हवा/i,
  MANDI: /mandi|market|price|मंडी|बाज़ार|बाजार|भाव|कीमत/i,
  ALERTS: /alert|notice|notification|सूचना|अलर्ट|चेतावनी/i,
};
export function relevantCategories(query: string, permitted: Category[]): Category[] {
  if (/\b(?:overview|summary|summari[sz]e)\b|सारांश|संक्षेप/i.test(query)) return permitted;
  return permitted.filter((category) => intent[category].test(query.normalize("NFKC")));
}
