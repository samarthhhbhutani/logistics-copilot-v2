import {
  MAX_CONTACTS_PER_VENDOR,
  MAX_CONTACT_NAME_LENGTH,
  MAX_PHONE_NUMBER_LENGTH,
  MAX_VENDOR_NAME_LENGTH,
  MAX_VENDOR_NOTES_LENGTH,
} from '@lc/contract';
import type { CreateVendorBody, VendorCategory } from '@lc/contract';

/** One row of the contacts table on the Add vendor form; `key` keeps React rows stable while the operator edits. */
export interface VendorContactDraft {
  key: number;
  contactName: string;
  emailAddress: string;
  phoneNumber: string;
}

/** What the operator has typed so far; strings as typed, never trimmed until submit. */
export interface VendorDraft {
  vendorName: string;
  category: VendorCategory;
  notes: string;
  contacts: VendorContactDraft[];
}

let nextContactKey = 1;

export function emptyContactDraft(): VendorContactDraft {
  return { key: nextContactKey++, contactName: '', emailAddress: '', phoneNumber: '' };
}

/** A fresh form: a carrier with one empty contact row, since most vendors are added with a person. */
export function emptyVendorDraft(): VendorDraft {
  return { vendorName: '', category: 'carrier', notes: '', contacts: [emptyContactDraft()] };
}

/** A row the operator never typed into; dropped on submit rather than reported as incomplete. */
export function isBlankContact(contact: VendorContactDraft): boolean {
  return !contact.contactName.trim() && !contact.emailAddress.trim() && !contact.phoneNumber.trim();
}

/** Same shape the server accepts: one `@`, something either side, no spaces. The server validates fully. */
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * What stops the draft being sent, in the order the fields appear. Empty when the draft is ready.
 * The limits mirror the contract so the server's 400 is never the first the operator hears of them.
 */
export function vendorDraftProblems(draft: VendorDraft): string[] {
  const problems: string[] = [];
  const vendorName = draft.vendorName.trim();
  if (!vendorName) problems.push('Enter the vendor name.');
  else if (vendorName.length > MAX_VENDOR_NAME_LENGTH)
    problems.push(`The vendor name can be at most ${MAX_VENDOR_NAME_LENGTH} characters.`);
  if (draft.notes.trim().length > MAX_VENDOR_NOTES_LENGTH)
    problems.push(`Notes can be at most ${MAX_VENDOR_NOTES_LENGTH} characters.`);
  const contacts = draft.contacts.filter((contact) => !isBlankContact(contact));
  if (contacts.length > MAX_CONTACTS_PER_VENDOR)
    problems.push(`A vendor can have at most ${MAX_CONTACTS_PER_VENDOR} contacts.`);
  const seenAddresses = new Set<string>();
  contacts.forEach((contact, index) => {
    const row = `Contact ${index + 1}`;
    const contactName = contact.contactName.trim();
    const emailAddress = contact.emailAddress.trim().toLowerCase();
    if (!contactName) problems.push(`${row}: enter the contact name.`);
    else if (contactName.length > MAX_CONTACT_NAME_LENGTH)
      problems.push(`${row}: the name can be at most ${MAX_CONTACT_NAME_LENGTH} characters.`);
    if (!emailAddress) problems.push(`${row}: enter the email address.`);
    else if (!EMAIL_SHAPE.test(emailAddress))
      problems.push(`${row}: "${contact.emailAddress.trim()}" is not an email address.`);
    else if (seenAddresses.has(emailAddress))
      problems.push(`${row}: ${emailAddress} is already listed on another row.`);
    seenAddresses.add(emailAddress);
    if (contact.phoneNumber.trim().length > MAX_PHONE_NUMBER_LENGTH)
      problems.push(
        `${row}: the phone number can be at most ${MAX_PHONE_NUMBER_LENGTH} characters.`,
      );
  });
  return problems;
}

/** The request body for POST /v1/mailbox/vendors: trimmed, blank rows dropped, empty optionals as null. */
export function toCreateVendorBody(draft: VendorDraft): CreateVendorBody {
  return {
    vendorName: draft.vendorName.trim(),
    category: draft.category,
    notes: draft.notes.trim() || null,
    contacts: draft.contacts
      .filter((contact) => !isBlankContact(contact))
      .map((contact) => ({
        contactName: contact.contactName.trim(),
        emailAddress: contact.emailAddress.trim().toLowerCase(),
        phoneNumber: contact.phoneNumber.trim() || null,
      })),
  };
}
