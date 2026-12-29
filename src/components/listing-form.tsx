'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SiteLink as Link } from '@/components/site-link';
import { ArrowLeft, Upload } from 'lucide-react';
import { Listing, listingSchema } from '@/lib/domain';
import { Button } from './ui/button';
import { Feedback, useMutation } from './actions';
import { HostApplicationForm } from './host-application-form';
import type { HostApplication } from '@/lib/prelaunch';
function DemoListingForm({ listing, mode }: { listing?: Listing; mode: string }) {
  const router = useRouter(),
    m = useMutation();
  const [image, setImage] = useState(listing?.image ?? '/images/courtyard.svg'),
    [uploadError, setUploadError] = useState(''),
    [validationError, setValidationError] = useState(''),
    [uploading, setUploading] = useState(false);
  return (
    <div className="page max-w-4xl">
      <Link href="/host" className="inline-flex items-center gap-2 text-xs muted">
        <ArrowLeft size={14} />
        Host workspace
      </Link>
      <h1 className="mb-3 mt-7 text-3xl font-semibold">
        {listing ? 'Make your space even better.' : 'Make room for good energy.'}
      </h1>
      <p className="mb-7 text-sm muted">
        {listing
          ? 'Edits return your listing to admin review.'
          : 'Tell drivers about your authorized charging facility.'}{' '}
        Technical specifications are stored separately from your description.
      </p>
      <form
        className="space-y-6"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          const value = {
            name: f.get('name'),
            city: f.get('city'),
            area: f.get('area'),
            lat: Number(f.get('lat')),
            lng: Number(f.get('lng')),
            connector: f.get('connector'),
            power: Number(f.get('power')),
            current: f.get('current'),
            vehicles: f.getAll('vehicles'),
            price: Math.round(Number(f.get('price')) * 100),
            duration: Number(f.get('duration')),
            opens: Number(f.get('opens')),
            closes: Number(f.get('closes')),
            description: f.get('description'),
            access: f.get('access'),
            amenities: String(f.get('amenities'))
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            image,
            manualApproval: f.has('manualApproval'),
            residential: f.has('residential'),
            authorized: f.has('authorized'),
          };
          const parsed = listingSchema.safeParse(value);
          if (!parsed.success) {
            setValidationError(parsed.error.issues.map((i) => i.message).join('. '));
            return;
          }
          setValidationError('');
          const result = await m.run(
            listing ? 'edit_listing' : 'create_listing',
            { ...parsed.data, ...(listing ? { id: listing.id } : {}) },
            'Submitted for admin approval',
          );
          if (result) {
            router.push('/host');
            router.refresh();
          }
        }}
      >
        <section className="panel grid gap-5 p-6 sm:grid-cols-2">
          <h2 className="col-span-full text-lg font-semibold">The place</h2>
          <Field
            title="Space name"
            name="name"
            value={listing?.name}
            required
            minLength={4}
            maxLength={100}
          />
          <label>
            City
            <select name="city" defaultValue={listing?.city ?? 'Mumbai'} className="mt-2">
              {['Mumbai', 'Pune', 'Bengaluru', 'Delhi'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <Field title="Neighbourhood" name="area" value={listing?.area} required minLength={3} />
          <Field
            title="Amenities · comma separated"
            name="amenities"
            value={listing?.amenities.join(', ') ?? 'Covered parking, Host on site'}
          />
          <Field
            title="Latitude · approximate public pin"
            name="lat"
            value={listing?.lat ?? 19.06}
            type="number"
            step="0.001"
            min={6}
            max={38}
            required
          />
          <Field
            title="Longitude · approximate public pin"
            name="lng"
            value={listing?.lng ?? 72.83}
            type="number"
            step="0.001"
            min={68}
            max={98}
            required
          />
          <label className="col-span-full flex items-center gap-3">
            <input type="checkbox" name="residential" defaultChecked={listing?.residential} />
            Residential facility · round public coordinates for privacy
          </label>
          <label className="col-span-full">
            About your space
            <textarea
              name="description"
              className="mt-2 min-h-28"
              required
              minLength={20}
              maxLength={2000}
              defaultValue={listing?.description}
              placeholder="Describe the facility, parking and anything a driver should know."
            />
          </label>
          <label className="col-span-full">
            Public access conditions
            <textarea
              name="access"
              required
              minLength={10}
              maxLength={1000}
              className="mt-2"
              defaultValue={listing?.access}
              placeholder="Describe access conditions without publishing private addresses or entry codes."
            />
          </label>
        </section>
        <section className="panel grid gap-5 p-6 sm:grid-cols-2">
          <h2 className="col-span-full text-lg font-semibold">Charger specifications</h2>
          <label>
            Connector
            <select name="connector" defaultValue={listing?.connector ?? 'Type 2'} className="mt-2">
              <option>Type 2</option>
              <option>CCS2</option>
              <option>LECCS</option>
            </select>
          </label>
          <label>
            Current type
            <select name="current" defaultValue={listing?.current ?? 'AC'} className="mt-2">
              <option>AC</option>
              <option>DC</option>
            </select>
          </label>
          <Field
            title="Rated power · kW"
            name="power"
            value={listing?.power ?? 7.4}
            type="number"
            min={0.1}
            max={350}
            step="0.1"
            required
          />
          <fieldset>
            <legend className="mb-3 text-xs font-semibold">
              Compatible vehicles · manufacturer approved only
            </legend>
            <div className="flex gap-5">
              {[
                ['car', 'Electric car'],
                ['two-wheeler', 'Two-wheeler'],
              ].map(([v, label]) => (
                <label key={v} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="vehicles"
                    value={v}
                    defaultChecked={listing ? listing.vehicles.includes(v as 'car') : v === 'car'}
                  />
                  {label}
                </label>
              ))}
            </div>
          </fieldset>
          <p className="col-span-full text-[11px] leading-6 muted">
            Type 2 AC for compatible cars. CCS2 DC for compatible cars. LECCS DC for supported light
            electric vehicles only. Adaptors and standard household sockets are outside this
            prototype’s supported configurations.
          </p>
        </section>
        <section className="panel grid gap-5 p-6 sm:grid-cols-2">
          <h2 className="col-span-full text-lg font-semibold">Schedule & fixed slot price</h2>
          <Field
            title="Price per slot · ₹"
            name="price"
            value={(listing?.price ?? 20000) / 100}
            type="number"
            step="1"
            min={1}
            required
          />
          <label>
            Slot length
            <select name="duration" defaultValue={listing?.duration ?? 120} className="mt-2">
              {[30, 60, 90, 120, 180, 240].map((v) => (
                <option key={v} value={v}>
                  {v} minutes
                </option>
              ))}
            </select>
          </label>
          <Field
            title="Daily opening hour · IST"
            name="opens"
            type="number"
            min={0}
            max={23}
            value={listing?.opens ?? 6}
            required
          />
          <Field
            title="Daily closing hour · IST · 24 = midnight"
            name="closes"
            type="number"
            min={1}
            max={24}
            value={listing?.closes ?? 24}
            required
          />
          <label className="col-span-full flex items-center gap-3">
            <input type="checkbox" name="manualApproval" defaultChecked={listing?.manualApproval} />
            Review each reservation before confirming
          </label>
          <p className="col-span-full text-[11px] leading-6 muted">
            The demo repeats this daily schedule. Pausing a listing stops new reservations. Existing
            reservations remain valid until explicitly cancelled with a refund.
          </p>
        </section>
        <section className="panel p-6">
          <h2 className="mb-4 text-lg font-semibold">Facility photo</h2>
          <label className="flex items-center gap-2">
            <Upload size={16} />
            {mode === 'demo'
              ? 'Try a photo upload · demo uses a sample illustration'
              : 'Upload a JPG, PNG or WebP · up to 5 MB'}
            <input
              className="ml-3 flex-1"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={uploading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                setUploading(true);
                setUploadError('');
                const data = new FormData();
                data.set('file', file);
                try {
                  const r = await fetch('/api/upload', { method: 'POST', body: data });
                  const body = await r.json();
                  if (!r.ok) throw new Error(body.error);
                  setImage(body.url);
                } catch (err) {
                  setUploadError((err as Error).message);
                } finally {
                  setUploading(false);
                }
              }}
            />
          </label>
          <p className="mt-3 break-all text-[10px] muted">
            {mode === 'demo'
              ? 'Demo stores the selected sample illustration. Real binary uploads are available in Supabase mode.'
              : image}
          </p>
          <Feedback error={uploadError} />
        </section>
        <label className="flex items-start gap-3 text-xs font-normal leading-6">
          <input type="checkbox" name="authorized" required className="mt-1 shrink-0" />I own or am
          authorized to offer this facility, and I am responsible for its safety, electrical
          authorization, compatibility, and operation. Listing approval is not an electrical safety
          certification.
        </label>
        <Feedback error={validationError || m.error} message={m.message} />
        <Button disabled={m.busy || uploading}>Submit for admin approval</Button>
      </form>
    </div>
  );
}
function Field({
  title,
  name,
  value,
  ...props
}: { title: string; name: string; value?: string | number } & Omit<
  React.ComponentProps<'input'>,
  'name' | 'value'
>) {
  return (
    <label>
      {title}
      <input className="mt-2" name={name} defaultValue={value} {...props} />
    </label>
  );
}

export function ListingForm(props: {
  listing?: Listing;
  application?: HostApplication;
  mode: string;
}) {
  return props.mode === 'demo' ? (
    <DemoListingForm listing={props.listing} mode={props.mode} />
  ) : (
    <HostApplicationForm application={props.application} mode={props.mode} />
  );
}
