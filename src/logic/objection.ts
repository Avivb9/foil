/** Words that tell which buyer an objection came from. A guess the reader can change, so plain matching is enough. */
const HEARD: [string, RegExp][] = [
  ['security_legal', /\b(secur\w*|legal|lawyers?|gdpr|dpa|soc ?2|iso ?27\d*|hipaa|complian\w*|privacy|data (?:is|was|are|stays?|stored|residency)|where (?:our|the) data|hosted|hosting|encrypt\w*|audit\w*|sso|access control\w*)\b/gi],
  ['procurement', /\b(pric\w*|cost\w*|budget\w*|expensive|cheap\w*|contracts?|procurement|discount\w*|renew\w*|invoice\w*|seats?|licen[cs]\w*|terms|quote[sd]?)\b/gi],
  ['technical_evaluator', /\b(engineer\w*|integrat\w*|api|sdk|migrat\w*|warehouse|schema|install\w*|deploy\w*|perform\w*|latency|maintain\w*|architecture|developers?|technical|lock-?in|self-?host\w*)\b/gi],
  ['champion', /\b(team|adopt\w*|easy|ease|train\w*|onboard\w*|hard to use|confus\w*|learn\w*|time to|weeks|boss|manager|users?|rollout)\b/gi],
];

/** The buyer who most likely said this, or null when nothing points to one. */
export function guessOwner(said: string): string | null {
  const scored = HEARD.map(([id, re]) => ({ id, n: said.match(re)?.length ?? 0 })).sort((a, b) => b.n - a.n);
  return scored[0].n ? scored[0].id : null;
}
