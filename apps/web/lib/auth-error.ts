const APPLICATION_AUTH_ERROR =
  /(?:^|Uncaught (?:Error|TRPCClientError): )(?:Unauthenticated|Not authenticated)(?:$|\s)/u;

export const isAuthError = (cause: unknown): boolean => {
  const message = (cause instanceof Error && cause.message) || "";

  return APPLICATION_AUTH_ERROR.test(message);
};
