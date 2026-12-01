import { relations } from 'drizzle-orm';

import { auditLogs } from './audit';
import {
  emailVerificationTokens,
  employeeInvitationTokens,
  passwordResetTokens,
  refreshTokens,
  userCredentials,
  userSessions,
} from './authentication';
import { bookingSeats } from './booking-seats';
import { bookings, bookingStatusHistory } from './bookings';
import { branches, branchSettings } from './branches';
import { cinemas } from './cinemas';
import { branchEmployees } from './employees';
import { seatHolds, showtimeSeats } from './inventory';
import { genres, movieBranches, movieCast, movieGenres, movieMedia, movies } from './movies';
import { notifications } from './notifications';
import {
  cashierShifts,
  cashReconciliations,
  employeeActivityLogs,
  posCashAdjustments,
  posReceiptPrints,
  posTerminals,
} from './operations';
import { payments, paymentTransactions, paymentWebhookEvents, refunds } from './payments';
import { permissions, rolePermissions } from './permissions';
import { bookingDiscounts, discounts, ticketPricingRules } from './pricing';
import { realtimeOutboxEvents } from './realtime-outbox';
import { roles, userRoles } from './roles';
import { screens } from './screens';
import {
  layoutElements,
  layoutPublicationHistory,
  screenLayoutVersions,
  seatCategories,
  seatingSections,
  seatRows,
  seats,
} from './seating';
import { systemSettings } from './settings';
import { showtimes } from './showtimes';
import { ticketCheckins, tickets, ticketScanLogs, ticketStatusHistory } from './tickets';
import { userProfiles, users } from './users';

export const usersRelations = relations(users, ({ one, many }) => ({
  profile: one(userProfiles, { fields: [users.id], references: [userProfiles.userId] }),
  credentials: one(userCredentials, { fields: [users.id], references: [userCredentials.userId] }),
  sessions: many(userSessions),
  refreshTokens: many(refreshTokens),
  emailVerificationTokens: many(emailVerificationTokens),
  passwordResetTokens: many(passwordResetTokens),
  userRoles: many(userRoles, { relationName: 'userRoleOwner' }),
  assignedRoles: many(userRoles, { relationName: 'userRoleAssigner' }),
  branchAssignments: many(branchEmployees),
  customerBookings: many(bookings, { relationName: 'bookingCustomer' }),
  posSalesBookings: many(bookings, { relationName: 'bookingEmployee' }),
  seatHolds: many(seatHolds, { relationName: 'seatHoldCustomer' }),
  employeeSeatHolds: many(seatHolds, { relationName: 'seatHoldEmployee' }),
  notifications: many(notifications),
  auditLogs: many(auditLogs),
  cashierShifts: many(cashierShifts, { relationName: 'cashierShiftEmployee' }),
  approvedCashierShifts: many(cashierShifts, { relationName: 'cashierShiftApprover' }),
  posPayments: many(payments),
  posCashAdjustments: many(posCashAdjustments),
  posReceiptPrints: many(posReceiptPrints),
  employeeActivityLogs: many(employeeActivityLogs),
  tickets: many(tickets, { relationName: 'ticketCustomer' }),
  checkedInTickets: many(tickets, { relationName: 'ticketCheckedInBy' }),
  scannedCheckins: many(ticketCheckins),
  ticketScanLogs: many(ticketScanLogs),
}));

export const userProfilesRelations = relations(userProfiles, ({ one }) => ({
  user: one(users, { fields: [userProfiles.userId], references: [users.id] }),
}));

export const userCredentialsRelations = relations(userCredentials, ({ one }) => ({
  user: one(users, { fields: [userCredentials.userId], references: [users.id] }),
}));

export const userSessionsRelations = relations(userSessions, ({ one, many }) => ({
  user: one(users, { fields: [userSessions.userId], references: [users.id] }),
  refreshTokens: many(refreshTokens),
}));

export const refreshTokensRelations = relations(refreshTokens, ({ one }) => ({
  session: one(userSessions, { fields: [refreshTokens.sessionId], references: [userSessions.id] }),
  user: one(users, { fields: [refreshTokens.userId], references: [users.id] }),
}));

export const emailVerificationTokensRelations = relations(emailVerificationTokens, ({ one }) => ({
  user: one(users, { fields: [emailVerificationTokens.userId], references: [users.id] }),
}));

