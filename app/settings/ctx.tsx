"use client";

import { createContext, useContext } from "react";

export type SettingsCtx = { uid: string; email: string; isProv: boolean };
export const SettingsContext = createContext<SettingsCtx | null>(null);
export const useSettings = () => useContext(SettingsContext) as SettingsCtx;
