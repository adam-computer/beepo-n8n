# Beepo for n8n

[![npm](https://img.shields.io/npm/v/@getbeepo/n8n-nodes-beepo)](https://www.npmjs.com/package/@getbeepo/n8n-nodes-beepo)

[Beepo](https://beepo.dev) turns events from your apps into cards on your phone, with buttons you can press and a chat you can reply in. This package adds two n8n nodes:

- **Beepo**: send an event to your phone from any workflow, read recent events, button presses and replies, and name the chat.
- **Beepo Trigger**: start a workflow when someone presses a button on a card, replies in the chat, or a new event arrives.

Together they put a person in the loop: a workflow sends a card with **Approve** and **Reject** buttons, and the press carries the workflow on.

[Installation](#installation) · [Credentials](#credentials) · [Operations](#operations) · [Trigger](#trigger) · [Examples](#example-workflows) · [Compatibility](#compatibility) · [Resources](#resources)

## Installation

**Self-hosted n8n:** Settings › Community Nodes › Install, then enter `@getbeepo/n8n-nodes-beepo`. See n8n's [community nodes installation guide](https://docs.n8n.io/integrations/community-nodes/installation/).

**By hand (Docker or npm):** in `~/.n8n/nodes`, run `npm install @getbeepo/n8n-nodes-beepo --omit=peer`, then restart n8n. Without `--omit=peer`, npm also tries to build n8n's own packages (`isolated-vm`), which fails in the n8n image.

**n8n Cloud:** the node is [verified by n8n](https://n8n.io/integrations/beepo/). Search for "Beepo" in the nodes panel and add it. If it doesn't show up, an owner or admin turns on Verified Community Nodes in the Admin Panel.

## Credentials

The nodes use a **Beepo source token**. Every source in Beepo posts into one chat.

1. Install the Beepo app (iPhone, Android or [app.beepo.dev](https://app.beepo.dev)) and sign in.
2. Open **Sources**, add a source and copy its token (`beepo_tk_…`).
3. In n8n, create a **Beepo API** credential and paste the token. n8n checks it against `GET /v1/me`.

The optional **Signing Secret** (`beepo_sk_…`, in the source's settings) lets the Beepo Trigger reject requests that Beepo didn't sign. Leave **API URL** as it is.

## Operations

| Resource     | Operation                  | What it does                                                                                            |
| ------------ | -------------------------- | ------------------------------------------------------------------------------------------------------- |
| Event        | Send                       | Sends a card: title, message, data fields, up to 3 buttons, priority, status, topic, group, link, image |
| Event        | Send and Wait for Response | Sends a card with buttons (Approve / Reject by default) and pauses the workflow until the first tap     |
| Event        | Get Many                   | The latest events in the source's chat                                                                  |
| Button Press | Get Many                   | The latest button presses on this source's events                                                       |
| Reply        | Get Many                   | The latest messages and replies in the source's chat                                                    |
| Chat         | Get                        | The source and the chat it posts to                                                                     |
| Chat         | Update                     | Sets the chat's name, or its icon (emoji, preset or image URL)                                          |

Notes on **Send**:

- **Data** fields show on the card. Values like `42` or `4.5` are sent as numbers, so Beepo's live counters can add them up. You can also pass a JSON object in **Data (JSON)**.
- **Event Name** (like `order.paid`) is what muting and counters match on. **Group** folds related events into one card.
- **Idempotency Key** makes retries safe: Beepo delivers an event with the same key once.
- The node can be used as a tool by n8n's AI Agent, so an agent can message you.

Notes on **Send and Wait for Response**:

- The workflow pauses until someone taps a button, then outputs `data.approved` (true when it was the first button), `data.action_id`, `data.label` and `data.user_name`.
- After **Limit Wait Time** (24 hours at most) the buttons stop working on the phone and the workflow carries on without `data`.
- Only the first tap counts. Later taps are refused on the phone.
- n8n must be reachable over https (n8n Cloud is, or set `WEBHOOK_URL` on self-hosted n8n), because Beepo sends the tap to the execution's resume URL.
- It also works as an AI Agent's human review step, so the agent asks you before it runs a tool.

## Trigger

Choose what starts the workflow:

| Trigger On     | Fires when                                                          | Output                                                               |
| -------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------- |
| Button Pressed | Someone presses a button on an event from this source               | `event_id`, `event`, `action_id`, `label`, `payload`, `user_name`, … |
| Reply          | Someone writes in the source's chat or replies to one of its events | `body`, `event_id`, `event_title`, `user_name`, `app_url`, …         |
| New Event      | An event lands in the source's chat, from any source                | `title`, `event`, `priority`, `data`, `app_url`, …                   |

When the workflow is activated, the trigger registers its URL with Beepo (`POST /v1/hooks`), and removes it again when deactivated. While a Button Pressed trigger is active, buttons on that source's events need no URL. Under **Options**, **Only Buttons With ID** limits the trigger to some buttons, like `approve, reject`.

## Example workflows

Importable templates are in [templates/](templates/README.md): workflow failure alerts with Retry, recovery follow-ups, an uptime check, AI agent approvals and a daily failure digest.

**New Stripe payment → phone.** Stripe Trigger → Beepo (Event › Send): Title `Payment of {{ $json.data.object.amount / 100 }} EUR`, Event Name `payment.succeeded`, Data `amount` = `{{ $json.data.object.amount / 100 }}`.

**Approve before it happens.**

1. Workflow A: … → Beepo (Event › Send) with buttons `approve` (Primary) and `reject` (Danger), and a payload like `{"refundId": "{{ $json.id }}"}`.
2. Workflow B: Beepo Trigger (Button Pressed) → IF `{{ $json.action_id }}` is `approve` → issue the refund with `{{ $json.payload.refundId }}`.

**Wait in the same workflow.** Use **Event › Send and Wait for Response**, then an IF on `{{ $json.data.approved }}`.

**Chat with your workflows.** Beepo Trigger (Reply) → AI Agent → Beepo (Event › Send) answers in the same chat.

## Compatibility

Built with `@n8n/node-cli` 1.5 and tested on n8n 2.x. No runtime dependencies.

## Resources

- [Beepo docs](https://docs.beepo.dev) and the [HTTP API](https://docs.beepo.dev/api)
- [Beepo on n8n.io](https://n8n.io/integrations/beepo/)
- [n8n community nodes](https://docs.n8n.io/integrations/#community-nodes)
- Questions: [yo@beepo.dev](mailto:yo@beepo.dev) or an [issue](https://github.com/adam-computer/beepo-n8n/issues)

## License

[MIT](LICENSE)
