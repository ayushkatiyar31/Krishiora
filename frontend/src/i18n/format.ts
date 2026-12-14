import { regionalLocales, type Locale } from "./locales";

export const indiaTimeZone = "Asia/Kolkata";

export function indianFormats(locale: Locale) {
  const region = regionalLocales[locale];
  const date = new Intl.DateTimeFormat(region, {
    dateStyle: "long",
    timeZone: indiaTimeZone,
  });
  const time = new Intl.DateTimeFormat(region, {
    timeStyle: "short",
    timeZone: indiaTimeZone,
  });
  const number = new Intl.NumberFormat(region);
  const rupees = new Intl.NumberFormat(region, {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  const percent = new Intl.NumberFormat(region, {
    style: "percent",
    maximumFractionDigits: 2,
  });
  const relative = new Intl.RelativeTimeFormat(region, { numeric: "auto" });
  return {
    number: number.format,
    rupees: rupees.format,
    date: date.format,
    time: time.format,
    percent: percent.format,
    relative: (value: number, unit: Intl.RelativeTimeFormatUnit = "day") =>
      relative.format(value, unit),
  };
}
