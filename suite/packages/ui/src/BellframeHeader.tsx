import type { ReactNode } from 'react';
import { BellframeMark } from './BellframeMark';
import { SettingsIcon } from './icons';

export interface BellframeHeaderProps {
  schoolName?: string | undefined;
  onOpenSettings?: (() => void) | undefined;
  actions?: ReactNode | undefined;
  className?: string | undefined;
}

export function BellframeHeader({
  schoolName = 'Example Academy',
  onOpenSettings,
  actions,
  className = '',
}: BellframeHeaderProps) {
  return (
    <header className={`bellframe-header ${className}`.trim()}>
      <div className="bellframe-header__identity">
        <BellframeMark />
        <span className="bellframe-header__divider" aria-hidden="true" />
        <span className="bellframe-header__school">{schoolName}</span>
      </div>
      {actions}
      <button
        className="bellframe-icon-button bellframe-header__settings"
        type="button"
        onClick={onOpenSettings}
        aria-label="Open settings"
      >
        <SettingsIcon aria-hidden="true" strokeWidth={2.25} />
      </button>
    </header>
  );
}
