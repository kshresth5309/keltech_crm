import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, CalendarPlus, Clock, Edit3, MessageSquarePlus, PhoneCall, Plus, XCircle } from "lucide-react";
import { EmptyState } from "../../components/ui/EmptyState";
import { LoadingState } from "../../components/ui/LoadingState";
import type { AppRole } from "../../lib/roles";
import { canManageAllCollections, canManageAssignedCollectionWork, canManageCollectionProgress, canManageReceipts } from "../../lib/roles";
import { compactText, formatCurrency, formatDate } from "../../lib/format";
import { collectionPendingAmount } from "./filtering";
import { collectionContactItems, collectionOfficeRemarkCount, visibleCollectionOfficeRemarks } from "./collectionDetailModel";
import { formatDateTime, label } from "./CollectionWorklistTable";
import { CollectionFollowUpDrawer } from "./CollectionFollowUpDrawer";
import { CollectionInteractionDrawer } from "./CollectionInteractionDrawer";
import { CollectionProgressDrawer } from "./CollectionProgressDrawer";
import { CollectionConstructionTriggers } from "./CollectionConstructionTriggers";
import { ReceiptWorkflowDrawer } from "../receipts/ReceiptWorkflowDrawer";
import {
  useCollectionFollowUpHistory,
  useCollectionInteractionHistory,
  useCollectionTimelineHistory,
} from "./api";
import type {
  CollectionFollowUpHistoryRow,
  CollectionInteractionHistoryRow,
  CollectionTimelineEntry,
  CollectionWorklistRow,
} from "./types";

type CollectionUnitPanelProps = {
  unit: CollectionWorklistRow | null;
  role: AppRole;
  currentUserId: string;
  emptyTitle?: string;
  emptyMessage?: string;
  onBack?: () => void;
};

type FollowUpDrawerState = {
  open: boolean;
  mode: "save" | "complete" | "cancel";
  followUp: CollectionFollowUpHistoryRow | null;
};

