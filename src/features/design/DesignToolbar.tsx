import { StyleSheet, View } from "react-native";
import { EditorButton } from "../editor/EditorControls";
import { MenuButton } from "../editor/MenuButton";
import { tokens as t } from "../../theme/tokens";
import type { IconName } from "../../theme/icons";
import { FRAME_PRESETS, type LayerKind } from "../../domain/design/document";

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
  preset,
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
  preset?: (width: number, height: number) => void;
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
      <View style={s.group}>
        <EditorButton
          label="Frame"
          icon="frame"
          iconOnly={!showLabels}
          selected={tool === "frame"}
          onPress={() => pick("frame")}
        />
        {preset && <MenuButton label="Frame presets" compact icon="chevD" above
          items={FRAME_PRESETS.map(frame => ({ label: frame.label, icon: 'frame', action: () => preset(frame.width, frame.height) }))} />}
      </View>
      {group("Shape tools", ["rectangle", "ellipse", "line"], rememberedShape)}
      <EditorButton
        label="Add Text"
        icon="text"
        iconOnly={!showLabels}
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
    gap: 2,
    paddingHorizontal: 4,
    paddingVertical: 4,
    borderRadius: 4,
    backgroundColor: t.color.panel,
    borderWidth: 1,
    borderColor: t.color.divider,
  },
  group: { flexDirection: "row", alignItems: "center" },
  divider: {
    width: 1,
    height: 22,
    backgroundColor: "#E4E4E4",
    marginHorizontal: 4,
  },
});
