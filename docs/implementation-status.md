# Shared design and prototype status

The approved [API contract](../API_CONTRACT.md) is the source of truth for models, validation, matching, and channel flows. The initial scenario uses synthetic dry maize requests in Kisumu County, whole kilograms, and English prompts. The system maps channel menu selections to shared catalog IDs and sends crop, county, and quantity to the same shared services; channel adapters must not maintain their own buyer lists.

```text
Farmer → USSD crop → county → quantity ┐
Farmer → WhatsApp crop → county → quantity ├→ shared catalog, listing, matching → labeled synthetic results
Diagnostics → REST catalog/listing/search  ┘
```

The backend, approved domain models, REST routes, and both channel adapters are connected. Normal startup injects one SQLite-backed `SharedServices` instance into REST, USSD, and WhatsApp. Only farmer listings persist; the canonical catalog and clearly labeled synthetic buyer requests remain code fixtures. Session and deduplication maps remain in process memory and do not survive restart. No market-price functionality is implemented.

Verified on Node 24.22.3: 133 automated tests pass. The integration suites cover complete 50/25/10 kg journeys, SQLite row assertions, invalid/incomplete inputs, synthetic matching and zero results, duplicate/concurrent deliveries, database/search failure recovery, independent users, reset/start, expiry, and fresh conversation state after reconstruction. Records created through REST, USSD, and signed WhatsApp callbacks survive an independent Node process restart. Shutdown tests verify request draining, repeated signals, and cleanup. WhatsApp replies use a queued mock sender; HTTP acknowledgment alone is not counted as journey completion.

Run `npm test`, or focus on `node --import tsx --test tests/app-integration.test.ts tests/sqlite.test.ts`. Fixtures use temporary files or in-memory SQLite and close/remove their own resources. No developer database or live provider credentials are required. See [README.md](../README.md) for setup and [IMPLEMENTATION_PLAN.md](../IMPLEMENTATION_PLAN.md) for verified work and remaining tasks.

Next: review the end-to-end coverage, configure and verify provider sandbox/test-number access, and collect accurately labeled evidence. Live delivery, participant testing, persistent sessions/deduplication, backup/retention policy, schema migrations, and optional prices remain outstanding. Do not report mocked callbacks as live provider integration, synthetic requests as real demand, or proxy testing as farmer evidence.
