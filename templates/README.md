# Beepo workflow templates for n8n

Ready-made n8n workflows that use the [Beepo node](../README.md) (0.3.0 or later). In n8n, open a new workflow, choose **⋯ › Import from File** (or paste the JSON onto the canvas), then follow the yellow note in the workflow.

Every template needs a **Beepo API** credential (a source token from the Beepo app). Use the same source for templates 1, 2 and 5, so their cards land in one chat and group together.

| #   | Template                                                        | What it does                                                                                                                                                                                                                                                                                                                                                     | Also needs                              |
| --- | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| 1   | [AI incident desk for failures](01-workflow-failure-alert.json) | When any workflow fails, an AI model reads the error and the data that went into the failing node, and the card shows the likely cause and up to 3 fix steps. The 3rd failure within an hour escalates to high priority with repeat pushes. Buttons act back in n8n: **Retry** (only for workflows marked safe to rerun), **Snooze 1 h** and **Pause workflow**. | n8n API key, OpenAI (or any chat model) |
| 2   | [Recovery follow-up](02-recovery-follow-up.json)                | Called at the end of a watched workflow. If the last card for it was a failure, posts a green card in the same group, so the failure shows as resolved.                                                                                                                                                                                                          | Template 1                              |
| 3   | [Uptime check](03-uptime-check.json)                            | Checks a URL every minute. After 2 failures in a row, a high priority card that repeats every 10 minutes until someone looks. A green card when it's back.                                                                                                                                                                                                       |                                         |
| 4   | [Approve an AI agent's action](04-ai-agent-approval.json)       | An AI agent drafts a reply, Beepo's **Send and Wait** asks you with **Approve** / **Reject**, and the same execution carries on after your tap (or stops after 24 hours, when the buttons stop working).                                                                                                                                                         | OpenAI (or any chat model)              |
| 5   | [Daily failure digest](05-daily-failure-digest.json)            | One quiet card each morning: failed runs in the last 24 hours, per workflow. Nothing when nothing failed.                                                                                                                                                                                                                                                        | n8n API key                             |

## How they fit together

- **1 + 2** give each workflow one card group in Beepo (`n8n-<workflow id>`): red when it fails, green when the next run (or a Retry) works. A green card also stops the failure's repeat pushes.
- **1 + 5**: a workflow you snooze from template 1's card still shows up in the morning digest.

## Beepo node features they use

- Event › Send: title, message, data fields, buttons with ID, style, confirm, payload and URL, priority, status, group, topic, link, idempotency key, Repeat Every / Repeat Times.
- Event › Get Many (template 2).
- Beepo Trigger › Button Pressed with **Only Buttons With ID**, routed per button with a Switch (template 1).
- Event › Send and Wait for Response (template 4).

## Tested

1, 2, 3 and 5 were run end to end against the real Beepo API in n8n 3.5.6 (Docker, public https tunnel), with Retry and I'm on it pressed in the Beepo web app: all passed. That run found one bug (a second digest on the same day failed on Beepo's duplicate idempotency-key answer), fixed in the node. Each template was also run in n8n 2.49.9 against a mock of the Beepo API:

- 1 (rebuilt 2026-12-20 after n8n's review called the first version too basic; run in n8n 2.49.9 with a mock Beepo API and a mock OpenAI endpoint): three failures of a test workflow send two normal cards and then a high priority card with repeat; the AI prompt gets the failing node's input; with the AI down the card still goes out with the raw error. **Retry** reruns a listed workflow and posts the result (a failed rerun also sends a new failure card), and refuses an unlisted one with a note. **Snooze 1 h** stops the next failure's card. **Pause workflow** turns the workflow off; pausing a missing workflow posts a warning card. Other button IDs are ignored by the trigger.
- 2: a success with no open failure sends nothing; after a failure it sends the green card once.
- 3: 503s and dropped connections alert once after 2 failures; recovery sends the green card.
- 4: Approve and Reject resume the right branch, and no answer within the limit takes the "no answer" branch (the agent was stubbed; the OpenAI model is untested).
- 5: sums failed executions per workflow from the n8n API.

## Not possible with the node yet

- **No Reply operation.** Retry results and recoveries are new cards in the group, not replies in the card's thread. The API has `POST /v1/replies`.
- **"I'm on it" is a plain button.** It stops the repeat pushes and shows who pressed it, but it is not Beepo's Claim (a Team feature in the app).
- **Event › Get Many can't filter.** It returns `group_id` as an internal ID, not the group key, and has no filter by event name or group, so template 2 scans the latest 100 cards and matches on `data.workflow_id`.
