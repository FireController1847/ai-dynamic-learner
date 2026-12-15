import { isRecord } from '../core/validation.ts';
import { periodicTableTool } from './tools/chemistry/periodic-table/embed-registration.ts';

export const embeddedTools = [periodicTableTool] as const;

export function resolveEmbed(value: unknown) {
  if (!isRecord(value)) throw new Error('Invalid embedded tool.');
  const tool = embeddedTools.find(entry => entry.id === value.tool);
  if (!tool) throw new Error('Unknown embedded tool.');
  return tool.resolve(value);
}
