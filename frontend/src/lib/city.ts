import { useEffect, useState } from "react";

export const ACTIVE_CITY_STORAGE_KEY = "bo:codigo-penal-grupo";
const CITY_CHANGE_EVENT = "bo:active-city-change";

export function getActiveCityId(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(ACTIVE_CITY_STORAGE_KEY) ?? "";
}

export function setActiveCityId(cityId: string): void {
  if (typeof window === "undefined") return;
  if (cityId) window.localStorage.setItem(ACTIVE_CITY_STORAGE_KEY, cityId);
  else window.localStorage.removeItem(ACTIVE_CITY_STORAGE_KEY);
  window.dispatchEvent(new CustomEvent(CITY_CHANGE_EVENT, { detail: cityId }));
}

/** Keeps the selected city synchronized across Settings, Cadastros and B.O. */
export function useActiveCity() {
  const [activeCityId, setActiveCity] = useState(getActiveCityId);

  useEffect(() => {
    const onCityChange = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setActiveCity(detail ?? getActiveCityId());
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === ACTIVE_CITY_STORAGE_KEY) setActiveCity(event.newValue ?? "");
    };
    window.addEventListener(CITY_CHANGE_EVENT, onCityChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CITY_CHANGE_EVENT, onCityChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return { activeCityId, setActiveCity: setActiveCityId };
}
