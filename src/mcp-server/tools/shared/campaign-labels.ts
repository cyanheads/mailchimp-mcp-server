/**
 * @fileoverview Display labels for Mailchimp campaigns. Consent and campaign reads retain the raw fields.
 * @module mcp-server/tools/shared/campaign-labels
 */

import { finished } from 'node:stream/promises';
import { SAXParser } from 'parse5-sax-parser';
import type { CampaignRecipients } from '@/services/mailchimp/types.js';

const visibleText = /[^\s\p{Default_Ignorable_Code_Point}]/u;

/** Skip empty labels without trimming a nonblank subject or name. */
export function firstLabel(...values: (string | undefined)[]): string | undefined {
  return values.find((value) => value && visibleText.test(value));
}

const blocks = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'br',
  'caption',
  'dd',
  'details',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'summary',
  'table',
  'td',
  'th',
  'tr',
  'ul',
]);

/** Mailchimp wraps individual words in inline tags and puts adjacent conditions in list items. */
async function segmentText(html: string): Promise<string> {
  const parser = new SAXParser();
  const parts: string[] = [];
  let suppressed: string | undefined;
  let newItem = false;
  let hasItem = false;
  parser.on('startTag', ({ tagName }) => {
    if (tagName === 'script' || tagName === 'style') suppressed = tagName;
    if (blocks.has(tagName)) parts.push(' ');
    if (tagName === 'li') newItem = true;
  });
  parser.on('endTag', ({ tagName }) => {
    if (tagName === suppressed) suppressed = undefined;
    if (blocks.has(tagName)) parts.push(' ');
    if (tagName === 'li' || tagName === 'ol' || tagName === 'ul') newItem = false;
  });
  parser.on('text', ({ text }) => {
    if (suppressed) return;
    if (newItem && visibleText.test(text)) {
      if (hasItem) parts.push(' • ');
      newItem = false;
      hasItem = true;
    }
    parts.push(text);
  });
  parser.end(html);
  await finished(parser, { cleanup: true });
  return parts.join('').replace(/\s+/gu, ' ').trim();
}

/** Describe the selected segment even when Mailchimp returns a blank HTML fragment. */
export async function segmentDetails(recipients: CampaignRecipients | undefined): Promise<string> {
  const options = recipients?.segment_opts;
  const segments = recipients?.segments;
  const description = recipients?.segment_text && (await segmentText(recipients.segment_text));
  const label =
    firstLabel(description) ||
    options?.saved_segment_id?.toString() ||
    firstLabel(options?.prebuilt_segment_id) ||
    segments?.targets?.map((s) => firstLabel(s.name, s.id) ?? 'unknown segment').join(', ') ||
    (options?.conditions?.length ? 'custom segment' : undefined);
  const details = label ? [`segment "${label}"`] : [];
  for (const excluded of segments?.excluded ?? []) {
    details.push(`excluding "${firstLabel(excluded.name, excluded.id) ?? 'unknown segment'}"`);
  }
  return details.join(', ');
}

/** A list's member count cannot establish how many recipients match a saved segment. */
export function workflowTarget(
  audience: string,
  segment: string,
  count: number | undefined,
  scheduled: boolean,
): string {
  if (!segment && typeof count === 'number') {
    const subscribers = `${count} subscriber${count === 1 ? '' : 's'}`;
    return scheduled ? `"${audience}" (${subscribers})` : `${subscribers} in "${audience}"`;
  }
  const size = typeof count === 'number' ? recipientCount(count) : 'recipient count unknown';
  return `"${audience}"${segment ? `, ${segment}` : ''} (${size})`;
}

/** Label the observed count, including an actual zero. */
export function recipientCount(count: number): string {
  return `${count} recipient${count === 1 ? '' : 's'}`;
}
