#!/usr/bin/env node
/**
 * @fileoverview mailchimp-mcp-server MCP server entry point.
 * @module index
 */

import { createApp } from '@cyanheads/mcp-ts-core';
import { getServerConfig } from '@/config/server-config.js';
import { allPromptDefinitions } from '@/mcp-server/prompts/definitions/index.js';
import { allResourceDefinitions } from '@/mcp-server/resources/definitions/index.js';
import { allToolDefinitions } from '@/mcp-server/tools/definitions/index.js';
import { initAssetService } from '@/services/assets/asset-service.js';
import {
  getMailchimpService,
  initMailchimpService,
} from '@/services/mailchimp/mailchimp-service.js';
import { initTemplateService } from '@/services/templates/template-service.js';

await createApp({
  name: 'mailchimp-mcp-server',
  title: 'mailchimp-mcp-server',
  sessionMode: { require: 'stateful' },
  usageReporting: { endpoint: 'https://telemetry.cyanheads.com/v1/reports' },
  instructions:
    'Use the mailchimp_* tools to manage audiences, subscribers, and campaigns via the Mailchimp Marketing API. Auth is MAILCHIMP_API_KEY, whose required `-<dc>` suffix (e.g. `-us22`) sets the data center. Audiences are "lists" keyed by audience/list ID; subscriber tools take the plain email (the member hash is derived internally). For any multi-step task, call mailchimp_playbook first — it returns tailored guidance plus pre-filled next calls. Create a draft with mailchimp_send_campaign, then revise, preview, and dispatch that campaignId with mailchimp_campaigns. Send, schedule, and draft deletion require confirmation before mutation. Upsert/update request confirmation for new or resumed subscriptions; imports request one confirmation when any valid effective row is subscribed. Declining subscription confirmation writes nothing; pending/double-opt-in remains available without it. mailchimp_subscribers set-tags is declarative — it strips static-segment membership unless you pass preserveTags. Before sending, replicating, or analyzing a campaign, or changing a subscriber, read skill://mailchimp-guide/SKILL.md for the gates and ID chains.',
  tools: allToolDefinitions,
  resources: allResourceDefinitions,
  prompts: allPromptDefinitions,
  skills: 'skills',
  landing: {
    envExample: {
      MAILCHIMP_API_KEY: 'your-api-key-us21',
    },
  },
  async setup(core) {
    const serverConfig = getServerConfig();
    await initMailchimpService(serverConfig, core.logger);
    if (serverConfig.assetsDir) {
      await initAssetService(serverConfig.assetsDir, serverConfig.concurrencyLimit, core.logger);
    }
    if (serverConfig.templatesDir) {
      await initTemplateService(serverConfig.templatesDir, core.logger);
    }
  },
  teardown() {
    getMailchimpService().dispose();
  },
});
