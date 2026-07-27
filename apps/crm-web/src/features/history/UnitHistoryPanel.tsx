import { Clock3, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { useUnitHistory } from "./api";
import { humanizeHistoryToken } from "./historyModel";
import styles from "./history.module.css";

export function UnitHistoryPanel({ unitId }: { unitId: string }) {
  const history = useUnitHistory(unitId, 8);
  return <section className={styles.unitPanel}>
    <div className={styles.unitPanelHeader}><div><Clock3 size={16} /><h3>Unified History</h3></div><Link to={`/history?unit=${encodeURIComponent(unitId)}`}>Open all<ExternalLink size={13} /></Link></div>
    {history.isLoading ? <p>Loading unit history…</p> : null}
    {history.error ? <p className={styles.error}>{history.error.message}</p> : null}
    {!history.isLoading && !history.data?.length ? <p>No visible history for this unit.</p> : null}
    <div className={styles.unitEvents}>{history.data?.map((row) => <div key={row.history_id}><span className={styles.source} data-source={row.source_kind}>{row.source_label}</span><strong>{row.summary}</strong><small>{humanizeHistoryToken(row.module)} · {new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(row.occurred_at))}</small></div>)}</div>
  </section>;
}
