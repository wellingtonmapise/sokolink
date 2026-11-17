# USSD sandbox runbook — pending provider access

Status: preparation only. No Africa's Talking sandbox run is asserted here. Avoid saving credentials, raw phone numbers, or identifiable session IDs in the repository.

1. Review and merge the proposed shared demo branch if approved. Use Node 24 and run `npm ci`, `npm test`, `npm run typecheck`, and `npm run build`.
2. Run the explicitly synthetic local demo with `npm run demo:ussd`; verify the local callback using the README examples. This is a local engineering demo, not the provider sandbox.
3. With authorized Africa's Talking sandbox access, configure a test service code and a provider-reachable HTTPS tunnel to the demo callback `/webhooks/ussd`. The existing demo binds to localhost on port 3001; tunnel and provider setup are external dependencies. Do not expose secrets or real participant data.
4. In the sandbox, exercise normal 50 kg search, 25 kg boundary, 10 kg no-match, invalid crop, invalid county, invalid quantity, and a new session. Record expected and actual screens, errors, last screen, and whether each attempt completed. Do not label automated callback checks as participant task success.
5. Save redacted screenshots and records with date, version, environment, synthetic-data label, tester type, and limitation. Do not infer trust, timing, or drop-off from tests that did not measure them.

Provider access, callback reachability, configuration, and screenshots remain unverified until actually completed. Use `docs/evaluation-draft.md` for the outcome sheet and distinguish engineering checks from human sessions.
