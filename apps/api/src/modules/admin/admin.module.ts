import { Module } from '@nestjs/common';

import { AdminAuditModule } from './admin-audit/admin-audit.module';
import { AdminDashboardModule } from './admin-dashboard/admin-dashboard.module';
import { BranchManagementModule } from './branch-management/branch-management.module';
import { CastCrewModule } from './cast-crew/cast-crew.module';
import { CinemasModule } from './cinemas/cinemas.module';
import { EmployeeManagementModule } from './employee-management/employee-management.module';
import { GenresModule } from './genres/genres.module';
import { LayoutValidationModule } from './layout-validation/layout-validation.module';
import { MovieBranchesModule } from './movie-branches/movie-branches.module';
import { MovieMediaModule } from './movie-media/movie-media.module';
import { MoviesModule } from './movies/movies.module';
import { RoleManagementModule } from './role-management/role-management.module';
import { ScreensModule } from './screens/screens.module';
import { SeatCategoriesModule } from './seat-categories/seat-categories.module';
import { SeatLayoutsModule } from './seat-layouts/seat-layouts.module';
import { ShowtimeCalendarModule } from './showtime-calendar/showtime-calendar.module';
import { ShowtimesModule } from './showtimes/showtimes.module';
import { SystemSettingsModule } from './system-settings/system-settings.module';

@Module({
  imports: [
    AdminDashboardModule,
    BranchManagementModule,
    EmployeeManagementModule,
    RoleManagementModule,
    AdminAuditModule,
    SystemSettingsModule,
    CinemasModule,
    ScreensModule,
    SeatCategoriesModule,
    LayoutValidationModule,
    SeatLayoutsModule,
    GenresModule,
    MovieMediaModule,
    CastCrewModule,
    MovieBranchesModule,
    MoviesModule,
    ShowtimeCalendarModule,
    ShowtimesModule,
  ],
})
export class AdminModule {}
