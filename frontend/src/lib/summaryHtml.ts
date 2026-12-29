/** Summary HTML is model output about untrusted paper text: drop whatever could run or load. */
export function sanitizeSummaryHtml(input: string): string {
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
      if (name.startsWith('on') || name === 'style') {
        element.removeAttribute(attr.name);
        return;
      }

      if (name === 'href') {
        if (!isSafeHref(value)) {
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
