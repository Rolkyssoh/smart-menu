import type { SVGProps } from 'react';

/**
 * Jeu d'icônes SVG (trait fin, style maquette « Le Palais Délices »).
 * Toutes les icônes héritent de `currentColor`.
 */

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

export const ClocheIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M4 18h16" />
    <path d="M5.5 18a6.5 6.5 0 0 1 13 0" />
    <path d="M12 8.5V7" />
    <path d="M9.5 4.5c0 1 .8 1.4.8 2.2S9.5 8 9.5 8" />
    <path d="M14.5 4c0 1 .8 1.4.8 2.2s-.8 1.3-.8 1.3" />
  </Svg>
);

export const HomeIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M3 10.5 12 3l9 7.5" />
    <path d="M5 9.5V20h14V9.5" />
    <path d="M9.5 20v-5h5v5" />
  </Svg>
);

export const CartIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M3 4h2l2.3 10.6a1 1 0 0 0 1 .8h8.5a1 1 0 0 0 1-.8L20 7H6" />
    <circle cx="9.5" cy="19.5" r="1.2" />
    <circle cx="17" cy="19.5" r="1.2" />
  </Svg>
);

export const ReceiptIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M6 3h12v18l-2.5-1.6L13 21l-2.5-1.6L8 21l-2-1.6z" />
    <path d="M9 8h6" />
    <path d="M9 12h6" />
  </Svg>
);

export const GridIcon = (props: IconProps) => (
  <Svg {...props}>
    <rect x="3.5" y="3.5" width="6" height="6" rx="1.6" />
    <rect x="14.5" y="3.5" width="6" height="6" rx="1.6" />
    <rect x="3.5" y="14.5" width="6" height="6" rx="1.6" />
    <rect x="14.5" y="14.5" width="6" height="6" rx="1.6" />
  </Svg>
);

export const SearchIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="11" cy="11" r="7" />
    <path d="m20.5 20.5-4.4-4.4" />
  </Svg>
);

export function HeartIcon({ filled, ...props }: IconProps & { filled?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d="M20.8 8.6a5 5 0 0 0-8.8-2.6 5 5 0 0 0-8.8 2.6C3.2 14 12 20 12 20s8.8-6 8.8-11.4Z" />
    </svg>
  );
}

export const StarIcon = (props: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M12 3.6l2.55 5.17 5.7.83-4.13 4.02.98 5.68L12 16.6l-5.1 2.7.98-5.68L3.75 9.6l5.7-.83z" />
  </svg>
);

export const PlusIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </Svg>
);

export const MinusIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M5 12h14" />
  </Svg>
);

export const TrashIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M4 7h16" />
    <path d="M9.5 7V5.2c0-.7.5-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2V7" />
    <path d="M6.5 7l.8 12.1c.05.7.6 1.2 1.3 1.2h6.8c.7 0 1.25-.5 1.3-1.2L17.5 7" />
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </Svg>
);

export const ArrowLeftIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M15 19l-7-7 7-7" />
  </Svg>
);

export const ArrowRightIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M9 5l7 7-7 7" />
  </Svg>
);

export const ChevronRightIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M9 6l6 6-6 6" />
  </Svg>
);

export const UserIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" />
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

export const ClockIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5.2l3.3 1.9" />
  </Svg>
);

export const CheckIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M5 13l4.5 4.5L19.5 7" />
  </Svg>
);

export const LockIcon = (props: IconProps) => (
  <Svg {...props}>
    <rect x="5" y="10" width="14" height="10" rx="2" />
    <path d="M8 10V7.5a4 4 0 0 1 8 0V10" />
    <path d="M12 14v2" />
  </Svg>
);

export const ShieldCheckIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M12 3l7 2.7v5.6c0 4.4-2.9 7.6-7 9.7-4.1-2.1-7-5.3-7-9.7V5.7z" />
    <path d="M9 12l2 2 4-4" />
  </Svg>
);

export const WalletIcon = (props: IconProps) => (
  <Svg {...props}>
    <rect x="3" y="6.5" width="17" height="12" rx="2.2" />
    <path d="M3 9.5h17" />
    <path d="M16 14h2" />
  </Svg>
);

