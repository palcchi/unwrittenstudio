import { StyleSheet, View } from "react-native";
import { EditorToolbar, ToolbarButton, ToolbarDivider, WorkspaceModeSwitch } from "../editor/EditorToolbar";
import { MenuButton } from "../editor/MenuButton";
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
  onSwitch,
  switchDisabled,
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
  onSwitch: () => void;
  switchDisabled?: boolean;
  preset?: (width: number, height: number) => void;
}) {
  function group(label: string, tools: Tool[], remembered: Tool) {
    const active = tools.includes(tool);
    const choice = choices.find(
      (item) => item.tool === (active ? tool : remembered),
    )!;
    return (
      <View style={s.group}>
        <ToolbarButton
          label={choice.label}
          icon={choice.icon}
          title={`${choice.label} (${choice.shortcut})`}
          selected={active}
          onClick={() => pick(choice.tool)}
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
    <EditorToolbar label="Design tools">
      <WorkspaceModeSwitch mode="Design" onSwitch={onSwitch} switchDisabled={switchDisabled} />
      <ToolbarDivider />
      {group("Selection tools", ["move", "hand"], rememberedMove)}
      <View style={s.group}>
        <ToolbarButton
          label="Frame"
          icon="frame"
          title="Frame (F)"
          selected={tool === "frame"}
          onClick={() => pick("frame")}
        />
        {preset && <MenuButton label="Frame presets" compact icon="chevD" above
          items={FRAME_PRESETS.map(frame => ({ label: frame.label, icon: 'frame', action: () => preset(frame.width, frame.height) }))} />}
      </View>
      {group("Shape tools", ["rectangle", "ellipse", "line"], rememberedShape)}
      <ToolbarButton
        label="Add Text"
        icon="text"
        title="Add Text (T)"
        selected={tool === "text"}
        onClick={() => pick("text")}
      />
      <ToolbarDivider />
      <MenuButton
        label={`Zoom (${percent}%)`}
        icon="zoom"
        iconOnly
        above
        items={[
          { label: "Zoom in", icon: "plus", shortcut: "+", action: zoomIn, group: `Canvas zoom · ${percent}%` },
          { label: "Zoom out", icon: "minus", shortcut: "−", action: zoomOut },
          {
            label: "Fit page",
            icon: "fitPage",
            shortcut: "Shift+1",
            action: fit,
            separator: true,
          },
          {
            label: "Fit selection",
            icon: "fitFrame",
            shortcut: "Shift+2",
            action: fitSelection,
            disabled: !canFitSelection,
          },
        ]}
      />
    </EditorToolbar>
  );
}
const s = StyleSheet.create({
  group: { flexDirection: "row", alignItems: "center" },
});
