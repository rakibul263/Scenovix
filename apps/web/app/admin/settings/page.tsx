'use client';

import type { UpdateSystemSettingsInput } from '@scenovix/shared';
import { Loader2, Mail, Save, ShieldCheck } from 'lucide-react';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { formatDateTime } from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { useAdminSettings, useUpdateAdminSettings } from '@/hooks/use-admin';
import { ApiClientError } from '@/lib/api-client';

const INITIAL_SETTINGS_FORM: UpdateSystemSettingsInput = {
  general: {
    platformName: 'Scenovix',
    platformLogoUrl: '',
    defaultTimezone: 'Asia/Dhaka',
    defaultCurrency: 'USD',
    defaultLanguage: 'en',
  },
  regional: {
    country: 'Bangladesh',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '24h',
    currencyDisplayFormat: '$0,0.00',
  },
  platform: {
    maintenanceMode: false,
    customerRegistrationEnabled: true,
    defaultHoldDurationSeconds: 300,
    maxSeatsPerBooking: 10,
  },
  notifications: {
    emailEnabled: true,
    bookingConfirmationEnabled: true,
    employeeInviteEnabled: true,
  },
};

export default function AdminSystemSettingsPage() {
  const { toast } = useToast();
  const settingsQuery = useAdminSettings();
  const updateSettingsMutation = useUpdateAdminSettings();

  const [draft, setDraft] = useState<UpdateSystemSettingsInput | null>(null);

  const serverForm: UpdateSystemSettingsInput = settingsQuery.data
    ? {
        general: settingsQuery.data.general,
        regional: settingsQuery.data.regional,
        platform: settingsQuery.data.platform,
        notifications: {
          emailEnabled: settingsQuery.data.notifications.emailEnabled,
          bookingConfirmationEnabled: settingsQuery.data.notifications.bookingConfirmationEnabled,
          employeeInviteEnabled: settingsQuery.data.notifications.employeeInviteEnabled,
        },
      }
    : INITIAL_SETTINGS_FORM;

  const form = draft ?? serverForm;
  const setForm = (updater: (prev: UpdateSystemSettingsInput) => UpdateSystemSettingsInput) => {
    setDraft((prevDraft) => updater(prevDraft ?? serverForm));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateSettingsMutation.mutateAsync({
        ...form,
        general: {
          ...form.general,
          defaultCurrency: form.general.defaultCurrency.trim().toUpperCase(),
        },
      });
      toast({
        title: 'System settings saved',
        description: 'Global platform preferences updated and audited.',
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Save failed',
        description: error instanceof ApiClientError ? error.message : 'Unable to save settings.',
        variant: 'error',
      });
    }
  };

  return (
    <AdminShell
      title="System Settings"
      subtitle="Manage global non-secret platform defaults, regional formatting, and operational switches."
    >
      {settingsQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading system settings...</span>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
          <div className="border-border/70 bg-card/70 flex items-center justify-between gap-4 rounded-xl border p-4 text-xs">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>
                Environment secrets (JWT keys, database URLs, SMTP passwords) remain protected in
                server environment configuration and are never stored here.
              </span>
            </div>
            <span className="text-muted-foreground shrink-0">
              Updated: {formatDateTime(settingsQuery.data?.updatedAt)}
            </span>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">General Settings</CardTitle>
              <CardDescription>Platform branding and default locale.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="set-platform-name">Platform Name</Label>
                <Input
                  id="set-platform-name"
                  value={form.general.platformName}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      general: { ...prev.general, platformName: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-platform-logo">Platform Logo URL</Label>
                <Input
                  id="set-platform-logo"
                  value={form.general.platformLogoUrl ?? ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      general: { ...prev.general, platformLogoUrl: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-timezone">Default Timezone</Label>
                <Input
                  id="set-timezone"
                  value={form.general.defaultTimezone}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      general: { ...prev.general, defaultTimezone: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="set-currency">Currency</Label>
                  <Input
                    id="set-currency"
                    maxLength={3}
                    className="font-mono uppercase"
                    value={form.general.defaultCurrency}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        general: { ...prev.general, defaultCurrency: e.target.value },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="set-language">Language</Label>
                  <Input
                    id="set-language"
                    value={form.general.defaultLanguage}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        general: { ...prev.general, defaultLanguage: e.target.value },
                      }))
                    }
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Regional &amp; Operational Policies</CardTitle>
              <CardDescription>Default display formats and reservation limits.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="set-country">Primary Country</Label>
                <Input
                  id="set-country"
                  value={form.regional.country}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      regional: { ...prev.regional, country: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-date-format">Date Format</Label>
                <Input
                  id="set-date-format"
                  value={form.regional.dateFormat}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      regional: { ...prev.regional, dateFormat: e.target.value },
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-time-format">Time Format</Label>
                <Select
                  id="set-time-format"
                  value={form.regional.timeFormat}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      regional: {
                        ...prev.regional,
                        timeFormat: e.target.value as '12h' | '24h',
                      },
                    }))
                  }
                >
                  <option value="24h">24-hour</option>
                  <option value="12h">12-hour</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-currency-fmt">Currency Format</Label>
                <Input
                  id="set-currency-fmt"
                  value={form.regional.currencyDisplayFormat}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      regional: { ...prev.regional, currencyDisplayFormat: e.target.value },
                    }))
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="set-hold-seconds">Default Hold Duration (sec)</Label>
                <Input
                  id="set-hold-seconds"
                  type="number"
                  min={60}
                  max={3600}
                  value={form.platform.defaultHoldDurationSeconds}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      platform: {
                        ...prev.platform,
                        defaultHoldDurationSeconds: Number(e.target.value) || 300,
                      },
                    }))
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="set-max-seats">Max Seats Per Booking</Label>
                <Input
                  id="set-max-seats"
                  type="number"
                  min={1}
                  max={30}
                  value={form.platform.maxSeatsPerBooking}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      platform: {
                        ...prev.platform,
                        maxSeatsPerBooking: Number(e.target.value) || 10,
                      },
                    }))
                  }
                />
              </div>

              <label className="border-border/70 flex items-center gap-3 rounded-lg border p-3 sm:col-span-2 lg:col-span-1">
                <input
                  type="checkbox"
                  checked={form.platform.maintenanceMode}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      platform: { ...prev.platform, maintenanceMode: e.target.checked },
                    }))
                  }
                  className="accent-primary h-4 w-4"
                />
                <span className="text-sm font-medium">Maintenance Mode</span>
              </label>

              <label className="border-border/70 flex items-center gap-3 rounded-lg border p-3 sm:col-span-2 lg:col-span-1">
                <input
                  type="checkbox"
                  checked={form.platform.customerRegistrationEnabled}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      platform: {
                        ...prev.platform,
                        customerRegistrationEnabled: e.target.checked,
                      },
                    }))
                  }
                  className="accent-primary h-4 w-4"
                />
                <span className="text-sm font-medium">Customer Registration</span>
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Mail className="h-4 w-4" />
                  Notification Switches
                </CardTitle>
                <CardDescription>
                  Control email behavior without exposing SMTP credentials.
                </CardDescription>
              </div>
              <Badge
                variant={
                  settingsQuery.data?.notifications.providerConfigured ? 'default' : 'outline'
                }
              >
                SMTP: {settingsQuery.data?.notifications.providerStatus ?? 'NOT_CONFIGURED'}
              </Badge>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-3">
              <label className="border-border/70 flex items-center gap-3 rounded-lg border p-3">
                <input
                  type="checkbox"
                  checked={form.notifications.emailEnabled}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      notifications: { ...prev.notifications, emailEnabled: e.target.checked },
                    }))
                  }
                  className="accent-primary h-4 w-4"
                />
                <span className="text-sm">Global Email Enabled</span>
              </label>
              <label className="border-border/70 flex items-center gap-3 rounded-lg border p-3">
                <input
                  type="checkbox"
                  checked={form.notifications.bookingConfirmationEnabled}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      notifications: {
                        ...prev.notifications,
                        bookingConfirmationEnabled: e.target.checked,
                      },
                    }))
                  }
                  className="accent-primary h-4 w-4"
                />
                <span className="text-sm">Booking Confirmations</span>
              </label>
              <label className="border-border/70 flex items-center gap-3 rounded-lg border p-3">
                <input
                  type="checkbox"
                  checked={form.notifications.employeeInviteEnabled}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      notifications: {
                        ...prev.notifications,
                        employeeInviteEnabled: e.target.checked,
                      },
                    }))
                  }
                  className="accent-primary h-4 w-4"
                />
                <span className="text-sm">Employee Invitations</span>
              </label>
            </CardContent>
          </Card>

          <div className="flex justify-end">
            <Button type="submit" disabled={updateSettingsMutation.isPending}>
              <Save className="h-4 w-4" />
              {updateSettingsMutation.isPending ? 'Saving Settings...' : 'Save Settings'}
            </Button>
          </div>
        </form>
      )}
    </AdminShell>
  );
}