export function CollectionUnitPanel({ unit, role, currentUserId, emptyTitle, emptyMessage, onBack }: CollectionUnitPanelProps) {
  const canEditProgress = canManageCollectionProgress(role);
  const canManageAnyTimeline = canManageAllCollections(role);
  const canWorkAssigned = canManageAssignedCollectionWork(role);
  const canWorkTimeline = canEditProgress || canWorkAssigned;
  const canAddReceipt = canManageReceipts(role);
  const [progressOpen, setProgressOpen] = useState(false);
  const [interactionOpen, setInteractionOpen] = useState(false);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [editingInteraction, setEditingInteraction] = useState<CollectionInteractionHistoryRow | null>(null);
  const [followUpDrawer, setFollowUpDrawer] = useState<FollowUpDrawerState>({
    open: false,
    mode: "save",
    followUp: null,
  });

  const unitId = unit?.unit_id ?? null;
  const timeline = useCollectionTimelineHistory(unitId);
  const followUps = useCollectionFollowUpHistory(unitId);
  const interactions = useCollectionInteractionHistory(unitId);

  const activeFollowUps = useMemo(
    () => (followUps.data ?? []).filter((followUp) => followUp.workflow_status === "active"),
    [followUps.data],
  );

  if (!unit) {
    return (
      <aside className="collection-unit-panel empty">
        <EmptyState compact title={emptyTitle ?? "Select a collection row"} description={emptyMessage ?? "Choose a unit to inspect collection history, follow-ups, and ledger context."} />
      </aside>
    );
  }

  const isLoading = timeline.isLoading || followUps.isLoading || interactions.isLoading;
  const firstError = timeline.error ?? followUps.error ?? interactions.error;
  const contactItems = collectionContactItems(unit);
  const officeRemarks = visibleCollectionOfficeRemarks(unit);
  const officeRemarkCount = collectionOfficeRemarkCount(unit);

  return (
    <aside className="collection-unit-panel">
      <header className="detail-header">
        <button type="button" className="mobile-detail-back" onClick={onBack} aria-label="Back to collection list">
          <ArrowLeft size={16} />
          Collection list
        </button>
        <div>
          <div className="title-row">
            <h2>{unit.unit_id}</h2>
            {unit.is_hot ? <span className="collection-hot-chip large">Hot</span> : null}
          </div>
          <p>
            Tower {unit.tower} / Customer {compactText(unit.customer_display_name)} / {compactText(unit.customer_city)}
          </p>
        </div>
        <div className="detail-actions">
          <Link className="secondary-button compact" to={`/units?unit=${encodeURIComponent(unit.unit_id)}`}>
            View Unit
          </Link>
          {canAddReceipt ? (
            <button type="button" className="secondary-button compact" onClick={() => setReceiptOpen(true)}>
              <CalendarPlus size={15} />
              Record Receipt
            </button>
          ) : null}
          {canEditProgress ? (
            <>
              <button type="button" className="secondary-button compact" onClick={() => setProgressOpen(true)}>
                <Edit3 size={15} />
                Progress
              </button>
            </>
          ) : null}
          {canWorkTimeline ? (
            <>
              <button
                type="button"
                className="secondary-button compact"
                onClick={() => {
                  setEditingInteraction(null);
                  setInteractionOpen(true);
                }}
              >
                <MessageSquarePlus size={15} />
                Conversation
              </button>
              <button
                type="button"
                className="secondary-button compact"
                onClick={() => setFollowUpDrawer({ open: true, mode: "save", followUp: null })}
              >
                <Plus size={15} />
                Schedule Follow-up
              </button>
            </>
          ) : null}
        </div>
      </header>

      <section className="metric-grid collection-panel-metrics">
        <div className="metric-card red">
          <span>Pending</span>
          <strong>{formatCurrency(collectionPendingAmount(unit))}</strong>
        </div>
        <div className="metric-card blue">
          <span>Receipts</span>
          <strong>{formatCurrency(unit.receipt_credit_total)}</strong>
        </div>
        <div className="metric-card amber">
          <span>Plan</span>
          <strong>{formatCurrency(unit.payment_plan_due_total)}</strong>
        </div>
        <div className="metric-card green">
          <span>Follow-ups</span>
          <strong>{unit.active_follow_up_count}</strong>
        </div>
      </section>

      <section className="collection-state-strip">
        <div>
          <span>Status</span>
          <strong>{label(unit.collection_status ?? "open")}</strong>
        </div>
        <div>
          <span>Stage</span>
          <strong>{label(unit.collection_stage ?? "not_started")}</strong>
        </div>
        <div>
          <span>Priority</span>
          <strong>{label(unit.priority ?? "normal")}</strong>
        </div>
        <div>
          <span>Promise</span>
          <strong>
            {formatCurrency(unit.promised_amount)} / {formatDate(unit.promised_date)}
          </strong>
        </div>
      </section>

      {unit.hot_reason ? <div className="collection-note-banner">{unit.hot_reason}</div> : null}

      <CollectionConstructionTriggers unitId={unit.unit_id} role={role} />

      <section className="collection-detail-card">
        <div className="section-title-row">
          <h3>Customer Contact</h3>
        </div>
        {contactItems.length ? (
          <div className="collection-contact-detail-grid">
            {contactItems.map((item) => (
              <div key={item.label}>
                <span>{item.label}</span>
                <strong>{item.value}</strong>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">No contact number or email captured for this unit.</p>
        )}
      </section>

      <section className="collection-detail-card">
        <div className="section-title-row">
          <h3>Office Remarks</h3>
          <span className="muted">{officeRemarkCount} remarks</span>
        </div>
        {officeRemarks.length ? (
          <div className="collection-remark-list">
            {officeRemarks.map((remark) => (
              <article className="collection-remark-item" key={remark.id}>
                <span>
                  {formatDate(remark.print_date)} / {remark.remark_source}
                </span>
                <p>{remark.remark_text}</p>
              </article>
            ))}
            {officeRemarkCount > officeRemarks.length ? (
              <p className="muted">Showing latest {officeRemarks.length} remarks. Open Unit Details for the full remark history.</p>
            ) : null}
          </div>
        ) : (
          <p className="muted">No office remarks captured for this unit.</p>
        )}
      </section>

      {isLoading ? (
        <LoadingState label="Loading collection history" compact />
      ) : firstError ? (
        <div className="form-error" role="alert">{firstError.message}</div>
      ) : (
        <>
          <section className="collection-follow-up-list">
            <div className="section-title-row">
              <h3>Active Follow-ups</h3>
              <span className="muted">{activeFollowUps.length} open</span>
            </div>
            {activeFollowUps.length ? (
              activeFollowUps.map((followUp) => (
                <div className="collection-follow-up-item" key={followUp.id}>
                  <div>
                    <strong>{label(followUp.follow_up_type)} / {label(followUp.priority)}</strong>
                    <span>Due {formatDateTime(followUp.due_at)}</span>
                    <p>{compactText(followUp.reason_note)}</p>
                  </div>
                  {canEditProgress || followUp.assigned_to === currentUserId ? (
                    <div className="collection-inline-actions">
                      <button type="button" className="text-button" onClick={() => setFollowUpDrawer({ open: true, mode: "save", followUp })}>
                        Edit
                      </button>
                      <button type="button" className="text-button" onClick={() => setFollowUpDrawer({ open: true, mode: "complete", followUp })}>
                        Complete
                      </button>
                      <button type="button" className="text-button danger-text" onClick={() => setFollowUpDrawer({ open: true, mode: "cancel", followUp })}>
                        Cancel
                      </button>
                    </div>
                  ) : null}
                </div>
              ))
            ) : (
              <p className="muted">No active follow-ups.</p>
            )}
          </section>

          <section className="collection-timeline-section">
            <div className="section-title-row">
              <h3>Timestamped History</h3>
              <span className="muted">{timeline.data?.length ?? 0} events</span>
            </div>
            <CollectionTimeline
              entries={timeline.data ?? []}
              canEditProgress={canEditProgress}
              canManageAnyTimeline={canManageAnyTimeline}
              canWorkTimeline={canWorkTimeline}
              currentUserId={currentUserId}
              interactions={interactions.data ?? []}
              followUps={followUps.data ?? []}
              onEditInteraction={(interaction) => {
                setEditingInteraction(interaction);
                setInteractionOpen(true);
              }}
              onEditFollowUp={(followUp) => setFollowUpDrawer({ open: true, mode: "save", followUp })}
              onCompleteFollowUp={(followUp) => setFollowUpDrawer({ open: true, mode: "complete", followUp })}
              onCancelFollowUp={(followUp) => setFollowUpDrawer({ open: true, mode: "cancel", followUp })}
            />
          </section>
        </>
      )}

      <CollectionProgressDrawer open={progressOpen} unit={unit} onClose={() => setProgressOpen(false)} />
      <CollectionInteractionDrawer
        open={interactionOpen}
        unitId={unit.unit_id}
        initialInteraction={editingInteraction}
        onClose={() => {
          setInteractionOpen(false);
          setEditingInteraction(null);
        }}
      />
      <CollectionFollowUpDrawer
        open={followUpDrawer.open}
        unitId={unit.unit_id}
        initialFollowUp={followUpDrawer.followUp}
        mode={followUpDrawer.mode}
        onClose={() => setFollowUpDrawer({ open: false, mode: "save", followUp: null })}
      />
      <ReceiptWorkflowDrawer
        open={receiptOpen}
        unitId={unit.unit_id}
        onClose={() => setReceiptOpen(false)}
      />
    </aside>
  );
}

function CollectionTimeline({
  entries,
  canEditProgress,
  canManageAnyTimeline,
  canWorkTimeline,
  currentUserId,
  interactions,
  followUps,
  onEditInteraction,
  onEditFollowUp,
  onCompleteFollowUp,
  onCancelFollowUp,
}: {
  entries: CollectionTimelineEntry[];
  canEditProgress: boolean;
  canManageAnyTimeline: boolean;
  canWorkTimeline: boolean;
  currentUserId: string;
  interactions: CollectionInteractionHistoryRow[];
  followUps: CollectionFollowUpHistoryRow[];
  onEditInteraction: (interaction: CollectionInteractionHistoryRow) => void;
  onEditFollowUp: (followUp: CollectionFollowUpHistoryRow) => void;
  onCompleteFollowUp: (followUp: CollectionFollowUpHistoryRow) => void;
  onCancelFollowUp: (followUp: CollectionFollowUpHistoryRow) => void;
}) {
  if (!entries.length) return <p className="muted">No collection activity recorded for this unit.</p>;

  return (
    <div className="collection-timeline">
      {entries.map((entry) => {
        const interaction = interactions.find((item) => item.id === entry.id && item.workflow_status === "active");
        const followUp = followUps.find((item) => item.id === entry.id && item.workflow_status === "active");
        const canEditInteraction = canManageAnyTimeline || (canWorkTimeline && interaction?.created_by === currentUserId);
        const canEditFollowUp = canEditProgress || followUp?.assigned_to === currentUserId;
        return (
          <article className={`collection-timeline-entry ${entry.event_kind}`} key={`${entry.event_kind}-${entry.id}`}>
            <div className="collection-timeline-marker">
              {entry.event_kind === "conversation" ? <PhoneCall size={14} /> : entry.event_kind === "follow_up" ? <Clock size={14} /> : <Edit3 size={14} />}
            </div>
            <div className="collection-timeline-content">
              <div className="collection-timeline-meta">
                <span>{formatDateTime(entry.event_at)}</span>
                <span>{label(entry.event_kind)}</span>
                <span>{label(entry.event_status)}</span>
              </div>
              <strong>{entry.title}</strong>
              {entry.body ? <p>{entry.body}</p> : null}
              <TimelineMetadata entry={entry} />
              {canEditInteraction && interaction ? (
                <div className="collection-inline-actions">
                  <button type="button" className="text-button" onClick={() => onEditInteraction(interaction)}>
                    Edit conversation
                  </button>
                </div>
              ) : null}
              {canEditFollowUp && followUp ? (
                <div className="collection-inline-actions">
                  <button type="button" className="text-button" onClick={() => onEditFollowUp(followUp)}>
                    Edit
                  </button>
                  <button type="button" className="text-button" onClick={() => onCompleteFollowUp(followUp)}>
                    Complete
                  </button>
                  <button type="button" className="text-button danger-text" onClick={() => onCancelFollowUp(followUp)}>
                    <XCircle size={13} />
                    Cancel
                  </button>
                </div>
              ) : null}
            </div>
          </article>
        );
      })}
    </div>
  );
}

function TimelineMetadata({ entry }: { entry: CollectionTimelineEntry }) {
  const pieces = [
    metadataLine("Due", entry.metadata.dueAt),
    metadataLine("Contacted", entry.metadata.contactedAt),
    metadataLine("Promise", entry.metadata.promisedDate),
    metadataLine("Amount", entry.metadata.promisedAmount),
    metadataLine("Priority", entry.metadata.priority),
    metadataLine("Stage", entry.metadata.stage),
  ].filter(Boolean);

  if (!pieces.length) return null;

  return (
    <div className="collection-timeline-facts">
      {pieces.map((piece) => (
        <span key={piece}>{piece}</span>
      ))}
    </div>
  );
}

function metadataLine(labelText: string, value: unknown) {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return `${labelText}: ${formatCurrency(value)}`;
  if (typeof value === "string" && value.includes("T")) return `${labelText}: ${formatDateTime(value)}`;
  return `${labelText}: ${String(value).replace(/_/g, " ")}`;
}
