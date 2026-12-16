# Krishiora · कृषिओरा

**Intelligence for Every Acre.**  
**सही फसल। सही फैसला। बेहतर कमाई।**

Krishiora aims to be an AI-powered agricultural ecosystem for India. Help farmers make informed decisions, reduce preventable losses, improve profitability, find nearby retailers and connect with buyers and agricultural experts. Start with a responsive website. Native applications are outside the initial scope.

## Users and access

The MVP prioritizes Farmer, Shopkeeper and Administrator. Future roles include Agricultural Expert, Buyer and Farmer Producer Organisation (FPO) Representative. Introduce expert review before enabling safety-sensitive advice. Farmers and shopkeepers have separate dashboards for their own profiles. Business operations and privileged dashboards remain future work.

Start in Hindi with English support. Allow additional Indian languages through message catalogs. Design for limited digital literacy, budget smartphones, low bandwidth, tablets, laptops and desktops. Start at 320px without horizontal scrolling. Keep workflows short, pair icons with understandable labels and plan for voice input. Use clear Hindi and English typography, semantic HTML, labelled controls, large touch targets, visible keyboard focus and accessible contrast. Minimize JavaScript.

## Planned modules

| Module | Purpose |
| --- | --- |
| Krishiora Twin | Digital farm simulation, crop planning and financial risk analysis |
| Krishiora Demand | Village-level crop coordination and agricultural demand intelligence |
| Krishiora Saathi | Native-language generative AI assistant with voice and multimodal interaction |
| Krishiora Rescue | Emergency harvest redistribution and waste prevention |
| Krishiora Shield | Crop insurance and disaster assistance |
| Krishiora Profit | Expenses, income, billing and profitability management |
| Krishiora Brain | Verified agricultural knowledge, collective intelligence and outcome tracking |
| Krishiora Connect | Farmer, FPO and buyer networking, procurement and marketplace |
| Krishiora Bazaar | Verified retailer discovery, digital storefronts, general supply availability, inventory and shopkeeper management |

## Product principles

- Put farmers first. Keep agricultural advice independent. Retailer payments must never influence treatment recommendations.
- Obtain user consent and protect private data.
- Require human expert validation for high-risk crop advice. Never fabricate recommendations or predictions.
- Verify regulated agricultural input commerce and obtain legal review before launch.
- Measure real agricultural outcomes before making performance claims.

## Brand

Use a clean, natural, modern and trustworthy visual style. Avoid clutter, excessive gradients, unnecessary motion, glass effects and generic dashboards. Use Inter for English and Noto Sans Devanagari for Hindi. The stylesheet in frontend/src/styles/globals.css defines the palette.

| Purpose | Colour |
| --- | --- |
| Forest green | #166534 |
| Leaf green | #84CC16 |
| Earth | #D4A373 |
| Background | #F7FAF5 |
| Card | #FFFFFF |
| Primary text | #173528 |
| Secondary text | #64748B |
| Border | #E2E8E0 |
| Success | #15803D |
| Warning | #B45309 |
| Error | #B42318 |

Reserve leaf and earth for accents. Check secondary text against its actual surface before using it for small type.

## Technology plan

Use npm, strict TypeScript, ESLint, Next.js App Router, React and Tailwind CSS with Lucide React when functional icons are needed. Serve REST APIs from Node.js and Express.

Future work may add MongoDB Atlas, Mongoose, Atlas Vector Search, LangChain, LangGraph, Redis, BullMQ, TanStack Query, Zustand, next-intl, Cloudinary or S3-compatible storage, Leaflet and OpenStreetMap. Add each only when a step requires it.
