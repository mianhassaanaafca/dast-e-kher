import type { Contact } from './types';

/** Turns what someone typed into a valid email or international phone number, or null. */
export function parseContact(kind: Contact['kind'], typed: string): Contact | null {
  if (kind === 'email') {
    const value = typed.trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value) ? { kind, value } : null;
  }
  let value = typed.replace(/[\s()-]/g, '');
  if (value.startsWith('00')) value = `+${value.slice(2)}`;
  if (/^03\d{9}$/.test(value)) value = `+92${value.slice(1)}`; // Pakistani mobile, local style
  if (/^923\d{9}$/.test(value)) value = `+${value}`;
  return /^\+[1-9]\d{7,14}$/.test(value) ? { kind, value } : null;
}
