import type { AgentDocumentType } from './agent';

export interface DocumentPatchRule {
  documentType: AgentDocumentType;
  allowedFields: string[] | '*';
  forbiddenFields: string[];
}

export interface PatchValidationResult {
  valid: boolean;
  reason: string;
  forbiddenFields: string[];
}
