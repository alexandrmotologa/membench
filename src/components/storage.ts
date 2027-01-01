import type { Scenario } from "@/core/types";
import { ScenarioSchema } from "@/core/types";

const STORAGE_KEY = "membench.customScenarios.v1";

export function loadCustomScenarios(): Scenario[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: Scenario[] = [];
    for (const item of parsed) {
      const check = ScenarioSchema.safeParse(item);
      if (check.success) valid.push(check.data);
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveCustomScenarios(scenarios: Scenario[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(scenarios.slice(0, 10)));
  } catch {
    // Ignore storage quota failures gracefully in stateless mode.
  }
}

export function clearCustomScenarios(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage errors gracefully.
  }
}
