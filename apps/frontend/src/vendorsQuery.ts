import type { SessionResponse } from '@lc/contract';

/** The desk's vendor book, shared by the Vendors page and the RFQ recipient picker so a new vendor shows in both. */
export function vendorsQueryKey(session: SessionResponse) {
  return ['vendors', session.tenantId, session.mailboxId] as const;
}
