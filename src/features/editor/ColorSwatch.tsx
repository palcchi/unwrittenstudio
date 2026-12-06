import { View } from "react-native";
import type { SwatchProps } from "./ColorSwatch.types";
export function ColorSwatch({ value }: SwatchProps) {
  return (
    <View
      style={{
        width: 22,
        height: 22,
        backgroundColor: value,
        borderRadius: 4,
        borderWidth: 1,
        borderColor: "#DDD",
      }}
    />
  );
}
