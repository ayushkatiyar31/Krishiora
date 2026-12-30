import test from "node:test";
import assert from "node:assert/strict";
import { formatINR } from "../src/features/profit/money.ts";
test("INR formatting preserves paise, losses and Indian grouping without floating-point conversion", () => {
    for (const locale of ["hi", "en"]) {
        assert.equal(formatINR("1234567.01", locale, "Unknown"), "₹12,34,567.01");
        assert.equal(formatINR("-0.01", locale, "Unknown"), "−₹0.01");
        assert.equal(formatINR("9007199254740993.99", locale, "Unknown"), "₹9,00,71,99,25,47,40,993.99");
        assert.equal(formatINR("0.00", locale, "Unknown"), "₹0.00");
    }
});
test("missing or malformed financial values are never represented as a recorded zero", () => {
    for (const value of [undefined, null, "", "NaN", "Infinity", "1e8", "0", "1.000"])
        assert.equal(formatINR(value, "hi", "अनुपलब्ध"), "अनुपलब्ध");
});
