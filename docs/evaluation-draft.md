# SokoLink evaluation draft

Status: draft for Samuel and Amy to review. Confirm course guidance and consent requirements before recruiting or testing participants. No sessions or findings are claimed here.

## Preparation

- Confirm the approved recruitment and consent procedure with the course team. With Amy, identify appropriate outreach channels; record outcomes without storing unnecessary personal information here.
- Record the prototype version, date, channel, environment, and whether buyer and price data are synthetic. Do not present demo buyers as real.
- Distinguish simulator checks, proxy testers, and actual farmer participants. Do not treat simulator or proxy results as farmer findings.

## Moderated task

Scenario: You have 50 kg of dry maize in Kisumu County and want to find a buyer. Using the assigned interface, find the available buyer request. Explain that this is a synthetic demonstration and no real transaction will occur.

Allow the tester to work without coaching. Start a timer when the task begins and stop when they state they have finished or give up. Record assistance and the point at which it was given. Afterward, ask: What was confusing? What would help you trust or question this result? Avoid suggesting an answer.

## Session record

Use a pseudonymous session ID. Store consent and contact information separately using the team's approved procedure. Avoid recording phone numbers or other direct identifiers in this worksheet.

| Field | Observation |
| --- | --- |
| Session ID and date | |
| Prototype version | |
| Participant type (simulator, proxy, farmer, or other; specify) | |
| Channel and environment | |
| Consent / course guidance confirmed, where applicable | |
| Completed independently / completed with help / did not complete | |
| Time and timing method | |
| Navigation errors and where they occurred | |
| Assistance, interruptions, or technical failures | |
| Confusing steps and participant's own explanation | |
| Trust response, if asked | |
| Limitations and follow-up | |

Record each attempt, including drop-off. Summarize completion and times only for sessions actually conducted, stating the number and type of testers and avoiding claims beyond the evidence.

## Simulator check protocol

Before participant sessions, test the provider sandbox if access is available. Record date, build/commit, simulator and callback configuration without credentials, and one outcome per attempt. Run the normal path (crop 1, county 1, 50 kg), a valid no-match quantity, invalid crop, invalid county, invalid quantity, and a restarted session. Capture redacted screenshots, marking synthetic data and simulator environment. A provider sandbox result is an engineering check, not a farmer session.

| Attempt | Scenario | Expected outcome | Actual outcome / last screen | Navigation errors | Completed / dropped / technical failure | Duration | Evidence reference |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | |

Count task success as successful completion of the assigned task, report the denominator and environment, and describe missing or interrupted attempts. A drop-off is an attempt abandoned before completion; record the last observed step and avoid guessing its cause. Do not infer user trust from automated tests.
