import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Text } from "../../theme/typography";
import { tokens as t } from "../../theme/tokens";
import { EditorButton } from "./EditorControls";
import type { MenuProps } from "./Menu.types";

export function MenuButton({ label, items, icon, compact, iconOnly, selected, touch }: MenuProps) {
  const [open, setOpen] = useState(false);
  const { height } = useWindowDimensions();
  const close = () => setOpen(false);

  return (
    <>
      <EditorButton label={label} icon={icon} iconOnly={compact || iconOnly} selected={selected} touch={touch} onPress={() => setOpen(true)} />
      <Modal visible={open} transparent onRequestClose={close}>
        <View style={s.overlay}>
          <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Dismiss menu" onPress={close} />
          <View accessibilityViewIsModal style={[s.menu, { maxHeight: height * 0.8 }]}>
            <View style={s.header}>
              <Text style={s.title}>{label}</Text>
              <EditorButton label="Close menu" icon="x" iconOnly touch={touch} onPress={close} />
            </View>
            <ScrollView style={s.items}>
              {items.map((item, index) => (
                <View key={item.label} style={(item.separator || (item.group && index > 0)) && s.separator}>
                  {item.group && <Text style={s.group}>{item.group}</Text>}
                  <EditorButton label={item.label} icon={item.icon} disabled={item.disabled} selected={item.selected}
                    touch={touch} onPress={() => { close(); item.action(); }} />
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,.2)", justifyContent: "center", alignItems: "center", padding: 16 },
  menu: { width: "100%", maxWidth: 320, backgroundColor: t.color.panel, borderRadius: 12, padding: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingLeft: 8 },
  title: { fontSize: 13, fontWeight: "600", color: t.color.text },
  items: { flexGrow: 0 },
  separator: { borderTopWidth: 1, borderColor: t.color.dividerSoft, marginTop: 4, paddingTop: 4 },
  group: { padding: 8, fontSize: 11, fontWeight: "600", color: t.color.textMuted },
});
