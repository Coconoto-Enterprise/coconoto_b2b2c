import { useEffect, useState } from 'react';

/**
 * Cross-fading image slideshow — the same behaviour the home page's Coco-Tech /
 * Cococycle Hub / Coco DrinkEat sections use: every image is stacked
 * `absolute inset-0` and the current one fades in over 800ms on a 4s interval.
 *
 * Extracted from `HomeSections` so the About page can reuse it verbatim (the
 * "Our Story" panel used to be a video placeholder with a dead play button).
 */
export default function FadingSlideshow({
  images,
  className = '',
  alt = '',
  intervalMs = 4000,
}: {
  images: string[];
  className?: string;
  alt?: string;
  intervalMs?: number;
}) {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (images.length < 2) return;
    const id = setInterval(() => {
      setIndex((prev) => (prev + 1) % images.length);
    }, intervalMs);
    return () => clearInterval(id);
  }, [images.length, intervalMs]);

  return (
    <div className={`relative overflow-hidden ${className}`}>
      {/* Every frame must be loaded up-front, so no `loading="lazy"` here. With
          lazy frames the fade advances onto an image the browser has not fetched
          yet and the box goes blank for a beat. */}
      {images.map((src, i) => (
        <img
          key={`${src}-${i}`}
          src={src}
          alt={i === 0 ? alt : ''}
          aria-hidden={i === 0 ? undefined : 'true'}
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-[800ms] ${
            i === index ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ))}
    </div>
  );
}
