'use client';

import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

type Review = {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
  user: { name: string };
};

type ShoppingList = { id: string; name: string };

export function ProductReviewsAndLists({ productId }: { productId: string }) {
  const [averageRating, setAverageRating] = useState<number | null>(null);
  const [reviewCount, setReviewCount] = useState(0);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState('');
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [selectedListId, setSelectedListId] = useState('');
  const [listMsg, setListMsg] = useState('');

  async function loadReviews() {
    try {
      const data = await apiRequest<{
        averageRating: number | null;
        reviewCount: number;
        reviews: Review[];
      }>(`/v1/products/${productId}/reviews`);
      setAverageRating(data.averageRating);
      setReviewCount(data.reviewCount);
      setReviews(data.reviews);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    void loadReviews();
    apiRequest(`/v1/products/${productId}/view`, { method: 'POST' }, true).catch(() => null);
    apiRequest<ShoppingList[]>('/v1/shopping-lists', {}, true)
      .then((data) => {
        setLists(data);
        if (data[0]) setSelectedListId(data[0].id);
      })
      .catch(() => null);
  }, [productId]);

  async function submitReview(e: React.FormEvent) {
    e.preventDefault();
    setReviewMsg('');
    try {
      await apiRequest(
        '/v1/reviews',
        {
          method: 'POST',
          body: JSON.stringify({
            productId,
            rating,
            ...(comment.trim() ? { comment: comment.trim() } : {}),
          }),
        },
        true,
      );
      setComment('');
      setReviewMsg('Review submitted for moderation.');
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : 'Could not submit review.');
    }
  }

  async function saveToList() {
    if (!selectedListId) return;
    setListMsg('');
    try {
      await apiRequest(
        `/v1/shopping-lists/${selectedListId}/items`,
        {
          method: 'POST',
          body: JSON.stringify({ productId, quantity: 1 }),
        },
        true,
      );
      setListMsg('Saved to shopping list.');
    } catch (err) {
      setListMsg(err instanceof Error ? err.message : 'Could not save to list.');
    }
  }

  return (
    <div style={{ marginTop: 32, display: 'grid', gap: 20 }}>
      {lists.length > 0 && (
        <section className="panel">
          <h3>Save to shopping list</h3>
          <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
            <select
              aria-label="Select shopping list"
              value={selectedListId}
              onChange={(e) => setSelectedListId(e.target.value)}
            >
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={saveToList}>
              Save to list
            </button>
          </div>
          {listMsg && <p className="hint">{listMsg}</p>}
        </section>
      )}

      <section className="panel">
        <h2>
          Customer reviews{' '}
          {reviewCount > 0 && averageRating !== null
            ? `(${averageRating} / 5 · ${reviewCount})`
            : '(0)'}
        </h2>
        {reviews.length === 0 ? (
          <p className="hint">No approved reviews yet.</p>
        ) : (
          <ul style={{ listStyle: 'none', padding: 0, display: 'grid', gap: 10 }}>
            {reviews.map((r) => (
              <li key={r.id} style={{ borderBottom: '1px solid #e5e7eb', paddingBottom: 8 }}>
                <strong>
                  {r.user.name} · {'★'.repeat(r.rating)}
                </strong>
                {r.comment && <p style={{ margin: '4px 0' }}>{r.comment}</p>}
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={submitReview} style={{ marginTop: 16, display: 'grid', gap: 8 }}>
          <h3>Write a verified-purchase review</h3>
          <label>
            Rating
            <select
              aria-label="Review rating"
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {n} star{n > 1 ? 's' : ''}
                </option>
              ))}
            </select>
          </label>
          <textarea
            aria-label="Review feedback"
            rows={3}
            maxLength={1000}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share feedback from your delivered order (optional)"
          />
          <button type="submit">Submit review</button>
          {reviewMsg && <p className="hint">{reviewMsg}</p>}
        </form>
      </section>
    </div>
  );
}
