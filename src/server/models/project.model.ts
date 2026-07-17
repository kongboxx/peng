import mongoose, { Schema, type Model, type Types } from "mongoose";

import { PROJECT_ROLES, type ProjectRole } from "@/server/auth/rbac";
import {
  STATUS_CATEGORIES,
  CUSTOM_FIELD_TYPES,
  type StatusCategory,
  type CustomFieldType,
} from "@/lib/constants";

/** ===== embedded sub-documents ===== */
export interface IStatus {
  _id: Types.ObjectId;
  name: string;
  category: StatusCategory;
  order: number;
}

export interface ITransition {
  _id: Types.ObjectId;
  name: string;
  fromStatusId: Types.ObjectId | null; // null = initial (สร้าง issue)
  toStatusId: Types.ObjectId;
  condition?: string;
}

export interface IWorkflow {
  statuses: IStatus[];
  transitions: ITransition[];
}

export interface IIssueType {
  _id: Types.ObjectId;
  name: string;
  level: number; // 3=Epic, 2=Story/Task/Bug, 1=Subtask
  icon?: string;
}

export interface IComponent {
  _id: Types.ObjectId;
  name: string;
  defaultAssigneeId?: Types.ObjectId;
}

export interface IVersion {
  _id: Types.ObjectId;
  name: string;
  released: boolean;
  releaseDate?: Date;
}

export interface ICustomFieldOption {
  _id: Types.ObjectId;
  label: string;
}

export interface ICustomFieldDef {
  _id: Types.ObjectId;
  name: string;
  type: CustomFieldType;
  required: boolean;
  options: ICustomFieldOption[];
  order: number;
}

export interface IProjectMember {
  userId: Types.ObjectId;
  role: ProjectRole;
}

export interface IProject {
  _id: Types.ObjectId;
  orgId: Types.ObjectId;
  key: string;
  name: string;
  description?: string;
  leadId?: Types.ObjectId;
  members: IProjectMember[];
  components: IComponent[];
  versions: IVersion[];
  labels: string[];
  workflow: IWorkflow;
  issueTypes: IIssueType[];
  customFields: ICustomFieldDef[];
  deletedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const statusSchema = new Schema<IStatus>({
  name: { type: String, required: true, trim: true },
  category: { type: String, enum: STATUS_CATEGORIES, required: true },
  order: { type: Number, required: true },
});

const transitionSchema = new Schema<ITransition>({
  name: { type: String, required: true, trim: true },
  fromStatusId: { type: Schema.Types.ObjectId, default: null },
  toStatusId: { type: Schema.Types.ObjectId, required: true },
  condition: { type: String },
});

const issueTypeSchema = new Schema<IIssueType>({
  name: { type: String, required: true, trim: true },
  level: { type: Number, required: true },
  icon: { type: String },
});

const componentSchema = new Schema<IComponent>({
  name: { type: String, required: true, trim: true },
  defaultAssigneeId: { type: Schema.Types.ObjectId, ref: "User" },
});

const versionSchema = new Schema<IVersion>({
  name: { type: String, required: true, trim: true },
  released: { type: Boolean, default: false },
  releaseDate: { type: Date },
});

const customFieldOptionSchema = new Schema<ICustomFieldOption>({
  label: { type: String, required: true, trim: true },
});

const customFieldDefSchema = new Schema<ICustomFieldDef>({
  name: { type: String, required: true, trim: true },
  type: { type: String, enum: CUSTOM_FIELD_TYPES, required: true },
  required: { type: Boolean, default: false },
  options: { type: [customFieldOptionSchema], default: [] },
  order: { type: Number, required: true },
});

const memberSchema = new Schema<IProjectMember>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: PROJECT_ROLES, required: true },
  },
  { _id: false },
);

const projectSchema = new Schema<IProject>(
  {
    orgId: { type: Schema.Types.ObjectId, ref: "Organization", required: true },
    key: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String },
    leadId: { type: Schema.Types.ObjectId, ref: "User" },
    members: { type: [memberSchema], default: [] },
    components: { type: [componentSchema], default: [] },
    versions: { type: [versionSchema], default: [] },
    labels: { type: [String], default: [] },
    workflow: {
      statuses: { type: [statusSchema], default: [] },
      transitions: { type: [transitionSchema], default: [] },
    },
    issueTypes: { type: [issueTypeSchema], default: [] },
    customFields: { type: [customFieldDefSchema], default: [] },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

projectSchema.index({ orgId: 1 });
projectSchema.index({ "members.userId": 1 });

export const Project: Model<IProject> =
  (mongoose.models.Project as Model<IProject>) ??
  mongoose.model<IProject>("Project", projectSchema);
