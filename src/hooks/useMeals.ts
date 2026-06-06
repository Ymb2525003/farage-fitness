"use client";

import { useEffect, useState } from "react";

import { apiJson } from "@/lib/clientApi";
import type { Meal, MealPlan } from "@/lib/types";

function usePollingResource<T>(
  enabled: boolean,
  fetcher: () => Promise<T>,
  fallback: T,
  dependencyKey: string
) {
  const [value, setValue] = useState<T>(fallback);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let mounted = true;

    if (!enabled) {
      setValue(fallback);
      setLoading(false);
      return;
    }

    async function load(showLoading = false) {
      if (showLoading) {
        setLoading(true);
      }

      try {
        const nextValue = await fetcher();

        if (mounted) {
          setValue(nextValue);
          setError(null);
          setLoading(false);
        }
      } catch (caughtError) {
        if (mounted) {
          setError(caughtError instanceof Error ? caughtError.message : "Could not load data.");
          setLoading(false);
        }
      }
    }

    void load(true);
    const refreshVisibleData = () => {
      if (document.visibilityState === "visible") {
        void load(false);
      }
    };
    const timer = window.setInterval(() => {
      void load(false);
    }, 5000);
    window.addEventListener("focus", refreshVisibleData);
    document.addEventListener("visibilitychange", refreshVisibleData);

    return () => {
      mounted = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refreshVisibleData);
      document.removeEventListener("visibilitychange", refreshVisibleData);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, dependencyKey, refreshVersion]);

  return {
    value,
    loading,
    error,
    refresh: () => setRefreshVersion((version) => version + 1)
  };
}

export function useMealsForUser(userId?: string) {
  const resource = usePollingResource(
    Boolean(userId),
    async () => {
      const response = await apiJson<{ meals: Meal[] }>(`/api/meals?userId=${userId}`, {
        method: "GET"
      });

      return response.meals;
    },
    [] as Meal[],
    userId ?? ""
  );

  return {
    meals: resource.value,
    loading: resource.loading,
    error: resource.error,
    refreshMeals: resource.refresh
  };
}

export function useMealPlansForCoach(coachEmail?: string) {
  const resource = usePollingResource(
    Boolean(coachEmail),
    async () => {
      const response = await apiJson<{ plans: MealPlan[] }>("/api/meal-plans", {
        method: "GET"
      });

      return response.plans;
    },
    [] as MealPlan[],
    coachEmail ?? ""
  );

  return { plans: resource.value, loading: resource.loading, error: resource.error };
}
