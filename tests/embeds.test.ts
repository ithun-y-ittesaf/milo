import { describe, expect, it } from 'vitest';
import { kindOf, parseImage } from '../src/modules/embeds/kinds';

describe('embeds', () => {
  it('reads image syntax, including paths with spaces and titles', () => {
    expect(parseImage('![A cat](img/cat.png)')).toEqual({ alt: 'A cat', src: 'img/cat.png' });
    expect(parseImage('![](<my notes/plan.md> "Plan")')).toEqual({ alt: '', src: 'my notes/plan.md' });
    expect(parseImage('![x](my%20file.pdf)')).toEqual({ alt: 'x', src: 'my file.pdf' });
    expect(parseImage('![a \\] b](x.png)')).toEqual({ alt: 'a ] b', src: 'x.png' });
    expect(parseImage('![x](https://example.org/a%20b.png)')?.src).toBe('https://example.org/a%20b.png');
    expect(parseImage('![x]()')).toBeNull();
    expect(parseImage('![x][ref]')).toBeNull();
  });

  it('tells kinds apart by extension', () => {
    expect(kindOf('a/b.PNG')).toBe('image');
    expect(kindOf('talk.m4a')).toBe('audio');
    expect(kindOf('other.md')).toBe('note');
    expect(kindOf('paper.pdf')).toBe('pdf');
    expect(kindOf('main.rs')).toBe('code');
    expect(kindOf('archive.zip')).toBe('file');
    expect(kindOf('https://example.org/photo?size=2')).toBe('image');
    expect(kindOf('https://example.org/song.mp3?x=1')).toBe('audio');
    expect(kindOf('data:image/png;base64,AAAA')).toBe('image');
  });
});
