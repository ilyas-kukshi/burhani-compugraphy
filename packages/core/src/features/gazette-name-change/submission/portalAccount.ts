import { PORTAL_GENDERS, SALUTATIONS, type PortalAccountInput } from "@bc/contracts";

/** Problems with the Portal account details, one message per field; empty when they're fine. */
export function portalAccountProblems(input: PortalAccountInput, now: Date = new Date()): Record<string, string> {
  const problems: Record<string, string> = {};
  if (!input.username?.trim()) problems.username = "Enter the Aaple Sarkar username.";
  if (!SALUTATIONS.includes(input.salutation)) problems.salutation = "Choose a salutation.";
  if (!PORTAL_GENDERS.includes(input.gender)) problems.gender = "Choose a gender.";
  // The portal's own email check wants a known-looking ending (e.g. .com, .in).
  if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(input.email ?? "")) problems.email = "Enter a valid email, like name@gmail.com.";
  const dob = birthDate(input.dateOfBirth ?? "");
  if (!dob) problems.dateOfBirth = "Enter the date of birth as dd/mm/yyyy.";
  else if (ageOn(dob, now) < 18) problems.dateOfBirth = "The account holder must be 18 or older.";
  return problems;
}

function birthDate(text: string): Date | undefined {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return undefined;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCDate() === d && date.getUTCMonth() === mo - 1 && y > 1900 ? date : undefined;
}

function ageOn(dob: Date, now: Date): number {
  let age = now.getUTCFullYear() - dob.getUTCFullYear();
  const beforeBirthday = now.getUTCMonth() < dob.getUTCMonth() || (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}
