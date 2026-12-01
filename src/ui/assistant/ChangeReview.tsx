import { useMemo } from 'react';
import type { Change } from '../../assistant/chat';
import { DIFF_CONTEXT } from '../../assistant/config';
import { STRINGS } from '../../assistant/strings';
import { diffStats, lineDiff, withContext } from '../../assistant/diff';
import { usePages } from '../../state/pages';
import { useAssistant } from '../../state/assistant';
import { Icons } from '../icons';

const MARK = { same: ' ', add: '+', del: '−' } as const;

export function ChangeReview({ id, change }: { id: string; change: Change }) {
  const lines = useMemo(() => lineDiff(change.before, change.after), [change.before, change.after]);
  const rows = useMemo(() => withContext(lines, DIFF_CONTEXT), [lines]);
  const { added, removed } = diffStats(lines);
  const pageName = usePages((s) => (s.pages.length > 1 ? s.pages.find((p) => p.id === change.page)?.name : undefined));
  const { apply, discard } = useAssistant.getState();

  return (
    <div className="assistant-change">
      <div className="assistant-change-head">
        <b>{STRINGS.review}</b>
        <span className="added">+{added}</span>
        <span className="removed">−{removed}</span>
        {pageName && <small>{STRINGS.otherPage(pageName)}</small>}
      </div>
      <pre className="assistant-diff">
        {rows.map((row, i) =>
          row.kind === 'skip' ? (
            <span key={i} className="skip">{STRINGS.unchanged(row.count)}</span>
          ) : (
            <span key={i} className={row.kind}>{MARK[row.kind]} {row.text || ' '}</span>
          ),
        )}
      </pre>
      <div className="assistant-change-actions">
        <button type="button" className="primary" onClick={() => apply(id)}><Icons.check /> {STRINGS.apply}</button>
        <button type="button" onClick={() => discard(id)}>{STRINGS.discard}</button>
      </div>
    </div>
  );
}
