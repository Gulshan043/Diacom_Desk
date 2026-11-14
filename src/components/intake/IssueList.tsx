import { CircleMinus, CircleSlash, CircleX, type LucideIcon } from 'lucide-react';
import { parentFolder } from '@/lib/path';
import type { IntakeIssue, IntakeIssueSeverity } from '@/types/intake';

const GROUPS: { severity: IntakeIssueSeverity; title: string; icon: LucideIcon; tone: string }[] = [
  { severity: 'error', title: 'Could not be read', icon: CircleX, tone: 'text-danger' },
  { severity: 'unsupported', title: 'Not supported in this version', icon: CircleSlash, tone: 'text-warn' },
  { severity: 'skipped', title: 'Skipped', icon: CircleMinus, tone: 'text-fg-faint' },
];

function IssueRow({ issue }: { issue: IntakeIssue }) {
  const folder = parentFolder(issue.relativePath);
  return (
    <li className="grid gap-x-6 gap-y-1 border-t border-line/50 px-4 py-2.5 text-[13px] [contain-intrinsic-size:auto_3rem] [content-visibility:auto] sm:grid-cols-[minmax(10rem,16rem)_1fr]">
      <div className="min-w-0" title={issue.relativePath ?? issue.fileName}>
        <p className="truncate text-fg">{issue.fileName}</p>
        {folder && <p className="truncate text-[11px] text-fg-faint">{folder}</p>}
      </div>
      <div className="min-w-0">
        <p className="text-fg-muted">{issue.message}</p>
        {issue.detail && <p className="mt-0.5 font-mono text-[11px] break-all text-fg-faint">{issue.detail}</p>}
      </div>
    </li>
  );
}

export function IssueList({ issues }: { issues: readonly IntakeIssue[] }) {
  if (issues.length === 0) {
    return <p className="p-6 text-sm text-fg-muted">Every file was loaded.</p>;
  }

  return (
    <div>
      {GROUPS.map(({ severity, title, icon: Icon, tone }) => {
        const items = issues.filter((issue) => issue.severity === severity);
        if (items.length === 0) return null;
        const headingId = `issues-${severity}`;
        return (
          <section key={severity} aria-labelledby={headingId}>
            <h2
              id={headingId}
              className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-panel px-4 py-2 text-[11px] font-semibold tracking-wider text-fg-faint uppercase"
            >
              <Icon aria-hidden className={`size-3.5 ${tone}`} strokeWidth={2} />
              {title}
              <span className="tabular-nums">{items.length}</span>
            </h2>
            <ul>
              {items.map((issue) => (
                <IssueRow key={issue.id} issue={issue} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
