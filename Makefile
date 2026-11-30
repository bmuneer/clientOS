.PHONY: setup up down logs test build
setup:
	python3 scripts/setup_env.py
up: setup
	docker compose up --build -d --wait
down:
	docker compose down
logs:
	docker compose logs -f --tail=100
test:
	cd backend && .venv/bin/pytest -q
	cd frontend && npm run typecheck
build:
	docker compose build
