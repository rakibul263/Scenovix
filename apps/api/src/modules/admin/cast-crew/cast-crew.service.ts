import { Injectable } from '@nestjs/common';
import { eq, movieCast, type ScenovixDatabase } from '@scenovix/database';
import type { CastCreditTypeValue } from '@scenovix/shared';

import { MovieMediaService } from '../movie-media/movie-media.service';

type DbTransaction = Parameters<Parameters<ScenovixDatabase['transaction']>[0]>[0];

export interface CastCrewEntryPayload {
  personName: string;
  creditType?: CastCreditTypeValue;
  roleType: string;
  characterName?: string;
  biography?: string;
  profileImageUrl?: string;
  billingOrder?: number;
}

@Injectable()
export class CastCrewService {
  constructor(private readonly movieMediaService: MovieMediaService) {}

  async replaceForMovie(
    tx: DbTransaction,
    movieId: string,
    entries: CastCrewEntryPayload[],
  ): Promise<void> {
    await tx.delete(movieCast).where(eq(movieCast.movieId, movieId));

    if (entries.length === 0) {
      return;
    }

    const rows = entries.map((entry, idx) => {
      const profileImageUrl = entry.profileImageUrl?.trim()
        ? entry.profileImageUrl.startsWith('/api/v1/public/media/')
          ? entry.profileImageUrl.trim()
          : this.movieMediaService.validateExternalUrl(entry.profileImageUrl, 'image')
        : null;

      return {
        movieId,
        personName: entry.personName.trim(),
        characterName: entry.characterName?.trim() || null,
        creditType: entry.creditType ?? 'CAST',
        roleType: entry.roleType.trim().toUpperCase(),
        biography: entry.biography?.trim() || null,
        billingOrder: entry.billingOrder ?? idx,
        profileImageUrl,
      };
    });

    await tx.insert(movieCast).values(rows);
  }
}
