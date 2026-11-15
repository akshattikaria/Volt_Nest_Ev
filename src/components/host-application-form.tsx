'use client';
import { useState } from 'react';
import { SiteLink as Link } from '@/components/site-link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ImagePlus, Save, Send, ShieldCheck, Trash2 } from 'lucide-react';
import { listingSchema } from '@/lib/domain';
import type {
  ApplicationDetails,
  ApplicationPhoto,
  ApplicationSchedule,
  HostApplication,
} from '@/lib/prelaunch';
import { Feedback, useMutation } from './actions';
import { Button } from './ui/button';
import { LocationPicker } from './location-picker';
import { PublicationControls } from './publication-controls';

const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const statusLabel = (status: string) => status.replaceAll('_', ' ');
function clock(value: number) {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

export function HostApplicationForm({
  application,
  mode,
}: {
  application?: HostApplication;
  mode: string;
}) {
  const router = useRouter();
  const mutation = useMutation();
  const details = application?.details ?? {};
  const [id, setId] = useState(application?.id);
  const [lat, setLat] = useState(details.lat ?? 19.07);
  const [lng, setLng] = useState(details.lng ?? 72.83);
  const [photos, setPhotos] = useState<ApplicationPhoto[]>(details.photos ?? []);
  const [schedules, setSchedules] = useState<ApplicationSchedule[]>(
    details.schedules ?? days.map((_, day) => ({ day, opens: 360, closes: 1320 })),
  );
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const readOnly = mode === 'preview' || application?.status === 'submitted';
  const editable = !readOnly && !mutation.busy && !uploading;
  const reviews = application?.reviewReason;

  async function save(form: HTMLFormElement, submit: boolean) {
    setError('');
    const f = new FormData(form);
    const str = (key: string) => String(f.get(key) ?? '').trim();
    const num = (key: string) => (str(key) === '' ? undefined : Number(str(key)));
    const value: ApplicationDetails = {
      name: str('name'),
      city: str('city'),
      area: str('area'),
      lat,
      lng,
      connector: str('connector') as ApplicationDetails['connector'],
      current: str('current') as ApplicationDetails['current'],
      power: num('power'),
      vehicles: f.getAll('vehicles') as ('car' | 'two-wheeler')[],
      price: num('price') === undefined ? undefined : Math.round(num('price')! * 100),
      duration: num('duration'),
      opens: schedules.length ? Math.floor(Math.min(...schedules.map((s) => s.opens)) / 60) : 6,
      closes: schedules.length ? Math.ceil(Math.max(...schedules.map((s) => s.closes)) / 60) : 22,
      description: str('description'),
      access: str('access'),
      amenities: String(f.get('amenities') ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      residential: f.has('residential'),
      manualApproval: f.has('manualApproval'),
      authorized: f.has('authorized'),
      photos: photos.map(({ key }) => ({ key })),
      schedules,
    };
    if (submit) {
      // The compatibility validator needs a URL; real application images remain private keys.
      const validation = listingSchema.safeParse({ ...value, image: '/images/courtyard.svg' });
      if (!validation.success) {
        setError(validation.error.issues.map((issue) => issue.message).join('. '));
        return;
      }
      if (!photos.length) {
        setError('Add at least one genuine facility photo before submitting.');
        return;
      }
      if (
        !schedules.length ||
        schedules.some((s) => s.closes <= s.opens || s.closes - s.opens < (value.duration ?? 120))
      ) {
        setError('Set at least one open day with enough time for a complete charging slot.');
        return;
      }
    }
    const result = await mutation.run<{ id: string }>(
      'save_application',
      { ...(id ? { id } : {}), details: value, replaceDetails: true },
      'Application draft saved',
    );
    if (!result?.id) return;
    setId(result.id);
    if (submit) {
      const submitted = await mutation.run(
        'submit_application',
        { id: result.id },
        'Application submitted for review',
      );
      if (submitted === undefined) return;
      router.push('/host');
    } else {
      router.replace(`/host/listings/${result.id}/edit`);
    }
    router.refresh();
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError('');
    if (photos.length + files.length > 6) {
      setError('Add up to six facility photos.');
      return;
    }
    setUploading(true);
    const added: ApplicationPhoto[] = [];
    try {
      for (const file of Array.from(files)) {
        if (
          !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
          file.size > 5 * 1024 * 1024
        )
          throw new Error('Use JPG, PNG or WebP photos under 5 MB each.');
        const body = new FormData();
        body.set('file', file);
        const response = await fetch('/api/upload', { method: 'POST', body });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Photo could not be uploaded.');
        if (!result.key) throw new Error('The photo upload did not return a private storage key.');
        added.push({ key: result.key, url: result.url });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Photo upload failed.');
    } finally {
      setPhotos((current) => [...current, ...added]);
      setUploading(false);
    }
  }

  return (
    <div className="page max-w-5xl">
      <Link href="/host" className="inline-flex items-center gap-2 text-xs text-teal-800">
        <ArrowLeft size={14} /> Host workspace
      </Link>
      <div className="mb-8 mt-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Become a VoltNest host</p>
          <h1 className="mt-3 text-3xl font-semibold">
            Your space. A more connected neighbourhood.
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-stone-500">
            Save your progress, add your charger details, and submit when you’re ready. Reservations
            are not open during prelaunch.
          </p>
        </div>
        <span className="badge capitalize">{statusLabel(application?.status ?? 'draft')}</span>
      </div>
      {mode === 'preview' && (
        <div className="panel mb-6 p-5 text-sm text-stone-600">
          Host applications will open when account registration becomes available. You can explore
          the requirements below.
        </div>
      )}
      {application?.status === 'submitted' && (
        <div className="panel mb-6 bg-teal-50 p-5 text-sm leading-6 text-teal-900">
          Your application is in the review queue. We’ll show the outcome and any requested changes
          in your host workspace.
        </div>
      )}
      {reviews && (
        <div className="panel mb-6 border-amber-200 bg-amber-50 p-5">
          <h2 className="font-semibold text-amber-950">Review feedback</h2>
          <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-amber-900">{reviews}</p>
        </div>
      )}
      {application?.status === 'approved' && (
        <p className="mb-5 text-xs leading-6 text-stone-500">
          Saving changes returns this application to draft and removes the published listing until
          it is approved again. Pausing publication does not require editing your approved details.
        </p>
      )}
      {application?.listingId && <PublicationControls application={application} />}
      <form
        onSubmit={async (event) => {
          event.preventDefault();
          const submitter = (event.nativeEvent as SubmitEvent)
            .submitter as HTMLButtonElement | null;
          await save(event.currentTarget, submitter?.value === 'submit');
        }}
        className="space-y-6"
      >
        <fieldset disabled={!editable} className="space-y-6 disabled:opacity-75">
          <section className="panel grid gap-5 p-6 sm:grid-cols-2">
            <h2 className="col-span-full text-lg font-semibold">1. Your charging space</h2>
            <Field
              label="Space name"
              name="name"
              defaultValue={details.name}
              maxLength={100}
              placeholder="A name drivers will recognise"
            />
            <label>
              City
              <select name="city" defaultValue={details.city ?? 'Mumbai'} className="mt-2">
                {['Mumbai', 'Pune', 'Bengaluru', 'Delhi'].map((city) => (
                  <option key={city}>{city}</option>
                ))}
              </select>
            </label>
            <Field
              label="Neighbourhood or area"
              name="area"
              defaultValue={details.area}
              maxLength={100}
              placeholder="For example, Bandra West"
            />
            <Field
              label="Amenities · separate with commas"
              name="amenities"
              defaultValue={details.amenities?.join(', ')}
              maxLength={400}
              placeholder="Covered parking, café, washroom"
            />
            <LocationPicker
              lat={lat}
              lng={lng}
              onChange={(a, b) => {
                if (editable) {
                  setLat(a);
                  setLng(b);
                }
              }}
            />
            <label>
              Approximate latitude
              <input
                aria-label="Approximate latitude"
                className="mt-2"
                type="number"
                min={6}
                max={38}
                step="0.01"
                value={lat}
                onChange={(event) => setLat(Number(event.target.value))}
              />
            </label>
            <label>
              Approximate longitude
              <input
                aria-label="Approximate longitude"
                className="mt-2"
                type="number"
                min={68}
                max={98}
                step="0.01"
                value={lng}
                onChange={(event) => setLng(Number(event.target.value))}
              />
            </label>
            <label className="col-span-full flex items-center gap-3">
              <input type="checkbox" name="residential" defaultChecked={details.residential} /> This
              facility is residential
            </label>
            <label className="col-span-full">
              About the space
              <textarea
                name="description"
                defaultValue={details.description}
                maxLength={2000}
                className="mt-2 min-h-28"
                placeholder="Describe the facility, parking and arrival experience. Do not include a private address."
              />
            </label>
            <label className="col-span-full">
              Public access conditions
              <textarea
                name="access"
                defaultValue={details.access}
                maxLength={1000}
                className="mt-2"
                placeholder="Describe opening restrictions and parking conditions. Keep private entry codes out of your listing."
              />
            </label>
          </section>
          <section className="panel grid gap-5 p-6 sm:grid-cols-2">
            <h2 className="col-span-full text-lg font-semibold">2. Technical compatibility</h2>
            <label>
              Connector
              <select
                name="connector"
                defaultValue={details.connector ?? 'Type 2'}
                className="mt-2"
              >
                <option>Type 2</option>
                <option>CCS2</option>
                <option>LECCS</option>
              </select>
            </label>
            <label>
              Current type
              <select name="current" defaultValue={details.current ?? 'AC'} className="mt-2">
                <option>AC</option>
                <option>DC</option>
              </select>
            </label>
            <Field
              label="Rated charging power · kW"
              name="power"
              type="number"
              min={0.1}
              max={350}
              step="0.1"
              defaultValue={details.power}
              placeholder="For example, 7.4"
            />
            <fieldset>
              <legend className="mb-3 text-xs font-semibold">
                Manufacturer-compatible vehicles
              </legend>
              <div className="flex flex-wrap gap-4">
                {[
                  ['car', 'Electric cars'],
                  ['two-wheeler', 'Two-wheelers'],
                ].map(([value, label]) => (
                  <label key={value} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="vehicles"
                      value={value}
                      defaultChecked={details.vehicles?.includes(value as 'car')}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            <p className="col-span-full text-xs leading-6 text-stone-500">
              Type 2 uses AC; CCS2 and LECCS use DC. LECCS is for compatible light electric
              vehicles. A household socket is not automatically an authorised or compatible EV
              charger.
            </p>
          </section>
          <section className="panel p-6">
            <h2 className="text-lg font-semibold">3. Indicative pricing and weekly hours</h2>
            <p className="mb-5 mt-2 text-xs leading-6 text-stone-500">
              Set a fixed price for reserved charging time. This is not a guarantee of energy
              delivered. When reservations launch, drivers will pay you directly; VoltNest takes no
              booking commission.
            </p>
            <div className="mb-5 grid gap-5 sm:grid-cols-2">
              <Field
                label="Indicative price per slot · ₹"
                name="price"
                type="number"
                min={1}
                max={10000}
                step="0.01"
                defaultValue={details.price === undefined ? undefined : details.price / 100}
              />
              <label>
                Slot duration
                <select name="duration" defaultValue={details.duration ?? 120} className="mt-2">
                  {[30, 60, 90, 120, 180, 240].map((value) => (
                    <option key={value} value={value}>
                      {value} minutes
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="space-y-3">
              {days.map((day, index) => {
                const schedule = schedules.find((s) => s.day === index);
                return (
                  <div
                    key={day}
                    className="flex flex-wrap items-center gap-3 rounded-xl bg-stone-50 p-3"
                  >
                    <label className="flex min-w-32 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={!!schedule}
                        onChange={(event) =>
                          setSchedules((current) =>
                            event.target.checked
                              ? [...current, { day: index, opens: 360, closes: 1320 }]
                              : current.filter((s) => s.day !== index),
                          )
                        }
                      />
                      {day}
                    </label>
                    {schedule ? (
                      <>
                        <label className="flex items-center gap-2 text-[11px]">
                          Opens
                          <select
                            aria-label={`${day} opening time`}
                            className="!w-28"
                            value={schedule.opens}
                            onChange={(event) =>
                              setSchedules((current) =>
                                current.map((s) =>
                                  s.day === index ? { ...s, opens: Number(event.target.value) } : s,
                                ),
                              )
                            }
                          >
                            {Array.from({ length: 48 }, (_, i) => (
                              <option key={i} value={i * 30}>
                                {clock(i * 30)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="flex items-center gap-2 text-[11px]">
                          Closes
                          <select
                            aria-label={`${day} closing time`}
                            className="!w-28"
                            value={schedule.closes}
                            onChange={(event) =>
                              setSchedules((current) =>
                                current.map((s) =>
                                  s.day === index
                                    ? { ...s, closes: Number(event.target.value) }
                                    : s,
                                ),
                              )
                            }
                          >
                            {Array.from({ length: 48 }, (_, i) => (
                              <option key={i} value={(i + 1) * 30}>
                                {clock((i + 1) * 30)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <span className="text-[10px] text-stone-400">IST</span>
                      </>
                    ) : (
                      <span className="text-xs text-stone-400">Closed</span>
                    )}
                  </div>
                );
              })}
            </div>
            <label className="mt-5 flex items-center gap-3">
              <input
                type="checkbox"
                name="manualApproval"
                defaultChecked={details.manualApproval}
              />{' '}
              I plan to review each reservation before confirming
            </label>
          </section>
          <section className="panel p-6">
            <h2 className="text-lg font-semibold">4. Facility photos</h2>
            <p className="mb-5 mt-2 text-xs leading-6 text-stone-500">
              Add up to six genuine photos. Draft photos are private to you and reviewers. Only
              approved, processed photos can become public. Avoid people, number plates and private
              access details.
            </p>
            <div className="mb-5 grid grid-cols-2 gap-4 sm:grid-cols-3">
              {photos.map((photo, index) => (
                <div key={photo.key} className="overflow-hidden rounded-xl border border-stone-200">
                  {photo.url ? (
                    <Image
                      unoptimized
                      width={600}
                      height={400}
                      alt={`Facility photo ${index + 1}`}
                      src={photo.url}
                      className="h-36 w-full object-cover"
                    />
                  ) : (
                    <div className="grid h-36 place-items-center bg-stone-100 text-xs text-stone-500">
                      Private photo {index + 1}
                    </div>
                  )}
                  <div className="flex justify-between gap-2 p-3">
                    <span className="text-[10px] text-stone-500">
                      {index === 0 ? 'Cover photo' : `Photo ${index + 1}`}
                    </span>
                    {index > 0 && (
                      <button
                        type="button"
                        className="text-[10px] text-teal-800 underline"
                        onClick={() =>
                          setPhotos((current) => [
                            photo,
                            ...current.filter((p) => p.key !== photo.key),
                          ])
                        }
                      >
                        Make cover
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setPhotos((current) => current.filter((p) => p.key !== photo.key))
                      }
                      aria-label={`Remove photo ${index + 1}`}
                      className="text-stone-500 hover:text-red-700"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-teal-700 bg-teal-50 px-4 py-3 text-sm text-teal-900">
              <ImagePlus size={18} />
              {uploading ? 'Processing photos…' : 'Add facility photos'}
              <input
                className="max-w-52 text-xs"
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                disabled={!editable || photos.length >= 6}
                onChange={(event) => {
                  void upload(event.target.files);
                  event.target.value = '';
                }}
              />
            </label>
          </section>
          <label className="panel flex items-start gap-3 p-5 text-xs leading-6">
            <input
              className="mt-1 shrink-0"
              type="checkbox"
              name="authorized"
              defaultChecked={details.authorized}
            />
            <span>
              <ShieldCheck size={18} className="mb-2 text-teal-700" />I own or am authorised to
              offer this facility. I remain responsible for electrical authorisation, safety,
              charger operation, and vehicle compatibility. Listing approval is not a safety
              certification.
            </span>
          </label>
        </fieldset>
        <Feedback error={error || mutation.error} message={mutation.message} />
        {!readOnly && (
          <div className="flex flex-wrap gap-3">
            <Button type="submit" name="intent" value="save" variant="outline" disabled={!editable}>
              <Save size={16} />
              Save draft
            </Button>
            <Button type="submit" name="intent" value="submit" disabled={!editable}>
              <Send size={16} />
              Submit application
            </Button>
            <p className="self-center text-[11px] text-stone-500">
              Drafts may be incomplete. Submissions require complete details and a photo.
            </p>
          </div>
        )}
      </form>
    </div>
  );
}

function Field({ label, ...props }: { label: string } & React.ComponentProps<'input'>) {
  return (
    <label>
      {label}
      <input {...props} className="mt-2" />
    </label>
  );
}
