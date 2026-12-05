#!/bin/sh
set -eu
export NODE_USE_ENV_PROXY=1
export HTTPS_PROXY="${FIXIE_PROXY_URL:?FIXIE_PROXY_URL is not set}"
exec node dist/index.js