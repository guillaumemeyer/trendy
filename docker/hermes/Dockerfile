# Trendy — Hermes gateway image (PRD §2.3/§5.3, pinned hermes-agent).
# Runs the autonomous agent gateway on :8643 (OpenAI-compatible API server +
# gateway cron scheduler). Headless: no TTY, no platform credentials required
# for /health and /api/jobs; LLM/provider creds are env-driven (XAI_API_KEY).

FROM python:3.12-slim

ARG HERMES_VERSION=0.19.0

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        tini curl bash ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# hermes-agent is pure Python (py3-none-any wheel); pin the exact version.
# aiohttp is required by the gateway API server platform but not a base dep.
RUN pip install --no-cache-dir "hermes-agent==${HERMES_VERSION}" aiohttp \
    && hermes --version 2>/dev/null || true

# Non-root runtime user (the official-image root guard only applies to the
# /opt/hermes layout; we still drop privileges for hygiene).
RUN useradd --create-home --shell /bin/bash hermes

ENV HERMES_HOME=/home/hermes/.hermes
RUN mkdir -p "$HERMES_HOME"/cron "$HERMES_HOME"/sessions "$HERMES_HOME"/logs \
    "$HERMES_HOME"/memories "$HERMES_HOME"/skills \
    "$HERMES_HOME"/gateway-rules "$HERMES_HOME"/scripts \
    && chown -R hermes:hermes /home/hermes

# Seed material (mounted over at runtime from ./docker/hermes + ./skills).
RUN mkdir -p /opt/trendy/hermes-seed/gateway-rules /opt/trendy/hermes-seed/scripts

COPY docker/hermes/entrypoint.sh /usr/local/bin/trendy-entrypoint.sh
RUN chmod +x /usr/local/bin/trendy-entrypoint.sh

USER hermes
WORKDIR /home/hermes

EXPOSE 8643

# tini as PID 1; compose overrides entrypoint with the same chain.
ENTRYPOINT ["/usr/bin/tini", "--", "/usr/local/bin/trendy-entrypoint.sh"]
CMD ["gateway", "run"]
