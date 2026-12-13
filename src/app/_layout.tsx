import React from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { UI_COLORS } from '../constants/studioTheme';
import { StudioProvider } from '../context/StudioContext';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StudioProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: UI_COLORS.bg },
            animation: 'fade',
          }}
        />
      </StudioProvider>
    </SafeAreaProvider>
  );
}
