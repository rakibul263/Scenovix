'use client';

import { AuthPortal, RoleCode } from '@scenovix/shared';
import { useParams } from 'next/navigation';
import { Suspense } from 'react';

import { AuthGuard } from '@/components/auth/auth-guard';
import { SeatMapLoading } from '@/components/seat-map/seat-map-states';
import { SeatSelectionExperience } from '@/components/seat-map/seat-selection-experience';

export default function ShowtimeSeatsPage() {
  const params = useParams<{ showtimeId: string }>();

  return (
    <AuthGuard portal={AuthPortal.Customer} allowedRoles={[RoleCode.Customer]} preserveReturnUrl>
      <Suspense fallback={<SeatMapLoading />}>
        <SeatSelectionExperience showtimeId={params.showtimeId} />
      </Suspense>
    </AuthGuard>
  );
}
