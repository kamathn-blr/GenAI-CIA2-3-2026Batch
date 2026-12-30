"use client";

import * as React from "react";
import { ErrorState, SuccessBanner } from "@/components/shared/state-views";
import { Button } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";
import {
  SAMPLE_PROFILE_PRESETS,
  type SampleProfilePreset,
} from "@/lib/demo/sample-presets";
import {
  COMMON_TIMEZONES,
  SUPPORTED_CURRENCIES,
  updateProfileSchema,
} from "@/lib/validation/auth";
import type { Profile } from "@/types/database";

export interface ProfileSettingsFormProps {
  email: string | null;
  initialProfile: Profile;
}

export function ProfileSettingsForm({
  email,
  initialProfile,
}: ProfileSettingsFormProps) {
  const { pushToast } = useToast();
  const [displayName, setDisplayName] = React.useState(
    initialProfile.display_name ?? "",
  );
  const [preferredCurrency, setPreferredCurrency] = React.useState(
    initialProfile.preferred_currency,
  );
  const [timezone, setTimezone] = React.useState(initialProfile.timezone);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);

  const timezoneOptions = React.useMemo(() => {
    const set = new Set<string>(COMMON_TIMEZONES);
    if (timezone) {
      set.add(timezone);
    }
    return Array.from(set);
  }, [timezone]);

  const currencyOptions = React.useMemo(() => {
    const set = new Set<string>(SUPPORTED_CURRENCIES);
    if (preferredCurrency) {
      set.add(preferredCurrency);
    }
    return Array.from(set);
  }, [preferredCurrency]);

  function applySampleProfile(preset: SampleProfilePreset) {
    setError(null);
    setSuccess(null);
    setDisplayName(preset.display_name);
    setPreferredCurrency(preset.preferred_currency);
    setTimezone(preset.timezone);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    const parsed = updateProfileSchema.safeParse({
      display_name: displayName,
      preferred_currency: preferredCurrency,
      timezone,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Invalid profile values.");
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/v1/profile", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(parsed.data),
      });

      const payload = (await response.json()) as {
        profile?: Profile;
        error?: { message?: string };
      };

      if (!response.ok || !payload.profile) {
        const message = payload.error?.message ?? "Unable to save settings.";
        setError(message);
        pushToast({
          title: "Could not save preferences",
          description: message,
          tone: "error",
        });
        return;
      }

      setDisplayName(payload.profile.display_name ?? "");
      setPreferredCurrency(payload.profile.preferred_currency);
      setTimezone(payload.profile.timezone);
      setSuccess("Profile preferences saved.");
      pushToast({
        title: "Preferences updated",
        description: `Currency set to ${payload.profile.preferred_currency} (${payload.profile.timezone}).`,
        tone: "success",
      });
    } catch {
      const message =
        "Network error while saving preferences. Please try again.";
      setError(message);
      pushToast({
        title: "Network error",
        description: message,
        tone: "error",
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error ? (
        <ErrorState title="Could not save settings" description={error} />
      ) : null}

      {success ? <SuccessBanner title={success} /> : null}

      <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--ww-surface-elevated)] p-3">
        <p className="text-xs font-medium text-[var(--ww-text-muted)]">
          Quick-fill sample region profiles:
        </p>
        <div className="flex flex-wrap gap-2">
          {SAMPLE_PROFILE_PRESETS.map((preset) => (
            <Button
              key={preset.id}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => applySampleProfile(preset)}
              disabled={pending}
            >
              {preset.label}
            </Button>
          ))}
        </div>
      </div>

      <FormField id="settings-email" label="Account email">
        <Input type="email" value={email ?? ""} readOnly disabled />
      </FormField>

      <FormField
        id="settings-display-name"
        label="Display name"
        optionalLabel="Optional"
      >
        <Input
          name="display_name"
          type="text"
          maxLength={80}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          disabled={pending}
          placeholder="How you appear in WattWise"
        />
      </FormField>

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="settings-currency"
          label="Preferred display currency"
          hint="Bills and tariffs always store currency explicitly."
        >
          <Select
            name="preferred_currency"
            value={preferredCurrency}
            onChange={(e) => setPreferredCurrency(e.target.value)}
            disabled={pending}
          >
            {currencyOptions.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField id="settings-timezone" label="Timezone">
          <Select
            name="timezone"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            disabled={pending}
          >
            {timezoneOptions.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </Select>
        </FormField>
      </div>

      <div className="flex justify-end">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving..." : "Save preferences"}
        </Button>
      </div>
    </form>
  );
}
