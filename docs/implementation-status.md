# Shared design and prototype status

The approved [API contract](../API_CONTRACT.md) is the source of truth for models, validation, matching, and channel flows. The initial scenario uses synthetic dry maize requests in Kisumu County, whole kilograms, and English prompts. The system maps channel menu selections to shared catalog IDs and sends crop, county, and quantity to the same shared services; channel adapters must not maintain their own buyer lists.

```text
Farmer → USSD crop → county → quantity ┐
Farmer → WhatsApp crop → county → quantity ├→ shared catalog, listing, matching → labeled synthetic results
Diagnostics → planned JSON API             ┘
```

The shared backend and storage are not yet connected in this checkout. The USSD and WhatsApp adapters and shared domain models are merged. Both adapters accept injected service implementations for fixture-based testing; neither is connected to shared backend services in this checkout. The provider sandbox, real participant testing, and live market prices remain unverified. Retention and persistence require team agreement; the in-process channel state is not durable.

Next integration: agree on merged shared service types and storage with the team, wire both adapters to the same implementations, verify parity, then configure a reachable HTTPS callback in Africa's Talking and record the sandbox results. Do not report a sandbox exercise or a proxy participant as farmer evidence.
