export const PASSWORD_MIN_LENGTH = 8;

/*
 * Igual ao que o Supabase pode exigir em «Password requirements»: maiúscula,
 * minúscula, número e caráter especial (#246). Mínimo de 8, como no Supabase.
 */
export function isPasswordAllowed(password) {
  return (
    typeof password === "string" &&
    password.length >= PASSWORD_MIN_LENGTH &&
    /\p{Lu}/u.test(password) &&
    /\p{Ll}/u.test(password) &&
    /\p{N}/u.test(password) &&
    /[^\p{L}\p{N}]/u.test(password)
  );
}
