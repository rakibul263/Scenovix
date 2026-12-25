'use client';

import {
  type AdminMovieDetailDto,
  AGE_RATING_VALUES,
  createMovieSchema,
  type MovieMediaInput,
  type MovieMediaStorageProviderValue,
} from '@scenovix/shared';
import { Film, ImagePlus, Plus, Save, Trash2, Upload } from 'lucide-react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import {
  useAdminGenres,
  useCreateMovie,
  useUpdateMovie,
  useUploadMovieMedia,
} from '@/hooks/use-movies-showtimes';

import {
  type CastCrewDraftItem,
  CastCrewEditor,
  normalizeCastCrewDrafts,
} from './cast-crew-editor';
import { MoviePoster } from './movie-poster';

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function splitCommaList(value: string): string[] {
  return Array.from(
    new Set(
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  );
}

export function MovieForm({ initialMovie }: { initialMovie?: AdminMovieDetailDto }) {
  const router = useRouter();
  const { toast } = useToast();
  const isEditing = Boolean(initialMovie);

  const genresQuery = useAdminGenres({ limit: 100, status: 'active' });
  const createMovie = useCreateMovie();
  const updateMovie = useUpdateMovie(initialMovie?.id ?? '');
  const uploadMutation = useUploadMovieMedia();

  const initialPoster = initialMovie?.media.find((m) => m.mediaType === 'POSTER');
  const initialBackdrop = initialMovie?.media.find(
    (m) => m.mediaType === 'BACKDROP' || m.mediaType === 'BANNER',
  );
  const initialTrailer = initialMovie?.media.find((m) => m.mediaType === 'TRAILER');
  const initialGallery = initialMovie?.media.filter(
    (m) => m.mediaType === 'GALLERY' || m.mediaType === 'STILL',
  );

  const [title, setTitle] = useState(initialMovie?.title ?? '');
  const [originalTitle, setOriginalTitle] = useState(initialMovie?.originalTitle ?? '');
  const [slug, setSlug] = useState(initialMovie?.slug ?? '');
  const [slugManual, setSlugManual] = useState(Boolean(initialMovie));
  const [description, setDescription] = useState(initialMovie?.description ?? '');
  const [fullSynopsis, setFullSynopsis] = useState(initialMovie?.fullSynopsis ?? '');
  const [durationMinutes, setDurationMinutes] = useState(
    String(initialMovie?.durationMinutes ?? 120),
  );
  const [releaseDate, setReleaseDate] = useState(initialMovie?.releaseDate ?? '');
  const [endDate, setEndDate] = useState(initialMovie?.endDate ?? '');
  const [language, setLanguage] = useState(initialMovie?.language ?? 'English');
  const [audioLanguagesText, setAudioLanguagesText] = useState(
    (initialMovie?.audioLanguages ?? ['English']).join(', '),
  );
  const [subtitleLanguagesText, setSubtitleLanguagesText] = useState(
    (initialMovie?.subtitleLanguages ?? []).join(', '),
  );
  const [productionCountry, setProductionCountry] = useState(initialMovie?.productionCountry ?? '');
  const [ageRating, setAgeRating] = useState(initialMovie?.ageRating ?? 'PG-13');
  const [customAgeRating, setCustomAgeRating] = useState(
    initialMovie?.ageRating &&
      !(AGE_RATING_VALUES as readonly string[]).includes(initialMovie.ageRating)
      ? initialMovie.ageRating
      : '',
  );
  const [ageRatingSystem, setAgeRatingSystem] = useState(initialMovie?.ageRatingSystem ?? 'MPAA');
  const [director, setDirector] = useState(initialMovie?.director ?? '');
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED' | 'COMING_SOON' | 'NOW_SHOWING'>(
    initialMovie &&
      ['DRAFT', 'PUBLISHED', 'COMING_SOON', 'NOW_SHOWING'].includes(initialMovie.status)
      ? (initialMovie.status as 'DRAFT' | 'PUBLISHED' | 'COMING_SOON' | 'NOW_SHOWING')
      : 'DRAFT',
  );
  const [selectedGenreIds, setSelectedGenreIds] = useState<string[]>(
    initialMovie?.genres.map((g) => g.id) ?? [],
  );

  // Media fields
  const [posterUrl, setPosterUrl] = useState(initialPoster?.url ?? '');
  const [posterStorageProvider, setPosterStorageProvider] =
    useState<MovieMediaStorageProviderValue>(initialPoster?.storageProvider ?? 'EXTERNAL_URL');
  const [posterStorageKey, setPosterStorageKey] = useState(initialPoster?.storageKey ?? '');

  const [backdropUrl, setBackdropUrl] = useState(initialBackdrop?.url ?? '');
  const [backdropStorageProvider, setBackdropStorageProvider] =
    useState<MovieMediaStorageProviderValue>(initialBackdrop?.storageProvider ?? 'EXTERNAL_URL');
  const [backdropStorageKey, setBackdropStorageKey] = useState(initialBackdrop?.storageKey ?? '');

  const [trailerUrl, setTrailerUrl] = useState(initialTrailer?.url ?? '');
  const [galleryUrls, setGalleryUrls] = useState<string[]>(initialGallery?.map((g) => g.url) ?? []);
  const [newGalleryUrl, setNewGalleryUrl] = useState('');

  // Cast & Crew
  const [castItems, setCastItems] = useState<CastCrewDraftItem[]>(
    initialMovie?.castAndCrew.map((c) => ({
      personName: c.personName,
      creditType: c.creditType,
      roleType: c.roleType,
      characterName: c.characterName ?? '',
      biography: c.biography ?? '',
      profileImageUrl: c.profileImageUrl ?? '',
      billingOrder: c.billingOrder,
    })) ?? [],
  );

  const handleUploadAsset = async (file: File | undefined, target: 'poster' | 'backdrop') => {
    if (!file) return;
    try {
      const uploaded = await uploadMutation.mutateAsync(file);
      if (target === 'poster') {
        setPosterUrl(uploaded.url);
        setPosterStorageProvider(uploaded.storageProvider);
        setPosterStorageKey(uploaded.storageKey);
      } else {
        setBackdropUrl(uploaded.url);
        setBackdropStorageProvider(uploaded.storageProvider);
        setBackdropStorageKey(uploaded.storageKey);
      }
      toast({
        variant: 'success',
        title: `${target === 'poster' ? 'Poster' : 'Banner / Backdrop'} uploaded`,
        description: `${uploaded.storageProvider === 'CLOUDINARY' ? 'Uploaded to Cloudinary' : 'Stored safely'} (${Math.round(uploaded.fileSizeBytes / 1024)} KB).`,
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Upload rejected',
        description: error instanceof Error ? error.message : 'Unable to upload image.',
      });
    }
  };

  const toggleGenre = (genreId: string) => {
    setSelectedGenreIds((prev) =>
      prev.includes(genreId) ? prev.filter((id) => id !== genreId) : [...prev, genreId],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const effectiveAgeRating =
      ageRating === 'CUSTOM' ? customAgeRating.trim() || 'CUSTOM' : ageRating;

    const media: MovieMediaInput[] = [];
    if (posterUrl.trim()) {
      media.push({
        mediaType: 'POSTER',
        url: posterUrl.trim(),
        storageProvider: posterStorageProvider,
        storageKey:
          posterStorageProvider === 'LOCAL_MANAGED' || posterStorageProvider === 'CLOUDINARY'
            ? posterStorageKey
            : undefined,
        altText: `${title.trim() || 'Movie'} poster`,
        displayOrder: 0,
        isPrimary: true,
      });
    }
    if (backdropUrl.trim()) {
      media.push({
        mediaType: initialBackdrop?.mediaType === 'BANNER' ? 'BANNER' : 'BACKDROP',
        url: backdropUrl.trim(),
        storageProvider: backdropStorageProvider,
        storageKey:
          backdropStorageProvider === 'LOCAL_MANAGED' || backdropStorageProvider === 'CLOUDINARY'
            ? backdropStorageKey
            : undefined,
        altText: `${title.trim() || 'Movie'} banner`,
        displayOrder: 1,
        isPrimary: true,
      });
    }
    if (trailerUrl.trim()) {
      media.push({
        mediaType: 'TRAILER',
        url: trailerUrl.trim(),
        storageProvider: 'EXTERNAL_URL',
        altText: `${title.trim() || 'Movie'} trailer`,
        displayOrder: 2,
        isPrimary: true,
      });
    }
    galleryUrls.forEach((url, idx) => {
      if (url.trim()) {
        media.push({
          mediaType: 'GALLERY',
          url: url.trim(),
          storageProvider: 'EXTERNAL_URL',
          displayOrder: idx + 3,
          isPrimary: false,
        });
      }
    });

    const payloadCandidate = {
      title: title.trim(),
      originalTitle: originalTitle.trim(),
      slug: slug.trim().toLowerCase(),
      description: description.trim(),
      fullSynopsis: fullSynopsis.trim(),
      durationMinutes: Number(durationMinutes),
      releaseDate: releaseDate.trim(),
      endDate: endDate.trim(),
      language: language.trim(),
      audioLanguages: splitCommaList(audioLanguagesText),
      subtitleLanguages: splitCommaList(subtitleLanguagesText),
      productionCountry: productionCountry.trim(),
      ageRating: effectiveAgeRating,
      ageRatingSystem: ageRatingSystem.trim(),
      director: director.trim(),
      status,
      genreIds: selectedGenreIds,
      media,
      castAndCrew: normalizeCastCrewDrafts(castItems),
    };

    const parsed = createMovieSchema.safeParse(payloadCandidate);
    if (!parsed.success) {
      toast({
        variant: 'error',
        title: 'Validation error',
        description: parsed.error.issues[0]?.message ?? 'Review highlighted movie fields.',
      });
      return;
    }

    try {
      if (isEditing && initialMovie) {
        const { status: _omitStatus, ...updatePayload } = parsed.data;
        void _omitStatus;
        await updateMovie.mutateAsync(updatePayload);
        toast({
          variant: 'success',
          title: 'Movie updated',
          description: `${parsed.data.title} metadata has been saved.`,
        });
        router.push(`/admin/movies/${initialMovie.id}`);
      } else {
        const created = await createMovie.mutateAsync(parsed.data);
        toast({
          variant: 'success',
          title: 'Movie created',
          description: `${created.title} has been added to the catalogue.`,
        });
        router.push(`/admin/movies/${created.id}`);
      }
    } catch (error) {
      toast({
        variant: 'error',
        title: isEditing ? 'Update failed' : 'Creation failed',
        description: error instanceof Error ? error.message : 'Unable to save movie.',
      });
    }
  };

  const genres = genresQuery.data?.items ?? [];

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Film className="text-primary h-4 w-4" />
            Core Movie Information
          </CardTitle>
          <CardDescription>
            Define release metadata, runtime (used for showtime end-time calculation), rating
            system, and localized audio/subtitle support.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="movie-title">Movie Title</Label>
              <Input
                id="movie-title"
                value={title}
                onChange={(e) => {
                  const val = e.target.value;
                  setTitle(val);
                  if (!slugManual) {
                    setSlug(toSlug(val));
                  }
                }}
                placeholder="e.g. Solaris Echo"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="movie-original-title">Original Title (Optional)</Label>
              <Input
                id="movie-original-title"
                value={originalTitle}
                onChange={(e) => setOriginalTitle(e.target.value)}
                placeholder="Original regional title"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="movie-slug">Unique Slug</Label>
              <Input
                id="movie-slug"
                value={slug}
                onChange={(e) => {
                  setSlugManual(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="e.g. solaris-echo"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="movie-duration">Duration (Minutes)</Label>
              <Input
                id="movie-duration"
                type="number"
                min={1}
                max={600}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="movie-release-date">Release Date</Label>
              <Input
                id="movie-release-date"
                type="date"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="movie-end-date">End Date (Optional)</Label>
              <Input
                id="movie-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="movie-language">Primary Language</Label>
              <Input
                id="movie-language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="e.g. English"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="movie-country">Production Country</Label>
              <Input
                id="movie-country"
                value={productionCountry}
                onChange={(e) => setProductionCountry(e.target.value)}
                placeholder="e.g. United States"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="movie-director">Director</Label>
              <Input
                id="movie-director"
                value={director}
                onChange={(e) => setDirector(e.target.value)}
                placeholder="e.g. Elena Vance"
              />
            </div>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="movie-age-rating">Age Rating</Label>
              <select
                id="movie-age-rating"
                value={
                  (AGE_RATING_VALUES as readonly string[]).includes(ageRating)
                    ? ageRating
                    : 'CUSTOM'
                }
                onChange={(e) => setAgeRating(e.target.value)}
                className="border-input bg-background h-9 w-full rounded-md border px-2.5 text-sm"
              >
                {AGE_RATING_VALUES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            {ageRating === 'CUSTOM' ? (
              <div className="space-y-1.5">
                <Label htmlFor="movie-custom-age-rating">Custom Age Rating</Label>
                <Input
                  id="movie-custom-age-rating"
                  value={customAgeRating}
                  onChange={(e) => setCustomAgeRating(e.target.value)}
                  placeholder="e.g. 15A / M18"
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="movie-rating-system">Rating System / Region</Label>
              <Input
                id="movie-rating-system"
                value={ageRatingSystem}
                onChange={(e) => setAgeRatingSystem(e.target.value)}
                placeholder="e.g. MPAA, BBFC, CBFC"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="movie-audio-langs">Audio Languages (comma-separated)</Label>
              <Input
                id="movie-audio-langs"
                value={audioLanguagesText}
                onChange={(e) => setAudioLanguagesText(e.target.value)}
                placeholder="English, Spanish"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="movie-subtitle-langs">Subtitle Languages (comma-separated)</Label>
              <Input
                id="movie-subtitle-langs"
                value={subtitleLanguagesText}
                onChange={(e) => setSubtitleLanguagesText(e.target.value)}
                placeholder="English, Arabic, French"
              />
            </div>
          </div>

          {!isEditing ? (
            <div className="max-w-xs space-y-1.5">
              <Label htmlFor="movie-initial-status">Initial Publication Status</Label>
              <select
                id="movie-initial-status"
                value={status}
                onChange={(e) =>
                  setStatus(e.target.value as 'DRAFT' | 'PUBLISHED' | 'COMING_SOON' | 'NOW_SHOWING')
                }
                className="border-input bg-background h-9 w-full rounded-md border px-2.5 text-sm"
              >
                <option value="DRAFT">DRAFT</option>
                <option value="PUBLISHED">PUBLISHED</option>
                <option value="COMING_SOON">COMING_SOON</option>
                <option value="NOW_SHOWING">NOW_SHOWING</option>
              </select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="movie-short-description">Short Description</Label>
            <Textarea
              id="movie-short-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Concise catalogue tagline or summary..."
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="movie-synopsis">Full Synopsis</Label>
            <Textarea
              id="movie-synopsis"
              rows={4}
              value={fullSynopsis}
              onChange={(e) => setFullSynopsis(e.target.value)}
              placeholder="Complete storyline shown on customer movie details pages..."
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Genres</CardTitle>
          <CardDescription>
            Assign one or more active genres from the metadata directory.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {genres.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No active genres available yet. Create genres first under Admin → Genres.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {genres.map((genre) => {
                const selected = selectedGenreIds.includes(genre.id);
                return (
                  <Button
                    key={genre.id}
                    type="button"
                    size="sm"
                    variant={selected ? 'default' : 'outline'}
                    onClick={() => toggleGenre(genre.id)}
                  >
                    {genre.name}
                  </Button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ImagePlus className="text-primary h-4 w-4" />
            Movie Media Assets & Trailer
          </CardTitle>
          <CardDescription>
            Upload validated images (JPEG, PNG, WebP, AVIF up to 5 MB) or link verified HTTPS media
            and trailer URLs.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="grid gap-6 md:grid-cols-[120px_1fr]">
            <MoviePoster
              src={posterUrl}
              alt={title || 'Movie poster preview'}
              className="h-44 w-28"
            />
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="movie-poster-url">Poster URL (HTTPS CDN or Managed Upload)</Label>
                <div className="flex flex-wrap gap-2">
                  <Input
                    id="movie-poster-url"
                    value={posterUrl}
                    onChange={(e) => {
                      setPosterUrl(e.target.value);
                      setPosterStorageProvider('EXTERNAL_URL');
                      setPosterStorageKey('');
                    }}
                    placeholder="https://cdn.example.com/posters/movie.jpg"
                    className="min-w-60 flex-1"
                  />
                  <label className="border-input bg-background hover:bg-accent inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-xs font-medium">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadMutation.isPending ? 'Uploading...' : 'Upload Poster'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      className="sr-only"
                      onChange={(e) => void handleUploadAsset(e.target.files?.[0], 'poster')}
                    />
                  </label>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="movie-backdrop-url">
                  Banner / Backdrop Image URL (Cloudinary Upload or HTTPS CDN)
                </Label>
                <div className="flex flex-wrap gap-2">
                  <Input
                    id="movie-backdrop-url"
                    value={backdropUrl}
                    onChange={(e) => {
                      setBackdropUrl(e.target.value);
                      setBackdropStorageProvider('EXTERNAL_URL');
                      setBackdropStorageKey('');
                    }}
                    placeholder="https://res.cloudinary.com/.../banner.jpg"
                    className="min-w-60 flex-1"
                  />
                  <label className="border-input bg-background hover:bg-accent inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border px-3 text-xs font-medium">
                    <Upload className="h-3.5 w-3.5" />
                    <span>{uploadMutation.isPending ? 'Uploading...' : 'Upload Banner'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,image/avif"
                      className="sr-only"
                      onChange={(e) => void handleUploadAsset(e.target.files?.[0], 'backdrop')}
                    />
                  </label>
                </div>
                {backdropUrl ? (
                  <Image
                    src={backdropUrl}
                    alt="Movie banner preview"
                    width={480}
                    height={160}
                    unoptimized
                    className="border-border/70 mt-2 h-24 w-full max-w-md rounded-md border object-cover"
                  />
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="movie-trailer-url">Official Trailer URL (HTTPS)</Label>
                <Input
                  id="movie-trailer-url"
                  value={trailerUrl}
                  onChange={(e) => setTrailerUrl(e.target.value)}
                  placeholder="https://www.youtube.com/watch?v=..."
                />
              </div>
            </div>
          </div>

          <div className="space-y-2 border-t pt-4">
            <Label htmlFor="movie-gallery-add">Optional Gallery Image URLs</Label>
            <div className="flex gap-2">
              <Input
                id="movie-gallery-add"
                value={newGalleryUrl}
                onChange={(e) => setNewGalleryUrl(e.target.value)}
                placeholder="https://cdn.example.com/stills/still-1.jpg"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  if (!newGalleryUrl.trim()) return;
                  setGalleryUrls((prev) => [...prev, newGalleryUrl.trim()]);
                  setNewGalleryUrl('');
                }}
              >
                <Plus className="h-4 w-4" />
                Add Still
              </Button>
            </div>
            {galleryUrls.length > 0 ? (
              <div className="space-y-1.5 pt-1">
                {galleryUrls.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="bg-background/60 border-border/70 flex items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-xs"
                  >
                    <span className="truncate font-mono">{url}</span>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      onClick={() =>
                        setGalleryUrls((prev) => prev.filter((_, itemIdx) => itemIdx !== idx))
                      }
                    >
                      <Trash2 className="text-destructive h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          <CastCrewEditor items={castItems} onChange={setCastItems} />
        </CardContent>
      </Card>

      <div className="flex justify-end gap-3">
        <Button type="button" variant="outline" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="submit" disabled={createMovie.isPending || updateMovie.isPending}>
          <Save className="h-4 w-4" />
          {isEditing ? 'Save Movie Changes' : 'Create Movie'}
        </Button>
      </div>
    </form>
  );
}
