import type { IconName } from "../../theme/icons";
export type MenuItem = {
  label: string;
  action: () => void;
  shortcut?: string;
  icon?: IconName;
  disabled?: boolean;
  selected?: boolean;
  separator?: boolean;
  group?: string;
};
export type MenuProps = {
  label: string;
  displayLabel?: string;
  items: MenuItem[];
  icon?: IconName;
  compact?: boolean;
  iconOnly?: boolean;
  selected?: boolean;
  above?: boolean;
  touch?: boolean;
  toolbar?: boolean;
};
