# Scenovix Branch Access Control

## Core Isolation Principle

Frontend-supplied `branchId` values are **never trusted** as proof of authorization. Every branch-scoped API endpoint enforces database-backed verification through [`BranchAccessGuard`](../apps/api/src/common/guards/branch-access.guard.ts) and [`BranchAccessService`](../apps/api/src/modules/branch-access/branch-access.service.ts).

---

## Enforcement Rules

1. **Active Branch Check**: Target `branchId` must exist in `branches` with `status = 'ACTIVE'`.
2. **Super Admin Bypass**: Users holding `SUPER_ADMIN` may access any active branch.
3. **Customer Denial**: Users holding `CUSTOMER` (without `SUPER_ADMIN`) always receive `HTTP 403 Forbidden` on branch operational routes.
4. **Employee Verification**: Branch employees (`BRANCH_MANAGER`, `BRANCH_SUPERVISOR`, `CASHIER`, `TICKET_OPERATOR`) must satisfy **both**:
   - An assigned branch-scoped role in `user_roles` matching the target `branch_id`, **and**
   - An `ACTIVE` employment record in `branch_employees` matching `(user_id, branch_id)`.
5. **Cross-Branch Denial & Audit**: Any employee attempting to access another branch (e.g., Branch 01 employee requesting Branch 02) receives `HTTP 403 Forbidden`, and an `UNAUTHORIZED_BRANCH_ACCESS_ATTEMPT` event is persisted to `audit_logs`.

---

## Controller Usage

```ts
@Roles(RoleCode.SuperAdmin, RoleCode.BranchManager, RoleCode.Cashier)
@Permissions(PermissionCode.BranchView)
@RequireBranchAccess({ source: 'params', param: 'branchId' })
@Get(':branchId/access-context')
getBranchContext(@CurrentBranch() branchId: string) { ... }
```

- `@RequireBranchAccess({ source, param, required })` supports extracting `branchId` from `params`, `query`, or `body`.
- `@CurrentBranch()` injects the verified `branchId` attached by `BranchAccessGuard`.
