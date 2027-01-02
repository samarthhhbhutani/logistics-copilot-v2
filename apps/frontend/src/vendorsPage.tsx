import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BookUser, CircleCheck, Plus, RefreshCw, TriangleAlert } from 'lucide-react';
import type { SessionResponse, VendorResponse } from '@lc/contract';
import { AddVendorForm } from './addVendorForm.js';
import { errorMessage, frontendApi, isUnauthenticated } from './frontendApi.js';
import { VENDOR_CATEGORIES, vendorCategoryTitles } from './rfqRecipients.js';
import { vendorsQueryKey } from './vendorsQuery.js';
import { WorkspaceShell } from './workspaceShell.js';

/**
 * The desk's vendor book: every carrier and customs house agent a request for quotes can go to,
 * with their people. Active vendors are grouped by category; archived ones sit at the end so an
 * old request still reads. "Add vendor" opens the form in place.
 */
export function VendorsPage({
  session,
  onSignedOut,
  sessionError,
}: {
  session: SessionResponse;
  onSignedOut: () => void;
  sessionError?: string;
}) {
  const [adding, setAdding] = useState(false);
  const [lastAdded, setLastAdded] = useState<string | null>(null);
  const mailbox = useQuery({
    queryKey: ['mailbox', session.tenantId, session.mailboxId],
    queryFn: ({ signal }) => frontendApi.mailbox(session, signal),
  });
  const vendors = useQuery({
    queryKey: vendorsQueryKey(session),
    queryFn: ({ signal }) => frontendApi.vendors(session, signal),
    staleTime: 60_000,
  });
  const expired = [mailbox.error, vendors.error].some(isUnauthenticated);
  useEffect(() => {
    if (expired) onSignedOut();
  }, [expired, onSignedOut]);
  useEffect(() => {
    document.title = 'Vendors · Logistics Copilot';
  }, []);
  if (expired)
    return (
      <main className="pageStatus" role="status">
        Returning to sign in…
      </main>
    );
  const active = vendors.data?.vendors.filter((vendor) => vendor.active) ?? [];
  const archived = vendors.data?.vendors.filter((vendor) => !vendor.active) ?? [];
  return (
    <WorkspaceShell
      pageTitle="Vendors"
      accountAddress={mailbox.data?.emailAddress}
      sessionError={sessionError}
      onSignedOut={onSignedOut}
    >
      <div className="mailHeading vendorsHeading">
        <div>
          <p className="eyebrow">Your vendor book</p>
          <h1>Vendors</h1>
          <p className="muted">
            The carriers and customs house agents your requests for quotes can go to.
          </p>
        </div>
        <div className="vendorsHeadingActions">
          <button
            className="button secondary"
            onClick={() => {
              if (!vendors.isFetching) void vendors.refetch();
            }}
            aria-disabled={vendors.isFetching}
          >
            <RefreshCw
              className={vendors.isFetching ? 'spinning' : undefined}
              size={16}
              aria-hidden="true"
            />
            {vendors.isFetching ? 'Refreshing…' : 'Refresh'}
          </button>
          {!adding && (
            <button
              className="button primary"
              onClick={() => {
                setLastAdded(null);
                setAdding(true);
              }}
            >
              <Plus size={16} aria-hidden="true" />
              Add vendor
            </button>
          )}
        </div>
      </div>
      <div className="vendorsBody">
        {adding && (
          <AddVendorForm
            session={session}
            onAdded={(vendor) => {
              setAdding(false);
              setLastAdded(vendor.vendorName);
            }}
            onCancel={() => setAdding(false)}
          />
        )}
        {lastAdded && !adding && (
          <p className="vendorAddedNotice" role="status">
            <CircleCheck size={16} aria-hidden="true" />
            <span>
              Added {lastAdded}. It can be picked the next time you request vendor quotes.
            </span>
          </p>
        )}
        {vendors.isError && vendors.data && (
          <p className="inlineAlert" role="alert">
            Vendor refresh failed. Showing saved data. {errorMessage(vendors.error)}
          </p>
        )}
        <section className="vendorBook" aria-label="Vendors" aria-busy={vendors.isFetching}>
          {vendors.isPending ? (
            <p className="pageStatus" role="status">
              Loading vendors…
            </p>
          ) : vendors.isError && !vendors.data ? (
            <div className="emptyState">
              <TriangleAlert size={30} aria-hidden="true" />
              <h2>Vendors could not be loaded</h2>
              <p role="alert">{errorMessage(vendors.error)}</p>
              <button className="button secondary" onClick={() => void vendors.refetch()}>
                Try again
              </button>
            </div>
          ) : active.length === 0 && archived.length === 0 ? (
            <div className="emptyState">
              <BookUser size={34} aria-hidden="true" />
              <h2>No vendors yet</h2>
              <p>
                Add the carriers and customs house agents you ask for rates. Requests for quotes are
                addressed to their contacts.
              </p>
              {!adding && (
                <button className="button primary" onClick={() => setAdding(true)}>
                  <Plus size={16} aria-hidden="true" />
                  Add vendor
                </button>
              )}
            </div>
          ) : (
            <>
              {VENDOR_CATEGORIES.map((category) => {
                const inCategory = active.filter((vendor) => vendor.category === category);
                if (inCategory.length === 0) return null;
                return (
                  <VendorGroup
                    key={category}
                    title={vendorCategoryTitles[category]}
                    vendors={inCategory}
                  />
                );
              })}
              {archived.length > 0 && <VendorGroup title="Archived" vendors={archived} />}
            </>
          )}
        </section>
      </div>
    </WorkspaceShell>
  );
}

