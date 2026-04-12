export {};

/**
 * Session token claims. In Clerk Dashboard go to
 * Sessions → Customize session token and add: { "metadata": "{{user.public_metadata}}" }
 */
declare global {
  interface CustomJwtSessionClaims {
    metadata?: {
      userRole?: string;
      studentId?: string;
    };
  }
}
