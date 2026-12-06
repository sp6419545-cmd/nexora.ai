import React, { useMemo } from 'react';
import katex from 'katex';

interface MathRendererProps {
  content: string;
  className?: string;
  isDarkSurface?: boolean;
}

const renderMathAndCode = (
  text: string,
  keyPrefix: string,
  isDarkSurface?: boolean,
  allowBold = false
): React.ReactNode[] => {
  const tokenRegex = allowBold
    ? /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|\*\*[^\n]+?\*\*|`[^`\n]+?`|(?:^|(?<=\s))_[^\n_][^_\n]*?_(?=$|[\s.,;:!?])|\*[^\n*]+?\*)/g
    : /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$|`[^`\n]+?`)/g;

  const strongClass =
    isDarkSurface === true
      ? 'font-bold text-white'
      : isDarkSurface === false
      ? 'font-bold text-slate-950'
      : 'font-bold text-slate-950 dark:text-white';
  const codeClass =
    isDarkSurface === true
      ? 'px-1.5 py-0.5 rounded bg-slate-800/90 border border-slate-700/80 text-sky-300 font-mono text-[0.9em]'
      : isDarkSurface === false
      ? 'px-1.5 py-0.5 rounded bg-slate-200/75 text-indigo-800 font-mono text-[0.9em]'
      : 'px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 font-mono text-[0.9em]';
  const fallbackCodeClass =
    isDarkSurface === true
      ? 'bg-slate-800 text-slate-100 px-1 py-0.5 rounded'
      : isDarkSurface === false
      ? 'bg-slate-200/70 text-slate-900 px-1 py-0.5 rounded'
      : 'bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded';

  return text.split(tokenRegex).map((segment, segIdx) => {
    const key = `${keyPrefix}-${segIdx}`;
    if (segment.startsWith('$$') && segment.endsWith('$$') && segment.length > 4) {
      const math = segment.slice(2, -2);
      try {
        const html = katex.renderToString(math, { displayMode: true, throwOnError: false });
        return <span key={key} dangerouslySetInnerHTML={{ __html: html }} />;
      } catch {
        return (
          <code key={key} className={fallbackCodeClass}>
            {segment}
          </code>
        );
      }
    }
    if (segment.startsWith('$') && segment.endsWith('$') && segment.length > 2) {
      const math = segment.slice(1, -1);
      try {
        const html = katex.renderToString(math, { displayMode: false, throwOnError: false });
        return <span key={key} dangerouslySetInnerHTML={{ __html: html }} />;
      } catch {
        return (
          <code key={key} className={fallbackCodeClass}>
            {segment}
          </code>
        );
      }
    }
    if (allowBold && segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
      return (
        <strong key={key} className={strongClass}>
          {renderMathAndCode(segment.slice(2, -2), `${key}-b`, isDarkSurface, false)}
        </strong>
      );
    }
    if (
      allowBold &&
      ((segment.startsWith('_') && segment.endsWith('_')) ||
        (segment.startsWith('*') && segment.endsWith('*') && !segment.startsWith('**'))) &&
      segment.length > 2
    ) {
      return (
        <em key={key} className="italic opacity-90">
          {renderMathAndCode(segment.slice(1, -1), `${key}-i`, isDarkSurface, false)}
        </em>
      );
    }
    if (segment.startsWith('`') && segment.endsWith('`') && segment.length > 2) {
      return (
        <code key={key} className={codeClass}>
          {segment.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={key}>{segment}</React.Fragment>;
  });
};

const renderLineContent = (
  line: string,
  lineIdx: number,
  isDarkSurface?: boolean
): React.ReactNode[] => {
  return renderMathAndCode(line, `l-${lineIdx}`, isDarkSurface, true);
};

function isTableRowLine(trimmed: string): boolean {
  return trimmed.startsWith('|') && trimmed.endsWith('|') && trimmed.slice(1, -1).includes('|');
}

function isTableSeparatorLine(trimmed: string): boolean {
  if (!isTableRowLine(trimmed)) return false;
  const cells = trimmed
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function parseTableCells(trimmed: string): string[] {
  return trimmed
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());
}

export const MathRenderer: React.FC<MathRendererProps> = ({
  content,
  className = '',
  isDarkSurface,
}) => {
  const renderedElements = useMemo(() => {
    if (!content) return null;

    const parts: React.ReactNode[] = [];
    const lines = content.split('\n');
    const headingClass =
      isDarkSurface === true
        ? 'font-extrabold text-sm sm:text-[15px] text-white pt-2 pb-0.5'
        : isDarkSurface === false
        ? 'font-extrabold text-sm sm:text-[15px] text-slate-950 pt-2 pb-0.5'
        : 'font-extrabold text-sm sm:text-[15px] text-slate-950 dark:text-white pt-2 pb-0.5';
    const bulletDotClass =
      isDarkSurface === true
        ? 'mt-2 w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0'
        : isDarkSurface === false
        ? 'mt-2 w-1.5 h-1.5 rounded-full bg-indigo-600 shrink-0'
        : 'mt-2 w-1.5 h-1.5 rounded-full bg-indigo-500 shrink-0';
    const hrClass =
      isDarkSurface === true
        ? 'my-3 border-slate-700/70'
        : isDarkSurface === false
        ? 'my-3 border-slate-200'
        : 'my-3 border-slate-200 dark:border-slate-700/70';
    const tableBorderClass =
      isDarkSurface === true
        ? 'border-slate-700 bg-slate-900/70 text-slate-100'
        : isDarkSurface === false
        ? 'border-slate-200 bg-white text-slate-800'
        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/60 text-slate-800 dark:text-slate-200';
    const tableHeadClass =
      isDarkSurface === true
        ? 'bg-slate-800 text-slate-100 border-slate-700'
        : isDarkSurface === false
        ? 'bg-slate-100 text-slate-900 border-slate-200'
        : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-700';
    const errBlockClass =
      isDarkSurface === true
        ? 'my-2 font-mono text-sm bg-slate-800 text-slate-100 p-2 rounded'
        : isDarkSurface === false
        ? 'my-2 font-mono text-sm bg-slate-100 text-slate-900 p-2 rounded'
        : 'my-2 font-mono text-sm bg-slate-100 dark:bg-slate-800 p-2 rounded';

    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      // Horizontal Rule (---, ***, ___)
      if (/^([-*_])\1{2,}$/.test(trimmed)) {
        parts.push(<hr key={`hr-${i}`} className={hrClass} />);
        i += 1;
        continue;
      }

      // Markdown Table
      if (isTableRowLine(trimmed) && i + 1 < lines.length && isTableSeparatorLine(lines[i + 1].trim())) {
        const headers = parseTableCells(trimmed);
        const rows: string[][] = [];
        let j = i + 2;
        while (j < lines.length && isTableRowLine(lines[j].trim())) {
          rows.push(parseTableCells(lines[j].trim()));
          j += 1;
        }
        parts.push(
          <div key={`tbl-${i}`} className={`my-3 overflow-x-auto rounded-xl border ${tableBorderClass}`}>
            <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
              <thead>
                <tr className={tableHeadClass}>
                  {headers.map((h, hIdx) => (
                    <th key={hIdx} className="px-3 py-2 font-bold border-b border-inherit">
                      {renderLineContent(h, i * 100 + hIdx, isDarkSurface)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, rIdx) => (
                  <tr key={rIdx} className="border-t border-slate-200/60 dark:border-slate-800/80">
                    {headers.map((_, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 align-top">
                        {renderLineContent(r[cIdx] || '', (i + rIdx + 2) * 100 + cIdx, isDarkSurface)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
        i = j;
        continue;
      }

      // Block equations ($$...$$)
      if (trimmed.startsWith('$$') && trimmed.endsWith('$$') && trimmed.length > 4) {
        const mathContent = trimmed.slice(2, -2).trim();
        try {
          const html = katex.renderToString(mathContent, {
            displayMode: true,
            throwOnError: false,
          });
          parts.push(
            <div
              key={`block-${i}`}
              className="my-3 overflow-x-auto text-center"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
          i += 1;
          continue;
        } catch {
          parts.push(
            <div key={`err-${i}`} className={errBlockClass}>
              {line}
            </div>
          );
          i += 1;
          continue;
        }
      }

      // Markdown headings (#, ##, ###)
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        parts.push(
          <h4 key={`head-${i}`} className={headingClass}>
            {renderLineContent(headingMatch[2], i, isDarkSurface)}
          </h4>
        );
        i += 1;
        continue;
      }

      // Bullet list items (- item or * item)
      const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
      if (bulletMatch) {
        parts.push(
          <div key={`li-${i}`} className="flex items-start gap-2 pl-1">
            <span className={bulletDotClass} />
            <div className="flex-1">{renderLineContent(bulletMatch[1], i, isDarkSurface)}</div>
          </div>
        );
        i += 1;
        continue;
      }

      parts.push(
        <div key={`line-${i}`} className="min-h-[1.25rem]">
          {renderLineContent(line, i, isDarkSurface)}
        </div>
      );
      i += 1;
    }

    return parts;
  }, [content, isDarkSurface]);

  return <div className={`leading-relaxed space-y-1 ${className}`}>{renderedElements}</div>;
};
