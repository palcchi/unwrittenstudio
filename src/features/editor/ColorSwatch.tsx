import { View } from "react-native";
export type SwatchProps = {
  value: string;
  label: string;
  disabled?: boolean;
  change: (color: string) => void;
  begin?: () => void;
  end?: () => void;
};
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
