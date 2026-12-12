import { Fragment, useMemo } from 'react';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export interface HighlightTermGroup {
  terms: readonly string[];
  className: string;
}

export function HighlightText({
  text,
  terms,
  strongClassName = 'font-bold text-[#241205]',
  termStyles,
}: {
  text: string;
  terms: readonly string[];
  strongClassName?: string;
  termStyles?: readonly HighlightTermGroup[];
}) {
  const { regex, classByLowerTerm } = useMemo(() => {
    const map = new Map<string, string>();
    if (termStyles) {
      for (const group of termStyles) {
        for (const raw of group.terms) {
          const clean = raw.trim();
          if (!clean) continue;
          const key = clean.toLowerCase();
          if (!map.has(key)) {
            map.set(key, group.className);
          }
        }
      }
    }
    for (const raw of terms) {
      const clean = raw.trim();
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (!map.has(key)) {
        map.set(key, strongClassName);
      }
    }

    const unique = Array.from(map.keys()).sort((a, b) => b.length - a.length);
    if (unique.length === 0) {
      return { regex: null, classByLowerTerm: map };
    }
    const pattern = unique.map(escapeRegExp).join('|');
    return {
      regex: new RegExp(`(?<![\\p{L}\\p{N}_])(${pattern})(?![\\p{L}\\p{N}_])`, 'giu'),
      classByLowerTerm: map,
    };
  }, [terms, strongClassName, termStyles]);

  const segments = useMemo(() => {
    if (!regex) return [text];
    return text.split(regex);
  }, [text, regex]);

  return (
    <>
      {segments.map((part, index) => {
        if (!part) return <Fragment key={index} />;
        const matchedClass = classByLowerTerm.get(part.toLowerCase());
        return matchedClass ? (
          <strong key={index} className={matchedClass}>
            {part}
          </strong>
        ) : (
          <Fragment key={index}>{part}</Fragment>
        );
      })}
    </>
  );
}
