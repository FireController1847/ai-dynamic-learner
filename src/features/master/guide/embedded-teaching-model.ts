import type { ToolEmbed } from '../../../core/embeds/api.ts';
import { resolveEmbed } from '../../embed-registry.ts';

// A tool can expose hundreds of bounded fields. Keep the existing string-based
// lesson session format, but allow enough room for the largest supported tool.
export const MAX_TOOL_RESPONSE_LENGTH = 300000;

export function parseGuideToolResponses(embed: ToolEmbed, response: string) {
  const tool = resolveEmbed(embed);
  if (response.length > MAX_TOOL_RESPONSE_LENGTH) throw new Error('Embedded tool responses are too long.');
  return tool.parseResponses(response ? JSON.parse(response) as unknown : {});
}
