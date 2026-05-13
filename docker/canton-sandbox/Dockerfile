# Single-node Canton 3.4 participant for local development.
#
# This pulls the open-source Daml SDK release from the digital-asset/daml
# GitHub releases, then runs `daml sandbox` which boots an in-memory Canton
# participant + synchronizer with the JSON Ledger API enabled on :7575.
#
# JWT auth runs in HS256-unsafe mode with the secret `canton-ping-dev-secret`.
# The matching dev token lives in ./dev-token.txt — never use it anywhere real.

FROM eclipse-temurin:25-jre-jammy

ARG DAML_VERSION=3.4.11
ARG TARGETARCH=amd64

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl ca-certificates jq tar gzip \
 && rm -rf /var/lib/apt/lists/*

# Install the Daml SDK.
RUN set -eux; \
    case "${TARGETARCH}" in \
      amd64) ARCH=linux ;; \
      arm64) ARCH=linux ;; \
      *)     echo "unsupported arch ${TARGETARCH}"; exit 1 ;; \
    esac; \
    curl -fsSL -o /tmp/daml-sdk.tar.gz \
      "https://github.com/digital-asset/daml/releases/download/v${DAML_VERSION}/daml-sdk-${DAML_VERSION}-${ARCH}.tar.gz"; \
    mkdir -p /opt/daml-installer; \
    tar -xzf /tmp/daml-sdk.tar.gz -C /opt/daml-installer; \
    rm /tmp/daml-sdk.tar.gz; \
    cd /opt/daml-installer/sdk-${DAML_VERSION}; \
    ./install.sh --install-with-internal-version /opt/daml --quiet; \
    rm -rf /opt/daml-installer

ENV PATH=/opt/daml/bin:${PATH}

WORKDIR /work

# Sane defaults — the daml SDK creates a sandbox config on first run.
EXPOSE 6865 7575

# Sandbox flags reference: https://docs.digitalasset.com/build/3.4/
# --auth-jwt-hs256-unsafe takes the HS256 secret used to verify the dev JWT.
CMD ["daml", "sandbox", \
     "--host", "0.0.0.0", \
     "--port", "6865", \
     "--json-api-port", "7575", \
     "--auth-jwt-hs256-unsafe", "canton-ping-dev-secret"]
