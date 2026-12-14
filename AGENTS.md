# Working on Krishiora

- Read docs/PROJECT_CONTEXT.md, docs/DEVELOPMENT_PROGRESS.md and docs/ARCHITECTURE.md before changing code.
- For UI work, read docs/DESIGN_SYSTEM.md and reuse the global components before adding page-specific code.
- Limit work to the requested step. Preserve working functionality and follow the modular monolith and existing design tokens.
- Keep TypeScript strict. Avoid unnecessary dependencies and never hardcode or commit secrets.
- Keep user-facing strings translation-ready. Maintain Hindi and English readability, mobile layouts from 320px, keyboard access, focus visibility, contrast and large touch targets.
- Run relevant tests, lint, type checks and production builds before declaring completion. Check affected layouts in a browser where possible.
- Update docs/DEVELOPMENT_PROGRESS.md after every step. Record actual failures, limitations and unverified checks. Never claim planned or unimplemented features work.
