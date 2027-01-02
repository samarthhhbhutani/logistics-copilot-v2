import { describe, expect, it } from 'vitest';
import { MAX_CONTACTS_PER_VENDOR, createVendorBodySchema } from '@lc/contract';
import {
  emptyContactDraft,
  emptyVendorDraft,
  isBlankContact,
  toCreateVendorBody,
  vendorDraftProblems,
} from './vendorDraft.js';
import type { VendorContactDraft, VendorDraft } from './vendorDraft.js';

function contact(fields: Partial<VendorContactDraft>): VendorContactDraft {
  return { ...emptyContactDraft(), ...fields };
}

function draft(fields: Partial<VendorDraft>): VendorDraft {
  return { ...emptyVendorDraft(), ...fields };
}

describe('emptyVendorDraft', () => {
  it('starts as a carrier with one blank contact row and distinct row keys', () => {
    const fresh = emptyVendorDraft();
    expect(fresh.category).toBe('carrier');
    expect(fresh.contacts).toHaveLength(1);
    expect(isBlankContact(fresh.contacts[0]!)).toBe(true);
    expect(emptyContactDraft().key).not.toBe(fresh.contacts[0]!.key);
  });
});

describe('vendorDraftProblems', () => {
  it('asks only for the vendor name when every contact row is blank', () => {
    expect(vendorDraftProblems(emptyVendorDraft())).toEqual(['Enter the vendor name.']);
  });

  it('is empty for a named vendor with a complete contact', () => {
    const ready = draft({
      vendorName: ' Oceanic Lines ',
      contacts: [contact({ contactName: 'Priya', emailAddress: 'Priya@Oceanic.example' })],
    });
    expect(vendorDraftProblems(ready)).toEqual([]);
  });

  it('reports a half-filled contact row by its position', () => {
    const halfFilled = draft({
      vendorName: 'Oceanic Lines',
      contacts: [
        contact({ contactName: 'Priya', emailAddress: 'priya@oceanic.example' }),
        contact({ contactName: 'Rahul' }),
        contact({ emailAddress: 'not-an-address' }),
      ],
    });
    expect(vendorDraftProblems(halfFilled)).toEqual([
      'Contact 2: enter the email address.',
      'Contact 3: enter the contact name.',
      'Contact 3: "not-an-address" is not an email address.',
    ]);
  });

  it('treats addresses as the same contact regardless of case or padding', () => {
    const duplicated = draft({
      vendorName: 'Oceanic Lines',
      contacts: [
        contact({ contactName: 'Priya', emailAddress: 'priya@oceanic.example' }),
        contact({ contactName: 'P. Sharma', emailAddress: '  PRIYA@oceanic.example ' }),
      ],
    });
    expect(vendorDraftProblems(duplicated)).toEqual([
      'Contact 2: priya@oceanic.example is already listed on another row.',
    ]);
  });

  it('counts only non-blank rows against the contact limit', () => {
    const rows = Array.from({ length: MAX_CONTACTS_PER_VENDOR + 1 }, (_, index) =>
      contact({ contactName: `Person ${index}`, emailAddress: `person${index}@oceanic.example` }),
    );
    expect(vendorDraftProblems(draft({ vendorName: 'Oceanic Lines', contacts: rows }))).toEqual([
      `A vendor can have at most ${MAX_CONTACTS_PER_VENDOR} contacts.`,
    ]);
    expect(
      vendorDraftProblems(
        draft({ vendorName: 'Oceanic Lines', contacts: [...rows.slice(1), emptyContactDraft()] }),
      ),
    ).toEqual([]);
  });
});

describe('toCreateVendorBody', () => {
  it('trims, lowercases addresses, drops blank rows and sends empty optionals as null', () => {
    const body = toCreateVendorBody(
      draft({
        vendorName: ' Oceanic Lines ',
        category: 'cha',
        notes: '  ',
        contacts: [
          contact({
            contactName: ' Priya ',
            emailAddress: ' Priya@Oceanic.example ',
            phoneNumber: ' ',
          }),
          emptyContactDraft(),
          contact({
            contactName: 'Rahul',
            emailAddress: 'rahul@oceanic.example',
            phoneNumber: '+91 98',
          }),
        ],
      }),
    );
    expect(body).toEqual({
      vendorName: 'Oceanic Lines',
      category: 'cha',
      notes: null,
      contacts: [
        { contactName: 'Priya', emailAddress: 'priya@oceanic.example', phoneNumber: null },
        { contactName: 'Rahul', emailAddress: 'rahul@oceanic.example', phoneNumber: '+91 98' },
      ],
    });
    expect(createVendorBodySchema.safeParse(body).success).toBe(true);
  });

  it('sends an empty contact list when every row is blank', () => {
    const body = toCreateVendorBody(draft({ vendorName: 'Oceanic Lines' }));
    expect(body.contacts).toEqual([]);
    expect(createVendorBodySchema.safeParse(body).success).toBe(true);
  });
});
