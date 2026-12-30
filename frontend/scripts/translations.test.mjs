import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parse, TYPE } from "@formatjs/icu-messageformat-parser";

function placeholders(message) {
  const names = new Set();
  function visit(nodes) {
    for (const node of nodes) {
      if (node.type === TYPE.literal || node.type === TYPE.pound) continue;
      names.add(node.value + ":" + node.type);
      if (node.children) visit(node.children);
      if (node.options)
        for (const option of Object.values(node.options)) visit(option.value);
    }
  }
  visit(parse(message));
  return [...names].sort().join(",");
}

function compare(left, right, key = "messages", issues = []) {
  if (typeof left === "string" && typeof right === "string") {
    try {
      if (!left.trim() || !right.trim()) issues.push(key + " is blank");
      if (placeholders(left) !== placeholders(right))
        issues.push(key + " has different ICU placeholders");
    } catch (error) {
      issues.push(key + ": " + error.message);
    }
  } else if (
    left &&
    right &&
    typeof left === "object" &&
    typeof right === "object" &&
    Array.isArray(left) === Array.isArray(right)
  ) {
    for (const name of new Set([...Object.keys(left), ...Object.keys(right)])) {
      compare(left[name], right[name], key + "." + name, issues);
    }
  } else issues.push(key + " is missing or has a different type");
  return issues;
}

for (const directory of ["", "home/", "auth/", "admin/", "admin-login/", "farms/", "insights/", "weather/", "mandi/", "alerts/", "shops/", "saathi/", "crop-health/", "twin/", "demand/", "profit/"]) {
  test(
    "matching translation keys and ICU arguments in messages/" + directory,
    () => {
      const load = (locale) =>
        JSON.parse(
          readFileSync(
            new URL(
              "../messages/" + directory + locale + ".json",
              import.meta.url,
            ),
            "utf8",
          ),
        );
      assert.deepEqual(compare(load("hi"), load("en")), []);
    },
  );
}
test("rejects missing entries, malformed ICU syntax and different arguments", () => {
  assert.equal(
    compare(
      { a: "{year}", b: "{bad", c: ["ok"] },
      { a: "{date}", b: "ok", c: [] },
    ).length,
    3,
  );
});