export const passwordResetTokensRelations = relations(passwordResetTokens, ({ one }) => ({
  user: one(users, { fields: [passwordResetTokens.userId], references: [users.id] }),
}));

export const employeeInvitationTokensRelations = relations(employeeInvitationTokens, ({ one }) => ({
  user: one(users, {
    fields: [employeeInvitationTokens.userId],
    references: [users.id],
  }),
  branch: one(branches, {
    fields: [employeeInvitationTokens.branchId],
    references: [branches.id],
  }),
  inviter: one(users, {
    fields: [employeeInvitationTokens.invitedBy],
    references: [users.id],
  }),
}));

export const rolesRelations = relations(roles, ({ many }) => ({
  rolePermissions: many(rolePermissions),
  userRoles: many(userRoles),
}));

export const permissionsRelations = relations(permissions, ({ many }) => ({
  rolePermissions: many(rolePermissions),
}));

export const rolePermissionsRelations = relations(rolePermissions, ({ one }) => ({
  role: one(roles, { fields: [rolePermissions.roleId], references: [roles.id] }),
  permission: one(permissions, {
    fields: [rolePermissions.permissionId],
    references: [permissions.id],
  }),
}));

export const userRolesRelations = relations(userRoles, ({ one }) => ({
  user: one(users, {
    fields: [userRoles.userId],
    references: [users.id],
    relationName: 'userRoleOwner',
  }),
  role: one(roles, { fields: [userRoles.roleId], references: [roles.id] }),
  branch: one(branches, { fields: [userRoles.branchId], references: [branches.id] }),
  assignedByUser: one(users, {
    fields: [userRoles.assignedBy],
    references: [users.id],
    relationName: 'userRoleAssigner',
  }),
}));

export const branchesRelations = relations(branches, ({ one, many }) => ({
  manager: one(users, { fields: [branches.managerUserId], references: [users.id] }),
  settings: one(branchSettings, { fields: [branches.id], references: [branchSettings.branchId] }),
  employees: many(branchEmployees),
  cinemas: many(cinemas),
  screens: many(screens),
  movieBranches: many(movieBranches),
  showtimes: many(showtimes),
  bookings: many(bookings),
  tickets: many(tickets),
  ticketCheckins: many(ticketCheckins),
  posTerminals: many(posTerminals),
  cashierShifts: many(cashierShifts),
  posCashAdjustments: many(posCashAdjustments),
  posReceiptPrints: many(posReceiptPrints),
  cashReconciliations: many(cashReconciliations),
  pricingRules: many(ticketPricingRules),
  discounts: many(discounts),
  auditLogs: many(auditLogs),
  userRoles: many(userRoles),
}));

export const branchSettingsRelations = relations(branchSettings, ({ one }) => ({
  branch: one(branches, { fields: [branchSettings.branchId], references: [branches.id] }),
}));

export const branchEmployeesRelations = relations(branchEmployees, ({ one }) => ({
  user: one(users, { fields: [branchEmployees.userId], references: [users.id] }),
  branch: one(branches, { fields: [branchEmployees.branchId], references: [branches.id] }),
}));

export const cinemasRelations = relations(cinemas, ({ one, many }) => ({
  branch: one(branches, { fields: [cinemas.branchId], references: [branches.id] }),
  screens: many(screens),
}));

export const screensRelations = relations(screens, ({ one, many }) => ({
  branch: one(branches, { fields: [screens.branchId], references: [branches.id] }),
  cinema: one(cinemas, { fields: [screens.cinemaId], references: [cinemas.id] }),
  layoutVersions: many(screenLayoutVersions),
  publicationHistory: many(layoutPublicationHistory),
  showtimes: many(showtimes),
}));

export const seatCategoriesRelations = relations(seatCategories, ({ many }) => ({
  seats: many(seats),
  pricingRules: many(ticketPricingRules),
}));

export const screenLayoutVersionsRelations = relations(screenLayoutVersions, ({ one, many }) => ({
  screen: one(screens, { fields: [screenLayoutVersions.screenId], references: [screens.id] }),
  creator: one(users, {
    fields: [screenLayoutVersions.createdBy],
    references: [users.id],
    relationName: 'layoutCreator',
  }),
  publisher: one(users, {
    fields: [screenLayoutVersions.publishedBy],
    references: [users.id],
    relationName: 'layoutPublisher',
  }),
  sections: many(seatingSections),
  rows: many(seatRows),
  seats: many(seats),
  elements: many(layoutElements),
  publicationRecords: many(layoutPublicationHistory, { relationName: 'publishedVersion' }),
  showtimes: many(showtimes),
}));

