/**
 * use-payments.ts: hook realtime untuk daftar tagihan denda, detail tagihan,
 * dan riwayat transaksi pembayaran praktikan (Sprint 4 - Dev 4).
 */

import { useCallback, useEffect, useState } from 'react';

import {
  listenFineById,
  listenMyFines,
  listenMyPaymentTransactions,
} from '@/lib/payment-service';
import type { Fine, PaymentTransaction } from '@/types';

interface SubscriptionState<T> {
  key: string | null;
  data: T;
  error: string | null;
}

export function useMyFines(userId: string) {
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = userId ? `${userId}:${reloadKey}` : null;
  const [state, setState] = useState<SubscriptionState<Fine[]>>({
    key: null,
    data: [],
    error: null,
  });

  const refresh = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!requestKey || !userId) return;

    let active = true;
    const unsubscribe = listenMyFines(
      userId,
      (items) => {
        if (!active) return;
        setState({ key: requestKey, data: items, error: null });
      },
      (err) => {
        if (!active) return;
        setState({ key: requestKey, data: [], error: err.message });
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [requestKey, userId]);

  const synced = state.key === requestKey;

  return {
    fines: requestKey && synced ? state.data : [],
    loading: Boolean(requestKey) && !synced,
    error: requestKey && synced ? state.error : null,
    refresh,
  };
}

export function useFineDetail(fineId: string) {
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = fineId ? `${fineId}:${reloadKey}` : null;
  const [state, setState] = useState<SubscriptionState<Fine | null>>({
    key: null,
    data: null,
    error: null,
  });

  const refresh = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!requestKey || !fineId) return;

    let active = true;
    const unsubscribe = listenFineById(
      fineId,
      (item) => {
        if (!active) return;
        setState({ key: requestKey, data: item, error: null });
      },
      (err) => {
        if (!active) return;
        setState({ key: requestKey, data: null, error: err.message });
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [fineId, requestKey]);

  const synced = state.key === requestKey;

  return {
    fine: requestKey && synced ? state.data : null,
    loading: Boolean(requestKey) && !synced,
    error: requestKey && synced ? state.error : null,
    refresh,
  };
}

export function useMyPaymentTransactions(userId: string) {
  const [reloadKey, setReloadKey] = useState(0);
  const requestKey = userId ? `${userId}:${reloadKey}` : null;
  const [state, setState] = useState<SubscriptionState<PaymentTransaction[]>>({
    key: null,
    data: [],
    error: null,
  });

  const refresh = useCallback(() => {
    setReloadKey((prev) => prev + 1);
  }, []);

  useEffect(() => {
    if (!requestKey || !userId) return;

    let active = true;
    const unsubscribe = listenMyPaymentTransactions(
      userId,
      (items) => {
        if (!active) return;
        setState({ key: requestKey, data: items, error: null });
      },
      (err) => {
        if (!active) return;
        setState({ key: requestKey, data: [], error: err.message });
      }
    );

    return () => {
      active = false;
      unsubscribe();
    };
  }, [requestKey, userId]);

  const synced = state.key === requestKey;

  return {
    transactions: requestKey && synced ? state.data : [],
    loading: Boolean(requestKey) && !synced,
    error: requestKey && synced ? state.error : null,
    refresh,
  };
}
