import { useContext } from 'react';
import { WarningDismissalContext } from './warningDismissalContext';

export const useWarningDismissals = () => {
  const value = useContext(WarningDismissalContext);
  if (!value) throw new Error('useWarningDismissals must be used inside WarningDismissalProvider.');
  return value;
};
