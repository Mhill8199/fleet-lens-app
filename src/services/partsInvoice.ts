
export type StagedInvoicePart = {
  id: string;
  description: string;
  partNumber?: string;
  quantity: number;
  vendor?: string;
  invoiceNumber?: string;
  unitCost?: number;
  assignedLineItemId?: string;
  unverified: boolean;
  coreReturned: boolean;
  scannedAt: string;
};

export type LineItemPartAllocation = {
  id: string;
  stagedPartId: string;
  description: string;
  partNumber?: string;
  quantity: number;
  unverified: boolean;
  coreReturned: boolean;
};

export type CloseLineItemCheck = {
  ok: boolean;
  needsComment: boolean;
  hasUnassignedInvoiceParts: boolean;
};

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function createStagedPartId(): string {
  return `invpart-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function createAllocationId(): string {
  return `alloc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeStagedInvoicePart(raw: unknown): StagedInvoicePart | null {
  if (!raw || typeof raw !== 'object') return null;
  const part = raw as Partial<StagedInvoicePart>;
  const id = asString(part.id).trim();
  const description = asString(part.description).trim();
  if (!id || !description) return null;

  return {
    id,
    description,
    partNumber: asString(part.partNumber).trim() || undefined,
    quantity: Math.max(1, Math.floor(asNumber(part.quantity, 1))),
    vendor: asString(part.vendor).trim() || undefined,
    invoiceNumber: asString(part.invoiceNumber).trim() || undefined,
    unitCost:
      typeof part.unitCost === 'number' && Number.isFinite(part.unitCost)
        ? part.unitCost
        : undefined,
    assignedLineItemId: asString(part.assignedLineItemId).trim() || undefined,
    unverified: Boolean(part.unverified),
    coreReturned: Boolean(part.coreReturned),
    scannedAt: asString(part.scannedAt) || new Date().toISOString(),
  };
}

export function normalizeInvoiceParts(value: unknown): StagedInvoicePart[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => normalizeStagedInvoicePart(item))
    .filter((item): item is StagedInvoicePart => item !== null);
}

export function normalizeAllocations(value: unknown): LineItemPartAllocation[] {
  if (!Array.isArray(value)) return [];
  const allocations: LineItemPartAllocation[] = [];
  for (const raw of value) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<LineItemPartAllocation>;
    const id = asString(item.id).trim();
    const stagedPartId = asString(item.stagedPartId).trim();
    const description = asString(item.description).trim();
    if (!id || !stagedPartId || !description) continue;
    allocations.push({
      id,
      stagedPartId,
      description,
      partNumber: asString(item.partNumber).trim() || undefined,
      quantity: Math.max(1, Math.floor(asNumber(item.quantity, 1))),
      unverified: Boolean(item.unverified),
      coreReturned: Boolean(item.coreReturned),
    });
  }
  return allocations;
}

export function unassignedInvoiceParts(
  parts: StagedInvoicePart[],
): StagedInvoicePart[] {
  return parts.filter((part) => !part.assignedLineItemId);
}

export function canCloseLineItem(
  item: { comments?: { id: string }[] },
  invoiceParts: StagedInvoicePart[] = [],
): CloseLineItemCheck {
  const needsComment = (item.comments?.length ?? 0) === 0;
  const hasUnassignedInvoiceParts = unassignedInvoiceParts(invoiceParts).length > 0;
  return {
    ok: !needsComment,
    needsComment,
    hasUnassignedInvoiceParts,
  };
}
