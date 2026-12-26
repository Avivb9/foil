/**
 * Terms of Service and Privacy Policy text.
 * Seller: Aviv Braun, trading as an individual.
 * ⚠ Before launch: set GOVERNING_LAW to the country (and, if relevant, state) you live in,
 * and have a lawyer read both documents. They are a sound starting point, not legal advice.
 */
export const LEGAL = {
  seller: 'Aviv Braun',
  contact: 'hello@avivbraun.com',
  /** e.g. 'the State of Israel' or 'England and Wales'. Leave null until decided. */
  GOVERNING_LAW: null as string | null,
  updated: '2026-12-26',
};

export interface LegalSection {
  heading: string;
  body: string[];
}

export interface ProductLegal {
  name: string;
  /** One phrase: what the service does. */
  does: string;
  /** What a customer puts in, in plain words. */
  content: string;
  /** Third parties that process data for this product, beyond hosting, accounts and payments. */
  processors: string[];
  /** What other customers can see, when the product has shared work. */
  shared?: string;
  /** Anything counted about visitors who have no account. */
  counts?: string;
  /** Product-specific note on AI output. */
  aiNote: string;
}

const law = () =>
  LEGAL.GOVERNING_LAW
    ? `These terms are governed by the laws of ${LEGAL.GOVERNING_LAW}, and its courts have exclusive jurisdiction, except where the law of your country gives you a right to bring a claim where you live.`
    : 'These terms are governed by the laws of the country where the seller lives, and its courts have jurisdiction, except where the law of your country gives you a right to bring a claim where you live.';

export function terms(p: ProductLegal): LegalSection[] {
  return [
    {
      heading: 'Who you are dealing with',
      body: [
        `${p.name} is a software service that ${p.does}. It is run by ${LEGAL.seller}, an individual (“we”, “us”). Write to ${LEGAL.contact} with any question about these terms.`,
        `By creating an account or paying for a plan you agree to these terms. If you sign up for a company, you confirm you may bind it, and “you” means that company.`,
      ],
    },
    {
      heading: 'Your account',
      body: [
        'Keep your password safe and tell us straight away if you think someone else has used your account. You are responsible for what happens under it.',
        'You must be at least 18 and use the service for business or professional purposes.',
      ],
    },
    {
      heading: 'Trials, plans and payment',
      body: [
        'Paid plans start with a free trial. We do not take a card for the trial and nothing is charged when it ends; your account moves to the free plan until you choose a plan.',
        'When you choose a plan, you pay in advance each month or each year through Stripe, our payment processor. Prices are shown on the pricing page and exclude any sales tax or VAT, which is added where it applies.',
        'Subscriptions renew automatically until you cancel. You can cancel at any time from billing settings; your plan stays active until the end of the period you have paid for. We do not refund part-used periods, except where the law requires it or we decide to as a courtesy.',
        'If a payment fails we will email you and retry. If it still fails, we may move the account to the free plan.',
        'We may change prices with at least 30 days’ notice by email. The new price applies from your next renewal after that notice.',
      ],
    },
    {
      heading: 'Your content',
      body: [
        `You own what you put into ${p.name}: ${p.content}. You give us permission to store, process and display it only to run the service for you, including sending it to the processors listed in the Privacy Policy.`,
        'You confirm you have the right to use that content, and that it does not break any law or anyone else’s rights.',
        'We do not sell your content.',
      ],
    },
    {
      heading: 'AI output',
      body: [
        p.aiNote,
        'Output can be wrong. Check anything important before you rely on it, and treat it as one input to your own judgement.',
      ],
    },
    {
      heading: 'Acceptable use',
      body: [
        'Do not use the service to break the law, to send spam, to attack or overload it, to reverse-engineer it, to resell it without our written permission, or to get around plan limits.',
        'We may suspend an account that does these things. Where we reasonably can, we will tell you first and give you a chance to fix it.',
      ],
    },
    {
      heading: 'Availability and changes',
      body: [
        'We work to keep the service running and your data safe, but we do not promise it will always be available or free of errors.',
        'We improve the service over time and may change or remove features. If we remove something central to a paid plan, you may cancel and we will refund the unused part of your current period.',
      ],
    },
    {
      heading: 'Ending the agreement',
      body: [
        'You can stop using the service and delete your account at any time by emailing us. We may end the agreement with 30 days’ notice, or straight away if you seriously breach these terms.',
        'After an account closes we delete its content within 30 days, except what we must keep by law (such as invoices). Ask us before then if you want an export.',
      ],
    },
    {
      heading: 'Liability',
      body: [
        'The service is provided “as is”. To the extent the law allows, we are not liable for indirect or consequential losses, lost profits, lost revenue or lost data, and our total liability in any 12 months is limited to what you paid us in those 12 months.',
        'Nothing in these terms limits liability that cannot be limited by law, such as for fraud, or for death or personal injury caused by negligence, and nothing here takes away rights you have as a consumer.',
      ],
    },
    {
      heading: 'General',
      body: [
        law(),
        'If we change these terms in a way that matters, we will email account holders at least 14 days before the change applies. If any part of these terms is unenforceable, the rest still applies.',
      ],
    },
  ];
}

