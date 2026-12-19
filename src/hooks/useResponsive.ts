import { useWindowDimensions } from 'react-native';

export type ResponsiveLayout = {
  width: number;
  height: number;
  isTablet: boolean;
  isLandscape: boolean;
};

export function useResponsive(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();

  return {
    width,
    height,
    isTablet: width >= 768,
    isLandscape: width > height,
  };
}
