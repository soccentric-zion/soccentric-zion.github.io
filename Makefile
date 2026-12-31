# Makefile — standard fleet entry point.
#
# This repository does not use Make to build anything. The build and clean
# targets are deliberate no-ops so automation can run the same commands in
# every repository without special-casing this one.

.PHONY: all build clean help

.DEFAULT_GOAL := help

all: build

build:
	@echo "soccentric-zion.github.io: nothing to build (this repository has no build step)."

clean:
	@echo "soccentric-zion.github.io: nothing to clean (this repository has no build step)."

help:
	@echo "soccentric-zion.github.io — available targets:"
	@echo "  make build   Print a no-op build message"
	@echo "  make clean   Print a no-op clean message"
	@echo "  make help    Show this help"

# Standard fleet targets: every repository exposes setup/build/test/lint.

.PHONY: setup
setup:
	@echo "soccentric-zion.github.io: not applicable: this repository has no setup step."

.PHONY: test
test:
	@echo "soccentric-zion.github.io: not applicable: this repository has no test step."

.PHONY: lint
lint:
	@echo "soccentric-zion.github.io: not applicable: this repository has no lint step."

# Standard fleet target: run the same stages as .basecamp.yml locally.
.PHONY: ci
ci: ## Run the Basecamp pipeline stages locally (setup, build, test, lint)
	@./bootstrap.sh
