// Plain-text email through Resend's HTTP API. Off until RESEND_API_KEY and MAIL_FROM are set;
// the app only promises an email when canMail() is true.
export const canMail = () => !!process.env.RESEND_API_KEY && !!process.env.MAIL_FROM;

export async function sendMail(to: string, subject: string, paragraphs: string[]): Promise<boolean> {
  if (!canMail()) return false;
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM, to, subject, text: paragraphs.join('\n\n') }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`mail ${res.status}`);
  return true;
}
