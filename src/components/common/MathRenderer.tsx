import React, { useMemo } from 'react';
import katex from 'katex';

interface MathRendererProps {
  content: string;
  className?: string;
  isDarkSurface?: boolean;
}

const renderInlineFormatting = (
  text: string,
  keyPrefix: string,
  isDarkSurface?: boolean
): React.ReactNode[] => {
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`)/g;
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

  return text.split(tokenRegex).map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className={strongClass}>
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code key={`${keyPrefix}-c-${idx}`} className={codeClass}>
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
};

const renderLineContent = (
  line: string,
  lineIdx: number,
  isDarkSurface?: boolean
): React.ReactNode[] => {
  const inlineRegex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
  const subparts = line.split(inlineRegex);
  const fallbackCodeClass =
    isDarkSurface === true
      ? 'bg-slate-800 text-slate-100 px-1 py-0.5 rounded'
      : isDarkSurface === false
      ? 'bg-slate-200/70 text-slate-900 px-1 py-0.5 rounded'
      : 'bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded';

  return subparts.map((segment, segIdx) => {
    if (segment.startsWith('$$') && segment.endsWith('$$') && segment.length > 4) {
      const math = segment.slice(2, -2);
      try {
        const html = katex.renderToString(math, { displayMode: true, throwOnError: false });
        return <span key={segIdx} dangerouslySetInnerHTML={{ __html: html }} />;
      } catch {
        return (
          <code key={segIdx} className={fallbackCodeClass}>
            {segment}
          </code>
        );
      }
    } else if (segment.startsWith('$') && segment.endsWith('$') && segment.length > 2) {
      const math = segment.slice(1, -1);
      try {
        const html = katex.renderToString(math, { displayMode: false, throwOnError: false });
        return <span key={segIdx} dangerouslySetInnerHTML={{ __html: html }} />;
      } catch {
        return (
          <code key={segIdx} className={fallbackCodeClass}>
            {segment}
          </code>
        );
      }
    }
    return (
      <React.Fragment key={segIdx}>
        {renderInlineFormatting(segment, `${lineIdx}-${segIdx}`, isDarkSurface)}
      </React.Fragment>
    );
  });
};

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
    const errBlockClass =
      isDarkSurface === true
        ? 'my-2 font-mono text-sm bg-slate-800 text-slate-100 p-2 rounded'
        : isDarkSurface === false
        ? 'my-2 font-mono text-sm bg-slate-100 text-slate-900 p-2 rounded'
        : 'my-2 font-mono text-sm bg-slate-100 dark:bg-slate-800 p-2 rounded';

    lines.forEach((line, lineIdx) => {
      const trimmed = line.trim();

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
              key={`block-${lineIdx}`}
              className="my-3 overflow-x-auto text-center"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
          return;
        } catch {
          parts.push(
            <div key={`err-${lineIdx}`} className={errBlockClass}>
              {line}
            </div>
          );
          return;
        }
      }

      // Markdown headings (#, ##, ###)
      const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (headingMatch) {
        parts.push(
          <h4 key={`head-${lineIdx}`} className={headingClass}>
            {renderLineContent(headingMatch[2], lineIdx, isDarkSurface)}
          </h4>
        );
        return;
      }

      // Bullet list items (- item or * item)
      const bulletMatch = trimmed.match(/^[-*]\s+(.+)$/);
      if (bulletMatch) {
        parts.push(
          <div key={`li-${lineIdx}`} className="flex items-start gap-2 pl-1">
            <span className={bulletDotClass} />
            <div className="flex-1">{renderLineContent(bulletMatch[1], lineIdx, isDarkSurface)}</div>
          </div>
        );
        return;
      }

      parts.push(
        <div key={`line-${lineIdx}`} className="min-h-[1.25rem]">
          {renderLineContent(line, lineIdx, isDarkSurface)}
        </div>
      );
    });

    return parts;
  }, [content, isDarkSurface]);

  return <div className={`leading-relaxed space-y-1 ${className}`}>{renderedElements}</div>;
};
