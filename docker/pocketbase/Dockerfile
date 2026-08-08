# Trendy — PocketBase image (PRD §2.3, pinned 0.39.x per PRD).
# Downloads the official release binary; migrations + hooks are mounted from
# ./docker/pocketbase at runtime (read-only).

FROM alpine:3.21

ARG PB_VERSION=0.39.10
ARG TARGETARCH

# TARGETARCH from buildx is amd64/arm64; map to release asset suffix.
RUN set -eux; \
    case "${TARGETARCH:-amd64}" in \
      amd64) arch=amd64 ;; \
      arm64) arch=arm64 ;; \
      armv7) arch=armv7 ;; \
      ppc64le) arch=ppc64le ;; \
      s390x) arch=s390x ;; \
      *) echo "unsupported arch: ${TARGETARCH}" >&2; exit 1 ;; \
    esac; \
    apk add --no-cache ca-certificates wget unzip tzdata; \
    wget -q "https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${arch}.zip" -O /tmp/pb.zip; \
    unzip -q /tmp/pb.zip -d /pb; \
    rm /tmp/pb.zip; \
    chmod +x /pb/pocketbase

WORKDIR /pb

# Data lives in a named volume; migrations/hooks are mounted read-only.
ENV PB_DATA_DIR=/pb/pb_data

COPY docker/pocketbase/entrypoint.sh /usr/local/bin/trendy-pb-entrypoint.sh
RUN chmod +x /usr/local/bin/trendy-pb-entrypoint.sh

EXPOSE 8080

HEALTHCHECK --interval=10s --timeout=5s --retries=12 --start-period=15s \
  CMD wget -qO- http://127.0.0.1:8080/api/health >/dev/null 2>&1 || exit 1

ENTRYPOINT ["/usr/local/bin/trendy-pb-entrypoint.sh"]
CMD ["serve", "--http=0.0.0.0:8080", "--dir=/pb/pb_data"]
