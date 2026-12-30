# Krishiora design system

## Financial workspace — Step 16.4

Krishi Profit reuses DashboardLayout, translated labelled controls, global buttons, skeleton/error/empty states and archival confirmations. Separate recorded transactions, recorded analytics and estimated-budget views keep facts distinct from assumptions. Restrained expense/revenue bars retain exact visible values and captions; colour is supplementary. Tables scroll internally, Hindi labels wrap and forms collapse to one column. Preserve unknown values, explicit units, financial caveats and version-conflict errors. Hypothetical cases use named fieldsets and explicit inputs. See [PROFIT_INTERFACE.md](PROFIT_INTERFACE.md).

Step 15.4 Demand reuses the shared dashboard shell, controls, skeletons/error/empty states, panel tokens and mobile navigation. Historical bars preserve date gaps; forecasts use separate dotted estimates/dashed uncalibrated ranges with visible safety notices. Date/value extents and native data-table disclosures provide numeric equivalents without expanding every historical row by default. Monthly/regional/backtest tables use captions and headers with local horizontal scrolling. Disabled experimental controls remain visible with localized explanations. No new colours, chart/animation dependencies or imagery were introduced. See DEMAND_INTERFACE.md.

Run `npm run dev --prefix frontend` from the repository root. Open [the component preview](http://localhost:3000/design-system) for 14 sections of local examples. Production requests return 404. The public homepage uses a language link independent of the preview controls. The examples use local component state and send no data to the API.

Reuse frontend/src/components before creating page-specific controls. Add a shared variant when the same requirement appears across screens. Keep business rules and feature-specific compositions in features.

## Tokens

Use Tailwind utilities such as `bg-primary text-primary-foreground`, `text-foreground`, `bg-card` and `border-input`. The two stylesheets in frontend/src/styles hold the palette and semantic mappings.

| Brand colour | Hex | Usage |
| --- | --- | --- |
| Forest | #166534 | primary, ring, secondary foreground |
| Leaf | #84CC16 | leaf, decoration |
| Earth | #D4A373 | earth, decoration |
| Main background | #F7FAF5 | background |
| White | #FFFFFF | card, popover, primary foreground |
| Ink | #173528 | foreground, card foreground |
| Secondary text | #64748B | secondary-text palette sample |
| Border | #E2E8E0 | border, decorative separators |
| Success | #15803D | success icon |
| Warning | #B45309 | warning |
| Error | #B42318 | destructive, error |

Use muted-foreground for small secondary text. The secondary token is a pale green action surface. Muted marks supporting surfaces, input gives controls a stronger edge and ring identifies focus. Interactive colours use hover, active, tint, pressed and destructive-hover. Keep leaf and earth decorative. Aim for 4.5 to 1 contrast for body copy and 3 to 1 for large text and meaningful graphical boundaries. Communicate status through text and icons.

## Type and layout

### Shared UI refinement · 19 December 2026

Public pages retain the agricultural illustration and wide `site-width` container. The mobile authentication panel starts near the header so an error or sign-in form is visible without scrolling. Product pages use a wider 92rem maximum, a 14rem desktop sidebar and a four-item mobile bottom navigation. The active route has `aria-current="page"` and a forest-green inset marker; links retain visible keyboard focus. Shared panels use one restrained elevation token, a slightly stronger border on hover/focus and 180ms transitions only when reduced motion is not requested. The activities view uses the shared Skeleton, EmptyState and ErrorState, status text, pressed view controls, date groups and a labelled timeline. Avoid adding independent page-specific shadows or status colours unless a real distinction needs them. No new imagery was needed; the existing illustrated hero and role artwork still carry the agricultural identity without adding network requests.

Public navigation distinguishes state: the selected route keeps a solid forest-green underline, while hovering another route reveals a small green dot and gently lifts the label. Keyboard focus retains its visible outline. Reduced-motion users receive the state change without movement.

Inherit the current document language. Mark passages in the other language with lang="en" or lang="hi". Pass lang explicitly for portalled controls when it differs from the document. Locally served Inter and Noto Sans Devanagari support mixed scripts. Avoid fixed text heights and truncation.

| Class | Size and use |
| --- | --- |
| page-title | 30–48px main heading |
| section-title | 24–30px section heading |
| card-title | 20px supporting heading |
| body-copy | 16–18px reading text |
| secondary-copy | 16px supporting text |
| field-label | 16px semibold label |
| caption | 14px supplementary detail |
| Button | 14, 16 or 18px semibold, relaxed leading |

Use the Tailwind quarter-rem scale. Steps 1, 2, 3, 4, 6, 8, 12 and 16 correspond to 4, 8, 12, 16, 24, 32, 48 and 64px at the default root size. PageContainer uses a 72rem maximum with 16/24/40px gutters. Use gap-10 between major sections, cluster for wrapped controls and tiles for responsive grids. Cards use 16/24px padding, a subtle panel shadow and 16px corners. Controls use 12px corners.

Start at 320px. Let grids wrap. Preserve 44px touch areas and use mobileFull for prominent actions. Keep labels visible alongside icons. Use short, familiar words and one clear next action. Never hide essential information in a tooltip. Respect reduced motion. Reserve content clearance below the last item if fixing MobileBottomNavigation to the viewport. Its own padding includes the device safe area.

## Component inventory

Step 14.4 Twin views reuse DashboardLayout, global buttons/forms/confirmation dialogs, Skeleton/EmptyState/ErrorState and the shared palette. Same-unit parcel area and recorded pH bars always have text equivalents; forecast tables use captions/column headers and stage histories use ordered lists. No boundary silhouette, estimated growth progress, crop-health success badge or inferred measurement is drawn. Source facts, provider forecasts and hypothetical scenarios occupy named sections. Unknown/stale states and expert/uncertainty notices remain visible. Optional assumptions live in native disclosures; the main rainfall/temperature/irrigation/yield controls remain discoverable even when execution is disabled. Result focus is programmatic without animated scrolling. Shared mobile navigation preserves touch targets through horizontal scrolling and brings the active route into view without vertical jumps. See TWIN_INTERFACE.md.

Crop-health (Step 12.4) reuses the dashboard shell, labelled native/shared controls, checkbox groups, skeletons and confirmed deletion. Large camera/gallery actions lead to local photo previews, an explicit crop choice and short coded observation descriptions. Neutral private-history panels lead to readable quality/symptom/uncertainty sections; no diagnostic-success checkmark or numeric confidence is shown. Findings receive focus and motion-aware scrolling after completion. Context and source dates/gaps are separate from conclusions. Provider-disabled statuses remain visible alongside working private-record actions. No private image is sent to a public image optimizer. See CROP_HEALTH_INTERFACE.md.

Paths below are relative to frontend/src/components.

| File | Exports and usage |
| --- | --- |
| brand.tsx | KrishioraLogo (compact mark or full), BrandWordmark. Supply an accessible name on a link containing only the decorative compact mark. |
| shared.tsx | PageContainer, SectionHeading, FeatureCard, ResponsiveHeader, MobileBottomNavigation, LanguageSwitcher, LanguagePreview, VoiceActionButton |
| ui/button.tsx | Button, IconButton, buttonVariants. Primary, secondary, outline, ghost and destructive. Loading blocks clicks and retains the label. |
| ui/forms.tsx | TextInput, PasswordInput, PhoneInput, SearchInput, Textarea, Select, Checkbox, RadioGroup, Switch, FormLabel, FieldError |
| ui/display.tsx | Card, InformationCard, StatisticCard, Badge, StatusBadge, Avatar (initials), Separator, Spinner, Skeleton, EmptyState, ErrorState, Alert, OfflineWarning |
| ui/interactive.tsx | Tooltip, Tabs, Dialog, ConfirmationDialog, MobileSheet, DropdownMenu, Toast |

Use actual destinations and pass the active item to navigation. The phone prefix is visual and announced. Values remain national numbers for callers to validate. Show OfflineWarning when the calling feature detects lost connectivity. StatisticCard takes its value from the caller. Use LanguageSwitcher on public pages and reserve LanguagePreview for the bilingual component showcase. VoiceActionButton takes idle, listening, processing, disabled or error and a translated label. It does not request microphone access.

## Examples

A client component can bind local state to an action. Supply translated props from the matching catalog.

```tsx
import { Button } from "@/components/ui/button";
import { PhoneInput } from "@/components/ui/forms";
import { messages } from "@/config/messages";

const { ui, common } = messages.hi;

<PhoneInput name="phone" label={ui.phone} required />
<Button type="submit" loading={pending} mobileFull>
  {common.continue}
</Button>
```

Use a single ref-capable trigger element. Radix handles keyboard navigation, focus containment and restoration. Keep titles and descriptions concise. Destructive confirmation initially focuses cancellation.

```tsx
import { Dialog } from "@/components/ui/interactive";

<Dialog
  trigger={<Button>{ui.dialog}</Button>}
  title={ui.info}
  description={ui.intro}
  closeLabel={ui.close}
  lang="hi"
/>
```

Check keyboard focus, error associations, touch sizes, long Hindi labels and both language fonts after changes. Run the Playwright tests in README.md. Automated accessibility checks supplement manual screen reader and device testing.

## Saathi conversation patterns - Step 11.4

Step 13.4 makes the voice fieldset reachable from a prominent labelled header shortcut without starting recording. Use short speak/check/send steps, the existing global controls, a primary microphone target larger than 48px, wrapping Hindi labels and native permission/connection help. A static recording dot and non-live timer accompany a separate atomic status region. Transcript/edit focus and Play/Pause/Stop focus transitions must remain predictable; audio progress has a label and no live tick announcements. Immediate reduced-motion scrolling, visible focus, keyboard Escape cancellation and text fallback are required. Disabled providers retain discoverable controls/help. See VOICE_ACCESSIBILITY.md for test evidence and manual-review limits.

Step 13.3 adds a labelled voice-input fieldset beside the existing question/consent flow and a per-eligible-reply playback region using global buttons/forms. Explicit recording, review, confirmation and submission remain separate; status/error announcements, keyboard targets and responsive wrapping are required. Unconfigured STT/TTS and ineligible responses have visible localized text explanations. No autoplay, browser-persisted audio, extra colourful badges or decorative motion. Playback keeps uncertainty and expert notices; source/citation text remains readable. See VOICE_CONVERSATIONS.md for cleanup, accessibility and actual verification limits.

Discovery uses a reusable white card with a forest-green edge, restrained icon tile, one prominent localized CTA and an explicit capability-derived status. The secondary footer explains read-only consent/safety. Do not hide the entry for disabled/unconfigured AI or claim a configured provider is a verified expert. Public invitations disclose farmer sign-in and configuration requirements; they do not expose private capability APIs. Shared farmer navigation reuses the existing sidebar/bottom bar and active/focus styles. See SAATHI_VISIBILITY.md for screenshots and verification.

The private Saathi workspace reuses DashboardLayout, native labelled controls, Skeleton, Button and ConfirmationDialog. It uses restrained secondary user bubbles and card surfaces for replies, with explicit unverified/record/source labels. Named safety/history landmarks and live status text support navigation. Inert Markdown formatting is confined to answer text; external citations, publication dates, uncertain data and expired-record states are separate components. Keep touch targets and mobile bottom-nav clearance; never show an expert-verification checkmark for generated or recorded facts. No voice/image placeholders or decorative animation were introduced. See SAATHI_INTERFACE.md.
