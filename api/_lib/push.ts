// Push, not pull: send the result to where the team already works.
// Tokens and webhook URLs are used for this one request and never stored.

export interface PushSummary {
  title: string;
  lines: string[];
  link: string;
}

export async function pushSlack(webhookUrl: string, s: PushSummary) {
  const u = new URL(webhookUrl);
  if (u.protocol !== 'https:' || u.hostname !== 'hooks.slack.com') throw new Error('use a Slack incoming-webhook URL (https://hooks.slack.com/…)');
  const res = await fetch(u, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      text: s.title,
      blocks: [
        { type: 'header', text: { type: 'plain_text', text: s.title.slice(0, 150) } },
        { type: 'section', text: { type: 'mrkdwn', text: s.lines.join('\n').slice(0, 2900) } },
        { type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: 'Open the full report' }, url: s.link }] },
      ],
    }),
  });
  if (!res.ok) throw new Error(`Slack said ${res.status}: ${(await res.text()).slice(0, 120)}`);
  return { ok: true };
}

/** Creates an item on a monday.com board and attaches the full summary as an update. */
export async function pushMonday(token: string, boardId: string, s: PushSummary) {
  if (!/^\d{3,20}$/.test(boardId)) throw new Error('board ID is the number in the board URL');
  const gql = async (query: string, variables: Record<string, unknown>) => {
    const res = await fetch('https://api.monday.com/v2', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: token, 'API-Version': '2024-10' },
      body: JSON.stringify({ query, variables }),
    });
    const j: any = await res.json().catch(() => ({}));
    if (!res.ok || j.errors || j.error_message) {
      const msg = j.errors?.[0]?.message ?? j.error_message ?? `HTTP ${res.status}`;
      throw new Error(`monday.com: ${msg}`);
    }
    return j.data;
  };
  const item = await gql('mutation ($b: ID!, $n: String!) { create_item (board_id: $b, item_name: $n) { id } }', {
    b: boardId,
    n: s.title.slice(0, 250),
  });
  const id = item?.create_item?.id;
  const body = `<p>${s.lines.map(esc).join('<br>')}</p><p><a href="${s.link}">Open the full report</a></p>`;
  await gql('mutation ($i: ID!, $body: String!) { create_update (item_id: $i, body: $body) { id } }', { i: id, body });
  return { ok: true, itemId: id, url: `https://monday.com/boards/${boardId}/pulses/${id}` };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\*([^*]+)\*/g, '<b>$1</b>');
