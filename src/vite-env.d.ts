/// <reference types="vite/client" />

declare module 'virtual:static-vault-fallback' {
  import type { SealedTransportEnvelope } from './db/transportSeal';
  const payload: SealedTransportEnvelope | null;
  export default payload;
}
