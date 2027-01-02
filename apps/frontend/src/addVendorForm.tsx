import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import {
  MAX_CONTACT_NAME_LENGTH,
  MAX_CONTACTS_PER_VENDOR,
  MAX_EMAIL_ADDRESS_LENGTH,
  MAX_PHONE_NUMBER_LENGTH,
  MAX_VENDOR_NAME_LENGTH,
  MAX_VENDOR_NOTES_LENGTH,
} from '@lc/contract';
import type {
  ListVendorsResponse,
  SessionResponse,
  VendorCategory,
  VendorResponse,
} from '@lc/contract';
import { errorMessage, frontendApi } from './frontendApi.js';
import { VENDOR_CATEGORIES, vendorCategoryTitles } from './rfqRecipients.js';
import {
  emptyContactDraft,
  emptyVendorDraft,
  toCreateVendorBody,
  vendorDraftProblems,
} from './vendorDraft.js';
import type { VendorContactDraft, VendorDraft } from './vendorDraft.js';
import { vendorsQueryKey } from './vendorsQuery.js';

/**
 * The form behind "Add vendor": company, category, notes and a small table of people. Problems
 * are listed above the buttons once the operator has tried to save, not while typing. On success
 * the vendor is slotted into the cached list (the server sorts by name, so the same order is kept
 * here) and the parent is told so it can close the form.
 */
export function AddVendorForm({
  session,
  onAdded,
  onCancel,
}: {
  session: SessionResponse;
  onAdded: (vendor: VendorResponse) => void;
  onCancel: () => void;
}) {
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<VendorDraft>(emptyVendorDraft);
  const [showProblems, setShowProblems] = useState(false);
  const problems = vendorDraftProblems(draft);
  const create = useMutation({
    mutationFn: (vendorDraft: VendorDraft) =>
      frontendApi.createVendor(session, toCreateVendorBody(vendorDraft)),
    onSuccess: (vendor) => {
      queryClient.setQueryData(
        vendorsQueryKey(session),
        (current: ListVendorsResponse | undefined): ListVendorsResponse => ({
          vendors: [...(current?.vendors ?? []), vendor].sort((a, b) =>
            a.vendorName.localeCompare(b.vendorName),
          ),
        }),
      );
      onAdded(vendor);
    },
  });

  function update<Field extends keyof VendorDraft>(field: Field, value: VendorDraft[Field]) {
    setDraft((current) => ({ ...current, [field]: value }));
  }
  function updateContact(key: number, changes: Partial<VendorContactDraft>) {
    setDraft((current) => ({
      ...current,
      contacts: current.contacts.map((contact) =>
        contact.key === key ? { ...contact, ...changes } : contact,
      ),
    }));
  }
  function removeContact(key: number) {
    setDraft((current) => ({
      ...current,
      contacts: current.contacts.filter((contact) => contact.key !== key),
    }));
  }
  function addContactRow() {
    setDraft((current) => ({ ...current, contacts: [...current.contacts, emptyContactDraft()] }));
  }

  const saving = create.isPending;
  return (
    <form
      className="rfqForm addVendorForm"
      aria-labelledby="add-vendor-title"
      onSubmit={(event) => {
        event.preventDefault();
        if (saving) return;
        setShowProblems(true);
        if (problems.length === 0) create.mutate(draft);
      }}
    >
      <div>
        <p className="eyebrow">New vendor</p>
        <h2 id="add-vendor-title">Add vendor</h2>
      </div>
      <div className="rfqFieldGrid">
        <div className="rfqField">
          <label htmlFor="vendor-name">Vendor name</label>
          <input
            id="vendor-name"
            type="text"
            autoFocus
            maxLength={MAX_VENDOR_NAME_LENGTH}
            value={draft.vendorName}
            disabled={saving}
            onChange={(event) => update('vendorName', event.target.value)}
          />
        </div>
        <div className="rfqField">
          <label htmlFor="vendor-category">Category</label>
          <select
            id="vendor-category"
            value={draft.category}
            disabled={saving}
            onChange={(event) => update('category', event.target.value as VendorCategory)}
          >
            {VENDOR_CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {vendorCategoryTitles[category]}
              </option>
            ))}
          </select>
        </div>
        <div className="rfqField rfqFieldWide">
          <label htmlFor="vendor-notes">Notes (optional)</label>
          <textarea
            id="vendor-notes"
            rows={2}
            maxLength={MAX_VENDOR_NOTES_LENGTH}
            placeholder="Lanes they cover, how they quote, who to call first"
            value={draft.notes}
            disabled={saving}
            onChange={(event) => update('notes', event.target.value)}
          />
        </div>
      </div>
      <fieldset className="vendorContactsFieldset" disabled={saving}>
        <legend>Contacts</legend>
        <p className="muted">
          The people a request for quotes can be addressed to. Leave a row empty to skip it.
        </p>
        {draft.contacts.map((contact, index) => (
          <div key={contact.key} className="vendorContactRow">
            <div className="rfqField">
              <label htmlFor={`vendor-contact-name-${contact.key}`}>Contact {index + 1} name</label>
              <input
                id={`vendor-contact-name-${contact.key}`}
                type="text"
                maxLength={MAX_CONTACT_NAME_LENGTH}
                value={contact.contactName}
                onChange={(event) =>
                  updateContact(contact.key, { contactName: event.target.value })
                }
              />
            </div>
            <div className="rfqField">
              <label htmlFor={`vendor-contact-email-${contact.key}`}>
                Contact {index + 1} email
              </label>
              <input
                id={`vendor-contact-email-${contact.key}`}
                type="email"
                maxLength={MAX_EMAIL_ADDRESS_LENGTH}
                value={contact.emailAddress}
                onChange={(event) =>
                  updateContact(contact.key, { emailAddress: event.target.value })
                }
              />
            </div>
            <div className="rfqField">
              <label htmlFor={`vendor-contact-phone-${contact.key}`}>
                Contact {index + 1} phone (optional)
              </label>
              <input
                id={`vendor-contact-phone-${contact.key}`}
                type="tel"
                maxLength={MAX_PHONE_NUMBER_LENGTH}
                value={contact.phoneNumber}
                onChange={(event) =>
                  updateContact(contact.key, { phoneNumber: event.target.value })
                }
              />
            </div>
            <button
              type="button"
              className="button textButton vendorContactRemove"
              aria-label={`Remove contact ${index + 1}`}
              onClick={() => removeContact(contact.key)}
            >
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        ))}
        <button
          type="button"
          className="button textButton"
          aria-disabled={draft.contacts.length >= MAX_CONTACTS_PER_VENDOR}
          onClick={() => {
            if (draft.contacts.length < MAX_CONTACTS_PER_VENDOR) addContactRow();
          }}
        >
          <Plus size={16} aria-hidden="true" />
          Add another contact
        </button>
      </fieldset>
      {showProblems && problems.length > 0 && (
        <ul className="formError vendorFormProblems" role="alert">
          {problems.map((problem) => (
            <li key={problem}>{problem}</li>
          ))}
        </ul>
      )}
      {create.error && (
        <p className="formError" role="alert">
          {errorMessage(create.error)}
        </p>
      )}
      <div className="rfqPanelButtons">
        <button type="submit" className="button primary" aria-disabled={saving}>
          {saving ? 'Saving…' : 'Save vendor'}
        </button>
        <button type="button" className="button textButton" onClick={onCancel} disabled={saving}>
          Cancel
        </button>
      </div>
    </form>
  );
}
