import en from "../../../messages/home/en.json";
import hi from "../../../messages/home/hi.json";

export type HomeContent = typeof hi;
export const home = { hi, en } satisfies Record<"hi" | "en", HomeContent>;
