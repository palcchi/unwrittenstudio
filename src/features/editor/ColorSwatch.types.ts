export type SwatchProps = {
  value: string;
  label: string;
  disabled?: boolean;
  change: (color: string) => void;
  begin?: () => void;
  end?: () => void;
};
