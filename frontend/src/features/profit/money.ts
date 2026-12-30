/** Format server-provided decimal INR without converting money to floating point. */
export function formatINR(value: string | null | undefined, locale: "hi" | "en", unavailable: string) {
    if (value == null || !/^-?\d+\.\d{2}$/.test(value))
        return unavailable;
    const negative = value.startsWith("-");
    const [whole, fraction] = value.replace("-", "").split(".");
    return `${negative ? "−" : ""}₹${new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN").format(BigInt(whole!))}.${fraction}`;
}
