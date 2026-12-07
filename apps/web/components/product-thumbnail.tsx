'use client';

import { useState } from 'react';

type ImageItem = {
  id: string;
  url: string;
  altText: string | null;
  isPrimary: boolean;
};

export function ProductThumbnail({
  name,
  imageUrl,
  images,
  apiBase,
}: {
  name: string;
  imageUrl?: string | null | undefined;
  images?: ImageItem[] | undefined;
  apiBase: string;
}) {
  const [failed, setFailed] = useState(false);
  const rawUrl = images?.find((img) => img.isPrimary)?.url ?? images?.[0]?.url ?? imageUrl ?? null;
  const altText = images?.find((img) => img.isPrimary)?.altText ?? images?.[0]?.altText ?? name;
  const resolvedUrl = rawUrl && rawUrl.startsWith('/api') ? `${apiBase}${rawUrl}` : rawUrl;

  if (!resolvedUrl || failed) {
    return (
      <div className="product-art" aria-hidden="true">
        🥬
      </div>
    );
  }

  return (
    <div className="product-art" style={{ overflow: 'hidden' }}>
      <img
        src={resolvedUrl}
        alt={altText}
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        onError={() => setFailed(true)}
      />
    </div>
  );
}
