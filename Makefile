# CardPool developer shortcuts. `make dev` runs everything locally.
.PHONY: dev backend app extension test lint build docker help

help: ## Show available targets
	@grep -E '^[a-z-]+:.*##' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  %-10s %s\n", $$1, $$2}'

dev: ## One-command local run (backend + web app, seeded sandbox)
	./scripts/start.sh

backend: ## Backend only (dev/sandbox profile, port 8080)
	cd backend && sh mvnw spring-boot:run -Dspring-boot.run.profiles=dev

app: ## Web app only (Vite, port 5173)
	cd app && npm install && npm run dev

extension: ## Build loadable Chrome extension (extension/dist)
	cd extension && npm install && npm run build

test: ## All tests (backend JUnit + app Vitest)
	cd backend && sh mvnw -B test
	cd app && npm test

lint: ## App quality gates (typecheck, lint, format check)
	cd app && npm run typecheck && npm run lint && npm run format:check

build: ## Production builds (backend jar, app, extension)
	cd backend && sh mvnw -B -DskipTests package
	cd app && npm run build
	cd extension && npm run build

docker: ## Full stack via Docker Compose (Postgres + Redis + backend + frontend)
	docker compose up --build
