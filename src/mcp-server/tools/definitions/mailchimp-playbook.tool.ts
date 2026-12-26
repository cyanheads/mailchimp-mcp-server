/**
 * @fileoverview `mailchimp_playbook` — procedural guidance merged with live
 * account state. Returns markdown instructions tailored to current numbers,
 * a `nextToolSuggestions` list so the agent can chain follow-up calls
 * deterministically, and `resourceSuggestions` with ready-to-read resource
 * URIs. Read-only; the agent does the work with other tools.
 * @module mcp-server/tools/definitions/mailchimp-playbook.tool
 */

import { tool, z } from '@cyanheads/mcp-ts-core';
import { JsonRpcErrorCode, validationError } from '@cyanheads/mcp-ts-core/errors';
import { firstLabel } from '@/mcp-server/tools/shared/campaign-labels.js';
import { codeText, headingText, inlineText } from '@/mcp-server/tools/shared/markdown-values.js';
import {
  getMailchimpService,
  mailchimpMemberHash,
} from '@/services/mailchimp/mailchimp-service.js';

const TopicSchema = z
  .enum([
    'send',
    'post-send-review',
    'deliverability',
    'list-hygiene',
    'onboarding',
    'subscriber-triage',
    'design-campaign',
  ])
  .describe(
    "Which playbook to render. `send` — compose & dispatch a campaign. `post-send-review` — interpret a just-sent campaign. `deliverability` — diagnose bounces / abuse / low engagement. `list-hygiene` — clean a stale audience. `onboarding` — first-time setup walk-through. `subscriber-triage` — investigate one subscriber. `design-campaign` — compose a well-designed editorial newsletter (palette, typography, graphics via CDN, subject/preview craft) tailored to the audience's engagement profile.",
  );

const InputSchema = z.object({
  topic: TopicSchema,
  audienceId: z
    .string()
    .optional()
    .describe(
      'Audience ID. Needed for `send`, `list-hygiene`, `subscriber-triage`, `design-campaign` (to scope the probe).',
    ),
  campaignId: z.string().optional().describe('Campaign ID. Needed for `post-send-review`.'),
  email: z.string().optional().describe('Subscriber email. Needed for `subscriber-triage`.'),
});

const NextToolSchema = z
  .object({
    toolName: z.string().describe('Tool to call next.'),
    reason: z.string().describe('Why this tool, in the current context.'),
    args: z
      .record(z.string(), z.unknown())
      .describe(
        'Arguments pre-filled from the live state; {} when the tool takes none. Campaign copy and content are left for you to add.',
      ),
  })
  .describe('A recommended follow-up tool call, with reason and pre-filled arguments.');

const ResourceSuggestionSchema = z
  .object({
    uri: z.string().describe('Complete resource URI, ready for resources/read.'),
    reason: z.string().describe('What reading this resource gives you, in the current context.'),
  })
  .describe('A resource worth reading next, built from an ID this call fetched.');

const OutputSchema = z.object({
  topic: TopicSchema,
  instructions: z.string().describe('Markdown walkthrough tailored to the live numbers.'),
  liveState: z
    .record(z.string(), z.unknown())
    .describe(
      'The live state the playbook folded in — same data is available via the suggested follow-up tools for verification or drill-down.',
    ),
  nextToolSuggestions: z
    .array(NextToolSchema)
    .describe('Ordered list of follow-up tool calls, with reasons; empty when none applies.'),
  resourceSuggestions: z
    .array(ResourceSuggestionSchema)
    .describe('Resources to read for the entities this call fetched; empty when none applies.'),
});

type Output = z.infer<typeof OutputSchema>;

const audienceUri = (audienceId: string): string => `mailchimp://audiences/${audienceId}`;
const campaignReportUri = (campaignId: string): string =>
  `mailchimp://campaigns/${campaignId}/report`;

const PCT = (v: number | undefined): string =>
  typeof v === 'number' ? `${(v * 100).toFixed(2)}%` : '—';

