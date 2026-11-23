'use client';

import { Check, Copy, PanelRightClose } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { IconButton } from '@/components/ui/Button';
import {
  formatBytes,
  formatDicomDate,
  formatDicomTime,
  formatNumber,
  formatNumberList,
  formatPatientAge,
  formatPatientSex,
  formatPersonName,
} from '@/lib/dicom/format';
import { getTransferSyntaxName } from '@/lib/dicom/transferSyntax';
import { useViewerStore } from '@/store/viewerStore';
import type { DicomInstance } from '@/types/dicom';
import { MeasurementsSection } from './MeasurementsSection';

type Value = string | number | null | undefined;

function Field({ label, value, children }: { label: string; value?: Value; children?: ReactNode }) {
  const content = children ?? (value === null || value === undefined || value === '' ? null : value);
  return (
    <>
      <dt className="text-fg-faint">{label}</dt>
      <dd className="min-w-0 wrap-break-word text-fg tabular-nums">
        {content ?? (
          <span className="text-fg-faint" title="Not present in this file">
            —<span className="sr-only">Not available</span>
          </span>
        )}
      </dd>
    </>
  );
}

function UidField({ label, value }: { label: string; value: string | null }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!value) return <Field label={label} value={null} />;

  return (
    <Field label={label}>
      <span className="group flex items-start gap-1">
        <span className="min-w-0 font-mono text-[11px] leading-5 break-all text-fg-muted">{value}</span>
        <IconButton
          icon={copied ? Check : Copy}
          label={copied ? 'Copied' : `Copy ${label}`}
          className="-my-0.5 size-6 shrink-0 opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
          onClick={() => {
            void navigator.clipboard?.writeText(value).then(() => setCopied(true));
          }}
        />
      </span>
    </Field>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-3.5">
      <h3 className="mb-2.5 text-[11px] font-semibold tracking-wider text-fg-faint uppercase">{title}</h3>
      <dl className="grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-[13px] leading-5">{children}</dl>
    </section>
  );
}

function InstanceMetadata({ instance }: { instance: DicomInstance }) {
  const m = instance.metadata;
  const spacing = m.pixelSpacing ? `${formatNumber(m.pixelSpacing[0])} × ${formatNumber(m.pixelSpacing[1])} mm` : null;
  const studyDateTime = [formatDicomDate(m.studyDate), formatDicomTime(m.studyTime)].filter(Boolean).join(' ');

  return (
    <>
      <MeasurementsSection instanceId={instance.id} />
      <Section title="Patient">
        <Field label="Name" value={formatPersonName(m.patientName)} />
        <Field label="Patient ID" value={m.patientID} />
        <Field label="Birth date" value={formatDicomDate(m.patientBirthDate)} />
        <Field label="Sex" value={formatPatientSex(m.patientSex)} />
        <Field label="Age" value={formatPatientAge(m.patientAge)} />
      </Section>
      <Section title="Study">
        <Field label="Date" value={studyDateTime} />
        <Field label="Description" value={m.studyDescription} />
        <Field label="Accession" value={m.accessionNumber} />
        <UidField label="Study UID" value={m.studyInstanceUID} />
      </Section>
      <Section title="Series">
        <Field label="Modality" value={m.modality} />
        <Field label="Description" value={m.seriesDescription} />
        <Field label="Number" value={m.seriesNumber} />
        <Field label="Body part" value={m.bodyPartExamined} />
        <Field label="Protocol" value={m.protocolName} />
        <UidField label="Series UID" value={m.seriesInstanceUID} />
      </Section>
      <Section title="Image">
        <Field label="Instance" value={m.instanceNumber} />
        <Field label="Dimensions" value={`${m.columns} × ${m.rows} px`} />
        <Field label="Pixel spacing" value={spacing} />
        <Field label="Slice thickness" value={m.sliceThickness !== null ? `${formatNumber(m.sliceThickness)} mm` : null} />
        <Field label="kVp" value={formatNumber(m.kvp)} />
        <Field label="Window center" value={formatNumberList(m.windowCenter)} />
        <Field label="Window width" value={formatNumberList(m.windowWidth)} />
        <Field label="Photometric" value={m.photometricInterpretation} />
        <Field label="Bits stored" value={m.bitsStored} />
      </Section>
      <Section title="File">
        <Field label="Name" value={instance.relativePath ?? instance.fileName} />
        <Field label="Size" value={formatBytes(instance.fileSize)} />
        <Field label="Encoding" value={getTransferSyntaxName(m.transferSyntaxUID)} />
        <UidField label="SOP Instance" value={m.sopInstanceUID} />
      </Section>
    </>
  );
}

export function MetadataPanel() {
  const instance = useViewerStore((s) => (s.selectedInstanceId ? s.instances[s.selectedInstanceId] : undefined));
  const setOpen = useViewerStore((s) => s.setMetadataPanelOpen);

  return (
    <aside
      aria-label="DICOM metadata"
      className="flex w-80 shrink-0 flex-col border-l border-line bg-panel max-lg:absolute max-lg:inset-y-0 max-lg:right-0 max-lg:z-20 max-lg:shadow-2xl max-lg:shadow-black/60 max-sm:w-full max-sm:border-l-0 xl:w-[22rem]"
    >
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-line pr-1.5 pl-4">
        <h2 className="text-[11px] font-semibold tracking-wider text-fg-muted uppercase">Metadata</h2>
        <IconButton icon={PanelRightClose} label="Hide metadata panel" onClick={() => setOpen(false)} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {instance ? (
          <InstanceMetadata instance={instance} />
        ) : (
          <p className="p-4 text-[13px] text-fg-muted">Select an image to see its metadata.</p>
        )}
      </div>
    </aside>
  );
}
