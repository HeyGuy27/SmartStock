import React, { useState } from 'react';

// Local initials avatar — replaces the external DiceBear dependency, which
// rendered as a broken image whenever the CDN was unreachable (QA 2026-12-22).
// A real uploaded avatar (data URL / same-origin) still shows; if it fails to
// load we fall back to initials instead of a broken-image icon.
export default function UserAvatar({ name, src, className = '', textClassName = 'text-xs' }) {
  const [failed, setFailed] = useState(false);
  const initials = (name || 'Guest')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'G';

  if (src && !failed) {
    return (
      <img
        src={src}
        alt={name || ''}
        className={`w-full h-full object-cover ${className}`}
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <span
      aria-label={name || 'Guest'}
      className={`w-full h-full grid place-items-center font-bold text-white select-none ${textClassName} ${className}`}
      style={{ background: 'conic-gradient(from 210deg, #4f5bff, #8f96e8, #4f5bff)' }}
    >
      {initials}
    </span>
  );
}
