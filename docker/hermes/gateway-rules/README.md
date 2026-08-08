# Trendy — gateway-rules mount

This directory is mounted read-only into the Hermes container and seeded into
`$HERMES_HOME/gateway-rules/` on first boot (see `docker/hermes/entrypoint.sh`).

It is reserved for operator-authored gateway policy/rule files that constrain
agent behavior at the gateway level (e.g. allow-lists, delivery routing rules).
The pinned hermes-agent 0.19.0 gateway does not read this directory itself —
it exists to keep policy files out of the skills tree and versioned with the
repo, ready for future gateway versions that consume it.

Place one file per concern (e.g. `store-launch-rules.md`, `delivery-rules.md`)
with plain-text, human-readable rules that the agent's SOUL.md references.
