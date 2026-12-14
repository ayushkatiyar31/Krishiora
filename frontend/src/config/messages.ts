import en from "../../messages/en.json";
import hi from "../../messages/hi.json";

export const defaultLocale = "hi";
export const messages = { hi, en } satisfies Record<string, typeof hi>;
