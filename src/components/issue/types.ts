import type { CustomFieldType } from "@/lib/constants";

export interface IssueTypeOption {
  id: string;
  name: string;
  icon?: string;
}

export interface PickerOption {
  id: string;
  label: string;
}

export interface CustomFieldView {
  id: string;
  name: string;
  type: CustomFieldType;
  required: boolean;
  options: { id: string; label: string }[];
}
