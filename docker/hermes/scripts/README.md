# Trendy — Hermes cron scripts

Scripts here are seeded into `$HERMES_HOME/scripts/` on first boot and can be
referenced by gateway cron jobs via the `--script` option (paths resolve under
`~/.hermes/scripts/`; `.sh`/`.bash` run via bash, anything else via Python).

Currently unused by the seeded cron jobs — reserved for no-agent watchdog
jobs (e.g. a periodic `trendy-healthcheck.sh` that pings PocketBase and the
API server and delivers a report when something is down).
