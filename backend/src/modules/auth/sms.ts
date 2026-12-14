import type { AuthConfig } from "../../config/auth.ts";
export type Sms = {
  phoneNumber: string;
  otp: string;
  language: "hi" | "en";
  message: string;
};
export interface SmsProvider {
  send(sms: Sms): Promise<{ accepted: boolean }>;
}
export function selectProvider(config: AuthConfig, injected?: SmsProvider) {
  if (injected && (!config.testSms || config.production))
    throw new Error("Test SMS disabled");
  return injected;
}
export function message(language: Sms["language"], otp: string) {
  return language === "hi"
    ? "कृषिओरा सत्यापन कोड " + otp + " है। इसे किसी के साथ साझा न करें।"
    : "Your Krishiora verification code is " + otp + ". Do not share it.";
}
