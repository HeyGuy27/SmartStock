import React, { createContext, useContext } from 'react';

export const AuthContext = createContext({
  currentUser: null,
  setCurrentUser: () => {},
  onLogout: () => {},
  inventoryData: [],
  setCurrentPage: () => {},
  serverAlerts: [],
  onMarkAlertRead: () => {},
  onClearAllAlerts: () => {},
  onMarkAllAlertsRead: () => {},
  language: 'en',
  setLanguage: () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}
