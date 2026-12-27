import { createContext, useContext } from 'react';

// Shared by DesignatedIncomingProvider and the designated workspace.
export const DesignatedIncomingContext = createContext(null);

export function useDesignatedIncoming() {
  return useContext(DesignatedIncomingContext);
}
