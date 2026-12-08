import type { Dish } from '@resto-qr/types';

/**
 * Visuel de plat :
 *  - photo réelle si `dish.photoUrl` est défini (assets de la maquette) ;
 *  - sinon dégradé chaud + pictogramme (palette tan / terracotta / forêt).
 */
const visuals: Record<string, { emoji: string; from: string; to: string }> = {
  cat_entrees: { emoji: '🥗', from: '#EAD6B8', to: '#C9A87F' },
  cat_plats: { emoji: '🍲', from: '#E07A2F', to: '#A6460F' },
  cat_desserts: { emoji: '🍰', from: '#F3E3CE', to: '#D9B78E' },
  cat_boissons: { emoji: '🍵', from: '#2C6B42', to: '#0E3A21' },
};

export function DishVisual({ dish, className = '' }: { dish: Dish; className?: string }) {
  if (dish.photoUrl) {
    return (
      <img
        src={dish.photoUrl}
        alt={dish.name.fr}
        loading="lazy"
        className={`object-cover ${className}`}
      />
    );
  }

  const v = visuals[dish.categoryId] ?? { emoji: '🍽️', from: '#E6CDAF', to: '#D7B698' };
  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ backgroundImage: `linear-gradient(140deg, ${v.from} 0%, ${v.to} 100%)` }}
    >
      <div
        className="absolute inset-0 opacity-40"
        style={{
          backgroundImage:
            'radial-gradient(circle at 72% 22%, rgba(255,255,255,0.85), transparent 58%)',
        }}
      />
      <span className="absolute inset-0 flex items-center justify-center text-5xl drop-shadow">
        {v.emoji}
      </span>
    </div>
  );
}
