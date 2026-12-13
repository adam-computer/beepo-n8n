# Changelog

## 0.1.1

- Beepo Trigger: Only Buttons With ID moved under Options (n8n scan warning).
- CI and publish workflows use actions/checkout and actions/setup-node v5 (Node 24).

## 0.1.0

- Beepo node: Event › Send and Get Many, Button Press › Get Many, Reply › Get Many, Chat › Get and Update. Usable as an AI Agent tool.
- Beepo Trigger: Button Pressed, Reply and New Event, registered with Beepo through `/v1/hooks`. Optional signature check with the source's signing secret.
- Beepo API credential (source token), tested against `GET /v1/me`.
