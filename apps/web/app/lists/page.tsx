'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { apiRequest } from '@/lib/api';

type ShoppingList = {
  id: string;
  name: string;
  items: Array<{
    id: string;
    productId: string;
    variantId: string | null;
    quantity: number;
    product: {
      id: string;
      name: string;
      slug: string;
      pricePaise: number;
      stockQty: number;
      unitLabel: string;
      isActive: boolean;
      isDemo: boolean;
    };
  }>;
};

export default function ShoppingListsPage() {
  const [lists, setLists] = useState<ShoppingList[]>([]);
  const [newName, setNewName] = useState('');
  const [status, setStatus] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const data = await apiRequest<ShoppingList[]>('/v1/shopping-lists', {}, true);
      setLists(data);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Sign in to manage saved grocery lists.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function createList(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setStatus('');
    try {
      await apiRequest(
        '/v1/shopping-lists',
        {
          method: 'POST',
          body: JSON.stringify({ name: newName.trim() }),
        },
        true,
      );
      setNewName('');
      await load();
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not create list.');
    }
  }

  async function addListToCart(listId: string) {
    setStatus('');
    try {
      const res = await apiRequest<{
        addedCount: number;
        unavailableItems: Array<{ name: string; reason: string }>;
      }>(`/v1/shopping-lists/${listId}/add-to-cart`, { method: 'POST' }, true);
      const skipped =
        res.unavailableItems.length > 0
          ? ` (${res.unavailableItems.map((u) => `${u.name}: ${u.reason}`).join(', ')})`
          : '';
      setStatus(`Added ${res.addedCount} item(s) to cart${skipped}.`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : 'Could not add list to cart.');
    }
  }

  async function updateQty(listId: string, itemId: string, quantity: number) {
    if (quantity < 1) return;
    await apiRequest(
      `/v1/shopping-lists/${listId}/items/${itemId}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ quantity }),
      },
      true,
    );
    await load();
  }

  async function removeItem(listId: string, itemId: string) {
    await apiRequest(`/v1/shopping-lists/${listId}/items/${itemId}`, { method: 'DELETE' }, true);
    await load();
  }

  async function deleteList(listId: string) {
    await apiRequest(`/v1/shopping-lists/${listId}`, { method: 'DELETE' }, true);
    await load();
  }

  return (
    <main className="wrap section">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Link href="/">← PK Groceries</Link>
        <Link href="/cart">View cart</Link>
      </div>
      <h1>Saved shopping lists</h1>
      <p className="hint">
        Save monthly groceries or weekly essentials and add available items to your cart in one
        click with live price and stock checks.
      </p>

      <form onSubmit={createList} style={{ display: 'flex', gap: 10, margin: '16px 0' }}>
        <input
          aria-label="New shopping list name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="e.g. Monthly Grocery List"
        />
        <button type="submit">Create list</button>
      </form>

      {status && (
        <p role="status" className="hint" style={{ marginBottom: 16 }}>
          {status}
        </p>
      )}

      {loading ? (
        <p>Loading your lists…</p>
      ) : lists.length === 0 ? (
        <div className="panel">
          <p>No saved lists yet. Create one above or save items from any product page.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 16 }}>
          {lists.map((list) => (
            <section className="panel" key={list.id}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 12,
                  flexWrap: 'wrap',
                }}
              >
                <h2>{list.name}</h2>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" onClick={() => addListToCart(list.id)}>
                    Add all available to cart
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => deleteList(list.id)}
                  >
                    Delete list
                  </button>
                </div>
              </div>
              {list.items.length === 0 ? (
                <p className="hint">This list has no items yet.</p>
              ) : (
                <ul
                  style={{ listStyle: 'none', padding: 0, marginTop: 12, display: 'grid', gap: 8 }}
                >
                  {list.items.map((item) => (
                    <li
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 12,
                      }}
                    >
                      <div>
                        <Link href={`/products/${item.product.slug}`}>{item.product.name}</Link>{' '}
                        <small>
                          ({item.product.unitLabel}) · ₹{(item.product.pricePaise / 100).toFixed(2)}{' '}
                          ·{' '}
                          {item.product.stockQty > 0 && !item.product.isDemo
                            ? `${item.product.stockQty} in stock`
                            : 'Currently unavailable'}
                        </small>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          onClick={() => updateQty(list.id, item.id, item.quantity - 1)}
                        >
                          -
                        </button>
                        <span>{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(list.id, item.id, item.quantity + 1)}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="btn-secondary"
                          onClick={() => removeItem(list.id, item.id)}
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