export const CashIcon = (props: IconProps) => (
  <Svg {...props}>
    <rect x="2.5" y="6" width="19" height="12" rx="2" />
    <circle cx="12" cy="12" r="2.6" />
    <path d="M6 9.5h.01" />
    <path d="M18 14.5h.01" />
  </Svg>
);

export const CardIcon = (props: IconProps) => (
  <Svg {...props}>
    <rect x="2.5" y="5.5" width="19" height="13" rx="2.2" />
    <path d="M2.5 9.5h19" />
    <path d="M6 14.5h4" />
  </Svg>
);

export const BellIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M6 10a6 6 0 0 1 12 0c0 4.5 1.8 5.5 1.8 5.5H4.2S6 14.5 6 10Z" />
    <path d="M10 19a2 2 0 0 0 4 0" />
  </Svg>
);

export const LeafIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M20 4C10.5 4 4.5 9 4.5 15.5c0 2.2 1.3 4.5 1.3 4.5S9 21 11.2 21C17.5 21 20 14.5 20 4Z" />
    <path d="M4 20c3-6 7-9.5 12.5-12" />
  </Svg>
);

export const UtensilsIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M7 3v7.5a2.5 2.5 0 0 0 5 0V3" />
    <path d="M9.5 10.5V21" />
    <path d="M17 3c-1.7 0-2.3 1.7-2.3 3.5S15.3 10 17 10v11" />
  </Svg>
);

export const CakeIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M4.5 21h15" />
    <path d="M4.5 21v-5.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2V21" />
    <path d="M12 13.5V9.5" />
    <path d="M12 6.5a1.6 1.6 0 1 0 0-3.2 1.6 1.6 0 0 0 0 3.2Z" />
  </Svg>
);

export const CupIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M5 8h11v5.5a5.5 5.5 0 0 1-11 0Z" />
    <path d="M16 9.5h2.2a2.2 2.2 0 0 1 0 4.4H16" />
    <path d="M5 20.5h11" />
  </Svg>
);

export const BowlIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M4 12h16a8 8 0 0 1-16 0Z" />
    <path d="M8 12V9.5" />
    <path d="M12 12V8.5" />
    <path d="M16 12V9.5" />
  </Svg>
);

export const CloseIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M6 6l12 12" />
    <path d="M18 6 6 18" />
  </Svg>
);

export const InfoIcon = (props: IconProps) => (
  <Svg {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 11v5" />
    <path d="M12 7.5h.01" />
  </Svg>
);

export const PencilIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M4 20l4.2-1 9.9-9.9a2.1 2.1 0 0 0-3-3L5.2 16 4 20Z" />
    <path d="M13.6 5.7l3 3" />
  </Svg>
);

export const SparkleIcon = (props: IconProps) => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...props}>
    <path d="M12 3l1.9 5.6L19.5 10l-5.6 1.9L12 17.5l-1.9-5.6L4.5 10l5.6-1.4z" />
  </svg>
);

export const BottleIcon = (props: IconProps) => (
  <Svg {...props}>
    <path d="M10 3h4" />
    <path d="M10.6 3v3.4c0 .7-.3 1.3-.9 1.8-.6.5-1 1.2-1 2V19a2 2 0 0 0 2 2h2.6a2 2 0 0 0 2-2v-8.8c0-.8-.4-1.5-1-2-.6-.5-.9-1.1-.9-1.8V3" />
    <path d="M9 12h6" />
  </Svg>
);

/** Emblème de marque (cloche + halo pêche + feuilles d'olivier). */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 40" className={className} aria-hidden="true">
      <path d="M8 31a16 16 0 0 1 32 0z" fill="#F6CDA2" />
      <path d="M3 30c4 .6 8 2.6 12 6-5 .8-9-.8-12-6z" fill="#5F7A46" />
      <path d="M45 30c-4 .6-8 2.6-12 6 5 .8 9-.8 12-6z" fill="#5F7A46" />
      <path d="M11 31h26a13 13 0 0 0-26 0z" fill="#053A24" />
      <path d="M8 32h32" stroke="#053A24" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="24" cy="17.5" r="2.2" fill="#053A24" />
      <path d="M24 8c1.7 2.4 1.7 4.8 0 7.2-1.7-2.4-1.7-4.8 0-7.2z" fill="#DC671C" />
    </svg>
  );
}
