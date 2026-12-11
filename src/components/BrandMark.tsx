import React from 'react';
import Mark from '../assets/CoconotoMark.png';

/**
 * The coconut emblem, cropped out of Logo_1.png (760×121 wordmark, where the
 * coconut forms the first "o"). The wordmark itself is 6.28:1 — forcing it into
 * a square tile, or letting it span the full width of a login card, is what made
 * the branding look imposed. A square emblem drops into a tile at any size.
 *
 * Never pair this with the wordmark: the wordmark already contains the coconut,
 * so together they render the mark twice.
 */
type BrandMarkSize = 'sm' | 'md' | 'lg' | 'xl';

const TILE: Record<BrandMarkSize, string> = {
  sm: 'h-8 w-8 rounded-lg',
  md: 'h-11 w-11 rounded-xl',
  lg: 'h-16 w-16 rounded-2xl',
  xl: 'h-20 w-20 rounded-[1.4rem]',
};

const GLYPH: Record<BrandMarkSize, string> = {
  sm: 'h-5 w-5',
  md: 'h-7 w-7',
  lg: 'h-10 w-10',
  xl: 'h-14 w-14',
};

interface BrandMarkProps {
  size?: BrandMarkSize;
  /** `light` = white tile with a hairline ring; `bare` = emblem only. */
  tone?: 'light' | 'bare';
  className?: string;
}

export const BrandMark: React.FC<BrandMarkProps> = ({ size = 'md', tone = 'light', className = '' }) => (
  <span
    className={`inline-flex flex-shrink-0 items-center justify-center ${
      tone === 'light' ? `${TILE[size]} bg-white ring-1 ring-[#6F4A32]/12 shadow-sm` : ''
    } ${className}`}
  >
    <img src={Mark} alt="Coconoto" className={`${GLYPH[size]} object-contain`} />
  </span>
);

export default BrandMark;
