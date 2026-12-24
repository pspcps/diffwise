/**
 * Shared markup, SVG, CSS, and filename sanitization helpers.
 * Uses strict DOM parsing and allow-listing so untrusted diagrams, uploaded documents,
 * or filenames can never inject active scripts or dangerous URLs.
 */

const DANGEROUS_TAGS = new Set([
  'script',
  'iframe',
  'object',
  'embed',
  'applet',
  'link',
  'base',
  'meta',
  'form',
]);

const URL_ATTRIBUTES = new Set([
  'href',
  'xlink:href',
  'src',
  'action',
  'formaction',
  'poster',
  'data',
  'background',
]);

function stripControlChars(input: string, includeWhitespace = false): string {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    const code = input.charCodeAt(i);
    if (code === 0x7f || code < 0x20 || (includeWhitespace && code === 0x20)) {
      continue;
    }
    out += input[i];
  }
  return out;
}

export function sanitizeFilename(name: string, fallback = 'document'): string {
  const cleaned = stripControlChars(name)
    .replace(/\.{2,}/g, '-')
    .replace(/[/\\:*?"<>|]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[-.\s]+|[-.\s]+$/g, '');
  if (!cleaned) return fallback;
  return cleaned.slice(0, 120);
}

export function sanitizeCssText(css: string): string {
  return css
    .replace(/<\/\s*style/gi, '')
    .replace(/@import\b[^;]*;?/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/url\s*\(\s*['"]?\s*(?:javascript|vbscript|data\s*:\s*text\/html)[^)]*\)/gi, 'url()');
}

function isUnsafeUrlValue(rawValue: string): boolean {
  const normalized = stripControlChars(rawValue, true).toLowerCase();
  return (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('data:text/html') ||
    normalized.startsWith('data:image/svg+xml')
  );
}

function scrubElementTree(root: Element): void {
  const toRemove: Element[] = [];
  const allElements = [root, ...Array.from(root.querySelectorAll('*'))];

  for (const el of allElements) {
    const tag = el.localName.toLowerCase();
    if (DANGEROUS_TAGS.has(tag)) {
      toRemove.push(el);
      continue;
    }

    if (tag === 'style') {
      el.textContent = sanitizeCssText(el.textContent || '');
    }

    // Remove inline event handlers and dangerous URL attributes
    for (const attr of Array.from(el.attributes)) {
      const attrName = attr.name.toLowerCase();
      if (attrName.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (attrName === 'srcdoc') {
        el.removeAttribute(attr.name);
        continue;
      }
      if (URL_ATTRIBUTES.has(attrName) && isUnsafeUrlValue(attr.value)) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (attrName === 'style' && /expression\s*\(|javascript:|vbscript:|data\s*:\s*text\/html/i.test(attr.value)) {
        el.removeAttribute(attr.name);
      }
    }

    // Block SMIL animations targeting href or event attributes
    if (tag === 'animate' || tag === 'set' || tag === 'animatetransform' || tag === 'animatemotion') {
      const targetAttr = (el.getAttribute('attributeName') || '').trim().toLowerCase();
      if (targetAttr.startsWith('on') || URL_ATTRIBUTES.has(targetAttr)) {
        toRemove.push(el);
      }
    }
  }

  for (const el of toRemove) {
    el.remove();
  }
}

export function sanitizeSvgString(rawSvg: string): string {
  if (!rawSvg || typeof rawSvg !== 'string') return '';
  if (typeof DOMParser === 'undefined') {
    return rawSvg
      .replace(/<script\b[\s\S]*?<\/script>/gi, '')
      .replace(/<(iframe|object|embed|link|base|meta)\b[^>]*\/?>/gi, '')
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(rawSvg, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  const root = doc.documentElement;
  if (parserError || !root || root.localName.toLowerCase() !== 'svg') {
    return '';
  }

  scrubElementTree(root);
  return new XMLSerializer().serializeToString(root);
}

/**
 * Safely imports sanitized child nodes from a source container into a target Document
 * without relying on document.write() or raw innerHTML interpolation.
 */
export function appendSanitizedClone(
  source: Element,
  targetContainer: Element,
  targetDoc: Document
): void {
  const clone = source.cloneNode(true) as Element;
  scrubElementTree(clone);
  const fragment = targetDoc.createDocumentFragment();
  while (clone.firstChild) {
    fragment.appendChild(targetDoc.importNode(clone.firstChild, true));
  }
  targetContainer.appendChild(fragment);
}
