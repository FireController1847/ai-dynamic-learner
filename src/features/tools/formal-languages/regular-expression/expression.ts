// Formal-language notation, independent of JavaScript's regex engine.
export type SyntaxNode = {
  kind: 'symbol' | 'null' | 'union' | 'concat' | 'star' | 'positive' | 'group';
  start: number;
  end: number;
  text?: string;
  children: SyntaxNode[];
};

type Token = { text: string; start: number; end: number };
const nullWords = new Set(['Λ', 'ʌ']);
const literal = (text: string) => /^[\p{L}\p{N}]$/u.test(text) && !nullWords.has(text);
export function inferAlphabet(source: string): string[] {
  return [...new Set([...source].filter(literal))].sort();
}

export function parseExpression(source: string): SyntaxNode {
  const tokens: Token[] = [];
  let offset = 0;
  for (const text of source) {
    const start = offset;
    offset += text.length;
    if (!/^\s$/u.test(text)) tokens.push({ text, start, end: offset });
  }
  let cursor = 0;
  const peek = () => tokens[cursor]?.text;
  const fail = (message: string): never => {
    throw new Error(message + ' (position ' + ((tokens[cursor]?.start ?? source.length) + 1) + ').');
  };
  const node = (kind: SyntaxNode['kind'], children: SyntaxNode[], start: number, end: number, text?: string): SyntaxNode =>
    ({ kind, children, start, end, text });
  const startsAtom = (text: string | undefined) => text !== undefined &&
    (text === '(' || nullWords.has(text) || literal(text));
  function atom(depth: number): SyntaxNode {
    if (depth > 100) fail('Grouping is nested too deeply');
    const token = tokens[cursor];
    if (!token) return fail('Expected an alphabet symbol, Λ, or a group');
    if (token.text === '(') {
      cursor++;
      const child = union(depth + 1);
      const close = tokens[cursor];
      if (!close || close.text !== ')') return fail('Expected a closing parenthesis');
      cursor++;
      return node('group', [child], token.start, close.end);
    }
    if (!startsAtom(token.text)) return fail('Unexpected symbol ' + token.text);
    cursor++;
    return node(nullWords.has(token.text) ? 'null' : 'symbol', [], token.start, token.end, token.text);
  }
  function closure(depth: number): SyntaxNode {
    let child = atom(depth);
    while (peek() === '*' || peek() === '⁺') {
      const token = tokens[cursor++]!;
      child = node(token.text === '*' ? 'star' : 'positive', [child], child.start, token.end);
    }
    return child;
  }
  function concat(depth: number): SyntaxNode {
    const children = [closure(depth)];
    while (startsAtom(peek())) children.push(closure(depth));
    return children.length === 1 ? children[0]! :
      node('concat', children, children[0]!.start, children.at(-1)!.end);
  }
  function union(depth: number): SyntaxNode {
    const children = [concat(depth)];
    while (peek() === '+') {
      cursor++;
      children.push(concat(depth));
    }
    return children.length === 1 ? children[0]! :
      node('union', children, children[0]!.start, children.at(-1)!.end);
  }
  if (!tokens.length) fail('Enter an expression; use Λ for the null word');
  const result = union(0);
  if (cursor !== tokens.length) fail('Unexpected symbol ' + peek());
  return result;
}

export function syntaxLabel(node: SyntaxNode): string {
  switch (node.kind) {
    case 'symbol': return node.text ?? '';
    case 'null': return 'Λ · Null word';
    case 'union': return '+ · Union';
    case 'concat': return '· · Concatenation';
    case 'star': return '* · Kleene closure';
    case 'positive': return '⁺ · Positive closure';
    case 'group': return '( ) · Group';
  }
}