export const mailchimpPlaybookTool = tool('mailchimp_playbook', {
  description:
    'Returns a structured procedural playbook merged with live account state. Call this at the start of a complex multi-step task (designing a campaign, sending a campaign, reviewing a send, diagnosing deliverability, cleaning a list, onboarding, triaging a subscriber) to get a tailored walkthrough. Advice-only — call the suggested follow-up tools to execute. Returns markdown instructions + a live-state snapshot + `nextToolSuggestions` with pre-filled arguments + `resourceSuggestions` with resource URIs ready to read.',
  annotations: { readOnlyHint: true },
  input: InputSchema,
  output: OutputSchema,
  errors: [
    {
      reason: 'mailchimp_unauthorized',
      thrownBy: 'service',
      code: JsonRpcErrorCode.Unauthorized,
      when: 'Mailchimp returned 401 — API key invalid, revoked, or missing.',
      recovery:
        'Verify MAILCHIMP_API_KEY in env; rotate via Mailchimp → Account → Extras → API keys.',
    },
    {
      reason: 'mailchimp_forbidden',
      thrownBy: 'service',
      code: JsonRpcErrorCode.Forbidden,
      when: 'Mailchimp returned 403 — paid-tier feature or insufficient permissions.',
      recovery:
        'Inspect data.requiresPlan when present; otherwise the API key lacks scope for the playbook probe.',
    },
    {
      reason: 'mailchimp_not_found',
      thrownBy: 'service',
      code: JsonRpcErrorCode.NotFound,
      when: 'Mailchimp returned 404 — audienceId, campaignId, or subscriber email does not exist.',
      recovery:
        'Use mailchimp_audiences / mailchimp_campaigns / mailchimp_find_subscriber to verify the ID before re-invoking.',
    },
    {
      reason: 'mailchimp_rate_limited',
      thrownBy: 'service',
      code: JsonRpcErrorCode.RateLimited,
      when: 'Mailchimp returned 429 — too many concurrent requests.',
      recovery:
        'Retry after a brief delay; reduce MAILCHIMP_CONCURRENCY_LIMIT for bulk operations.',
      retryable: true,
    },
    {
      reason: 'subscriber_search_no_usable_match',
      code: JsonRpcErrorCode.ValidationError,
      when: 'Subscriber search returned matches but none had usable record data.',
      recovery:
        'Use mailchimp_find_subscriber with the same email to inspect the raw search response and pick a candidate.',
    },
  ] as const,

  async handler(input, ctx): Promise<Output> {
    const svc = getMailchimpService();

    switch (input.topic) {
      case 'onboarding': {
        const info = await svc.account.info(ctx);
        const totalSubs = info.total_subscribers ?? 0;
        const plan = info.pricing_plan_type ?? 'unknown';
        const instructions = [
          '# Onboarding walkthrough',
          '',
          `You're on account **${inlineText(info.account_name)}** (plan: ${inlineText(plan)}, total subscribers: ${totalSubs}).`,
          '',
          '1. **Confirm the account is set up.** `mailchimp_account` with `operation: info` should show your plan, email, and total subscribers.',
          '2. **See what audiences exist.** `mailchimp_audiences` with `operation: list`. Free plan allows 1 audience.',
          '3. **If no audience exists**, create one with `mailchimp_audiences` `operation: create`. Required fields: name, contact.{company,address1,city,state,zip,country}, permissionReminder, campaignDefaults.{fromName,fromEmail} (`language` defaults to `en`).',
          '4. **Review the audience schema.** `mailchimp_merge_fields` `operation: list` shows which subscriber attributes you can personalize on.',
          '5. **Add your first subscribers.** `mailchimp_upsert_subscriber` for one email at a time (status required), or `mailchimp_import_subscribers` for a batch (status defaults to `pending`). Use `pending` for double-opt-in. New or resumed `subscribed` status requires a confirmation round for documented consent before any writes; subscribed imports prompt once for the batch.',
          '6. **Snapshot the audience before sending.** `mailchimp_audience_overview` returns stats + growth + email clients + merge-field schema in one call.',
          '7. **Send your first campaign.** `mailchimp_send_campaign` with `mode: draft` or `mode: test` before doing `mode: send`.',
        ].join('\n');
        return {
          topic: 'onboarding',
          instructions,
          liveState: {
            accountName: info.account_name,
            plan,
            totalSubscribers: totalSubs,
            dataCenter: svc.dataCenter,
          },
          nextToolSuggestions: [
            {
              toolName: 'mailchimp_audiences',
              reason: 'See what audiences exist',
              args: { operation: 'list' },
            },
          ],
          resourceSuggestions: [],
        };
      }

      case 'send': {
        if (!input.audienceId) {
          throw validationError("'audienceId' is required for topic 'send'.");
        }
        const [audience, growth] = await Promise.all([
          svc.audiences.get(ctx, input.audienceId),
          svc.audiences
            .listGrowthHistory(ctx, input.audienceId, { count: 3 })
            .catch(() => ({ history: [], total_items: 0 })),
        ]);
        const recentNet = growth.history.reduce(
          (acc, h) => acc + (h.subscribed ?? 0) - (h.unsubscribed ?? 0),
          0,
        );
        const open = audience.stats?.open_rate;
        const click = audience.stats?.click_rate;
        const memberCount = audience.stats?.member_count ?? 0;
        const instructions = [
          headingText(`Send playbook — "${audience.name}"`, 1, 'Send playbook'),
          '',
          `**Current state:** ${memberCount} members, avg open ${PCT(open)}, avg click ${PCT(click)}, net growth last 3 months: ${recentNet >= 0 ? '+' : ''}${recentNet}.`,
          '',
          '1. **Pick a template or write content.** `mailchimp_templates` `operation: list` to browse saved templates. Or write HTML / plaintext directly.',
          '2. **Draft first.** Call `mailchimp_send_campaign` with `mode: draft` once. Keep the returned `campaignId` for each remaining step.',
          '3. **Revise and validate.** Resolve any checklist errors with `mailchimp_campaigns` `update` or `set-content` on that ID, then run `get-checklist`.',
          '4. **Send a test.** Use `mailchimp_campaigns` with `operation: send-test`, the same `campaignId`, addresses in `testEmails`, and `testSendType: html`. Proofread and repeat on that draft as needed.',
          '5. **Confirm the send.** After explicit user authorization, call `mailchimp_campaigns` with the same `campaignId`, `confirmSend: true`, and `operation: send` (or `schedule` with a future UTC quarter-hour `scheduleTime`). Complete the confirmation round. Declining leaves the draft available.',
          '6. **Post-send review.** Once status becomes `sent`, call `mailchimp_playbook` with `topic: post-send-review` and the returned `campaignId` for a tailored follow-up.',
          '',
          open !== undefined && open < 0.15
            ? '> **Note on deliverability:** your open rate is trending below industry norms — subject line and from-name quality matter more than frequency right now.'
            : '',
          recentNet < 0
            ? '> **Note on list health:** you are losing more subscribers than you gain. Consider `topic: list-hygiene` before sending.'
            : '',
        ]
          .filter(Boolean)
          .join('\n');
        return {
          topic: 'send',
          instructions,
          liveState: {
            audienceId: audience.id,
            audienceName: audience.name,
            memberCount,
            openRate: open,
            clickRate: click,
            recentNetGrowth: recentNet,
          },
          nextToolSuggestions: [
            {
              toolName: 'mailchimp_templates',
              reason: 'See saved templates before drafting',
              args: { operation: 'list', type: 'user' },
            },
            {
              toolName: 'mailchimp_send_campaign',
              reason: 'Draft the campaign and run the send-checklist',
              args: { audienceId: audience.id, mode: 'draft' },
            },
          ],
          resourceSuggestions: [
            {
              uri: audienceUri(audience.id),
              reason: 'Audience snapshot for the send target: stats, contact, campaign defaults',
            },
          ],
        };
      }

      case 'post-send-review': {
        if (!input.campaignId) {
          throw validationError("'campaignId' is required for topic 'post-send-review'.");
        }
        const report = await svc.reports.get(ctx, input.campaignId);
        const open = report.opens?.open_rate;
        const click = report.clicks?.click_rate;
        const sent = report.emails_sent;
        const ib = report.industry_stats;
        const benchmark = (actual: number | undefined, avg: number | undefined): string => {
          if (typeof actual !== 'number' || typeof avg !== 'number') return '';
          const delta = actual - avg;
          const sign = delta >= 0 ? '+' : '';
          return ` (${sign}${(delta * 100).toFixed(2)}pp vs industry)`;
        };
        /** Suppress rate-based advice on tiny sends — 0/1 isn't a "low rate", it's no signal. Threshold: 50 recipients gives roughly ±5pp confidence on a 15% rate. */
        const SAMPLE_THRESHOLD = 50;
        const tooSmall = typeof sent === 'number' && sent < SAMPLE_THRESHOLD;
        const canAnalyze = typeof sent === 'number' && !tooSmall;
        const instructions = [
          headingText(
            `Post-send review — "${firstLabel(report.campaign_title, report.subject_line) ?? report.id}"`,
            1,
            'Post-send review',
          ),
          '',
          `**Sent to:** ${sent ?? 'unavailable'}  `,
          `**Open rate:** ${typeof open === 'number' ? PCT(open) : 'unavailable'}${canAnalyze ? benchmark(open, ib?.open_rate) : ''}  `,
          `**Click rate:** ${typeof click === 'number' ? PCT(click) : 'unavailable'}${canAnalyze ? benchmark(click, ib?.click_rate) : ''}  `,
          `**Unsubscribed:** ${report.unsubscribed ?? 'unavailable'}  `,
          `**Abuse reports:** ${report.abuse_reports ?? 'unavailable'}  `,
          '',
          tooSmall
            ? `> **Sample too small for rate analysis.** ${sent} recipient${sent === 1 ? '' : 's'} — open/click rates are not meaningful below ~${SAMPLE_THRESHOLD}. Inspect raw events directly instead of treating percentages as signal.`
            : '',
          '1. **Get the full digest.** `mailchimp_campaign_report` returns top clicked links, top locations, recent unsubs, and industry benchmarks in one call.',
          tooSmall
            ? '2. **Inspect the raw event timeline.** `mailchimp_reports` `operation: slice` with `dimension: email-activity` shows per-recipient opens / clicks / bounces — far more useful than a rate at this volume.'
            : !canAnalyze || typeof open !== 'number'
              ? '2. **Open-rate analysis unavailable.** Recipient count and open rate are both needed to assess engagement.'
              : open < 0.15
                ? "2. **Low opens — look at subject/from.** Open rate is below typical industry benchmarks. Check `mailchimp_reports` with `dimension: advice` for Mailchimp's automated tips."
                : '2. **Opens look healthy.** Focus review on content → action funnel.',
          tooSmall
            ? '3. **Click-by-click drilldown.** `mailchimp_reports` `operation: slice` with `dimension: click-details` lists every URL with its click count — useful even when there are zero clicks.'
            : !canAnalyze || typeof click !== 'number'
              ? '3. **Click-rate analysis unavailable.** Recipient count and click rate are both needed to assess engagement.'
              : click < 0.02
                ? "3. **Low clicks — look at content.** Click rate is low; use `mailchimp_reports` `operation: slice` with `dimension: click-details` to see which links landed (and which didn't)."
                : '3. **Clicks are healthy — which CTAs won?** `mailchimp_reports` `operation: slice` with `dimension: click-details`.',
          typeof report.abuse_reports !== 'number'
            ? '4. **Abuse reports unavailable.** Mailchimp did not provide this metric.'
            : report.abuse_reports > 0
              ? '4. **⚠ Abuse reports present.** Review with `mailchimp_reports` `dimension: abuse-reports` — high counts damage deliverability.'
              : '4. **No abuse reports.** Good signal.',
          '5. **Unsub reasons.** `mailchimp_reports` with `dimension: unsubscribed` — the `reason` field tells you what drove the unsubs.',
          '6. **If this was bad, diagnose next.** `mailchimp_playbook` with `topic: deliverability`.',
        ]
          .filter(Boolean)
          .join('\n');
        return {
          topic: 'post-send-review',
          instructions,
          liveState: {
            campaignId: report.id,
            ...(sent !== undefined ? { emailsSent: sent } : {}),
            ...(open !== undefined ? { openRate: open } : {}),
            ...(click !== undefined ? { clickRate: click } : {}),
            ...(report.unsubscribed !== undefined ? { unsubscribed: report.unsubscribed } : {}),
            ...(report.abuse_reports !== undefined ? { abuseReports: report.abuse_reports } : {}),
            ...(ib?.open_rate !== undefined ? { industryOpenRate: ib.open_rate } : {}),
            ...(ib?.click_rate !== undefined ? { industryClickRate: ib.click_rate } : {}),
          },
          // An unsent campaign has no report: the digest call fails with `campaign_not_sent`.
          nextToolSuggestions: report.send_time
            ? [
                {
                  toolName: 'mailchimp_campaign_report',
                  reason: 'Full digest with top links, locations, recent unsubs, benchmarks',
                  args: { campaignId: report.id },
                },
                {
                  toolName: 'mailchimp_reports',
                  reason: 'Drill into advice from Mailchimp',
                  args: { operation: 'slice', campaignId: report.id, dimension: 'advice' },
                },
              ]
            : [
                {
                  toolName: 'mailchimp_campaigns',
                  reason: 'This campaign has not been sent, so it has no report; inspect the draft',
                  args: { operation: 'get', campaignId: report.id },
                },
              ],
          resourceSuggestions: report.send_time
            ? [
                {
                  uri: campaignReportUri(report.id),
                  reason: 'Headline report metrics for this campaign',
                },
              ]
            : [],
        };
      }

      case 'deliverability': {
        const reportsResp = await svc.reports
          .list(ctx, { count: 10 })
          .catch(() => ({ reports: [], total_items: 0 }));
        const recent = reportsResp.reports ?? [];
        const avgOpen = recent.length
          ? recent.reduce((a, r) => a + (r.opens?.open_rate ?? 0), 0) / recent.length
          : 0;
        const avgClick = recent.length
          ? recent.reduce((a, r) => a + (r.clicks?.click_rate ?? 0), 0) / recent.length
          : 0;
        const totalBounces = recent.reduce(
          (a, r) =>
            a +
            (r.bounces?.hard_bounces ?? 0) +
            (r.bounces?.soft_bounces ?? 0) +
            (r.bounces?.syntax_errors ?? 0),
          0,
        );
        const totalSent = recent.reduce((a, r) => a + (r.emails_sent ?? 0), 0);
        const bounceRate = totalSent > 0 ? totalBounces / totalSent : 0;
        const totalAbuse = recent.reduce((a, r) => a + (r.abuse_reports ?? 0), 0);
        const instructions = [
          '# Deliverability diagnosis',
          '',
          `Across the last ${recent.length} campaigns: avg open ${PCT(avgOpen)}, avg click ${PCT(avgClick)}, overall bounce rate ${PCT(bounceRate)}, ${totalAbuse} abuse reports.`,
          '',
          "1. **Check each campaign's advice.** `mailchimp_reports` `operation: slice` with `dimension: advice` per campaign gives Mailchimp's own automated recommendations.",
          bounceRate > 0.02
            ? "2. **⚠ High bounce rate.** >2% bounce is Mailchimp's deliverability threshold. Run `topic: list-hygiene` to clean stale addresses."
            : '2. **Bounce rate is within limits.** <2% is the target.',
          totalAbuse > 0
            ? '3. **⚠ Abuse reports across recent sends.** Investigate content/subject/from-name. Abuse correlates with unwanted content perception.'
            : '3. **No abuse reports across the last 10 campaigns.** Good signal.',
          avgOpen < 0.15
            ? '4. **Low open rate.** Weak from-name/subject or inbox-placement issues. Run a small A/B by sending the same content with a different subject to a test segment.'
            : '4. **Open rates look healthy.**',
          avgClick < 0.02
            ? '5. **Low click rate.** Content-driven; review CTA placement and wording.'
            : '5. **Click rates look healthy.**',
          '6. **Authentication.** Make sure your sending domain has SPF/DKIM/DMARC records set up in Mailchimp → Website → Domains.',
        ].join('\n');
        const latest = recent[0];
        // `list-hygiene` needs an audience: the latest report's, unless that audience was deleted.
        const latestAudienceId = latest?.list_is_active === false ? undefined : latest?.list_id;
        return {
          topic: 'deliverability',
          instructions,
          liveState: {
            campaignsAnalyzed: recent.length,
            avgOpenRate: avgOpen,
            avgClickRate: avgClick,
            overallBounceRate: bounceRate,
            totalAbuseReports: totalAbuse,
          },
          nextToolSuggestions: [
            {
              toolName: 'mailchimp_reports',
              reason: 'Get Mailchimp-generated advice for the most recent campaign',
              args: latest
                ? { operation: 'slice', campaignId: latest.id, dimension: 'advice' }
                : { operation: 'list' },
            },
            ...(latestAudienceId
              ? [
                  {
                    toolName: 'mailchimp_playbook',
                    reason: 'If bounce rate is high, plan list hygiene',
                    args: { topic: 'list-hygiene', audienceId: latestAudienceId },
                  },
                ]
              : []),
          ],
          resourceSuggestions: latest?.send_time
            ? [
                {
                  uri: campaignReportUri(latest.id),
                  reason: 'Headline report metrics for the most recent campaign',
                },
              ]
            : [],
        };
      }

      case 'list-hygiene': {
        if (!input.audienceId) {
          throw validationError("'audienceId' is required for topic 'list-hygiene'.");
        }
        const audience = await svc.audiences.get(ctx, input.audienceId);
        const m = audience.stats?.member_count ?? 0;
        const c = audience.stats?.cleaned_count ?? 0;
        const u = audience.stats?.unsubscribe_count ?? 0;
        const cleanedRatio = m > 0 ? c / m : 0;
        const instructions = [
          headingText(`List hygiene — "${audience.name}"`, 1, 'List hygiene'),
          '',
          `**Members:** ${m}  `,
          `**Cleaned (hard bounces):** ${c} (${PCT(cleanedRatio)})  `,
          `**Unsubscribed:** ${u}  `,
          '',
          '1. **Archive chronically disengaged subscribers.** Use `mailchimp_subscribers` `operation: list` with `status: subscribed` to pull recent members, then review their `stats.avg_open_rate`. Archive those under 10% over the last ~10 sends with `operation: archive`.',
          "2. **Review cleaned addresses.** `mailchimp_subscribers` `operation: list` with `status: cleaned` — these are hard bounces; confirm they're truly dead addresses before letting the count pile up (it's already hurting your sender reputation).",
          '3. **Check the growth history.** `mailchimp_audiences` `operation: list-growth` — a growing `cleaned` column often points to a corrupted import.',
          '4. **Tighten signup.** If cleaned ratio is high (>5%), consider enabling double opt-in on this audience (`mailchimp_audiences` `operation: update` with `doubleOptin: true`).',
          '5. **Do NOT delete the audience.** That destroys campaign history and stats. Archiving subscribers is the reversible approach.',
          '',
          cleanedRatio > 0.05
            ? '> **⚠** Your cleaned ratio is over 5%. Cleaning this audience *before* your next send is the highest-leverage thing you can do.'
            : '> Cleaned ratio is within normal bounds.',
        ].join('\n');
        return {
          topic: 'list-hygiene',
          instructions,
          liveState: {
            audienceId: audience.id,
            audienceName: audience.name,
            memberCount: m,
            cleanedCount: c,
            unsubscribeCount: u,
            cleanedRatio,
          },
          nextToolSuggestions: [
            {
              toolName: 'mailchimp_subscribers',
              reason: 'Pull cleaned subscribers for review',
              args: {
                operation: 'list',
                audienceId: audience.id,
                status: 'cleaned',
                count: 50,
              },
            },
            {
              toolName: 'mailchimp_audiences',
              reason: 'Check long-term growth trend for patterns',
              args: { operation: 'list-growth', audienceId: audience.id, count: 12 },
            },
          ],
          resourceSuggestions: [
            {
              uri: audienceUri(audience.id),
              reason:
                'Audience snapshot: member, cleaned, and unsubscribe counts, double-opt-in status',
            },
          ],
        };
      }

      case 'subscriber-triage': {
        if (!input.email) {
          throw validationError("'email' is required for topic 'subscriber-triage'.");
        }
        const searchParams: { query: string; listId?: string } = { query: input.email };
        if (input.audienceId) searchParams.listId = input.audienceId;
        const found = await svc.search.members(ctx, searchParams).catch(() => null);
        const exact = found?.exact_matches?.members ?? [];
        const fuzzy = found?.full_search?.members ?? [];
        if (exact.length === 0 && fuzzy.length === 0) {
          const hash = mailchimpMemberHash(input.email);
          return {
            topic: 'subscriber-triage',
            instructions: [
              `# Subscriber triage — ${codeText(input.email)}`,
              '',
              '**No matches** across search-members. They are not currently on any audience on this account.',
              '',
              '1. **If they should be here:** call `mailchimp_upsert_subscriber` to create them (`pending` for double-opt-in; `subscribed` requires a confirmation of documented consent before writes).',
              '2. **If they were archived:** archived subscribers are not returned by search. Re-subscribing via `mailchimp_upsert_subscriber` will resurrect the record.',
              "3. **If permanently deleted:** Mailchimp blocks re-adding GDPR-deleted emails. You'd need to use a different address.",
            ].join('\n'),
            liveState: {
              email: input.email,
              exactMatches: 0,
              fuzzyMatches: 0,
              computedHash: hash,
            },
            // The upsert requires an audience; with no match, only the caller can name one.
            nextToolSuggestions: input.audienceId
              ? [
                  {
                    toolName: 'mailchimp_upsert_subscriber',
                    reason: 'Create the subscriber if they should be here',
                    args: { email: input.email, audienceId: input.audienceId, status: 'pending' },
                  },
                ]
              : [],
            resourceSuggestions: [],
          };
        }
        const top = exact[0] ?? fuzzy[0];
        if (!top) {
          throw ctx.fail('subscriber_search_no_usable_match', undefined, {
            email: input.email,
          });
        }
        const instructions = [
          `# Subscriber triage — ${codeText(input.email)}`,
          '',
          `Found ${exact.length} exact and ${fuzzy.length} fuzzy matches. Working with the top match:`,
          `- **Audience:** ${codeText(top.list_id)}`,
          `- **Status:** ${inlineText(top.status)}`,
          `- **Rating:** ${top.member_rating ?? '—'}/5`,
          top.timestamp_opt ? `- **Opted in:** ${inlineText(top.timestamp_opt)}` : '',
          top.last_changed ? `- **Last changed:** ${inlineText(top.last_changed)}` : '',
          '',
          '1. **Get the full record.** `mailchimp_find_subscriber` with this email (and optional audienceId) enriches with merge fields, stats, and full tag list.',
          '2. **See their activity.** `mailchimp_subscribers` `operation: list-activity` shows what campaigns they opened/clicked.',
          '3. **Review notes / tags.** `mailchimp_subscribers` `operation: list-notes` and `operation: list-tags`.',
          top.status === 'unsubscribed'
            ? "4. **They unsubscribed.** Do NOT resubscribe them without explicit new consent — Mailchimp enforces this. Use the audience's signup form to give them the choice."
            : top.status === 'cleaned'
              ? '4. **Cleaned (hard bounce).** Their email is dead. Do not retry.'
              : '4. **They are active.** Update merge fields / tags / status via `mailchimp_subscribers` `operation: update` or `mailchimp_upsert_subscriber`.',
        ]
          .filter(Boolean)
          .join('\n');
        return {
          topic: 'subscriber-triage',
          instructions,
          liveState: {
            email: input.email,
            exactMatches: exact.length,
            fuzzyMatches: fuzzy.length,
            topMatch: {
              audienceId: top.list_id,
              subscriberId: top.id,
              status: top.status,
              memberRating: top.member_rating,
              lastChanged: top.last_changed,
            },
          },
          nextToolSuggestions: [
            {
              toolName: 'mailchimp_find_subscriber',
              reason: 'Full record with tags, merge fields, stats',
              args: {
                email: input.email,
                ...(input.audienceId ? { audienceId: input.audienceId } : {}),
              },
            },
            {
              toolName: 'mailchimp_subscribers',
              reason: 'Recent activity (opens, clicks)',
              args: {
                operation: 'list-activity',
                audienceId: top.list_id,
                email: input.email,
                count: 20,
              },
            },
          ],
          resourceSuggestions: [
            {
              uri: audienceUri(top.list_id),
              reason: "Snapshot of the top match's audience",
            },
          ],
        };
      }

      case 'design-campaign': {
        if (!input.audienceId) {
          throw validationError("'audienceId' is required for topic 'design-campaign'.");
        }
        const [audience, growth] = await Promise.all([
          svc.audiences.get(ctx, input.audienceId),
          svc.audiences
            .listGrowthHistory(ctx, input.audienceId, { count: 3 })
            .catch(() => ({ history: [], total_items: 0 })),
        ]);
        const memberCount = audience.stats?.member_count ?? 0;
        const open = audience.stats?.open_rate;
        const click = audience.stats?.click_rate;
        const recentNet = growth.history.reduce(
          (acc, h) => acc + (h.subscribed ?? 0) - (h.unsubscribed ?? 0),
          0,
        );
        const toneAdjustments: string[] = [];
        if (memberCount > 0 && memberCount < 25) {
          toneAdjustments.push(
            '- **Small list.** Write like a personal note, not a broadcast. Skip the big CTA panels; a single inline link is plenty.',
          );
        }
        if (memberCount >= 500) {
          toneAdjustments.push(
            '- **Large list.** Compose for the median reader, not the power fan. Keep the feature tight and the CTA obvious.',
          );
        }
        if (typeof open === 'number' && open < 0.15 && memberCount > 0) {
          toneAdjustments.push(
            `- **Low open rate (${PCT(open)}).** Subject line + from-name quality matter more than frequency. Write the subject last, make it concrete, avoid hype punctuation.`,
          );
        }
        if (typeof open === 'number' && open >= 0.25) {
          toneAdjustments.push(
            `- **Strong open rate (${PCT(open)}).** Readers trust the from-name; you can be a little more playful with the subject.`,
          );
        }
        if (recentNet > 0) {
          toneAdjustments.push(
            `- **Net growth (+${recentNet}) over the last 3 months.** Consider a one-line welcome to newer subscribers in the greeting.`,
          );
        }
        if (recentNet < 0) {
          toneAdjustments.push(
            `- **Shrinking list (${recentNet}).** Tone should feel earned, not urgent. Avoid sales language.`,
          );
        }
        const instructions = [
          headingText(`Design playbook — "${audience.name}"`, 1, 'Design playbook'),
          '',
          `**Audience state:** ${memberCount} members, avg open ${PCT(open)}, avg click ${PCT(click)}, net growth (3mo): ${recentNet >= 0 ? '+' : ''}${recentNet}.`,
          '',
          'Design an editorial newsletter: warm, typographic, restrained. Use the inline guidance below for palette, typography, layout, graphics, and copy.',
          '',
          '## 1. Research the brand',
          'Before drafting, build a mental model of the source. Pull palette, voice, visual rhythm, subject-matter specifics, and the one-sentence mission. If the source is a website, `curl -sL https://r.jina.ai/<URL>` returns clean markdown.',
          '',
          '## 2. Palette (pick 4–6 hex values with roles)',
          '- **Primary brand** — masthead, section headers, footer, CTA bg',
          '- **Cream body bg** — NOT pure white (`#fbf8f0`-ish is warmer)',
          '- **Page bg** — slightly darker than body, for breathing room',
          '- **Accent** — one color for the CTA button / hairline bands',
          '- **Muted ink** — kicker labels, captions',
          '- **Body ink** — near-black, not pure black (`#2b2a26`)',
          '',
          '## 3. Typography',
          'Two families max. Georgia/Times for serif, system sans or Arial for sans. Body line-height 1.6–1.7, display headers 1.1–1.25. Scale: 11–13px kicker, 15–16px body, 22–26px headers, 34px masthead.',
          '',
          '## 4. Layout (email-safe HTML)',
          '- 600px max-width outer table, all styles inline',
          "- Tables for layout (Outlook uses Word's renderer — no flex/grid)",
          '- Every `<img>` has explicit `width`, `height`, `alt`, `display:block`, `border:0`',
          '- Preheader in a hidden `<div style="display:none;…">` at top of body',
          '- Section structure: masthead → greeting → feature → 2–4 supporting sections → highlighted block → CTA panel → sign-off → mission → contact footer',
          '',
          '## 5. Graphics via CDN (optional but effective)',
          'Inline SVG and base64 data URIs get stripped. The reliable path is hosted PNGs. Twemoji on jsDelivr is free, consistent, bubbly:',
          '```',
          'https://cdn.jsdelivr.net/gh/jdecked/twemoji@15.1.0/assets/72x72/<codepoint>.png',
          '```',
          '6–8 placements max across a 600px email. Each should label a section, anchor warmth, or pun on content. curl-check each URL for 200 before sending.',
          '',
          '## 6. Subject & preview',
          '- **From name:** brand, ≤25 chars, monitored inbox',
          '- **Subject:** 40–60 chars, concrete nouns not adjectives, specific over generic',
          '- **Preview text:** ~90 chars, extends the subject instead of repeating it',
          '- Write these *last*, after the content is settled',
          '',
          '## 7. Personalization',
          'Use merge tags with graceful fallbacks: `*|FNAME:friend|*` — not bare `*|FNAME|*`, which renders as empty string when missing.',
          '',
          toneAdjustments.length > 0
            ? ['## 8. Tailored for this audience', ...toneAdjustments].join('\n')
            : '',
          '',
          '## Workflow',
          '1. Research source → extract palette, voice, mission',
          '2. Outline sections and write copy',
          '3. Build HTML (600px table, inline styles)',
          '4. Curl-check any CDN image URLs',
          '5. Create one draft with `mailchimp_send_campaign` `mode: draft`. Keep its `campaignId` and fix checklist errors with `mailchimp_campaigns` `update` or `set-content` on that ID.',
          '6. Use `mailchimp_campaigns` `operation: send-test` with the same `campaignId`, explicit `testEmails`, and `testSendType: html` to proofread the rendered output.',
          '7. After the user authorizes delivery, use `mailchimp_campaigns` `operation: send` with that `campaignId` and `confirmSend: true`, then complete the confirmation round.',
          '8. After ~24h: `mailchimp_playbook` `topic: post-send-review`',
        ]
          .filter(Boolean)
          .join('\n');
        return {
          topic: 'design-campaign',
          instructions,
          liveState: {
            audienceId: audience.id,
            audienceName: audience.name,
            memberCount,
            openRate: open,
            clickRate: click,
            recentNetGrowth: recentNet,
            toneAdjustmentCount: toneAdjustments.length,
          },
          nextToolSuggestions: [
            {
              toolName: 'mailchimp_audience_overview',
              reason: 'Refresh audience state (growth, clients, merge-field schema)',
              args: { audienceId: audience.id },
            },
            {
              toolName: 'mailchimp_templates',
              reason: 'Browse saved templates before drafting from scratch',
              args: { operation: 'list', type: 'user' },
            },
            {
              toolName: 'mailchimp_send_campaign',
              reason: 'Start the draft once design is settled',
              args: { audienceId: audience.id, mode: 'draft' },
            },
          ],
          resourceSuggestions: [
            {
              uri: audienceUri(audience.id),
              reason:
                'Audience snapshot: contact details and campaign defaults (from-name, from-email)',
            },
          ],
        };
      }
    }
  },

  format: (result) => {
    const lines: string[] = [`Topic: ${result.topic}`, '', result.instructions, ''];
    if (Object.keys(result.liveState).length > 0) {
      lines.push('', '## Live state', '```json', JSON.stringify(result.liveState, null, 2), '```');
    }
    if (result.nextToolSuggestions.length > 0) {
      lines.push('', '## Suggested next calls', '');
      for (const s of result.nextToolSuggestions) {
        lines.push(`- **\`${s.toolName}\`** — ${s.reason}`);
        if (Object.keys(s.args).length > 0) {
          lines.push('  args:', `  \`\`\`json`);
          lines.push(`  ${JSON.stringify(s.args)}`);
          lines.push(`  \`\`\``);
        }
      }
    }
    if (result.resourceSuggestions.length > 0) {
      lines.push('', '## Suggested resources', '');
      for (const r of result.resourceSuggestions) {
        lines.push(`- ${codeText(r.uri)} — ${r.reason}`);
      }
    }
    return [{ type: 'text', text: lines.join('\n').trimEnd() }];
  },
});
