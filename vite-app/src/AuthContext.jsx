import React, { createContext, useContext } from 'react';

export const AuthContext = createContext({
  currentUser: null,
  onLogout: () => {},
  inventoryData: [],
  setCurrentPage: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}
