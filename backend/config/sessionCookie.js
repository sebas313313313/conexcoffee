/** Configuración compartida por el inicio y el cierre de sesión. */
export function sessionCookieOptions(env = process.env) {
  const sameSite = (env.COOKIE_SAME_SITE || 'lax').trim().toLowerCase();
  if (!['lax', 'strict', 'none'].includes(sameSite)) {
    throw new Error('COOKIE_SAME_SITE debe ser lax, strict o none');
  }
  return {
    httpOnly: true,
    sameSite,
    secure: env.NODE_ENV === 'production' || sameSite === 'none',
    path: '/',
  };
}
