import type { ReactNode } from "react";

export type LedgerColumn<T> = {
  key: string;
  header: string;
  align?: "left" | "right";
  className?: string;
  render: (row: T) => ReactNode;
};

type LedgerMiniTableProps<T> = {
  rows: T[];
  columns: Array<LedgerColumn<T>>;
  emptyText: string;
  rowKey: (row: T) => string;
};

export function LedgerMiniTable<T>({ rows, columns, emptyText, rowKey }: LedgerMiniTableProps<T>) {
  if (!rows.length) {
    return <p className="ledger-empty">{emptyText}</p>;
  }

  return (
    <div className="ledger-table-wrap">
      <table className="ledger-mini-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={columnClassName(column)}>
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td key={column.key} className={columnClassName(column)}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function columnClassName<T>(column: LedgerColumn<T>) {
  return [column.align === "right" ? "numeric" : null, column.className].filter(Boolean).join(" ") || undefined;
}
