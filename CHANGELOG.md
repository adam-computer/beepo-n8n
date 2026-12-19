# Changelog

## 0.3.0

- Event › Send: a repeated **Idempotency Key** no longer fails the node. Beepo's 409 duplicate answer comes back as the first event's `id` with `duplicate: true`.
- Event › **Send and Wait for Response**: sends a card with buttons and pauses the workflow until the first tap (`data.approved`, `data.action_id`, `data.user_name`). The buttons stop working when the wait ends (24 hours at most). Also available as an AI Agent human review step. Needs Beepo's ask callbacks (`callback_url` on `POST /v1/asks`).
- Event › Send: **Status** under Additional Fields (Success, Warning, Error, Info) colors the card, separate from Priority. A success sent with an alert's Group shows the group as resolved.
- Workflow templates in `templates/` (not part of the npm package): failure alert with Retry, recovery follow-up, uptime check, AI agent approval, daily failure digest.

## 0.2.0

- Releases are staged on npm and go public after a maintainer approves them (npm staged publishing).

- Event › Send: **Repeat Every (Minutes)** and **Repeat Times** under Additional Fields. A high-priority card pushes again until someone presses a button, claims, replies or opens the chat.

## 0.1.1

- Beepo Trigger: Only Buttons With ID moved under Options (n8n scan warning).
- CI and publish workflows use actions/checkout and actions/setup-node v7.

## 0.1.0

- Beepo node: Event › Send and Get Many, Button Press › Get Many, Reply › Get Many, Chat › Get and Update. Usable as an AI Agent tool.
- Beepo Trigger: Button Pressed, Reply and New Event, registered with Beepo through `/v1/hooks`. Optional signature check with the source's signing secret.
- Beepo API credential (source token), tested against `GET /v1/me`.
