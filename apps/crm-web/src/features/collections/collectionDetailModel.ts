import type { CollectionOfficeRemark, CollectionWorklistRow } from "./types";

export function collectionContactItems(row: CollectionWorklistRow) {
  return [
    { label: "Contact No.", value: row.customer_mobile_raw?.trim() || "" },
    { label: "Email", value: row.customer_email_raw?.trim() || "" },
  ].filter((item) => item.value);
}

export function visibleCollectionOfficeRemarks(row: CollectionWorklistRow, limit = 4): CollectionOfficeRemark[] {
  const remarks = Array.isArray(row.office_remarks) ? row.office_remarks : [];
  return remarks.slice(0, limit);
}

export function collectionOfficeRemarkCount(row: CollectionWorklistRow) {
  const count = Number(row.office_remark_count);
  if (Number.isFinite(count) && count > 0) return count;
  return visibleCollectionOfficeRemarks(row).length;
}
