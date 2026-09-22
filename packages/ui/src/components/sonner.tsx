"use client";

import { useTheme } from "next-themes";
import { Toaster as Sonner } from "sonner";

export const Toaster = () => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner theme={theme === "light" || theme === "dark" ? theme : "system"} />
  );
};
