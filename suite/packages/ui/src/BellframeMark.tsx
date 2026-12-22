import { Clock3Icon } from './icons';

export interface BellframeMarkProps {
  className?: string | undefined;
}

export function BellframeMark({ className = '' }: BellframeMarkProps) {
  return (
    <div className={`bellframe-mark ${className}`.trim()}>
      <Clock3Icon className="bellframe-mark__icon" aria-hidden="true" strokeWidth={2.25} />
      <span className="bellframe-mark__word" aria-label="Bellframe">
        Bell<span>frame</span>
      </span>
    </div>
  );
}
