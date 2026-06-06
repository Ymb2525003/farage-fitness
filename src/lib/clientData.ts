"use client";

import { todayKey } from "@/lib/date";
import { apiJson } from "@/lib/clientApi";
import type {
  CoachClientRequestDraft,
  CoachClientRequestStatus,
  ClientProfile,
  MealChangeFeedbackDraft,
  MealChangeFeedbackStatus,
  MealPlanDraft,
  MealPlanRequestDraft,
  MealPlanRequestStatus,
  UserStatus
} from "@/lib/types";

export async function assignMealPlanToClient(draft: MealPlanDraft) {
  const response = await apiJson<{ id: string }>("/api/meal-plans", {
    method: "POST",
    body: JSON.stringify(draft)
  });

  return response.id;
}

export async function updateMealPlanForClient(planId: string, draft: MealPlanDraft) {
  const response = await apiJson<{ id: string }>(`/api/meal-plans/${planId}`, {
    method: "PUT",
    body: JSON.stringify(draft)
  });

  return response.id;
}

export async function deleteMealPlanForClient(planId: string) {
  return apiJson<{ ok: boolean }>(`/api/meal-plans/${planId}`, {
    method: "DELETE"
  });
}

export async function submitMealPlanRequest(draft: MealPlanRequestDraft) {
  return apiJson<{ id: string }>("/api/meal-plan-requests", {
    method: "POST",
    body: JSON.stringify(draft)
  });
}

export async function submitMealChangeFeedback(draft: MealChangeFeedbackDraft) {
  return apiJson<{ id: string }>("/api/meal-change-feedback", {
    method: "POST",
    body: JSON.stringify(draft)
  });
}

export async function updateMealPlanRequestStatus(
  requestId: string,
  status: MealPlanRequestStatus
) {
  return apiJson<{ ok: boolean }>(`/api/meal-plan-requests/${requestId}`, {
    method: "PATCH",
    body: JSON.stringify({ status })
  });
}

export async function updateMealChangeFeedbackStatus(
  feedbackId: string,
  status: MealChangeFeedbackStatus
) {
  return apiJson<{ ok: boolean }>(`/api/meal-change-feedback/${feedbackId}`, {
    method: "PATCH",
    body: JSON.stringify({ status })
  });
}

export async function updateMealChangeFeedbackComment(
  feedbackId: string,
  comment: string,
  coachName = "Coach"
) {
  return apiJson<{ ok: boolean }>(`/api/meal-change-feedback/${feedbackId}`, {
    method: "PATCH",
    body: JSON.stringify({ coachComment: comment, coachCommentBy: coachName })
  });
}

export async function sendCoachClientRequest(draft: CoachClientRequestDraft) {
  const response = await apiJson<{ id: string }>("/api/coach-client-requests", {
    method: "POST",
    body: JSON.stringify(draft)
  });

  return response.id;
}

export async function respondToCoachClientRequest(
  requestId: string,
  status: Extract<CoachClientRequestStatus, "accepted" | "declined">
) {
  return apiJson<{ ok: boolean }>(`/api/coach-client-requests/${requestId}`, {
    method: "PATCH",
    body: JSON.stringify({ status })
  });
}

export async function setUserStatus(uid: string, status: UserStatus) {
  return apiJson<{ ok: boolean }>(`/api/users/${uid}`, {
    method: "PATCH",
    body: JSON.stringify({ status })
  });
}

export async function activateClientSubscription(uid: string, startDate: string, endDate: string) {
  return apiJson<{ ok: boolean }>(`/api/users/${uid}`, {
    method: "PATCH",
    body: JSON.stringify({
      status: "active",
      subscriptionStartsAt: startDate,
      subscriptionEndsAt: endDate
    })
  });
}

export async function renewClientSubscription(uid: string, deadline: string) {
  return activateClientSubscription(uid, todayKey(), deadline);
}

export async function runSubscriptionExpirySweep(currentDate: string) {
  return apiJson<{ updated: number }>("/api/subscriptions/sweep", {
    method: "POST",
    body: JSON.stringify({ currentDate })
  });
}

export async function getClientProfile() {
  return apiJson<{ profile: ClientProfile | null }>("/api/profile", {
    method: "GET"
  });
}

export async function saveClientProfile(profile: ClientProfile) {
  return apiJson<{ profile: ClientProfile }>("/api/profile", {
    method: "PATCH",
    body: JSON.stringify(profile)
  });
}
