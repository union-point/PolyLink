SHELL := /bin/bash

load_env = source tools/local/env.sh
maven = ./backend/mvnw -f backend/pom.xml
schema = $(maven) compile exec:java -Dexec.mainClass=am.polylink.database.SchemaCommand
migration_credentials = MIGRATION_DB_USERNAME="$${MIGRATION_DB_USERNAME:-$$DB_USERNAME}" \
                        MIGRATION_DB_PASSWORD="$${MIGRATION_DB_PASSWORD:-$$DB_PASSWORD}"

export OPERATOR_DIR MIGRATION_TARGET

.PHONY: help setup env frontend backend infra openbao-token
.PHONY: migrate-upgrade migrate-inventory db-health
.PHONY: test test-full test-forum test-posts test-profile test-local test-backend

help:
	@printf '%s\n' \
	  'make setup              Prepare local configuration' \
	  'make env                Open Bash with the local environment loaded' \
	  'make frontend           Run the frontend on port 8001' \
	  'make backend            Run the backend on port 3004' \
	  'make infra              Start OpenBao and Mailpit' \
	  'make openbao-token      Unseal OpenBao and create or renew the backend token' \
	  '                        Optional: OPERATOR_DIR=/path/to/operator-state' \
	  'make migrate-inventory  Inspect the database schema' \
	  'make migrate-upgrade    Apply migrations (optional: MIGRATION_TARGET=12 or 18)' \
	  'make db-health          Check SQL Server with the backend credentials' \
	  'make test               Run the standard automated suite' \
	  'make test-full          Run the full disposable acceptance suite' \
	  'make test-forum         Run focused forum acceptance checks' \
	  'make test-posts         Run focused posts acceptance checks' \
	  'make test-profile       Run focused profile acceptance checks' \
	  'make test-local         Run local tooling unit tests' \
	  'make test-backend       Run Maven verification'

setup:
	bash tools/local/setup.sh

env:
	@$(load_env) && exec bash --noprofile --norc -i

frontend:
	python3 server.py --port 8001

backend:
	$(load_env) && cd backend && exec ./mvnw spring-boot:run

infra:
	$(load_env) && docker compose -f "$$POLYLINK_SECURITY_COMPOSE" up -d openbao mailpit

openbao-token:
	bash tools/local/provision-openbao.sh $${OPERATOR_DIR:+--operator-dir "$$OPERATOR_DIR"}

migrate-upgrade:
	$(load_env) && $(migration_credentials) $(schema) -Dexec.args="upgrade$${MIGRATION_TARGET:+ --target=$$MIGRATION_TARGET}"

migrate-inventory:
	$(load_env) && $(migration_credentials) $(schema) -Dexec.args=inventory

db-health:
	$(load_env) && $(schema) -Dexec.args=health

test:
	bash tools/local/test.sh

test-full test-forum test-posts test-profile:
	bash tools/local/test.sh --$(@:test-%=%)

test-local:
	python3 -m unittest discover -s tools/local -p 'test_*.py'

test-backend:
	JAVA_HOME="$$(python3 tools/local/setup.py --java-home)" && export JAVA_HOME && $(maven) verify
