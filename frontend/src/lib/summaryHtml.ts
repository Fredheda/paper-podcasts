function sanitizeSummaryHtml(input: string): string {
  if (!input.trim()) return '';

  const parser = new DOMParser();
  const doc = parser.parseFromString(input, 'text/html');

  // Remove dangerous elements outright
  doc
    .querySelectorAll('script, style, iframe, object, embed, form, meta, link, base, svg, math, img, video, audio, source')
    .forEach((node) => {
      node.remove();
    });

  const isSafeHref = (value: string): boolean => {
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('/')) return true;
    try {
      const url = new URL(trimmed, window.location.origin);
      return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol);
    } catch {
      return false;
    }
  };

  // Remove inline handlers/styles and unsafe URL attributes
  doc.querySelectorAll('*').forEach((element) => {
    Array.from(element.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim();
      const valueLower = value.toLowerCase();
      if (name.startsWith('on') || name === 'style') {
        element.removeAttribute(attr.name);
        return;
      }

      if (name === 'href') {
        if (!isSafeHref(value) || valueLower.startsWith('javascript:') || valueLower.startsWith('data:')) {
          element.removeAttribute(attr.name);
        }
        return;
      }

      if (['src', 'srcset', 'xlink:href'].includes(name)) {
        element.removeAttribute(attr.name);
      }
    });

    if (element.tagName.toLowerCase() === 'a') {
      element.setAttribute('rel', 'noopener noreferrer');
      element.setAttribute('target', '_blank');
    }
  });

  return doc.body.innerHTML;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function inlineMarkdownToHtml(text: string): string {
  // Preserve inline HTML tags for mixed markdown+HTML content,
  // while escaping everything else before markdown transforms.
  const htmlTags: string[] = [];
  const withPlaceholders = text.replace(/<\/?[a-zA-Z][^>]*>/g, (tag) => {
    const token = `@@HTMLTAG${htmlTags.length}@@`;
    htmlTags.push(tag);
    return token;
  });

  const rendered = escapeHtml(withPlaceholders)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/__([^_]+)__/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
    .replace(/_([^_]+)_/g, '<em>$1</em>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');

  return rendered.replace(/@@HTMLTAG(\d+)@@/g, (_m, index) => htmlTags[Number(index)] || '');
}

function markdownToHtml(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const chunks: string[] = [];
  let inList = false;
  let listType: 'ul' | 'ol' | null = null;
  let inCodeBlock = false;
  let codeLines: string[] = [];
  let paragraphBuffer: string[] = [];

  const flushList = (): void => {
    if (inList) {
      chunks.push(`</${listType || 'ul'}>`);
      inList = false;
      listType = null;
    }
  };

  const flushCodeBlock = (): void => {
    if (inCodeBlock) {
      chunks.push(`<pre><code>${codeLines.join('\n')}</code></pre>`);
      inCodeBlock = false;
      codeLines = [];
    }
  };

  const flushParagraph = (): void => {
    if (paragraphBuffer.length > 0) {
      const paragraph = paragraphBuffer.join(' ').trim();
      if (paragraph) chunks.push(`<p>${inlineMarkdownToHtml(paragraph)}</p>`);
      paragraphBuffer = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (line.startsWith('```')) {
      flushParagraph();
      flushList();
      if (inCodeBlock) {
        flushCodeBlock();
      } else {
        inCodeBlock = true;
      }
      continue;
    }

    if (inCodeBlock) {
      codeLines.push(escapeHtml(rawLine));
      continue;
    }

    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      flushParagraph();
      flushList();
      const level = headingMatch[1].length;
      chunks.push(`<h${level}>${inlineMarkdownToHtml(headingMatch[2])}</h${level}>`);
      continue;
    }

    if (/^---+$/.test(line) || /^\*\*\*+$/.test(line)) {
      flushParagraph();
      flushList();
      chunks.push('<hr />');
      continue;
    }

    const unorderedMatch = line.match(/^[-*]\s+(.*)$/);
    const orderedMatch = line.match(/^\d+[.)]\s+(.*)$/);
    if (unorderedMatch || orderedMatch) {
      const nextListType: 'ul' | 'ol' = orderedMatch ? 'ol' : 'ul';
      flushParagraph();
      if (!inList || listType !== nextListType) {
        flushList();
        chunks.push(`<${nextListType}>`);
        inList = true;
        listType = nextListType;
      }
      const listText = (orderedMatch?.[1] || unorderedMatch?.[1] || '').trim();
      chunks.push(`<li>${inlineMarkdownToHtml(listText)}</li>`);
      continue;
    }

    const blockQuoteMatch = line.match(/^>\s?(.*)$/);
    if (blockQuoteMatch) {
      flushParagraph();
      if (!inList) {
        chunks.push(`<blockquote><p>${inlineMarkdownToHtml(blockQuoteMatch[1])}</p></blockquote>`);
      } else {
        chunks.push(`<li>${inlineMarkdownToHtml(blockQuoteMatch[1])}</li>`);
      }
      continue;
    }

    flushList();
    paragraphBuffer.push(line);
  }

  flushParagraph();
  flushList();
  flushCodeBlock();

  return chunks.join('');
}

function looksLikeMarkdown(input: string): boolean {
  const sample = input.trim();
  if (!sample) return false;
  return (
    /(^|\n)\s{0,3}#{1,6}\s+/.test(sample) ||
    /(^|\n)\s*[-*]\s+/.test(sample) ||
    /(^|\n)\s*\d+[.)]\s+/.test(sample) ||
    /(^|\n)\s*>\s+/.test(sample) ||
    /(^|\n)\s*```/.test(sample) ||
    /\[[^\]]+\]\((?:https?:\/\/|\/)[^)]+\)/.test(sample) ||
    /(\*\*|__)[^*_]+(\*\*|__)/.test(sample)
  );
}

export function summaryTextToSafeHtml(summaryText: string): string {
  if (!summaryText.trim()) return '';
  const hasHtmlTag = /<\/?[a-z][\s\S]*>/i.test(summaryText);
  const markdownLikely = looksLikeMarkdown(summaryText);
  const candidate = markdownLikely || hasHtmlTag ? markdownToHtml(summaryText) : summaryText;
  return sanitizeSummaryHtml(candidate);
}
