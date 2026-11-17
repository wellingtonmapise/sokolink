# Milestone 4 handoff — Samuel's workstreams

Prepared November 16, 2026. This is a draft for Wellington to verify against team notes and course instructions. It is not a claim that the milestone was submitted.

## Verified repository progress

- The approved shared API contract and domain model are merged (PRs #2 and #3). The scope is synthetic dry maize in Kisumu County with whole kilograms.
- The fixture-based USSD adapter, callback, and automated tests are merged (PR #5). Recruitment/interview and evaluation drafts are merged (PRs #6 and #7); a shared-design status note is merged (PR #8).
- A proposed [shared synthetic demo integration](https://github.com/wellingtonmapise/sokolink/pull/new/feat/synthetic-shared-service) is pushed for review, not assumed merged. The demo injects one in-memory synthetic service into both adapters. It is not a durable database or the planned HTTP API; the normal application still defaults to unavailable services.
- On the integration branch, `npm test` passed 59 tests, including a fixture-based cross-channel matching check and USSD invalid-input/retry checks. `npm run typecheck` and `npm run build` passed. These checks ran with Node 20.20.2, not the project's required Node 24; repeat on Node 24. They are automated engineering checks, not human evaluations or provider-sandbox results.
- The status correction is separately available at [its review branch](https://github.com/wellingtonmapise/sokolink/pull/new/docs/current-implementation-status).

## Participant research and evaluation status

The recruitment routes, invitation, consent language, interview questions, task protocol, and outcome sheet are drafts. Course guidance and consent procedures remain unconfirmed; outreach and participant sessions are not evidenced in this repository. Do not report the illustrative mock examples as contacts, interview data, tester outcomes, or findings. If recruitment cannot be completed, Amy and Fiifi can use published qualitative evidence and clearly cite and label it as secondary.

## Open dependencies and next actions

1. **Course staff / Amy:** confirm participant eligibility, consent, data handling, and whether interviews and moderated tests are permitted. Update and approve the draft materials before use.
2. **Wellington / Fiifi and team:** review the proposed synthetic service; agree on durable storage, shared API routes, data lifecycle, and how both adapters will use the approved shared backend. The proposed in-memory service is a temporary engineering demonstration.
3. **Samuel / Wellington:** obtain Africa's Talking sandbox access and a service code; provide a reachable HTTPS callback, configure the sandbox, then perform and record the cases in `docs/evaluation-draft.md`. The local HTTP demo is not a provider sandbox.
4. **Samuel / Amy:** conduct permitted moderated sessions if feasible. Record actual completion, elapsed time, errors, assistance, and trust responses, with tester type and limitations. A sandbox run does not measure farmer usability.
5. **Wellington / team:** verify the actual milestone instructions and deadline, integrate verified research and progress, prepare the five-page report and 10-minute slides, fact-check claims, record contributions, and submit. No screenshots or report/slide files were available in this checkout to review; capture and redact real screenshots before including them.

## Suggested report text — verify before use

> The team approved a shared data model and API for a synthetic dry-maize buyer-discovery scenario in Kisumu County. USSD and WhatsApp adapters have been implemented against injectable service boundaries. Automated fixture tests exercise channel flows; a proposed in-memory shared-service integration also tests cross-channel matching. Provider sandbox integration, durable storage, and participant evaluations remain to be completed. The buyer data are synthetic and do not represent real market demand.

## Suggested slide notes

- **Prototype:** Crop → county → quantity → synthetic buyer result; show a clearly labeled local demo only if actually run.
- **Evidence:** 59 automated tests passed on Node 20 for the proposed integration branch; repeat on Node 24. No provider or farmer outcomes are claimed.
- **Next:** Shared backend/API and persistence; sandbox setup; approved recruitment and moderated evaluation.

## Contribution statement — draft for Samuel to verify

Samuel contributed to the approved shared design, USSD callback and flow, fixture-based tests, recruitment and interview drafts, and evaluation protocol. A subsequent proposed integration connects both adapters to a shared in-memory synthetic service for local engineering tests. Verify individual authorship and actual contributions against team records before using this statement.