export const layoutElementsRelations = relations(layoutElements, ({ one }) => ({
  layoutVersion: one(screenLayoutVersions, {
    fields: [layoutElements.layoutVersionId],
    references: [screenLayoutVersions.id],
  }),
}));

export const layoutPublicationHistoryRelations = relations(layoutPublicationHistory, ({ one }) => ({
  screen: one(screens, {
    fields: [layoutPublicationHistory.screenId],
    references: [screens.id],
  }),
  layoutVersion: one(screenLayoutVersions, {
    fields: [layoutPublicationHistory.layoutVersionId],
    references: [screenLayoutVersions.id],
    relationName: 'publishedVersion',
  }),
  previousVersion: one(screenLayoutVersions, {
    fields: [layoutPublicationHistory.previousVersionId],
    references: [screenLayoutVersions.id],
    relationName: 'previousPublishedVersion',
  }),
  publisher: one(users, {
    fields: [layoutPublicationHistory.publishedBy],
    references: [users.id],
  }),
}));

export const seatingSectionsRelations = relations(seatingSections, ({ one, many }) => ({
  layoutVersion: one(screenLayoutVersions, {
    fields: [seatingSections.layoutVersionId],
    references: [screenLayoutVersions.id],
  }),
  rows: many(seatRows),
  seats: many(seats),
}));

export const seatRowsRelations = relations(seatRows, ({ one, many }) => ({
  layoutVersion: one(screenLayoutVersions, {
    fields: [seatRows.layoutVersionId],
    references: [screenLayoutVersions.id],
  }),
  section: one(seatingSections, {
    fields: [seatRows.sectionId],
    references: [seatingSections.id],
  }),
  seats: many(seats),
}));

export const seatsRelations = relations(seats, ({ one, many }) => ({
  layoutVersion: one(screenLayoutVersions, {
    fields: [seats.layoutVersionId],
    references: [screenLayoutVersions.id],
  }),
  section: one(seatingSections, { fields: [seats.sectionId], references: [seatingSections.id] }),
  row: one(seatRows, { fields: [seats.rowId], references: [seatRows.id] }),
  category: one(seatCategories, { fields: [seats.categoryId], references: [seatCategories.id] }),
  showtimeSeats: many(showtimeSeats),
  seatHolds: many(seatHolds),
  bookingSeats: many(bookingSeats),
  tickets: many(tickets),
}));

export const genresRelations = relations(genres, ({ many }) => ({
  movieGenres: many(movieGenres),
}));

export const moviesRelations = relations(movies, ({ many }) => ({
  media: many(movieMedia),
  cast: many(movieCast),
  movieGenres: many(movieGenres),
  movieBranches: many(movieBranches),
  showtimes: many(showtimes),
}));

export const movieMediaRelations = relations(movieMedia, ({ one }) => ({
  movie: one(movies, { fields: [movieMedia.movieId], references: [movies.id] }),
}));

export const movieCastRelations = relations(movieCast, ({ one }) => ({
  movie: one(movies, { fields: [movieCast.movieId], references: [movies.id] }),
}));

export const movieGenresRelations = relations(movieGenres, ({ one }) => ({
  movie: one(movies, { fields: [movieGenres.movieId], references: [movies.id] }),
  genre: one(genres, { fields: [movieGenres.genreId], references: [genres.id] }),
}));

export const movieBranchesRelations = relations(movieBranches, ({ one }) => ({
  movie: one(movies, { fields: [movieBranches.movieId], references: [movies.id] }),
  branch: one(branches, { fields: [movieBranches.branchId], references: [branches.id] }),
}));

export const showtimesRelations = relations(showtimes, ({ one, many }) => ({
  movie: one(movies, { fields: [showtimes.movieId], references: [movies.id] }),
  branch: one(branches, { fields: [showtimes.branchId], references: [branches.id] }),
  screen: one(screens, { fields: [showtimes.screenId], references: [screens.id] }),
  layoutVersion: one(screenLayoutVersions, {
    fields: [showtimes.layoutVersionId],
    references: [screenLayoutVersions.id],
  }),
  showtimeSeats: many(showtimeSeats),
  seatHolds: many(seatHolds),
  bookings: many(bookings),
  bookingSeats: many(bookingSeats),
  tickets: many(tickets),
  pricingRules: many(ticketPricingRules),
}));

