.PHONY: up down dev dev-backoffice dev-storefront test lint typecheck migrate install clean logs sync-plan

# ── Docker stack ─────────────────────────────────────────────────────────────
up: ## Build + start the Docker stack (pocketbase, hermes, cloudflared)
	docker compose up -d --build

down: ## Stop the Docker stack
	docker compose down

logs: ## Tail container logs
	docker compose logs -f

migrate: ## Run PocketBase migrations (inside the running container)
	docker compose exec pocketbase ./pocketbase migrate up

# ── Dev apps (bun) ───────────────────────────────────────────────────────────
dev: dev-backoffice dev-storefront ## Run both apps in dev mode (background)

dev-backoffice: ## Back-office at http://localhost:3002
	bun run --cwd apps/backoffice dev &

dev-storefront: ## Storefront at http://localhost:3001
	bun run --cwd apps/storefront dev &

# ── Quality gates ────────────────────────────────────────────────────────────
test: ## Run the full test suite (unit + stage tests)
	bun test

lint: ## Lint all workspaces
	bun --filter '*' lint

typecheck: ## TypeScript strict typecheck
	bunx tsc --noEmit

install: ## Install workspace deps with bun
	bun install

# ── Docs sync ────────────────────────────────────────────────────────────────
sync-plan: ## Sync the approved implementation-plan mirror with the PRD
	bash scripts/sync-plan.sh
