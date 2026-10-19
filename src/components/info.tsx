import Link from 'next/link';
import { ArrowRight, Car, PlugZap, ShieldCheck } from 'lucide-react';
import { Button } from './ui/button';
export function HowItWorks() {
  return (
    <div className="page max-w-5xl">
      <p className="eyebrow">Good energy. Shared.</p>
      <h1 className="my-5 text-4xl font-semibold">
        A little space.
        <br />
        <span className="text-teal-700">A lot of possibility.</span>
      </h1>
      <p className="max-w-2xl text-sm leading-7 muted">
        VoltNest connects EV drivers with independent hosts who have authorized charging facilities.
        Hosts set their schedules and indicative fixed slot prices. We help you find, reserve, and
        coordinate your charging time.
      </p>
      <div className="my-9 grid gap-5 md:grid-cols-3">
        {[
          [
            Car,
            '01 · Find your space',
            'Search by city, connector and vehicle category. Review host-declared specifications and access conditions.',
          ],
          [
            PlugZap,
            '02 · Save your spot',
            'Reserve a future slot. A 30% deposit is part of the total. Manual approval may be required by the host.',
          ],
          [
            ShieldCheck,
            '03 · Plug in, carry on',
            'Pay the balance, share your booking code and let the host check you in. Complete the session and view your receipt.',
          ],
        ].map(([Icon, title, body]) => {
          const I = Icon as typeof Car;
          return (
            <div className="panel p-6" key={String(title)}>
              <I className="mb-5 text-teal-700" />
              <h2 className="mb-3 text-lg font-semibold">{String(title)}</h2>
              <p className="text-sm leading-7 muted">{String(body)}</p>
            </div>
          );
        })}
      </div>
      <div className="panel p-7">
        <h2 className="text-2xl font-semibold">A marketplace, powered by independent hosts.</h2>
        <p className="my-4 text-sm leading-7 muted">
          VoltNest does not own or install chargers, supply electricity, or employ charger
          operators. Hosts remain responsible for authorization, safety, maintenance and service. On
          a completed ₹200 simulated session, the host’s estimated share is ₹176 and VoltNest’s
          estimated commission is ₹24 (12%). There are no real payouts in this MVP.
        </p>
        <p className="mb-5 text-sm leading-7 muted">
          This prelaunch demo uses fictional locations. Payment, refund, arrival and charging
          controls are simulations. An available reservation does not prove the physical charger is
          operational, and reserved time does not guarantee energy delivery.
        </p>
        <Button asChild>
          <Link href="/explore">
            Explore the demo <ArrowRight size={15} />
          </Link>
        </Button>
      </div>
    </div>
  );
}
export function FAQ() {
  const qa = [
    [
      'Are these real chargers?',
      'No. Every charger in the local demo is fictional and clearly labeled. Supabase listings are separately created by hosts and require admin approval. Approval is moderation, not a physical inspection or electrical certification.',
    ],
    [
      'Is the deposit an extra fee?',
      'No. On a ₹200 slot, the 30% deposit is ₹60 and the remaining balance is ₹140. Total: ₹200. These percentages are prototype assumptions.',
    ],
    [
      'Will I pay real money?',
      'No. All checkout, balance, refund and receipt operations are simulated. Real paid bookings are disabled in prelaunch. Never enter bank, card or UPI details.',
    ],
    [
      'Which connectors are supported?',
      'Type 2 AC and CCS2 DC are offered for compatible electric cars. LECCS is available only for compatible light electric vehicles in this prototype. Check your vehicle manufacturer’s specifications. Household sockets and unsupported adaptors are not advertised as EV-compatible.',
    ],
    [
      'What happens if I cancel?',
      'You receive a full simulated refund at least 2 hours before your slot. Later cancellations or no-shows retain the deposit, and any paid remaining balance is refunded. Host failure or rejection receives a full simulated refund. The grace period is 15 minutes.',
    ],
    [
      'Can I drive and host with one account?',
      'Yes. Real Supabase accounts may list facilities and make reservations. Admin privileges can only be assigned by an authorized database operator. The local demo has three explicit role personas in one isolated browser workspace.',
    ],
    [
      'How does host approval work?',
      'New and edited listings enter moderation. Some hosts also choose manual booking approval. The driver pays a simulated deposit, and the host accepts or rejects the request. Rejection triggers a full simulated refund.',
    ],
    [
      'How can I test an entire session today?',
      'Reserve a future slot as the driver, pay the deposit and balance, and note the code. Switch to host in the same browser. Verify the code and simulate arrival, start charging, and complete the session. Demo arrival bypasses the clock explicitly.',
    ],
    [
      'How are residential addresses protected?',
      'Public maps use approximate coordinates. Residential pins are rounded to around a kilometre. Do not put private addresses or entry codes in public listing descriptions. A full private access-address workflow is a future feature.',
    ],
    [
      'What if the charger fails or there is a dispute?',
      'The host can simulate a facility failure and full refund before check-in. Drivers can flag confirmed or completed bookings as disputed for admin review. Automated dispute resolution, emergency support and charger hardware telemetry are not included.',
    ],
  ];
  return (
    <div className="page max-w-3xl">
      <p className="eyebrow">A few helpful answers</p>
      <h1 className="my-5 text-4xl font-semibold">A clearer road ahead.</h1>
      <div className="mt-8 space-y-3">
        {qa.map(([q, a]) => (
          <details key={q} className="panel p-5">
            <summary className="cursor-pointer text-sm font-semibold">{q}</summary>
            <p className="mt-4 text-sm leading-7 muted">{a}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
export function Privacy() {
  return (
    <article className="page max-w-3xl">
      <p className="eyebrow">Privacy, safety & prototype terms</p>
      <h1 className="my-5 text-4xl font-semibold">Trust starts with clarity.</h1>
      <p className="text-sm leading-7 muted">
        This student-built MVP is for demonstration and prelaunch interest collection. VoltNest is a
        provisional brand pending trademark and domain review. These notes are prototype
        disclosures, not a finalized legal policy.
      </p>
      {[
        [
          'Data we collect',
          'Waitlist: email, city, interest type, vehicle category and consent timestamp. Accounts: Supabase email identity and display name. Listings, reservations, simulated transactions and audit events are stored to operate the service. Geolocation is used locally to choose a demo city and is not stored. We do not collect real financial credentials.',
        ],
        [
          'Where it lives',
          'Demo data is stored in a local SQLite file on the server, isolated per signed workspace cookie; anonymous waitlist entries use a separate test database. It may reset, is not a production service, and is not shared across server instances. Supabase mode stores real account and waitlist data in your configured Supabase project, using row-level access controls.',
        ],
        [
          'Consent and deletion',
          'Joining the waitlist gives consent to contact you about launch and relevant research. No emails are sent by this MVP. Before a public launch, the operator must publish a working privacy contact, retention period and verified deletion process. Do not collect real waitlist data publicly until those are configured. Operators can remove records through the Supabase dashboard after verifying the request.',
        ],
        [
          'Safety and facility responsibility',
          'Hosts must have authorization to offer the facility and are responsible for electrical safety, charger maintenance, lawful electricity use and vehicle compatibility. VoltNest does not supply electricity, install or own charging facilities, employ charger operators or certify technical safety. A map pin, moderation approval or software slot is not evidence of a working physical charger.',
        ],
        [
          'Residential privacy',
          'Only approximate locations should appear publicly. Residential pins are rounded. Never include a home address, entry PIN or personal contact number in a public listing. A private exact-address vault and controlled sharing workflow are future work.',
        ],
        [
          'Simulated payments and cancellation',
          'No real money is collected or redistributed. No merchant settlement, payout, GST invoice or financial service is provided. Deposits are included in the total; see the booking-specific cancellation policy before checkout. Any future Indian marketplace payment integration requires provider, settlement, tax and legal review.',
        ],
        [
          'Cookies and operational limits',
          'An HTTP-only signed cookie maintains your local demo workspace and persona. Supabase auth uses its session cookies. We include no advertising or analytics trackers. The demo is not an emergency or unattended physical charging service; do not rely on it for a real journey.',
        ],
      ].map(([title, body]) => (
        <section className="mt-8" key={title}>
          <h2 className="mb-3 text-xl font-semibold">{title}</h2>
          <p className="text-sm leading-7 muted">{body}</p>
        </section>
      ))}
    </article>
  );
}
