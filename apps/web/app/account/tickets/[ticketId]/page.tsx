'use client';

import { AuthPortal, RoleCode } from '@scenovix/shared';
import { AlertCircle, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { AuthGuard } from '@/components/auth/auth-guard';
import { CustomerAccountShell } from '@/components/customer/customer-account-shell';
import { DigitalTicketCard } from '@/components/tickets/digital-ticket-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useCustomerTicketDetail } from '@/hooks/use-tickets';
import { ApiClientError } from '@/lib/api-client';

function CustomerTicketDetailContent() {
  const params = useParams<{ ticketId: string }>();
  const ticketId = typeof params?.ticketId === 'string' ? params.ticketId : '';
  const detailQuery = useCustomerTicketDetail(ticketId);
  const ticket = detailQuery.data;

  return (
    <CustomerAccountShell
      title={ticket ? `Ticket ${ticket.ticketNumber}` : 'Digital Ticket'}
      description="Single-use QR digital entry pass backed by real-time cinema verification."
    >
      <div className="space-y-5">
        <div className="no-print flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="xs" asChild>
            <Link href="/account/tickets">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to My Tickets
            </Link>
          </Button>
          {ticket ? (
            <Button type="button" variant="outline" size="xs" asChild>
              <Link href={`/account/bookings/${ticket.bookingId}`}>View Booking Receipt</Link>
            </Button>
          ) : null}
        </div>

        {detailQuery.isLoading ? (
          <div className="bg-muted/50 h-72 animate-pulse rounded-xl" />
        ) : detailQuery.isError || !ticket ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
              <AlertCircle className="text-primary h-8 w-8" aria-hidden="true" />
              <p className="font-semibold">Unable to Load Ticket</p>
              <p className="text-muted-foreground text-xs">
                {detailQuery.error instanceof ApiClientError
                  ? detailQuery.error.message
                  : 'Digital ticket does not exist or belongs to another account.'}
              </p>
            </CardContent>
          </Card>
        ) : (
          <DigitalTicketCard ticket={ticket} />
        )}
      </div>
    </CustomerAccountShell>
  );
}

export default function CustomerTicketDetailPage() {
  return (
    <AuthGuard portal={AuthPortal.Customer} allowedRoles={[RoleCode.Customer]} preserveReturnUrl>
      <CustomerTicketDetailContent />
    </AuthGuard>
  );
}
