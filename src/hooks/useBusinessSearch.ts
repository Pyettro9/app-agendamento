import { useEffect, useState } from 'react';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import type { Business } from '../lib/types';

/** Busca empresas na cidade escolhida, por categoria e/ou texto. */
export function useBusinessSearch(opts: { categoryId?: number; text?: string; enabled?: boolean }) {
  const { city, categories } = useApp();
  const [items, setItems] = useState<Business[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const enabled = opts.enabled ?? true;

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setLoading(true);
    setError('');
    const t = setTimeout(() => {
      api
        .searchBusinesses({ city, categoryId: opts.categoryId, text: opts.text }, categories)
        .then((r) => alive && setItems(r))
        .catch((e) => alive && setError(e.message))
        .finally(() => alive && setLoading(false));
    }, opts.text ? 300 : 0);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [city, categories, opts.categoryId, opts.text, enabled]);

  return { items, loading, error };
}
