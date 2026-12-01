import { SetMetadata } from '@nestjs/common';

export const BRANCH_ACCESS_KEY = 'scenovix:branch_access';

export interface BranchAccessOptions {
  source?: 'params' | 'query' | 'body';
  param?: string;
  required?: boolean;
}

export const RequireBranchAccess = (options: BranchAccessOptions = {}) =>
  SetMetadata(BRANCH_ACCESS_KEY, {
    source: options.source ?? 'params',
    param: options.param ?? 'branchId',
    required: options.required ?? true,
  } satisfies Required<BranchAccessOptions>);
