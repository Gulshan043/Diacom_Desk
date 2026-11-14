'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/path';
import { useViewerStore } from '@/store/viewerStore';
import type { DicomInstance } from '@/types/dicom';
import { InstanceTable } from './InstanceTable';
import { IssueList } from './IssueList';

type Tab = 'images' | 'issues';

function countStudiesAndSeries(instances: Record<string, DicomInstance>) {
  const studies = new Set<string>();
  const series = new Set<string>();
  for (const { metadata } of Object.values(instances)) {
    studies.add(metadata.studyInstanceUID);
    series.add(metadata.seriesInstanceUID);
  }
  return { studies: studies.size, series: series.size };
}

function TabButton({
  id,
  active,
  disabled,
  onSelect,
  children,
}: {
  id: Tab;
  active: boolean;
  disabled?: boolean;
  onSelect: (tab: Tab) => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-selected={active}
      aria-controls="intake-tabpanel"
      disabled={disabled}
      onClick={() => onSelect(id)}
      className={cn(
        'inline-flex h-7 items-center gap-2 rounded px-3 text-[13px] font-medium transition-colors',
        'focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-45',
        active ? 'bg-raised text-fg shadow-sm' : 'text-fg-muted hover:text-fg',
      )}
    >
      {children}
    </button>
  );
}

function Count({ value, tone }: { value: number; tone?: 'danger' }) {
  return (
    <span
      className={cn(
        'rounded px-1.5 text-[11px] tabular-nums',
        tone === 'danger' ? 'bg-danger/15 text-danger' : 'bg-line text-fg-muted',
      )}
    >
      {new Intl.NumberFormat('en-US').format(value)}
    </span>
  );
}

export function IntakeReport() {
  const instances = useViewerStore((s) => s.instances);
  const instanceCount = useViewerStore((s) => s.instanceOrder.length);
  const issues = useViewerStore((s) => s.issues);
  const ignoredFileCount = useViewerStore((s) => s.ignoredFileCount);
  const [tab, setTab] = useState<Tab>('images');

  const { studies, series } = useMemo(() => countStudiesAndSeries(instances), [instances]);
  const errorCount = useMemo(() => issues.filter((issue) => issue.severity === 'error').length, [issues]);
  const activeTab: Tab = instanceCount === 0 ? 'issues' : tab;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-4 py-2">
        <div role="tablist" aria-label="Import results" className="flex gap-0.5 rounded-md bg-sunken p-0.5">
          <TabButton id="images" active={activeTab === 'images'} disabled={instanceCount === 0} onSelect={setTab}>
            Images <Count value={instanceCount} />
          </TabButton>
          <TabButton id="issues" active={activeTab === 'issues'} disabled={issues.length === 0} onSelect={setTab}>
            Not loaded <Count value={issues.length} tone={errorCount > 0 ? 'danger' : undefined} />
          </TabButton>
        </div>
        <p className="text-[13px] text-fg-muted">
          {plural(studies, 'study', 'studies')}
          <span className="px-1.5 text-fg-faint">·</span>
          {plural(series, 'series', 'series')}
          {ignoredFileCount > 0 && (
            <>
              <span className="px-1.5 text-fg-faint">·</span>
              {plural(ignoredFileCount, 'system file')} ignored
            </>
          )}
        </p>
      </div>
      <div role="tabpanel" id="intake-tabpanel" aria-labelledby={`tab-${activeTab}`} className="min-h-0 flex-1 overflow-auto">
        {activeTab === 'images' ? <InstanceTable /> : <IssueList issues={issues} />}
      </div>
    </div>
  );
}
