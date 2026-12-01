'use client';

import type { CastCreditTypeValue, MovieCastInput } from '@scenovix/shared';
import { ArrowDown, ArrowUp, Plus, Trash2, Users } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

export interface CastCrewDraftItem {
  personName: string;
  creditType: CastCreditTypeValue;
  roleType: string;
  characterName: string;
  biography: string;
  profileImageUrl: string;
  billingOrder: number;
}

export function normalizeCastCrewDrafts(items: CastCrewDraftItem[]): MovieCastInput[] {
  return items
    .filter((item) => item.personName.trim().length > 0)
    .map((item, idx) => ({
      personName: item.personName.trim(),
      creditType: item.creditType,
      roleType: item.roleType.trim() || (item.creditType === 'CAST' ? 'ACTOR' : 'CREW'),
      characterName: item.creditType === 'CAST' ? item.characterName.trim() : '',
      biography: item.biography.trim(),
      profileImageUrl: item.profileImageUrl.trim(),
      billingOrder: Number.isFinite(item.billingOrder) ? item.billingOrder : idx,
    }));
}

export function CastCrewEditor({
  items,
  onChange,
}: {
  items: CastCrewDraftItem[];
  onChange: (next: CastCrewDraftItem[]) => void;
}) {
  const handleAdd = (creditType: CastCreditTypeValue) => {
    onChange([
      ...items,
      {
        personName: '',
        creditType,
        roleType: creditType === 'CAST' ? 'ACTOR' : 'PRODUCER',
        characterName: '',
        biography: '',
        profileImageUrl: '',
        billingOrder: items.length,
      },
    ]);
  };

  const handleUpdate = (index: number, patch: Partial<CastCrewDraftItem>) => {
    onChange(items.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  };

  const handleRemove = (index: number) => {
    const next = items
      .filter((_, idx) => idx !== index)
      .map((item, idx) => ({ ...item, billingOrder: idx }));
    onChange(next);
  };

  const handleMove = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= items.length) return;
    const copy = [...items];
    const [removed] = copy.splice(index, 1);
    copy.splice(target, 0, removed!);
    onChange(copy.map((item, idx) => ({ ...item, billingOrder: idx })));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          <Users className="text-primary h-4 w-4" />
          <span>Structured Cast & Crew ({items.length})</span>
        </div>
        <div className="flex gap-2">
          <Button type="button" size="xs" variant="outline" onClick={() => handleAdd('CAST')}>
            <Plus className="h-3.5 w-3.5" />
            Add Cast Member
          </Button>
          <Button type="button" size="xs" variant="outline" onClick={() => handleAdd('CREW')}>
            <Plus className="h-3.5 w-3.5" />
            Add Crew Member
          </Button>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="border-border/70 bg-muted/20 text-muted-foreground rounded-lg border border-dashed p-4 text-center text-xs">
          No cast or crew members added yet. Add structured credits rather than free-form text.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item, idx) => (
            <div
              key={`${idx}-${item.creditType}`}
              className="border-border/70 bg-background/60 space-y-3 rounded-lg border p-3.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
                  Credit #{idx + 1} · {item.creditType}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    disabled={idx === 0}
                    onClick={() => handleMove(idx, -1)}
                    aria-label="Move credit up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    disabled={idx === items.length - 1}
                    onClick={() => handleMove(idx, 1)}
                    aria-label="Move credit down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    size="icon-xs"
                    variant="ghost"
                    onClick={() => handleRemove(idx)}
                    aria-label="Remove credit"
                  >
                    <Trash2 className="text-destructive h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1">
                  <Label>Person Name</Label>
                  <Input
                    value={item.personName}
                    onChange={(e) => handleUpdate(idx, { personName: e.target.value })}
                    placeholder="e.g. Aria Chen"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Group</Label>
                  <select
                    aria-label={`Credit group ${idx + 1}`}
                    value={item.creditType}
                    onChange={(e) =>
                      handleUpdate(idx, {
                        creditType: e.target.value as CastCreditTypeValue,
                        roleType: e.target.value === 'CAST' ? 'ACTOR' : 'PRODUCER',
                      })
                    }
                    className="border-input bg-background h-9 w-full rounded-md border px-2.5 text-sm"
                  >
                    <option value="CAST">CAST</option>
                    <option value="CREW">CREW</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Role</Label>
                  <Input
                    value={item.roleType}
                    onChange={(e) => handleUpdate(idx, { roleType: e.target.value })}
                    placeholder={item.creditType === 'CAST' ? 'ACTOR' : 'DIRECTOR / WRITER'}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Character Name</Label>
                  <Input
                    value={item.characterName}
                    onChange={(e) => handleUpdate(idx, { characterName: e.target.value })}
                    disabled={item.creditType !== 'CAST'}
                    placeholder={item.creditType === 'CAST' ? 'Character name' : 'N/A for crew'}
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Profile Image URL (Optional HTTPS)</Label>
                  <Input
                    value={item.profileImageUrl}
                    onChange={(e) => handleUpdate(idx, { profileImageUrl: e.target.value })}
                    placeholder="https://..."
                  />
                </div>
                <div className="space-y-1">
                  <Label>Short Biography (Optional)</Label>
                  <Textarea
                    rows={1}
                    value={item.biography}
                    onChange={(e) => handleUpdate(idx, { biography: e.target.value })}
                    placeholder="Brief credits or notes..."
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
