import React from 'react';

export interface ParsedReviewComment {
  highlights: string[];
  text: string;
}

const HIGHLIGHTS_PREFIX_RE =
  /^\s*Lo que m[aá]s destac[oó]\s*:\s*(.+?)(?=\s*¿?\s*La volver[ií]a a elegir\?|\.(?:\s|$)|$)(?:\.\s*)?/i;

const WOULD_CHOOSE_AGAIN_RE =
  /\s*¿?\s*La volver[ií]a a elegir\?\s*(?:S[ií]|No)\.?\s*/gi;

export const parseReviewComment = (rawComment?: string | null): ParsedReviewComment => {
  let rest = (rawComment ?? '').trim();
  if (!rest) return { highlights: [], text: '' };

  let highlights: string[] = [];
  const highlightsMatch = rest.match(HIGHLIGHTS_PREFIX_RE);
  if (highlightsMatch) {
    highlights = highlightsMatch[1]
      .split(',')
      .map((tag) => tag.trim().replace(/\.$/, ''))
      .filter(Boolean);
    rest = rest.slice(highlightsMatch[0].length);
  }

  rest = rest
    .replace(WOULD_CHOOSE_AGAIN_RE, (_match, offset: number) => (offset === 0 ? '' : ' '))
    .trim();

  return { highlights, text: rest };
};

interface ReviewCommentDisplayProps {
  comment?: string | null;
  textClassName?: string;
}

export const ReviewCommentDisplay: React.FC<ReviewCommentDisplayProps> = ({
  comment,
  textClassName = 'text-sm text-[#102B50]/85 leading-relaxed whitespace-pre-wrap'
}) => {
  const { highlights, text } = parseReviewComment(comment);

  if (highlights.length === 0 && !text) return null;

  return (
    <div className="space-y-2.5">
      {highlights.length > 0 && (
        <div className="flex flex-wrap gap-1.5" data-testid="review-highlight-chips">
          {highlights.map((tag, idx) => (
            <span
              key={`${tag}-${idx}`}
              className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#F5DCE5]/55 border border-[#DCA5B8]/40 text-[11px] font-semibold text-[#102B50] leading-tight"
            >
              {tag}
            </span>
          ))}
        </div>
      )}
      {text && (
        <p className={textClassName} data-testid="review-clean-comment">
          {text}
        </p>
      )}
    </div>
  );
};