export const showtimeSeatsRelations = relations(showtimeSeats, ({ one, many }) => ({
  showtime: one(showtimes, { fields: [showtimeSeats.showtimeId], references: [showtimes.id] }),
  seat: one(seats, { fields: [showtimeSeats.seatId], references: [seats.id] }),
  booking: one(bookings, { fields: [showtimeSeats.bookingId], references: [bookings.id] }),
  seatHolds: many(seatHolds),
  bookingSeats: many(bookingSeats),
}));

export const seatHoldsRelations = relations(seatHolds, ({ one }) => ({
  showtime: one(showtimes, { fields: [seatHolds.showtimeId], references: [showtimes.id] }),
  seat: one(seats, { fields: [seatHolds.seatId], references: [seats.id] }),
  showtimeSeat: one(showtimeSeats, {
    fields: [seatHolds.showtimeSeatId],
    references: [showtimeSeats.id],
  }),
  customer: one(users, {
    fields: [seatHolds.customerId],
    references: [users.id],
    relationName: 'seatHoldCustomer',
  }),
  heldByEmployee: one(users, {
    fields: [seatHolds.heldByEmployeeId],
    references: [users.id],
    relationName: 'seatHoldEmployee',
  }),
  booking: one(bookings, { fields: [seatHolds.bookingId], references: [bookings.id] }),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  customer: one(users, {
    fields: [bookings.customerId],
    references: [users.id],
    relationName: 'bookingCustomer',
  }),
  soldByEmployee: one(users, {
    fields: [bookings.soldByEmployeeId],
    references: [users.id],
    relationName: 'bookingEmployee',
  }),
  branch: one(branches, { fields: [bookings.branchId], references: [branches.id] }),
  showtime: one(showtimes, { fields: [bookings.showtimeId], references: [showtimes.id] }),
  terminal: one(posTerminals, { fields: [bookings.terminalId], references: [posTerminals.id] }),
  cashierShift: one(cashierShifts, {
    fields: [bookings.cashierShiftId],
    references: [cashierShifts.id],
  }),
  bookingSeats: many(bookingSeats),
  statusHistory: many(bookingStatusHistory),
  payments: many(payments),
  refunds: many(refunds),
  tickets: many(tickets),
  bookingDiscounts: many(bookingDiscounts),
  allocatedShowtimeSeats: many(showtimeSeats),
  seatHolds: many(seatHolds),
  receiptPrints: many(posReceiptPrints),
}));

export const bookingSeatsRelations = relations(bookingSeats, ({ one }) => ({
  booking: one(bookings, { fields: [bookingSeats.bookingId], references: [bookings.id] }),
  showtime: one(showtimes, { fields: [bookingSeats.showtimeId], references: [showtimes.id] }),
  showtimeSeat: one(showtimeSeats, {
    fields: [bookingSeats.showtimeSeatId],
    references: [showtimeSeats.id],
  }),
  seat: one(seats, { fields: [bookingSeats.seatId], references: [seats.id] }),
  ticket: one(tickets, { fields: [bookingSeats.id], references: [tickets.bookingSeatId] }),
}));

