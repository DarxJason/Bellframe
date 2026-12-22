import { createContext } from 'react';
import type { ValidationIssue } from '../domain/model';

export type WarningDismissalValue = {
  isDismissed: (issue: ValidationIssue) => boolean;
  dismiss: (issue: ValidationIssue) => void;
  clearAll: () => void;
};

export const WarningDismissalContext = createContext<WarningDismissalValue | null>(null);
