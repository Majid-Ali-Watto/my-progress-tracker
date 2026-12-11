/** Flatten Atlassian Document Format (Jira v3 description) to plain text. */
export function adfToText(node: unknown): string {
  if (!node) return '';
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(adfToText).join('');
  const n = node as {
    type?: string;
    text?: string;
    attrs?: Record<string, string>;
    content?: unknown[];
  };
  const inner = adfToText(n.content);
  switch (n.type) {
    case 'text':
      return n.text ?? '';
    case 'hardBreak':
      return '\n';
    case 'mention':
      return n.attrs?.text ?? '';
    case 'emoji':
      return n.attrs?.shortName ?? '';
    case 'inlineCard':
      return n.attrs?.url ?? '';
    case 'listItem':
      return `- ${inner.trim()}\n`;
    case 'paragraph':
    case 'heading':
    case 'codeBlock':
    case 'blockquote':
      return `${inner}\n`;
    default:
      return inner;
  }
}
