NODE ?= node
NPM ?= npm

.PHONY: gate unit e2e build simulate accept

gate:
	$(NPM) run gate

unit:
	$(NPM) run test:unit

build:
	$(NPM) run build

e2e: build
	$(NPM) run test:e2e


simulate:
	$(NPM) run simulate

# 完整检查：门禁、单测、构建、体积预算、浏览器测试、30 句试玩、异常输入、规则签名
accept: gate unit build
	$(NPM) run check:bundle
	$(NPM) run test:e2e
	$(NODE) scripts/playbot.mjs
	$(NODE) scripts/redteam.mjs
	$(NPM) run check:variants
