import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { keys } from '../../lib/platform';

type Props = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'title'> & { label: string; shortcut?: string; children: ReactNode };

export function IconButton({ label, shortcut, className = '', children, ...rest }: Props) {
  return (
    <button type="button" className={`icon-btn ${className}`} data-tip={shortcut ? `${label} (${keys(shortcut)})` : label} aria-label={label} {...rest}>
      {children}
    </button>
  );
}

export function LinkButton({ danger, className = '', children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean }) {
  return (
    <button type="button" className={`link${danger ? ' danger' : ''} ${className}`} {...rest}>
      {children}
    </button>
  );
}
