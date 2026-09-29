// Matrix / Neo theme tokens. Deep black surfaces with neon green Matrix
// accents and an amber "awakening" call-to-action.
import { useMemo } from "react";
import { Appearance, StyleSheet, useColorScheme } from "react-native";

export type ColorScheme = "light" | "dark";

const dark = {
  // Surfaces
  surface: "#000000",
  onSurface: "#E0FCE5",
  surfaceSecondary: "#0A0A0A",
  onSurfaceSecondary: "#90C49B",
  surfaceTertiary: "#141414",
  onSurfaceTertiary: "#72A37D",
  surfaceInverse: "#00FF41",
  onSurfaceInverse: "#000000",
  muted: "#4B7355",

  // Brand
  brand: "#00FF41",
  onBrand: "#000000",
  brandPrimary: "#00FF41",
  onBrandPrimary: "#000000",
  brandSecondary: "#FFB000",
  onBrandSecondary: "#000000",
  brandTertiary: "#1A4D24",
  onBrandTertiary: "#00FF41",

  // Status
  success: "#39FF14",
  onSuccess: "#000000",
  warning: "#FFB000",
  onWarning: "#000000",
  error: "#FF003C",
  onError: "#FFFFFF",
  info: "#00F5FF",
  onInfo: "#000000",

  // Lines
  border: "#1A4D24",
  borderStrong: "#00FF41",
  divider: "#112B16",
};

export type ThemeColors = typeof dark;

export const defaultScheme = "dark" satisfies ColorScheme;

export const themes: { light?: ThemeColors; dark: ThemeColors } = { dark };

export function setColorScheme(scheme: ColorScheme | null) {
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

setColorScheme?.(themes.light ? null : defaultScheme);

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const scheme: ColorScheme =
    system && (themes as any)[system] ? (system as ColorScheme) : defaultScheme;
  return { scheme, colors: (themes as any)[scheme] ?? themes.dark };
}

export const colors = themes.dark;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 };
export const radius = { sm: 0, md: 2, lg: 4, pill: 999 };
export const fontFamily = {
  mono: "SpaceMono",
  monoBold: "SpaceMono",
};

export function makeStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  factory: (colors: ThemeColors) => T & StyleSheet.NamedStyles<any>,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}
