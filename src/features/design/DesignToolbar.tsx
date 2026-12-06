import { StyleSheet, View } from "react-native";
import { EditorButton } from "../editor/EditorControls";
import { MenuButton } from "../editor/MenuButton";
import { tokens as t } from "../../theme/tokens";
import type { IconName } from "../../theme/icons";
import type { LayerKind } from "../../domain/design/document";

type Tool = "move" | LayerKind | "hand";
const choices: {
  tool: Tool;
  label: string;
  icon: IconName;
  shortcut: string;
}[] = [
  { tool: "move", label: "Select", icon: "move", shortcut: "V" },
  { tool: "hand", label: "Pan", icon: "hand", shortcut: "H" },
  { tool: "frame", label: "Frame", icon: "frame", shortcut: "F" },
  { tool: "rectangle", label: "Rectangle", icon: "rect", shortcut: "R" },
  { tool: "ellipse", label: "Ellipse", icon: "ellipse", shortcut: "O" },
  { tool: "line", label: "Line", icon: "line", shortcut: "L" },
];
export function DesignToolbar({
  tool,
  rememberedShape,
  rememberedMove,
  pick,
  percent,
  fit,
  fitSelection,
  canFitSelection,
  zoomIn,
  zoomOut,
  showLabels,
}: {
  tool: Tool;
  rememberedShape: Tool;
  rememberedMove: Tool;
  pick: (tool: Tool) => void;
  percent: number;
  fit: () => void;
  fitSelection: () => void;
  canFitSelection: boolean;
  zoomIn: () => void;
  zoomOut: () => void;
  showLabels: boolean;
}) {
  function group(label: string, tools: Tool[], remembered: Tool) {
    const active = tools.includes(tool);
    const choice = choices.find(
      (item) => item.tool === (active ? tool : remembered),
    )!;
    return (
      <View style={s.group}>
        <EditorButton
          label={choice.label}
          icon={choice.icon}
          iconOnly
          pill
          selected={active}
          onPress={() => pick(choice.tool)}
        />
        <MenuButton
          label={label}
          compact
          icon="chevD"
          above
          items={choices
            .filter((item) => tools.includes(item.tool))
            .map((item) => ({
              label: item.label,
              icon: item.icon,
              shortcut: item.shortcut,
              selected: choice.tool === item.tool,
              action: () => {
                pick(item.tool);
              },
            }))}
        />
      </View>
    );
  }
  return (
    <View
      accessibilityRole="toolbar"
      accessibilityLabel="Design tools"
      style={s.dock}
    >
      {group("Selection tools", ["move", "hand"], rememberedMove)}
      <EditorButton
        label="Frame"
        icon="frame"
        iconOnly={!showLabels}
        pill
        selected={tool === "frame"}
        onPress={() => pick("frame")}
      />
      {group("Shape tools", ["rectangle", "ellipse", "line"], rememberedShape)}
      <EditorButton
        label="Add Text"
        icon="text"
        iconOnly={!showLabels}
        pill
        selected={tool === "text"}
        onPress={() => pick("text")}
      />
      <View style={s.divider} />
      <MenuButton
        label={`${percent}%`}
        above
        items={[
          { label: "Zoom in", shortcut: "+", action: zoomIn },
          { label: "Zoom out", shortcut: "−", action: zoomOut },
          {
            label: "Fit page",
            shortcut: "Shift+1",
            action: fit,
            separator: true,
          },
          {
            label: "Fit selection",
            shortcut: "Shift+2",
            action: fitSelection,
            disabled: !canFitSelection,
          },
        ]}
      />
    </View>
  );
}
const s = StyleSheet.create({
  dock: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "#ECECEE",
    borderWidth: 1,
    borderColor: t.color.divider,
    boxShadow: t.shadow.dock,
  },
  group: { flexDirection: "row", alignItems: "center", borderRadius: 999, backgroundColor: "#F7F7F8" },
  divider: {
    width: 1,
    height: 22,
    backgroundColor: "#E4E4E4",
    marginHorizontal: 5,
  },
});
