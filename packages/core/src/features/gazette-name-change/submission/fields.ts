import type { ApplicantDetails, PortalAccountInput, PortalGender, Salutation } from "@bc/contracts";

/**
 * What goes into the portal's change-of-name form (field ids from docs/portals/gazette-name-change.md).
 * The applicant part (spec 0002): old and new names, reason, address, pincode; everything else is the
 * account holder's, from Settings. Name and mobile are filled and locked by the portal: never touched.
 */
export interface PortalFieldValues {
  /** Text inputs, by element id. */
  text: Record<string, string>;
  salutation: Salutation;
  gender: PortalGender;
  /** dd/mm/yyyy. */
  dateOfBirth: string;
}

export function portalFieldValues(details: ApplicantDetails, account: PortalAccountInput): PortalFieldValues {
  return {
    salutation: account.salutation,
    gender: account.gender,
    dateOfBirth: account.dateOfBirth,
    text: {
      EmailID: account.email,
      Address: details.address,
      PinCode: details.pincode,
      FrmFirstName: details.oldName.first,
      FrmMiddleName: details.oldName.middle ?? "",
      FrmLastName: details.oldName.last,
      ToFrtName: details.newName.first,
      ToMiddleName: details.newName.middle ?? "",
      ToLastName: details.newName.last,
      Reasion: details.reason,
    },
  };
}
