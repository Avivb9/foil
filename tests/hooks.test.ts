import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

// React breaks a screen when a hook sits behind an early return, and neither the type check nor a unit test sees it.
const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []));

const isFn = (n: ts.Node): n is ts.FunctionLikeDeclaration => ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n);
/** Looks through a node, but not into the functions inside it. */
const inside = (n: ts.Node, found: (x: ts.Node) => boolean): ts.Node | undefined => (found(n) ? n : ts.forEachChild(n, (c) => (isFn(c) ? undefined : inside(c, found))));
const hook = (n: ts.Node) => ts.isCallExpression(n) && /^(React\.)?use[A-Z]\w*$/.test(n.expression.getText());

export function lateHooks(name: string, code: string): string[] {
  const src = ts.createSourceFile(name, code, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const bad: string[] = [];
  const at = (n: ts.Node) => `${name}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
  const visit = (n: ts.Node) => {
    if (isFn(n) && n.body && ts.isBlock(n.body)) {
      let left = false;
      for (const s of n.body.statements) {
        const h = inside(s, hook);
        const branch = ts.isIfStatement(s) || ts.isForStatement(s) || ts.isForOfStatement(s) || ts.isWhileStatement(s) || ts.isSwitchStatement(s) || ts.isTryStatement(s);
        if (h && (left || branch)) bad.push(at(h));
        if (branch && inside(s, ts.isReturnStatement)) left = true;
      }
    }
    ts.forEachChild(n, visit);
  };
  visit(src);
  return bad;
}

describe('hooks', () => {
  it('are found when they sit behind a return or a condition', () => {
    expect(lateHooks('a.tsx', 'function A(){ const x = useState(0); if (!x) return null; useEffect(() => {}); return 1 }')).toEqual(['a.tsx:1']);
    expect(lateHooks('b.tsx', 'const B = () => { if (y) { useMemo(() => 1, []) } return null }')).toHaveLength(1);
    expect(lateHooks('c.tsx', 'function C(){ useEffect(() => { if (z) return; go() }); const f = () => { if (z) return; }; useRef(1); if (z) return null; return 1 }')).toEqual([]);
  });
  it('always run in the same order, in every file', () => {
    expect(files('src').flatMap((f) => lateHooks(f.replace(/\\/g, '/'), readFileSync(f, 'utf8')))).toEqual([]);
  });
});
