import React from 'react';

export default function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg viewBox="0 0 32 32" fill="none">
        <path
          className="brand-mark__glass"
          d="M16 3.5L27.5 24.5C28 25.4 27.35 26.5 26.3 26.5H5.7C4.65 26.5 4 25.4 4.5 24.5L16 3.5Z"
        />
        <path
          className="brand-mark__facet"
          d="M16 5.2L25.4 25H16V5.2Z"
        />
        <line className="brand-mark__beam" x1="3.5" y1="16.5" x2="12.5" y2="14.5" />
        <line className="brand-mark__beam" x1="18.5" y1="13" x2="28.5" y2="10.5" />
        <line className="brand-mark__cusp" x1="18.5" y1="16.5" x2="27.5" y2="16.5" />
      </svg>
    </span>
  );
}
