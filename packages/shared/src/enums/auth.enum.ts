export enum RoleCode {
  SuperAdmin = 'SUPER_ADMIN',
  BranchManager = 'BRANCH_MANAGER',
  BranchSupervisor = 'BRANCH_SUPERVISOR',
  Cashier = 'CASHIER',
  TicketOperator = 'TICKET_OPERATOR',
  Customer = 'CUSTOMER',
}

export enum AuthPortal {
  Customer = 'CUSTOMER',
  Admin = 'ADMIN',
  Employee = 'EMPLOYEE',
}

export const EMPLOYEE_ROLE_CODES: readonly RoleCode[] = [
  RoleCode.BranchManager,
  RoleCode.BranchSupervisor,
  RoleCode.Cashier,
  RoleCode.TicketOperator,
];

export enum PermissionCode {
  BranchCreate = 'branch.create',
  BranchView = 'branch.view',
  BranchUpdate = 'branch.update',
  BranchDelete = 'branch.delete',
  BranchManage = 'branch.manage',

  EmployeeCreate = 'employee.create',
  EmployeeView = 'employee.view',
  EmployeeUpdate = 'employee.update',
  EmployeeDeactivate = 'employee.deactivate',
  EmployeeAssignBranch = 'employee.assign_branch',
  EmployeeAssignRole = 'employee.assign_role',

  CinemaCreate = 'cinema.create',
  CinemaView = 'cinema.view',
  CinemaUpdate = 'cinema.update',
  CinemaDelete = 'cinema.delete',

  ScreenManage = 'screen.manage',
  SeatingManage = 'seating.manage',
  SeatingView = 'seating.view',

  MovieCreate = 'movie.create',
  MovieView = 'movie.view',
  MovieUpdate = 'movie.update',
  MovieDelete = 'movie.delete',

  ShowtimeCreate = 'showtime.create',
  ShowtimeUpdate = 'showtime.update',
  ShowtimeManage = 'showtime.manage',

  BookingCreate = 'booking.create',
  BookingView = 'booking.view',
  BookingCancel = 'booking.cancel',
  BookingManage = 'booking.manage',

  TicketSell = 'ticket.sell',
  TicketScan = 'ticket.scan',
  TicketView = 'ticket.view',
  TicketVoid = 'ticket.void',
  TicketHistoryView = 'ticket.history.view',

  PaymentView = 'payment.view',
  PaymentRefund = 'payment.refund',
  PaymentManage = 'payment.manage',

  ReportView = 'report.view',
  ReportExport = 'report.export',

  AnalyticsViewGlobal = 'analytics.view.global',
  AnalyticsViewBranch = 'analytics.view.branch',
  AnalyticsViewRevenue = 'analytics.view.revenue',
  AnalyticsViewPayments = 'analytics.view.payments',
  AnalyticsViewRefunds = 'analytics.view.refunds',
  AnalyticsViewCashiers = 'analytics.view.cashiers',
  AnalyticsViewCheckins = 'analytics.view.checkins',
  ReportsExportGlobal = 'reports.export.global',
  ReportsExportBranch = 'reports.export.branch',

  SettingsView = 'settings.view',
  SettingsManage = 'settings.manage',

  PosDashboardView = 'pos.dashboard.view',
  PosSalesCreate = 'pos.sales.create',
  PosSalesView = 'pos.sales.view',
  PosSalesCancel = 'pos.sales.cancel',
  PosReceiptsPrint = 'pos.receipts.print',
  PosReceiptsReprint = 'pos.receipts.reprint',
  PosShiftsOpen = 'pos.shifts.open',
  PosShiftsClose = 'pos.shifts.close',
  PosShiftsView = 'pos.shifts.view',
  PosShiftsReconcile = 'pos.shifts.reconcile',
  PosShiftsApprove = 'pos.shifts.approve',
  PosTerminalsView = 'pos.terminals.view',
  PosTerminalsManage = 'pos.terminals.manage',
  PosReportsView = 'pos.reports.view',
  PosRefundsCreate = 'pos.refunds.create',
  PosRefundsApprove = 'pos.refunds.approve',
}
