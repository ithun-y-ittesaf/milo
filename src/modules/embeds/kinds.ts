export type Kind = 'image' | 'audio' | 'note' | 'code' | 'pdf' | 'file';

const extensions: [Kind, RegExp][] = [
  ['image', /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i],
  ['audio', /\.(mp3|m4a|wav|ogg|flac|aac)$/i],
  ['note', /\.(md|markdown|txt)$/i],
  ['pdf', /\.pdf$/i],
  ['code', /\.(jsx?|tsx?|py|rs|go|java|c|h|cpp|hpp|rb|sh|json|ya?ml|toml|css|html|sql|swift|kt|lua|r|jl|tex|csv)$/i],
];

export const isUrl = (src: string) => /^(https?:|data:)/i.test(src);

/** What an embed is, from its file name. Web addresses are images unless they look like audio. */
export function kindOf(src: string): Kind {
  if (/^data:image\//i.test(src)) return 'image';
  const path = src.replace(/[?#].*$/, '');
  for (const [kind, pattern] of extensions) if (pattern.test(path)) return kind;
  return isUrl(src) ? 'image' : 'file';
}

/** `![alt](src "title")`, with `<...>` around a path that has spaces. */
export function parseImage(source: string): { alt: string; src: string } | null {
  const match = /^!\[((?:[^\]\\]|\\.)*)\]\(\s*(?:<([^>\n]*)>|(\S+?))(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)$/s.exec(source);
  if (!match) return null;
  let src = (match[2] ?? match[3] ?? '').trim();
  if (!isUrl(src))
    try {
      src = decodeURI(src);
    } catch {
      // Keep it as written.
    }
  return { alt: match[1].replace(/\\(.)/g, '$1'), src };
}

export const fileName = (src: string) => (isUrl(src) ? src : (src.split(/[\\/]/).pop() ?? src));
