function productionSecret(name: string, developmentFallback: string): string {
  const secret = process.env[name];
  if (process.env.NODE_ENV === 'production' && (!secret || secret.length < 32 || secret === developmentFallback)) {
    throw new Error(name + ' must be a unique secret of at least 32 characters.');
  }
  return secret || developmentFallback;
}

export const jwtConfig = {
  accessTokenSecret: productionSecret('JWT_ACCESS_SECRET', 'urdigix-access-secret-key-2024'),
  refreshTokenSecret: productionSecret('JWT_REFRESH_SECRET', 'urdigix-refresh-secret-key-2024'),
  accessTokenExpiry: process.env.JWT_ACCESS_EXPIRY || '15m',
  refreshTokenExpiry: process.env.JWT_REFRESH_EXPIRY || '7d',
  issuer: 'urdigix-erp',
  audience: 'urdigix-clients',
};
