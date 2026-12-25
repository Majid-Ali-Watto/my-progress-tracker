# Use node from PATH; fall back to the newest nvm install when node isn't on PATH.
ifeq ($(shell command -v node 2>/dev/null),)
NVM_BIN := $(lastword $(sort $(wildcard $(HOME)/.nvm/versions/node/*/bin)))
ifneq ($(NVM_BIN),)
export PATH := $(NVM_BIN):$(PATH)
endif
endif

.DEFAULT_GOAL := help
.PHONY: help install env build app dev deb install-desktop uninstall-desktop apparmor api api-dev test lint format clean

help: ## Show available targets
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-18s\033[0m %s\n", $$1, $$2}'

install: ## Install dependencies (incl. Electron binary)
	npm install
	@test -f node_modules/electron/path.txt || node node_modules/electron/install.js

env: ## Create .env from .env.example (for Jira sync)
	@test -f .env && echo ".env already exists" || (cp .env.example .env && echo "Created .env — fill in JIRA_* values")

build: ## Build the API
	npm run build

app: build ## Build and launch the desktop app
	npx electron .

dev: ## Launch the desktop app without rebuilding
	npx electron .

APPARMOR_PROFILE := /etc/apparmor.d/my-progress-tracker

install-desktop: build ## Add the app to the app menu (launch it without VS Code)
	node electron/main/desktop-entry.js install
	@$(MAKE) --no-print-directory apparmor

# Ubuntu 24.04+ blocks the user namespaces Electron's sandbox needs, so an app-menu launch aborts
# ("SUID sandbox helper ... not configured correctly"). The profile allows them for this binary only.
apparmor: ## Allow Electron's sandbox under Ubuntu's AppArmor rules (asks for sudo)
	@if [ "$$(sysctl -n kernel.apparmor_restrict_unprivileged_userns 2>/dev/null)" = 1 ]; then \
	  node electron/main/desktop-entry.js apparmor | sudo tee $(APPARMOR_PROFILE) >/dev/null && \
	  sudo apparmor_parser -r $(APPARMOR_PROFILE) && echo "Installed $(APPARMOR_PROFILE)"; \
	else echo "AppArmor does not restrict user namespaces here: no profile needed"; fi

uninstall-desktop: ## Remove the app-menu entry and autostart
	node electron/main/desktop-entry.js uninstall

api: build ## Run the API only (production build)
	npm run start:prod

api-dev: ## Run the API only (watch mode)
	npm run start:dev

test: ## Run tests
	npm test

lint: ## Lint the API sources
	npm run lint

format: ## Format the API sources
	npm run format

deb: ## Build the installation file, build/my-progress-tracker_<version>_amd64.deb
	packaging/build-deb.sh

clean: ## Remove build output
	rm -rf dist
