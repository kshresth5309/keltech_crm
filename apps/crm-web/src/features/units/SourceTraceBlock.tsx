import { compactText, formatDate } from "../../lib/format";

type SourceTraceUnit = {
  import_batch_id: string | null;
  source_file: string;
  source_sheet: string;
  source_row: number | null;
  imported_at: string;
};

type SourceTraceBlockProps = {
  unit: SourceTraceUnit;
};

export function SourceTraceBlock({ unit }: SourceTraceBlockProps) {
  return (
    <section className="source-trace">
      <h3>Source Trace</h3>
      <dl className="source-trace-grid">
        <TraceItem label="Source File" value={unit.source_file} />
        <TraceItem label="Source Sheet" value={unit.source_sheet} />
        <TraceItem label="Source Row" value={unit.source_row ? String(unit.source_row) : "-"} />
        <TraceItem label="Imported At" value={formatDate(unit.imported_at?.slice(0, 10))} />
        <TraceItem label="Import Batch" value={compactText(unit.import_batch_id)} wide />
      </dl>
    </section>
  );
}

function TraceItem({ label, value, wide = false }: { label: string; value: string; wide?: boolean }) {
  return (
    <div className={wide ? "source-trace-item wide" : "source-trace-item"}>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
