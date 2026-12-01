# Pirahna AI — Enterprise AI Starter
# Top-level entry points. Per-framework implementation lives under apps/.

STACK ?= go

.PHONY: setup up down verify reset-demo

## Guide first-time setup: account auth, app/environment/role registration,
## and agent-runtime connectivity.
setup:
	./scripts/setup

## Start MongoDB + the selected framework API + the shared MCP server.
up:
	docker compose --profile $(STACK) up -d --build
	@echo "Started stack=$(STACK). API: http://localhost:8081  MCP: http://localhost:$(MCP_PORT)"

## Stop services without deleting data.
down:
	docker compose down

## Run the contract + authorization + MCP verification for the selected stack.
verify:
	./scripts/verify $(STACK)

## Reset the demo to synthetic seed data (destructive).
reset-demo:
	./scripts/reset-demo
