# Beepo workflow templates for n8n

Ready-made n8n workflows that use the [Beepo node](../README.md). In n8n, open a new workflow, choose **⋯ › Import from File** (or paste the JSON onto the canvas), then follow the yellow note in the workflow.

Every template needs a **Beepo API** credential (a source token from the Beepo app). Use the same source for templates 1, 2 and 5, so their cards land in one chat and group together.

| #   | Template                                                  | What it does                                                                                                                                                                                                     | Also needs                 |
| --- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| 1   | [Workflow failure alert](01-workflow-failure-alert.json)  | When any workflow fails, a high priority card with the workflow, node, error and execution. **I'm on it** stops the repeat pushes. **Retry** reruns the execution, only for workflows you mark as safe to rerun. | n8n API key (for Retry)    |
| 2   | [Recovery follow-up](02-recovery-follow-up.json)          | Called at the end of a watched workflow. If the last card for it was a failure, posts a green card in the same group, so the failure shows as resolved.                                                          | Template 1                 |
| 3   | [Uptime check](03-uptime-check.json)                      | Checks a URL every minute. After 2 failures in a row, a high priority card that repeats every 10 minutes until someone looks. A green card when it's back.                                                       |                            |
| 4   | [Approve an AI agent's action](04-ai-agent-approval.json) | An AI agent drafts a reply, Beepo asks you with **Approve** / **Reject**, and the same execution carries on after your tap (or stops after 24 hours).                                                            | OpenAI (or any chat model) |
| 5   | [Daily failure digest](05-daily-failure-digest.json)      | One quiet card each morning: failed runs in the last 24 hours, per workflow. Nothing when nothing failed.                                                                                                        | n8n API key                |

## How they fit together

- **1 + 2** give each workflow one card group in Beepo (`n8n-<workflow id>`): red when it fails, green when the next run (or a Retry) works. A green card also stops the failure's repeat pushes.
- **1 + 5**: workflows listed in template 1's `digest_only_workflow_ids` get no instant card and only show up in the morning digest.

## Beepo node features they use

- Event › Send: title, message, data fields, buttons with ID, style, confirm, payload and URL, priority, status, group, topic, link, idempotency key, Repeat Every / Repeat Times.
- Event › Get Many (template 2).
- Beepo Trigger › Button Pressed with **Only Buttons With ID** (template 1).
- Buttons that post to `$execution.resumeUrl`, to resume a Wait node (template 4).

## Tested

Each template was imported into n8n 2.49.9 and run against a mock of the Beepo API:

- 1: a failing workflow sends the card (with and without Retry); a Retry press reruns it through the n8n API and posts _Retry worked_ (green) or _Retried_ (when it failed again, which also sends a new failure card); a bad execution ID posts _Couldn't retry_; **I'm on it** presses are acknowledged and ignored by the trigger.
- 2: a success with no open failure sends nothing; after a failure it sends the green card once.
- 3: 503s and dropped connections alert once after 2 failures; recovery sends the green card.
- 4: Approve and Reject resume the right branch (the agent was stubbed; the OpenAI model is untested). A second tap gets a 409 from n8n, so the first tap decides.
- 5: sums failed executions per workflow from the n8n API.

## Not possible with the node yet

- **No "Send and Wait" operation.** n8n's own human-review step for AI Agent tools needs a node with a _Send and Wait for Response_ operation. Template 4 uses a Wait node with the resume URL instead. The Beepo API already has asks (`POST /v1/asks`, `GET /v1/asks/:id?wait=`), so the node could add this.
- **No Reply operation.** Retry results and recoveries are new cards in the group, not replies in the card's thread. The API has `POST /v1/replies`.
- **"I'm on it" is a plain button.** It stops the repeat pushes and shows who pressed it, but it is not Beepo's Claim (a Team feature in the app).
- **Event › Get Many can't filter.** It returns `group_id` as an internal ID, not the group key, and has no filter by event name or group, so template 2 scans the latest 100 cards and matches on `data.workflow_id`.
