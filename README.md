# lead-scoring-engine

[![CI](https://github.com/rahmatanik/lead-scoring-engine/actions/workflows/ci.yml/badge.svg)](https://github.com/rahmatanik/lead-scoring-engine/actions/workflows/ci.yml) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white) ![Node](https://img.shields.io/badge/node-%3E%3D22.6-339933?logo=node.js&logoColor=white) ![Zero deps](https://img.shields.io/badge/dependencies-0-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

Explainable lead scoring you can drop into a webhook, n8n/Make code step, GoHighLevel custom webhook
or a nightly CRM job. Rules live in JSON, so marketing can tune them without touching code.

- **Fit + engagement + negative** rules with 12 operators (`regex`, `in`, `withinDays`, nested `company.size` paths…)
- **Per-item rules** — "+8 per pricing-page view, max 3"
- **Time decay** — engagement points halve every N days of inactivity; fit stays
- **Grades** (A/B/C/D) and a full **breakdown** for every score — sales sees *why* a lead is hot
- Pure function, deterministic with an injectable `now`

## Usage

```ts
import { score } from "lead-scoring-engine";
import model from "./b2b-model.json" with { type: "json" };

const result = score(lead, model);
// { score: 82, grade: "A", breakdown: [{ rule: "decision-maker", points: 20, category: "fit" }, …],
//   byCategory: { fit: 45, engagement: 37 } }

if (result.grade === "A") await crm.addTags(lead.id, ["hot-lead"]);
```

Example model: [`examples/b2b-model.json`](examples/b2b-model.json)

```json
{ "id": "pricing-page", "category": "engagement", "points": 8, "perItem": "page_views", "maxTimes": 3,
  "when": [{ "field": "path", "op": "contains", "value": "/pricing" }] }
```

## Operators

`eq` `neq` `in` `contains` (string or array) `gt` `gte` `lt` `lte` `exists` `regex` `withinDays` `olderThanDays`
— comparisons are case-insensitive; combine with `when` (AND) and `any` (OR).

## Development

```bash
npm install
npm test        # node:test, runs the TypeScript sources directly
npm run build   # compiles to dist/ with .d.ts files
```

## License

MIT © Rahmat Ullah
