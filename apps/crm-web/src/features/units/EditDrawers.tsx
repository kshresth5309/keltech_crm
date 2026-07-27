import { FormEvent, useEffect, useState } from "react";
import { X } from "lucide-react";
import { canViewPii, type AppRole } from "../../lib/roles";
import { saveCustomerEdit, saveUnitEdit, useRefreshUnits } from "./api";
import type { CustomerPrivileged, UnitRow } from "./types";

type DrawerBaseProps = {
  open: boolean;
  onClose: () => void;
  userId: string;
};

type UnitEditDrawerProps = DrawerBaseProps & {
  unit: UnitRow;
};

type CustomerEditDrawerProps = DrawerBaseProps & {
  role: AppRole;
  unitId: string;
  customer: CustomerPrivileged | null;
};

export function UnitEditDrawer({ open, onClose, unit, userId }: UnitEditDrawerProps) {
  const refresh = useRefreshUnits();
  const [statusRaw, setStatusRaw] = useState(unit.current_status_raw ?? "");
  const [statusBucket, setStatusBucket] = useState(unit.status_bucket ?? "");
  const [fundingRaw, setFundingRaw] = useState(unit.funding_raw ?? "");
  const [brokerRaw, setBrokerRaw] = useState(unit.broker_raw ?? "");
  const [note, setNote] = useState(unit.unit_correction_note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setStatusRaw(unit.current_status_raw ?? "");
    setStatusBucket(unit.status_bucket ?? "");
    setFundingRaw(unit.funding_raw ?? "");
    setBrokerRaw(unit.broker_raw ?? "");
    setNote(unit.unit_correction_note ?? "");
  }, [unit]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveUnitEdit({
        unit_id: unit.unit_id,
        status_raw: blankToNull(statusRaw),
        status_bucket: blankToNull(statusBucket),
        funding_raw: blankToNull(fundingRaw),
        broker_raw: blankToNull(brokerRaw),
        correction_note: blankToNull(note),
        updated_by: userId,
      });
      await refresh();
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save correction.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer title={`Edit ${unit.unit_id}`} onClose={onClose}>
      <form className="drawer-form" onSubmit={handleSubmit}>
        <Field label="Status Raw" value={statusRaw} onChange={setStatusRaw} />
        <Field label="Status Bucket" value={statusBucket} onChange={setStatusBucket} />
        <Field label="Funding" value={fundingRaw} onChange={setFundingRaw} />
        <Field label="Broker" value={brokerRaw} onChange={setBrokerRaw} />
        <label>
          <span>Correction Note</span>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={4} />
        </label>
        {error ? <div className="form-error">{error}</div> : null}
        <button type="submit" className="primary-button" disabled={saving}>
          Save draft correction
        </button>
      </form>
    </Drawer>
  );
}

export function CustomerEditDrawer({
  open,
  onClose,
  role,
  unitId,
  customer,
  userId,
}: CustomerEditDrawerProps) {
  const refresh = useRefreshUnits();
  const [name, setName] = useState(customer?.name_raw ?? "");
  const [mobile, setMobile] = useState(customer?.mobile_raw ?? "");
  const [email, setEmail] = useState(customer?.email_raw ?? "");
  const [pan, setPan] = useState(customer?.pan_raw ?? "");
  const [uid, setUid] = useState(customer?.uid_raw ?? "");
  const [address, setAddress] = useState(customer?.address_raw ?? "");
  const [city, setCity] = useState(customer?.city_raw ?? "");
  const [note, setNote] = useState(customer?.customer_correction_note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(customer?.name_raw ?? "");
    setMobile(customer?.mobile_raw ?? "");
    setEmail(customer?.email_raw ?? "");
    setPan(customer?.pan_raw ?? "");
    setUid(customer?.uid_raw ?? "");
    setAddress(customer?.address_raw ?? "");
    setCity(customer?.city_raw ?? "");
    setNote(customer?.customer_correction_note ?? "");
  }, [customer]);

  if (!open || !canViewPii(role)) return null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await saveCustomerEdit({
        unit_id: unitId,
        name_raw: blankToNull(name),
        mobile_raw: blankToNull(mobile),
        email_raw: blankToNull(email),
        pan_raw: blankToNull(pan),
        uid_raw: blankToNull(uid),
        address_raw: blankToNull(address),
        city_raw: blankToNull(city),
        correction_note: blankToNull(note),
        updated_by: userId,
      });
      await refresh();
      onClose();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save correction.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Drawer title={`Customer Draft for ${unitId}`} onClose={onClose}>
      <form className="drawer-form" onSubmit={handleSubmit}>
        <Field label="Customer Name" value={name} onChange={setName} />
        <Field label="Mobile" value={mobile} onChange={setMobile} />
        <Field label="Email" value={email} onChange={setEmail} />
        <Field label="PAN" value={pan} onChange={setPan} />
        <Field label="UID" value={uid} onChange={setUid} />
        <Field label="City" value={city} onChange={setCity} />
        <label>
          <span>Address</span>
          <textarea value={address} onChange={(event) => setAddress(event.target.value)} rows={3} />
        </label>
        <label>
          <span>Correction Note</span>
          <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} />
        </label>
        {error ? <div className="form-error">{error}</div> : null}
        <button type="submit" className="primary-button" disabled={saving}>
          Save customer draft
        </button>
      </form>
    </Drawer>
  );
}

function Drawer({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="drawer-backdrop" role="presentation">
      <aside className="drawer" aria-label={title}>
        <div className="drawer-header">
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} title="Close" aria-label={`Close ${title}`}>
            <X size={17} />
          </button>
        </div>
        {children}
      </aside>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label>
      <span>{label}</span>
      <input value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

function blankToNull(value: string) {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}
