import type { SVGProps } from 'react';

/** Icônes du terminal restaurant (même style trait fin que l'app client). */
type IconProps = SVGProps<SVGSVGElement>;

function Svg({ children, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

/** Emblème de marque (cloche + halo pêche + feuilles d'olivier). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 40" className={className} aria-hidden="true">
      <path d="M8 31a16 16 0 0 1 32 0z" fill="#F6CDA2" />
      <path d="M3 30c4 .6 8 2.6 12 6-5 .8-9-.8-12-6z" fill="#5F7A46" />
      <path d="M45 30c-4 .6-8 2.6-12 6 5 .8 9-.8 12-6z" fill="#5F7A46" />
      <path d="M11 31h26a13 13 0 0 0-26 0z" fill="#063A25" />
      <path d="M8 32h32" stroke="#063A25" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="24" cy="17.5" r="2.2" fill="#063A25" />
      <path d="M24 8c1.7 2.4 1.7 4.8 0 7.2-1.7-2.4-1.7-4.8 0-7.2z" fill="#DC671C" />
    </svg>
  );
}

export const ReceiptIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M6 3h12v18l-2.5-1.6L13 21l-2.5-1.6L8 21l-2-1.6z" />
    <path d="M9 8h6" />
    <path d="M9 12h6" />
  </Svg>
);

export const BellIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M6 10a6 6 0 0 1 12 0c0 4.5 1.8 5.5 1.8 5.5H4.2S6 14.5 6 10Z" />
    <path d="M10 19a2 2 0 0 0 4 0" />
  </Svg>
);

export const UtensilsIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M7 3v7.5a2.5 2.5 0 0 0 5 0V3" />
    <path d="M9.5 10.5V21" />
    <path d="M17 3c-1.7 0-2.3 1.7-2.3 3.5S15.3 10 17 10v11" />
  </Svg>
);

/** Menu du restaurant (livre ouvert) : onglet de gestion du menu. */
export const MenuBookIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 6.5c-1.6-1.2-3.7-1.7-6-1.5v13c2.3-.2 4.4.3 6 1.5 1.6-1.2 3.7-1.7 6-1.5v-13c-2.3-.2-4.4.3-6 1.5Z" />
    <path d="M12 6.5v13" />
  </Svg>
);

export const ChartIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M4 20V11" />
    <path d="M10 20V5" />
    <path d="M16 20v-6" />
    <path d="M22 20H2" />
  </Svg>
);

export const TableIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M3 9.5h18" />
    <path d="M6 9.5 5 20" />
    <path d="M18 9.5 19 20" />
    <path d="M8.5 9.5V7a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2.5" />
  </Svg>
);

export const CheckIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M5 13l4.5 4.5L19.5 7" />
  </Svg>
);

export const ArrowRightIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M9 5l7 7-7 7" />
  </Svg>
);

export const ArrowLeftIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M15 19l-7-7 7-7" />
  </Svg>
);

export const LogOutIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <path d="M16 17l5-5-5-5" />
    <path d="M21 12H9" />
  </Svg>
);

export const UserIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
  </Svg>
);

export const FlameIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 3c3 3.4 5 6 5 9a5 5 0 0 1-10 0c0-2 1-3.6 2-4.6 0 2 1 3 2 3 0-3 1-5.4 1-7.4Z" />
  </Svg>
);

export const SettingsIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-2.7-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.6 1.6 0 0 0 3 15a2 2 0 1 1 0-4 1.6 1.6 0 0 0 1.5-1.1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 10 5V5a2 2 0 1 1 4 0 1.6 1.6 0 0 0 2.7 1.5l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7 2 2 0 1 1 0 4 1.6 1.6 0 0 0-1.2 1z" />
  </Svg>
);

export const ClockIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5.2l3.3 1.9" />
  </Svg>
);

export const PlusIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </Svg>
);

export const SearchIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20.5 20.5-4.4-4.4" />
  </Svg>
);

export const WarningIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 3.5 22 20H2z" />
    <path d="M12 9.5v5" />
    <path d="M12 17.5h.01" />
  </Svg>
);

export const CloseIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M6 6l12 12" />
    <path d="M18 6 6 18" />
  </Svg>
);
