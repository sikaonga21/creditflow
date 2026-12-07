// The office's contact details, as printed on the loan terms sheet and the agreement form.
export interface ContactPhone {
  /** As printed: +260 771 168 078 */
  label: string;
  tel: string;
  whatsapp: string;
}

const phone = (digits: string): ContactPhone => ({
  label: `+${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9)}`,
  tel: `+${digits}`,
  whatsapp: `https://wa.me/${digits}`,
});

/** Call or WhatsApp. */
export const PHONES: ContactPhone[] = [phone('260771168078'), phone('260976062705')];

export const OFFICES = ['Lusaka', 'Kitwe'];
export const OFFICES_TEXT = OFFICES.join(' & ');
