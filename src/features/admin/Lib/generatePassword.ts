/** No 0/O, 1/l/I: this is read off a screen or over the phone and typed in again. */
const ALPHABET = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const LENGTH = 16

/** A first password for somebody else's account, random enough to stand if it is never changed. */
export function generatePassword(): string {
  // Bytes past the last whole multiple are dropped, so no letter is likelier than another.
  const limit = 256 - (256 % ALPHABET.length)
  let password = ''
  while (password.length < LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(LENGTH))) {
      if (byte < limit && password.length < LENGTH) password += ALPHABET[byte % ALPHABET.length]
    }
  }
  return password
}