export const bookingStatusHistoryRelations = relations(bookingStatusHistory, ({ one }) => ({
  booking: one(bookings, { fields: [bookingStatusHistory.bookingId], references: [bookings.id] }),
  changedBy: one(users, {
    fields: [bookingStatusHistory.changedByUserId],
    references: [users.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one, many }) => ({
  booking: one(bookings, { fields: [payments.bookingId], references: [bookings.id] }),
  cashierShift: one(cashierShifts, {
    fields: [payments.cashierShiftId],
    references: [cashierShifts.id],
  }),
  terminal: one(posTerminals, { fields: [payments.terminalId], references: [posTerminals.id] }),
  collectedByEmployee: one(users, {
    fields: [payments.collectedByEmployeeId],
    references: [users.id],
  }),
  transactions: many(paymentTransactions),
  refunds: many(refunds),
  webhookEvents: many(paymentWebhookEvents),
}));

export const paymentTransactionsRelations = relations(paymentTransactions, ({ one }) => ({
  payment: one(payments, { fields: [paymentTransactions.paymentId], references: [payments.id] }),
}));

export const paymentWebhookEventsRelations = relations(paymentWebhookEvents, ({ one }) => ({
  booking: one(bookings, {
    fields: [paymentWebhookEvents.bookingId],
    references: [bookings.id],
  }),
  payment: one(payments, {
    fields: [paymentWebhookEvents.paymentId],
    references: [payments.id],
  }),
}));

export const refundsRelations = relations(refunds, ({ one }) => ({
  payment: one(payments, { fields: [refunds.paymentId], references: [payments.id] }),
  booking: one(bookings, { fields: [refunds.bookingId], references: [bookings.id] }),
  processedBy: one(users, { fields: [refunds.processedByUserId], references: [users.id] }),
}));

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  booking: one(bookings, { fields: [tickets.bookingId], references: [bookings.id] }),
  bookingSeat: one(bookingSeats, {
    fields: [tickets.bookingSeatId],
    references: [bookingSeats.id],
  }),
  customer: one(users, {
    fields: [tickets.customerId],
    references: [users.id],
    relationName: 'ticketCustomer',
  }),
  checkedInByUser: one(users, {
    fields: [tickets.checkedInByUserId],
    references: [users.id],
    relationName: 'ticketCheckedInBy',
  }),
  checkedInTerminal: one(posTerminals, {
    fields: [tickets.checkedInTerminalId],
    references: [posTerminals.id],
  }),
  branch: one(branches, { fields: [tickets.branchId], references: [branches.id] }),
  showtime: one(showtimes, { fields: [tickets.showtimeId], references: [showtimes.id] }),
  seat: one(seats, { fields: [tickets.seatId], references: [seats.id] }),
  checkin: one(ticketCheckins, { fields: [tickets.id], references: [ticketCheckins.ticketId] }),
  statusHistory: many(ticketStatusHistory),
  scanLogs: many(ticketScanLogs),
}));

export const ticketCheckinsRelations = relations(ticketCheckins, ({ one }) => ({
  ticket: one(tickets, { fields: [ticketCheckins.ticketId], references: [tickets.id] }),
  branch: one(branches, { fields: [ticketCheckins.branchId], references: [branches.id] }),
  scannedByUser: one(users, { fields: [ticketCheckins.scannedBy], references: [users.id] }),
  terminal: one(posTerminals, {
    fields: [ticketCheckins.terminalId],
    references: [posTerminals.id],
  }),
}));

export const ticketStatusHistoryRelations = relations(ticketStatusHistory, ({ one }) => ({
  ticket: one(tickets, { fields: [ticketStatusHistory.ticketId], references: [tickets.id] }),
  branch: one(branches, { fields: [ticketStatusHistory.branchId], references: [branches.id] }),
  changedBy: one(users, { fields: [ticketStatusHistory.changedByUserId], references: [users.id] }),
}));

export const ticketScanLogsRelations = relations(ticketScanLogs, ({ one }) => ({
  ticket: one(tickets, { fields: [ticketScanLogs.ticketId], references: [tickets.id] }),
  booking: one(bookings, { fields: [ticketScanLogs.bookingId], references: [bookings.id] }),
  branch: one(branches, { fields: [ticketScanLogs.branchId], references: [branches.id] }),
  showtime: one(showtimes, { fields: [ticketScanLogs.showtimeId], references: [showtimes.id] }),
  scannedByUser: one(users, { fields: [ticketScanLogs.scannedByUserId], references: [users.id] }),
  terminal: one(posTerminals, {
    fields: [ticketScanLogs.terminalId],
    references: [posTerminals.id],
  }),
}));

export const posTerminalsRelations = relations(posTerminals, ({ one, many }) => ({
  branch: one(branches, { fields: [posTerminals.branchId], references: [branches.id] }),
  cashierShifts: many(cashierShifts),
  bookings: many(bookings),
  payments: many(payments),
  receiptPrints: many(posReceiptPrints),
  activityLogs: many(employeeActivityLogs),
}));

