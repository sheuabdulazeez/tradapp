import { Stack } from "expo-router";
import { AnalysisProvider } from "../../src/context/AnalysisContext";

export default function AnalysisLayout() {
  return (
    <AnalysisProvider>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#F3F6F8" },
          animation: "slide_from_right"
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="discover" />
        <Stack.Screen name="result" />
        <Stack.Screen name="news" />
      </Stack>
    </AnalysisProvider>
  );
}