export function privacy(p: ProductLegal): LegalSection[] {
  return [
    {
      heading: 'Who is responsible',
      body: [
        `${LEGAL.seller}, an individual, runs ${p.name} and is responsible for the personal data described here. Contact: ${LEGAL.contact}.`,
        `For content you put into ${p.name} about other people (such as survey respondents or colleagues), you decide what goes in and we process it on your behalf.`,
      ],
    },
    {
      heading: 'What we collect',
      body: [
        'Account details: your name, email, company and role, and a password stored only as a secure hash by our authentication provider.',
        `Workspace content: ${p.content}.`,
        'Billing details: plan, billing period and subscription status. Card numbers go straight to Stripe; we never see or store them.',
        'Technical data: basic server logs (such as IP address, browser and time of request) kept for security and to fix problems.',
        ...(p.counts ? [p.counts] : []),
        'The app stores your session and a working copy of your workspace in your browser’s local storage so it loads quickly. We do not use advertising or tracking cookies.',
      ],
    },
    {
      heading: 'Why we use it',
      body: [
        'To provide the service you signed up for (contract), to take payment (contract), to keep the service secure and working (legitimate interest), and to meet legal duties such as tax records (legal obligation).',
        'We email you about your account, trial and billing. We will only send product news if you ask for it, and every such email has an unsubscribe link.',
      ],
    },
    {
      heading: 'Who processes it for us',
      body: [
        'Supabase: accounts, sign-in and database hosting.',
        'Vercel: web hosting and server functions.',
        'Stripe: payments, invoices and the billing portal.',
        ...p.processors,
        'Each one processes data only to provide its part of the service and under its own data-protection terms. Some are in the United States; where data leaves your region they rely on standard contractual clauses or an equivalent safeguard.',
        'We never sell personal data or share it for advertising.',
      ],
    },
    ...(p.shared ? [{ heading: 'What your team can see', body: [p.shared] }] : []),
    {
      heading: 'How long we keep it',
      body: [
        'Account and workspace data: while your account is open, then deleted within 30 days of closing it.',
        'Billing records: as long as tax law requires, usually up to 7 years.',
        'Server logs: up to 30 days.',
      ],
    },
    {
      heading: 'Your rights',
      body: [
        'You can ask to see, correct, export or delete your personal data, or object to how we use it, by emailing us. We reply within 30 days.',
        'If you are in the UK, the EU or another place with data-protection law, you can also complain to your local regulator.',
      ],
    },
    {
      heading: 'Security',
      body: [
        `Data travels over HTTPS and is encrypted at rest by our hosting providers. Access to your data is limited to your account${p.shared ? ', and to your team for what you share with it' : ''}, enforced in the database. If a breach affects your data, we will tell you without undue delay.`,
      ],
    },
    {
      heading: 'Changes',
      body: ['If we change this policy in a way that matters, we will email account holders before the change applies. The date at the top shows the latest version.'],
    },
  ];
}
