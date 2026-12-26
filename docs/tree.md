# mailchimp-mcp-server - Directory Structure

Generated on: 2026-12-26 00:43:25

```text
mailchimp-mcp-server/
├── .claude-plugin/
│   └── plugin.json
├── .codex-plugin/
│   ├── mcp.json
│   └── plugin.json
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   ├── bug_report.yml
│   │   ├── config.yml
│   │   └── feature_request.yml
│   ├── workflows/
│   │   └── codeql.yml
│   ├── CODE_OF_CONDUCT.md
│   ├── CONTRIBUTING.md
│   ├── FUNDING.yml
│   └── SECURITY.md
├── .vscode/
│   ├── extensions.json
│   └── settings.json
├── assets/
├── changelog/
│   ├── 0.3.x/
│   ├── 0.4.x/
│   ├── 0.5.x/
│   ├── 0.6.x/
│   ├── 0.7.x/
│   └── template.md
├── docs/
│   ├── reference/
│   │   └── README.md
│   ├── api-key.md
│   ├── design.md
│   ├── email-design-playbook.md
│   └── plan-local-authoring.md
├── framework-skills/
│   ├── add-app-tool/
│   │   └── SKILL.md
│   ├── add-prompt/
│   │   └── SKILL.md
│   ├── add-resource/
│   │   └── SKILL.md
│   ├── add-service/
│   │   └── SKILL.md
│   ├── add-skill/
│   │   └── SKILL.md
│   ├── add-test/
│   │   └── SKILL.md
│   ├── add-tool/
│   │   └── SKILL.md
│   ├── api-auth/
│   │   └── SKILL.md
│   ├── api-canvas/
│   │   └── SKILL.md
│   ├── api-config/
│   │   └── SKILL.md
│   ├── api-context/
│   │   └── SKILL.md
│   ├── api-errors/
│   │   └── SKILL.md
│   ├── api-linter/
│   │   └── SKILL.md
│   ├── api-mirror/
│   │   └── SKILL.md
│   ├── api-services/
│   │   ├── references/
│   │   │   ├── graph.md
│   │   │   ├── llm.md
│   │   │   └── speech.md
│   │   └── SKILL.md
│   ├── api-telemetry/
│   │   └── SKILL.md
│   ├── api-testing/
│   │   └── SKILL.md
│   ├── api-utils/
│   │   ├── references/
│   │   │   ├── formatting.md
│   │   │   ├── parsing.md
│   │   │   └── security.md
│   │   └── SKILL.md
│   ├── api-workers/
│   │   └── SKILL.md
│   ├── code-simplifier/
│   │   └── SKILL.md
│   ├── design-mcp-server/
│   │   └── SKILL.md
│   ├── field-test/
│   │   └── SKILL.md
│   ├── git-wrapup/
│   │   └── SKILL.md
│   ├── maintenance/
│   │   └── SKILL.md
│   ├── orchestrations/
│   │   ├── workflows/
│   │   │   ├── field-test-fix.md
│   │   │   ├── fix-wrapup-release.md
│   │   │   ├── greenfield-build.md
│   │   │   └── maintenance-release.md
│   │   └── SKILL.md
│   ├── polish-docs-meta/
│   │   ├── references/
│   │   │   ├── agent-protocol.md
│   │   │   ├── package-meta.md
│   │   │   ├── readme.md
│   │   │   └── server-json.md
│   │   └── SKILL.md
│   ├── release-and-publish/
│   │   └── SKILL.md
│   ├── release-pr-review/
│   │   └── SKILL.md
│   ├── report-issue-framework/
│   │   └── SKILL.md
│   ├── report-issue-local/
│   │   └── SKILL.md
│   ├── security-pass/
│   │   └── SKILL.md
│   ├── setup/
│   │   └── SKILL.md
│   ├── techniques/
│   │   ├── references/
│   │   │   └── outline-on-overflow.md
│   │   └── SKILL.md
│   └── tool-defs-analysis/
│       └── SKILL.md
├── scripts/
│   ├── build-changelog.ts
│   ├── build.ts
│   ├── check-dependency-specifiers.ts
│   ├── check-docs-sync.ts
│   ├── check-framework-antipatterns.ts
│   ├── check-skill-versions.ts
│   ├── check-skills-sync.ts
│   ├── clean-mcpb.ts
│   ├── clean.ts
│   ├── devcheck.ts
│   ├── install-otel.ts
│   ├── lint-mcp.ts
│   ├── lint-packaging.ts
│   ├── list-skills.ts
│   ├── prune-musl-packages.ts
│   ├── release-github.ts
│   ├── split-changelog.ts
│   └── tree.ts
├── skills/
│   └── mailchimp-guide/
│       └── SKILL.md
├── src/
│   ├── config/
│   │   └── server-config.ts
│   ├── mcp-server/
│   │   ├── prompts/
│   │   │   └── definitions/
│   │   │       ├── index.ts
│   │   │       └── newsletter-from-source.prompt.ts
│   │   ├── resources/
│   │   │   └── definitions/
│   │   │       ├── index.ts
│   │   │       ├── mailchimp-account.resource.ts
│   │   │       ├── mailchimp-audience.resource.ts
│   │   │       ├── mailchimp-campaign-report.resource.ts
│   │   │       └── mailchimp-campaign.resource.ts
│   │   └── tools/
│   │       ├── definitions/
│   │       │   ├── index.ts
│   │       │   ├── mailchimp-account.tool.ts
│   │       │   ├── mailchimp-assets.tool.ts
│   │       │   ├── mailchimp-audience-overview.tool.ts
│   │       │   ├── mailchimp-audiences.tool.ts
│   │       │   ├── mailchimp-campaign-report.tool.ts
│   │       │   ├── mailchimp-campaigns.tool.ts
│   │       │   ├── mailchimp-files.tool.ts
│   │       │   ├── mailchimp-find-subscriber.tool.ts
│   │       │   ├── mailchimp-import-subscribers.tool.ts
│   │       │   ├── mailchimp-local-templates.tool.ts
│   │       │   ├── mailchimp-merge-fields.tool.ts
│   │       │   ├── mailchimp-playbook.tool.ts
│   │       │   ├── mailchimp-replicate-campaign.tool.ts
│   │       │   ├── mailchimp-reports.tool.ts
│   │       │   ├── mailchimp-search.tool.ts
│   │       │   ├── mailchimp-segments.tool.ts
│   │       │   ├── mailchimp-send-campaign.tool.ts
│   │       │   ├── mailchimp-subscribers.tool.ts
│   │       │   ├── mailchimp-templates.tool.ts
│   │       │   └── mailchimp-upsert-subscriber.tool.ts
│   │       └── shared/
│   │           ├── asset-rewrite.ts
│   │           ├── campaign-content-snapshot.ts
│   │           ├── campaign-dispatch-confirmation.ts
│   │           ├── campaign-labels.ts
│   │           ├── consent-record.ts
│   │           ├── list-enrichment.ts
│   │           ├── markdown-values.ts
│   │           ├── resolve-local-template.ts
│   │           ├── row-table.ts
│   │           ├── subscriber-address.ts
│   │           ├── subscription-confirmation.ts
│   │           └── template-sections-doc.ts
│   ├── services/
│   │   ├── assets/
│   │   │   ├── asset-cache.ts
│   │   │   ├── asset-service.ts
│   │   │   └── rewrite.ts
│   │   ├── mailchimp/
│   │   │   ├── mailchimp-service.ts
│   │   │   ├── normalize.ts
│   │   │   └── types.ts
│   │   └── templates/
│   │       └── template-service.ts
│   └── index.ts
├── templates/
│   ├── redden-gardens-april-2026.eta
│   └── welcome.eta
├── tests/
│   ├── config/
│   │   ├── server-config.test.ts
│   │   └── session-posture.test.ts
│   ├── helpers/
│   │   └── report-fixture.ts
│   ├── mcp-server/
│   │   └── tools/
│   │       └── shared/
│   │           └── resolve-local-template.test.ts
│   ├── packaging/
│   │   └── cache-exclusion.test.ts
│   ├── prompts/
│   │   └── newsletter-from-source.test.ts
│   ├── resources/
│   ├── scripts/
│   │   └── bundle-agent-docs.test.ts
│   ├── services/
│   │   ├── assets/
│   │   │   ├── asset-service.test.ts
│   │   │   └── rewrite.test.ts
│   │   ├── mailchimp/
│   │   │   ├── mailchimp-service.test.ts
│   │   │   └── normalize.test.ts
│   │   └── templates/
│   │       └── template-service.test.ts
│   └── tools/
│       ├── shared/
│       │   ├── list-enrichment.test.ts
│       │   └── row-table.test.ts
│       ├── campaign-content.test.ts
│       ├── campaign-dispatch-confirmation.test.ts
│       ├── campaign-dispatch-http.test.ts
│       ├── existing-campaign-actions.test.ts
│       ├── input-coercion.test.ts
│       ├── mailchimp-assets.test.ts
│       ├── mailchimp-audiences.test.ts
│       ├── mailchimp-campaign-report.test.ts
│       ├── mailchimp-campaigns.test.ts
│       ├── mailchimp-files.test.ts
│       ├── mailchimp-find-subscriber.test.ts
│       ├── mailchimp-local-templates.test.ts
│       ├── mailchimp-merge-fields.test.ts
│       ├── mailchimp-playbook-suggestions.test.ts
│       ├── mailchimp-playbook.test.ts
│       ├── mailchimp-reports.test.ts
│       ├── mailchimp-segments.test.ts
│       ├── mailchimp-subscribers.test.ts
│       ├── mailchimp-templates.test.ts
│       ├── newsletter-markdown.test.ts
│       ├── subscriber-safety.test.ts
│       └── template-sections-doc.test.ts
├── .dockerignore
├── .env.example
├── .gitattributes
├── .gitignore
├── .mcpbignore
├── AGENTS.md
├── biome.json
├── bun.lock
├── bunfig.toml
├── CHANGELOG.md
├── CLAUDE.md
├── devcheck.config.json
├── Dockerfile
├── LICENSE
├── manifest.json
├── mcp.json
├── package.json
├── plugin.json
├── README.md
├── server.json
├── tsconfig.build.json
├── tsconfig.json
├── tsconfig.scripts.json
└── vitest.config.ts
```

_Note: This tree excludes files and directories matched by .gitignore and default patterns._
