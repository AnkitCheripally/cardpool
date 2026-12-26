#!/usr/bin/env bash
# CardPool one-command local startup (macOS / Linux).
# Starts backend (dev/sandbox, seeded) + web app, waits for health, prints
# URLs + sandbox logins. Ctrl+C stops both.
# Overrides: BACKEND_PORT=8080 APP_PORT=5173 ./scripts/start.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKEND_PORT="${BACKEND_PORT:-8080}"
APP_PORT="${APP_PORT:-5173}"
BACKEND_PID=""
APP_PID=""

fail() { echo "ERROR: $*" >&2; exit 1; }

# --- Prerequisites ---------------------------------------------------------
command -v java >/dev/null 2>&1 || fail "Java 21 not found.
  macOS:  brew install --cask temurin@21
  Ubuntu: sudo apt install openjdk-21-jdk
  Or download Temurin 21: https://adoptium.net/temurin/releases/?version=21"
JAVA_MAJOR="$(java -version 2>&1 | head -1 | sed -E 's/.*version "([0-9]+).*/\1/')"
[ "${JAVA_MAJOR:-0}" -ge 21 ] 2>/dev/null || fail "Java 21+ required (found major version '${JAVA_MAJOR:-unknown}').
  Install Temurin 21: https://adoptium.net/temurin/releases/?version=21"

command -v node >/dev/null 2>&1 || fail "Node 20+ not found.
  macOS:  brew install node@24
  Ubuntu: sudo apt install nodejs npm   (or use nvm: nvm install 24)
  Or download: https://nodejs.org/"
NODE_MAJOR="$(node -v | sed -E 's/^v([0-9]+).*/\1/')"
[ "${NODE_MAJOR:-0}" -ge 20 ] 2>/dev/null || fail "Node 20+ required (found $(node -v)). See https://nodejs.org/"
command -v npm >/dev/null 2>&1 || fail "npm not found (it ships with Node: https://nodejs.org/)"

for port in "$BACKEND_PORT" "$APP_PORT"; do
  if (command -v lsof >/dev/null 2>&1 && lsof -iTCP:"$port" -sTCP:LISTEN >/dev/null 2>&1) \
     || (command -v ss >/dev/null 2>&1 && ss -ltn | grep -q ":$port "); then
    fail "Port $port is already in use. Stop that process or override: BACKEND_PORT=18080 APP_PORT=15173 ./scripts/start.sh"
  fi
done

cleanup() {
  echo ""
  echo "Stopping CardPool..."
  [ -n "$APP_PID" ] && kill "$APP_PID" 2>/dev/null || true
  [ -n "$BACKEND_PID" ] && kill "$BACKEND_PID" 2>/dev/null || true
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

# --- Frontend dependencies (first run only) --------------------------------
if [ ! -d "$ROOT/app/node_modules" ]; then
  echo "Installing web app dependencies (first run)..."
  (cd "$ROOT/app" && npm install)
fi

# --- Backend ---------------------------------------------------------------
echo "Starting backend on http://localhost:$BACKEND_PORT (dev/sandbox profile)..."
(cd "$ROOT/backend" && CORS_ALLOWED_ORIGINS="http://localhost:$APP_PORT,http://localhost:5173,http://localhost:4173" \
  sh mvnw -q spring-boot:run -Dspring-boot.run.profiles=dev \
  "-Dspring-boot.run.arguments=--server.port=$BACKEND_PORT") &
BACKEND_PID=$!

echo "Waiting for backend health..."
for _ in $(seq 1 90); do
  if curl -fs "http://localhost:$BACKEND_PORT/actuator/health" 2>/dev/null | grep -q '"UP"'; then
    echo "Backend UP."
    break
  fi
  kill -0 "$BACKEND_PID" 2>/dev/null || fail "Backend exited during startup — see output above."
  sleep 2
done
curl -fs "http://localhost:$BACKEND_PORT/actuator/health" >/dev/null 2>&1 \
  || fail "Backend did not become healthy in time — see output above."

# --- Web app ---------------------------------------------------------------
echo "Starting web app on http://localhost:$APP_PORT ..."
(cd "$ROOT/app" && VITE_API_BASE_URL="http://localhost:$BACKEND_PORT" \
  npm run dev -- --port "$APP_PORT" --strictPort --host localhost) &
APP_PID=$!

for _ in $(seq 1 30); do
  curl -fs "http://localhost:$APP_PORT" >/dev/null 2>&1 && break
  kill -0 "$APP_PID" 2>/dev/null || fail "Web app exited during startup — see output above."
  sleep 1
done

cat <<EOF

============================================================
 CardPool is running
============================================================
 Web app:   http://localhost:$APP_PORT
 Backend:   http://localhost:$BACKEND_PORT/actuator/health
 Swagger:   http://localhost:$BACKEND_PORT/swagger-ui.html
 H2 (dev):  http://localhost:$BACKEND_PORT/h2-console
            JDBC jdbc:h2:mem:cardpool · user sa · empty password

 Sandbox logins (local demo only):
   USER           user@cardpool.local    / User@12345
   ADMIN          admin@cardpool.local   / Admin@123
   SUPPORT_AGENT  support@cardpool.local / Support@123
   Sandbox OTP:   123456

 Press Ctrl+C to stop both services.
============================================================
EOF

wait "$BACKEND_PID" "$APP_PID"
