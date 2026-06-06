"use client";

import { useEffect, useState } from "react";

import { apiJson } from "@/lib/clientApi";
import type { CoachClientRequest, MealChangeFeedback, MealPlanRequest } from "@/lib/types";

function usePollingResource<T>(
  enabled: boolean,
  fetcher: () => Promise<T>,
  fallback: T,
  dependencyKey: string
) {
  const [value, setValue] = useState<T>(fallback);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
  }, [enabled, dependencyKey]);

  return { value, loading, error };
}

export function useMealPlanRequestsForCoach(coachEmail?: string) {
  const resource = usePollingResource(
    Boolean(coachEmail),
    async () => {
      const response = await apiJson<{ requests: MealPlanRequest[] }>("/api/meal-plan-requests", {
        method: "GET"
      });

      return response.requests;
    },
    [] as MealPlanRequest[],
    coachEmail ?? ""
  );

  return { requests: resource.value, loading: resource.loading, error: resource.error };
}

export function useMealChangeFeedbackForCoach(coachEmail?: string) {
  const resource = usePollingResource(
    Boolean(coachEmail),
    async () => {
      const response = await apiJson<{ feedback: MealChangeFeedback[] }>("/api/meal-change-feedback", {
        method: "GET"
      });

      return response.feedback;
    },
    [] as MealChangeFeedback[],
    coachEmail ?? ""
  );

  return { feedback: resource.value, loading: resource.loading, error: resource.error };
}

export function useMealChangeFeedbackForClient(clientEmail?: string) {
  const resource = usePollingResource(
    Boolean(clientEmail),
    async () => {
      const response = await apiJson<{ feedback: MealChangeFeedback[] }>("/api/meal-change-feedback", {
        method: "GET"
      });

      return response.feedback;
    },
    [] as MealChangeFeedback[],
    clientEmail ?? ""
  );

  return { feedback: resource.value, loading: resource.loading, error: resource.error };
}

export function useCoachClientRequestsForCoach(coachEmail?: string) {
  const resource = usePollingResource(
    Boolean(coachEmail),
    async () => {
      const response = await apiJson<{ connections: CoachClientRequest[] }>(
        "/api/coach-client-requests",
        { method: "GET" }
      );

      return response.connections;
    },
    [] as CoachClientRequest[],
    coachEmail ?? ""
  );

  return { connections: resource.value, loading: resource.loading, error: resource.error };
}

export function useCoachClientRequestsForClient(clientEmail?: string) {
  const resource = usePollingResource(
    Boolean(clientEmail),
    async () => {
      const response = await apiJson<{ connections: CoachClientRequest[] }>(
        "/api/coach-client-requests",
        { method: "GET" }
      );

      return response.connections;
    },
    [] as CoachClientRequest[],
    clientEmail ?? ""
  );

  return { connections: resource.value, loading: resource.loading, error: resource.error };
}
