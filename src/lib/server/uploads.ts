import 'server-only';
import { z } from 'zod';
import { DomainError } from '../domain';
import { supabase } from './context';
import { sanitizePhoto } from './images';
import { leadServiceClient } from './privileged';
import { limitedBody } from './request-security';

const claimSchema = z.object({
  id: z.uuid(),
  key: z.string().regex(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.webp$/),
});
const cleanupSchema = z.object({ claims: z.array(claimSchema).max(3) });
const maxPhotoBytes = 5 * 1024 * 1024;

/** Bounded, lazy cleanup: Storage API deletion follows an exclusive SQL claim.
 * Referenced photos cannot be claimed; claimed keys cannot be attached to drafts.
 * Failure keeps the claim charged to the budget for a later retry. */
async function cleanOrphanPhotos(service: ReturnType<typeof leadServiceClient>) {
  try {
    const { data, error } = await service.rpc('server_photo_upload', {
      action_name: 'claim_cleanup',
      payload: { limit: 3 },
    });
    const result = cleanupSchema.safeParse(data);
    if (error || !result.success || !result.data.claims.length) return;
    const claims = result.data.claims;
    const removed = await service.storage.from('charger-drafts').remove(claims.map((c) => c.key));
    if (removed.error) return;
    for (const claim of claims)
      await service.rpc('server_photo_upload', {
        action_name: 'ack_cleanup',
        payload: { id: claim.id },
      });
  } catch {
    // Failed cleanup never grants extra capacity or deletes metadata directly.
  }
}

/** Reserve worst-case storage and processing capacity BEFORE reading/decoding.
 * HTTP authentication supplies ownerId; the browser cannot choose another owner.
 */
export async function uploadPhoto(request: Request, ownerId: string) {
  const service = leadServiceClient();
  await cleanOrphanPhotos(service);
  const { data, error } = await service.rpc('server_photo_upload', {
    action_name: 'reserve',
    payload: { ownerId },
  });
  if (error) throw new DomainError('Photo uploads are temporarily unavailable. Please retry.', 503);
  if (data?.limited === true)
    throw new DomainError('Photo upload limit reached. Please wait before trying again.', 429);
  const parsed = claimSchema.safeParse(data);
  if (!parsed.success || !parsed.data.key.startsWith(ownerId + '/'))
    throw new DomainError('Photo uploads are temporarily unavailable. Please retry.', 503);
  const reservation = parsed.data;
  let finished = false;
  try {
    const bytes = await limitedBody(request, 6 * 1024 * 1024, 45000);
    let form: FormData;
    try {
      form = await new Response(bytes as unknown as BodyInit, {
        headers: { 'Content-Type': request.headers.get('content-type') || '' },
      }).formData();
    } catch {
      throw new DomainError('Send one JPG, PNG or WebP photo.');
    }
    const files = form.getAll('file');
    const file = files[0];
    if (
      files.length !== 1 ||
      !(file instanceof File) ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size < 1 ||
      file.size > maxPhotoBytes
    )
      throw new DomainError('Use a JPG, PNG or WebP under 5 MB');
    const image = await sanitizePhoto(Buffer.from(await file.arrayBuffer()));
    if (!image.length || image.length > maxPhotoBytes)
      throw new DomainError(
        'This photo is too large after processing. Please use a smaller image.',
      );
    const stored = await service.storage.from('charger-drafts').upload(reservation.key, image, {
      contentType: 'image/webp',
      upsert: false,
    });
    if (stored.error) throw new DomainError('Unable to upload your photo. Please retry.');
    const finalized = await service.rpc('server_photo_upload', {
      action_name: 'finish',
      payload: { id: reservation.id, bytes: image.length },
    });
    if (finalized.error)
      throw new DomainError('Photo upload could not be completed. Please retry.', 503);
    finished = true;
    const signed = await (
      await supabase()
    ).storage
      .from('charger-drafts')
      .createSignedUrl(reservation.key, 600);
    if (signed.error || !signed.data)
      throw new DomainError('Photo saved, but preview is unavailable. Please refresh.');
    return { key: reservation.key, path: reservation.key, url: signed.data.signedUrl };
  } finally {
    if (!finished) {
      try {
        await service.rpc('server_photo_upload', {
          action_name: 'abandon',
          payload: { id: reservation.id },
        });
      } catch {
        // The original pending lease still expires and remains budgeted.
      }
    }
  }
}
