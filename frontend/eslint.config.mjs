import { defineConfig } from "eslint/config";
import next from "@next/eslint-plugin-next";
import typescript from "typescript-eslint";

export default defineConfig(typescript.configs.recommended, next.configs["core-web-vitals"]);