export const cashierShiftsRelations = relations(cashierShifts, ({ one, many }) => ({
  branch: one(branches, { fields: [cashierShifts.branchId], references: [branches.id] }),
  terminal: one(posTerminals, {
    fields: [cashierShifts.terminalId],
    references: [posTerminals.id],
  }),
  employee: one(users, {
    fields: [cashierShifts.employeeId],
    references: [users.id],
    relationName: 'cashierShiftEmployee',
  }),
  approvedByUser: one(users, {
    fields: [cashierShifts.approvedByUserId],
    references: [users.id],
    relationName: 'cashierShiftApprover',
  }),
  cashAdjustments: many(posCashAdjustments),
  bookings: many(bookings),
  payments: many(payments),
  reconciliation: one(cashReconciliations, {
    fields: [cashierShifts.id],
    references: [cashReconciliations.shiftId],
  }),
}));

export const posCashAdjustmentsRelations = relations(posCashAdjustments, ({ one }) => ({
  shift: one(cashierShifts, {
    fields: [posCashAdjustments.shiftId],
    references: [cashierShifts.id],
  }),
  branch: one(branches, { fields: [posCashAdjustments.branchId], references: [branches.id] }),
  createdByUser: one(users, {
    fields: [posCashAdjustments.createdByUserId],
    references: [users.id],
  }),
}));

export const posReceiptPrintsRelations = relations(posReceiptPrints, ({ one }) => ({
  booking: one(bookings, { fields: [posReceiptPrints.bookingId], references: [bookings.id] }),
  branch: one(branches, { fields: [posReceiptPrints.branchId], references: [branches.id] }),
  terminal: one(posTerminals, {
    fields: [posReceiptPrints.terminalId],
    references: [posTerminals.id],
  }),
  printedByUser: one(users, {
    fields: [posReceiptPrints.printedByUserId],
    references: [users.id],
  }),
}));

export const cashReconciliationsRelations = relations(cashReconciliations, ({ one }) => ({
  shift: one(cashierShifts, {
    fields: [cashReconciliations.shiftId],
    references: [cashierShifts.id],
  }),
  branch: one(branches, { fields: [cashReconciliations.branchId], references: [branches.id] }),
  reconciledByUser: one(users, {
    fields: [cashReconciliations.reconciledBy],
    references: [users.id],
  }),
}));

export const employeeActivityLogsRelations = relations(employeeActivityLogs, ({ one }) => ({
  branch: one(branches, { fields: [employeeActivityLogs.branchId], references: [branches.id] }),
  employee: one(users, {
    fields: [employeeActivityLogs.employeeUserId],
    references: [users.id],
  }),
  terminal: one(posTerminals, {
    fields: [employeeActivityLogs.terminalId],
    references: [posTerminals.id],
  }),
}));

export const ticketPricingRulesRelations = relations(ticketPricingRules, ({ one }) => ({
  branch: one(branches, { fields: [ticketPricingRules.branchId], references: [branches.id] }),
  showtime: one(showtimes, {
    fields: [ticketPricingRules.showtimeId],
    references: [showtimes.id],
  }),
  seatCategory: one(seatCategories, {
    fields: [ticketPricingRules.seatCategoryId],
    references: [seatCategories.id],
  }),
}));

export const discountsRelations = relations(discounts, ({ one, many }) => ({
  branch: one(branches, { fields: [discounts.branchId], references: [branches.id] }),
  movie: one(movies, { fields: [discounts.movieId], references: [movies.id] }),
  showtime: one(showtimes, { fields: [discounts.showtimeId], references: [showtimes.id] }),
  bookingDiscounts: many(bookingDiscounts),
}));

export const bookingDiscountsRelations = relations(bookingDiscounts, ({ one }) => ({
  booking: one(bookings, { fields: [bookingDiscounts.bookingId], references: [bookings.id] }),
  discount: one(discounts, { fields: [bookingDiscounts.discountId], references: [discounts.id] }),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  user: one(users, { fields: [notifications.userId], references: [users.id] }),
  branch: one(branches, { fields: [notifications.branchId], references: [branches.id] }),
}));

export const realtimeOutboxEventsRelations = relations(realtimeOutboxEvents, ({ one }) => ({
  branch: one(branches, { fields: [realtimeOutboxEvents.branchId], references: [branches.id] }),
  showtime: one(showtimes, {
    fields: [realtimeOutboxEvents.showtimeId],
    references: [showtimes.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  actor: one(users, { fields: [auditLogs.actorUserId], references: [users.id] }),
  branch: one(branches, { fields: [auditLogs.branchId], references: [branches.id] }),
}));

export const systemSettingsRelations = relations(systemSettings, ({ one }) => ({
  updatedByUser: one(users, { fields: [systemSettings.updatedBy], references: [users.id] }),
}));
