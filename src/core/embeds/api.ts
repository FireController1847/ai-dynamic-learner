import { isRecord } from '../validation.ts';

export interface ToolEmbed<C = unknown> {
  tool: string;
  version: number;
  config: C;
}

export interface AnswerSlot {
  id: string;
  label: string;
  input: 'text' | 'numeric' | 'decimal';
  maxLength: number;
}

export type Responses = Readonly<Record<string, string>>;
export interface EmbedHost {
  responses?: Responses;
  readOnly?: boolean;
  onResponse?: (id: string, value: string) => void;
  onSelection?: (ids: readonly string[]) => void;
}

// Each host framework supplies its own view type for rendering and authoring.
export interface ToolDefinition<C, View> {
  id: string;
  label: string;
  version: number;
  parse: (value: unknown) => C;
  defaults: () => C;
  render: (config: C, host: EmbedHost) => View;
  author?: (config: C, replace: (next: C) => void) => View;
  // Tools with no assessment capability can omit this entirely.
  answers?: (config: C) => readonly AnswerRule[];
}

export interface AnswerRule extends AnswerSlot {
  expected: string;
  format?: (value: string) => string;
  accepts: (input: string) => boolean;
}

export function exactRecord(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return isRecord(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

// Bind the tool-specific configuration once. Hosts store the versioned document and
// responses separately, never Vue components, generated closures, or scoring state.
export function defineTool<C, View>(definition: ToolDefinition<C, View>) {
  const { id, label, version } = definition;
  function document(config: C): ToolEmbed<C> {
    return { tool: id, version, config: definition.parse(config) };
  }

  function resolve(value: unknown) {
    if (!exactRecord(value, ['tool', 'version', 'config']) || value.tool !== id || value.version !== version) {
      throw new Error('Invalid or unsupported ' + label + ' embed.');
    }
    const config = definition.parse(value.config);
    const rules = definition.answers?.(config) ?? [];
    const byId = new Map(rules.map(rule => [rule.id, rule]));
    if (rules.length !== byId.size) throw new Error('Duplicate answer slot.');
    const slots: readonly AnswerSlot[] = rules.map(({ id, label, input, maxLength }) => ({ id, label, input, maxLength }));

    function parseResponses(raw: unknown): Responses {
      if (!isRecord(raw) || Object.keys(raw).length > slots.length) throw new Error('Invalid tool responses.');
      const parsed: [string, string][] = [];
      for (const [key, text] of Object.entries(raw)) {
        const slot = byId.get(key);
        if (!slot || typeof text !== 'string' || text.length > slot.maxLength) throw new Error('Invalid tool response.');
        parsed.push([key, text]);
      }
      return Object.fromEntries(parsed);
    }

    function render(host: EmbedHost = {}) {
      const responses = parseResponses(host.responses ?? {});
      const readOnly = Boolean(host.readOnly || !host.onResponse);
      return definition.render(config, {
        responses, readOnly, onSelection: host.onSelection,
        onResponse: readOnly ? undefined : (key, text) => {
          parseResponses({ [key]: text });
          host.onResponse?.(key, text);
        },
      });
    }

    function evaluate(raw: unknown) {
      const responses = parseResponses(raw);
      return rules.map(rule => {
        const text = responses[rule.id] ?? '';
        return { id: rule.id, expected: rule.expected, answered: Boolean(text.trim()),
          correct: Boolean(text.trim()) && rule.accepts(text) };
      });
    }

    function formatResponse(id: string, value: string) {
      return byId.get(id)?.format?.(value) ?? value;
    }

    const author = definition.author;
    return {
      document: document(config), slots, parseResponses, formatResponse, evaluate, render,
      author: author && ((replace: (next: ToolEmbed<C>) => void) => author(config, next => replace(document(next)))),
    };
  }
  return { id, label, version, create: () => document(definition.defaults()), resolve };
}
