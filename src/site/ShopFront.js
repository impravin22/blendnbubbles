import React from 'react';

/** The New Town render by day, with the lit version faded in by the dark theme. */
function ShopFront({ alt = '', eager = false }) {
  const loading = eager ? 'eager' : 'lazy';
  return (
    <div className="front" data-morph="shop">
      <img src="/site/store-day.webp" alt={alt} width="1704" height="1202" loading={loading} />
      <img className="night" src="/site/store-night.webp" alt="" width="1704" height="1202" loading={loading} />
    </div>
  );
}

export default ShopFront;
