'use client';

import { AuthPortal, RoleCode } from '@scenovix/shared';
import { useParams } from 'next/navigation';

import { AuthGuard } from '@/components/auth/auth-guard';
import { BookingCheckoutExperience } from '@/components/checkout/booking-checkout-experience';

export default function CustomerCheckoutPage() {
  const params = useParams<{ bookingId: string }>();
  const bookingId = typeof params?.bookingId === 'string' ? params.bookingId : '';

  return (
    <AuthGuard portal={AuthPortal.Customer} allowedRoles={[RoleCode.Customer]} preserveReturnUrl>
      <BookingCheckoutExperience bookingId={bookingId} />
    </AuthGuard>
  );
}