function VendorGroup({ title, vendors }: { title: string; vendors: VendorResponse[] }) {
  return (
    <section className="vendorGroup" aria-label={title}>
      <h2 className="listHeader">
        <span>{title}</span>
        <span>{vendors.length === 1 ? '1 vendor' : `${vendors.length} vendors`}</span>
      </h2>
      <ul className="vendorCards">
        {vendors.map((vendor) => (
          <li key={vendor.id}>
            <VendorCard vendor={vendor} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function VendorCard({ vendor }: { vendor: VendorResponse }) {
  const activeContacts = vendor.contacts.filter((contact) => contact.active).length;
  return (
    <article className="vendorCard" aria-label={vendor.vendorName}>
      <header className="vendorCardHeader">
        <span className="senderAvatar" aria-hidden="true">
          {vendor.vendorName.slice(0, 1).toUpperCase()}
        </span>
        <div className="vendorCardIdentity">
          <strong>{vendor.vendorName}</strong>
          {vendor.notes && <p className="vendorNotes">{vendor.notes}</p>}
        </div>
        <div className="vendorCardFacts">
          <span className="mailLabel">{vendorCategoryTitles[vendor.category]}</span>
          {!vendor.active && <span className="mailLabel">Archived</span>}
          <span className="muted">
            {activeContacts === 1 ? '1 contact' : `${activeContacts} contacts`}
          </span>
        </div>
      </header>
      {vendor.contacts.length === 0 ? (
        <p className="vendorNoContacts muted">
          No contacts yet, so requests cannot be addressed to this vendor.
        </p>
      ) : (
        <ul className="vendorContacts">
          {vendor.contacts.map((contact) => (
            <li
              key={contact.id}
              className={contact.active ? 'vendorContact' : 'vendorContact archivedContact'}
            >
              <span className="vendorContactName">{contact.contactName}</span>
              <a className="vendorContactEmail" href={`mailto:${contact.emailAddress}`}>
                {contact.emailAddress}
              </a>
              <span className="vendorContactPhone">
                {contact.phoneNumber ? (
                  <a href={`tel:${contact.phoneNumber.replace(/[^+\d]/g, '')}`}>
                    {contact.phoneNumber}
                  </a>
                ) : (
                  <span className="muted">No phone</span>
                )}
                {!contact.active && <span className="mailLabel">Archived</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
