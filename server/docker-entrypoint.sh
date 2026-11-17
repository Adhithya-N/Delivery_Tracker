#!/bin/sh
set -e

# If DATABASE_URL is set and points to localhost or 127.0.0.1, convert to host.docker.internal
# so the container connects to the host machine's existing PostgreSQL service.
if [ -n "$DATABASE_URL" ]; then
  export DATABASE_URL=$(echo "$DATABASE_URL" | sed -e 's/@localhost:/@host.docker.internal:/g' -e 's/@127\.0\.0\.1:/@host.docker.internal:/g')
fi

exec "$@"
