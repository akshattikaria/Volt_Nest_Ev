import { SiteLink as Link } from './site-link';
import { ArrowRight, Car, PlugZap, ShieldCheck, BadgeIndianRupee, Leaf } from 'lucide-react';
import { Button } from './ui/button';
import { appMode } from '@/lib/server/context';
import { publicSiteConfig } from '@/lib/config';
export function HowItWorks() {
  const mode = appMode(),
    demo = mode === 'demo';
  const steps = demo
    ? [
        [
          Car,
          'Book as a driver',
          'Continue as driver and open The Green Courtyard. Choose tomorrow’s 06:00 – 08:00 slot, reserve it, and simulate the ₹60 deposit and ₹140 balance. Keep the six-digit booking code.',
        ],
        [
          PlugZap,
          'Switch to the host',
          'Use “Switch demo role to continue the journey” on the booking page and choose host. In the same browser workspace, enter the booking code and select “Verify code & simulate arrival”.',
        ],
        [
          ShieldCheck,
          'Complete the session',
          'Start charging, complete the session and confirm. Open the transaction receipt to see the simulated ₹200 total and host earning. Switch back to driver to see the completed booking.',
        ],
      ]
    : [
        [
          Car,
          'Explore discovery',
          'Browse the search interface, approximate map and charging guides. This mode uses reviewed host submissions when available and keeps real reservations disabled.',
        ],
        [
          PlugZap,
          'Explore account workflows',
          mode === 'preview'
            ? 'The Supabase version supports accounts, saved chargers, host drafts, private photos and weekly availability. This read-only preview keeps account registration closed.'
            : 'Use your account to save chargers, prepare a host application, upload private photos and set weekly availability. Reviewers can approve an application or request changes.',
        ],
        [
          ShieldCheck,
          'Review the complete demo',
          'The interactive demo uses fictional chargers and a separate browser workspace. Follow a booking through simulated payments, host check-in, completion and receipt.',
        ],
      ];
  return (
    <div className="page max-w-5xl">
      <p className="eyebrow">Good energy. Shared.</p>
      <h1 className="my-5 text-4xl font-semibold md:text-5xl">
        From driver to host.
        <br />
        <span className="text-teal-700">Try the complete journey.</span>
      </h1>
      <p className="max-w-2xl text-sm leading-7 muted">
        VoltNest is an EV charging marketplace portfolio project. It demonstrates discovery, booking
        state transitions and role-based workflows.{' '}
        {demo
          ? 'The walkthrough uses fictional chargers and simulated payments in your own browser workspace.'
          : 'Explore the project design, charging guides and account workflows.'}
      </p>
      <div className="my-9 grid gap-5 md:grid-cols-3">
        {steps.map(([Icon, title, body]) => {
          const I = Icon as typeof Car;
          return (
            <section className="panel p-6" key={String(title)}>
              <I className="mb-5 text-teal-700" />
              <h2 className="mb-3 text-lg font-semibold">{String(title)}</h2>
              <p className="text-sm leading-7 muted">{String(body)}</p>
            </section>
          );
        })}
      </div>
      <section className="panel grid gap-6 p-7 md:grid-cols-[auto_1fr]">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-lime-100 text-teal-900">
          <BadgeIndianRupee />
        </span>
        <div>
          <h2 className="text-2xl font-semibold">Follow the booking through to its receipt.</h2>
          <p className="my-4 text-sm leading-7 muted">
            The prototype models a zero-commission marketplace with fees paid directly to hosts. The
            simulator records a deposit, balance, cancellation and refund lifecycle using fictional
            transactions.{' '}
            {demo &&
              'A ₹200 simulated session shows ₹200 in host earnings and ₹0 platform commission.'}
          </p>
          <p className="text-sm leading-7 muted">
            Try a failed payment and retry, or cancel another booking to inspect its refund. Each
            event stays in the same workspace as you switch between driver and host.
          </p>
        </div>
      </section>
      <section className="my-8 rounded-2xl border border-teal-100 bg-teal-50 p-7">
        <h2 className="text-xl font-semibold">Independent hosts. Shared responsibility.</h2>
        <p className="my-4 text-sm leading-7 text-teal-950">
          VoltNest does not own or install chargers, supply electricity, employ operators, or
          certify electrical safety. Hosts are responsible for authorization, maintenance,
          compatibility and lawful operation. Listing moderation is not a physical inspection.
          Reserved time does not guarantee a particular amount of energy.
        </p>
        <Button asChild>
          <Link href={demo ? '/login?next=/chargers/nest-bandra' : '/guides'}>
            {demo ? 'Start the driver demo' : 'Read the charging guides'}
            <ArrowRight size={15} />
          </Link>
        </Button>
      </section>
    </div>
  );
}
export function FAQ() {
  const demo = appMode() === 'demo';
  const qa = [
    [
      'Can I book a real charging session today?',
      'VoltNest is a portfolio demonstration. Demo reservations and payments are simulated, and real charging reservations are disabled.',
    ],
    [
      'Does VoltNest take commission?',
      'The prototype uses zero booking commission. A ₹200 simulated session records ₹200 in estimated host earnings. Its deposit and balance are parts of the same simulated total.',
    ],
    [
      'Are the chargers real?',
      demo
        ? 'Every location in this development demo is fictional and labelled as such. Real host applications live separately from demo data.'
        : 'Public facilities, when available, are submitted by hosts and reviewed before publication. Approval reviews the listing; it does not verify current operation or certify electrical safety. We do not seed real discovery with fictional chargers.',
    ],
    [
      'Can I drive and host with one account?',
      'Yes. One real account can manage driver interests and host applications. Administrators have separately provisioned access; registering as a host never grants administrator rights.',
    ],
    [
      'Which connectors are supported?',
      'The application separates connector type, AC or DC supply, rated power and vehicle category. Type 2, CCS2 and compatible light-vehicle configurations such as LECCS are represented. Check your manufacturer’s documentation. A household socket or improvised adaptor is not automatically a safe or compatible EV charger.',
    ],
    [
      'What happens after a host applies?',
      'In Supabase mode, hosts can save a draft, upload photos and submit for review. A reviewer can request changes, approve or reject it with a reason. The demo has a separate fictional listing workflow for testing moderation.',
    ],
    [
      'Does the portfolio demo show advertising?',
      'Advertising is disabled in the demo and preview modes. An optional provider adapter is retained for exploring consent and document isolation in the separately configured Supabase version.',
    ],
    [
      'What can I explore as a host?',
      'Switch to host in the same browser workspace to inspect simulated bookings, check in a driver and complete a charging session. The host dashboard also supports creating and editing fictional listings.',
    ],
    [
      'How are home addresses protected?',
      'Maps display approximate locations. Never place a home address, entry code or personal contact details in public descriptions or photographs. Exact residential access information is not collected for public discovery.',
    ],
    [
      'Can I withdraw my information?',
      'Supabase account settings provide export, interest-form withdrawal and deletion-request workflows. Demo submissions use disposable test data in an isolated browser workspace.',
    ],
    ...(demo
      ? [
          [
            'How do I test the complete demo?',
            'Continue as driver, reserve a future slot, simulate its deposit and balance, then switch to host in the same browser. Verify the booking code, simulate arrival, start charging and complete the session. Failed payments, cancellations and refunds are simulations too.',
          ],
        ]
      : []),
  ];
  return (
    <div className="page max-w-3xl">
      <p className="eyebrow">A few helpful answers</p>
      <h1 className="my-5 text-4xl font-semibold">A clearer road ahead.</h1>
      <p className="mb-8 text-sm leading-7 muted">
        How to explore the portfolio demo and understand the marketplace workflows.
      </p>
      <div className="space-y-3">
        {qa.map(([q, a]) => (
          <details key={q} className="panel p-5">
            <summary className="cursor-pointer text-sm font-semibold">{q}</summary>
            <p className="mt-4 text-sm leading-7 muted">{a}</p>
          </details>
        ))}
      </div>
      <p className="mt-8 text-sm muted">
        Still looking for an answer?{' '}
        <Link className="text-teal-800 underline" href="/contact">
          Contact information
        </Link>
      </p>
    </div>
  );
}
export function Privacy() {
  const demo = appMode() === 'demo';
  const sections = [
    [
      'Information you choose to provide',
      'Use fictional details in the demo. The interest-form workflow accepts email, city, role, vehicle category and consent. Supabase mode separately supports account identity, host specifications, photographs, saved chargers and review history. Payment-card, bank and UPI credentials are outside the demonstration.',
    ],
    [
      'Location and photographs',
      'Optional browser location is used to suggest a supported city and is not stored by VoltNest. Public map pins are approximate. Do not put private addresses, faces, number plates or entry codes in listing content. Draft photos are restricted to their owner and reviewers; uploaded images are sanitized before approved publication.',
    ],
    [
      'How information is used',
      'We use account information to provide access, review applications, remember preferences and handle verified privacy requests. Interest-form consent is separate from optional advertising preferences. We do not sell a list of drivers or hosts to advertisers, and we do not use booking or account details as ad-targeting parameters.',
    ],
    [
      'Storage and access',
      demo
        ? 'This fictional demo uses server-side SQLite, isolated by a signed browser workspace cookie. It can reset and is not durable production storage. Real account data belongs in the separately configured Supabase service.'
        : 'Real accounts and submissions use the configured Supabase database, authentication and storage services with access restrictions. The product preview does not silently store personal information in a demo database when those services are unavailable.',
    ],
    [
      'Your choices',
      'You can edit account preferences, withdraw verified interest-form consent, export your account data, and submit an account-deletion request from account settings. Deletion requests are reviewed so necessary audit records and other people’s data are handled appropriately. Request status is visible to the account owner.',
    ],
    [
      'Retention and contact',
      'The operator must configure and publish the applicable retention period and a working contact before enabling real submissions. Until then, public collection remains unavailable. A deletion request is not presented as completed until it has been processed.',
    ],
    [
      'Cookies and optional advertising',
      'Essential cookies maintain authentication and, in development, an isolated demo workspace. Advertising is disabled by default. If enabled later, Google AdSense may use cookies or similar identifiers, including for non-personalized ads. Advertising preferences are separate from account access and can be changed through the privacy controls. Declining advertising must not prevent essential product use.',
    ],
    [
      'Independent facility responsibility',
      'Hosts are responsible for authorization, electrical safety, maintenance, lawful use and compatibility. VoltNest does not own, install or operate charging equipment. Application review is not electrical certification, and an availability indication does not prove that a charger is operational.',
    ],
  ];
  return (
    <article className="page max-w-3xl">
      <p className="eyebrow">Privacy & safety</p>
      <h1 className="my-5 text-4xl font-semibold">Trust starts with clarity.</h1>
      <p className="text-sm leading-7 muted">
        These disclosures describe the portfolio demonstration and its separate Supabase account
        workflows. Use fictional information when exploring the demo.
      </p>
      {sections.map(([title, body]) => (
        <section className="mt-8" key={title}>
          <h2 className="mb-3 text-xl font-semibold">{title}</h2>
          <p className="text-sm leading-7 muted">{body}</p>
        </section>
      ))}
      <section className="mt-8 panel p-6">
        <h2 className="mb-3 text-xl font-semibold">Questions or requests</h2>
        <p className="text-sm leading-7 muted">
          {publicSiteConfig.contactEmail ? (
            <a href={`mailto:${publicSiteConfig.contactEmail}`} className="text-teal-800 underline">
              {publicSiteConfig.contactEmail}
            </a>
          ) : (
            'Public submissions are closed when a contact and retention policy are unavailable.'
          )}{' '}
          You can also review available{' '}
          <a className="text-teal-800 underline" href="/account">
            account privacy controls
          </a>
          .
        </p>
      </section>
    </article>
  );
}
export function Contact() {
  return (
    <div className="page max-w-3xl">
      <p className="eyebrow">Let’s keep the connection clear</p>
      <h1 className="my-5 text-4xl font-semibold">A question about VoltNest?</h1>
      <p className="mb-8 text-sm leading-7 muted">
        Read the FAQs for demo access, simulated bookings, host applications and privacy controls.
      </p>
      <div className="panel p-7">
        <Leaf className="mb-4 text-teal-700" />
        <h2 className="mb-3 text-xl font-semibold">About this portfolio project</h2>
        {publicSiteConfig.contactEmail ? (
          <p className="text-sm leading-7 muted">
            Contact the operator at{' '}
            <a
              href={`mailto:${publicSiteConfig.contactEmail}`}
              className="font-semibold text-teal-800 underline"
            >
              {publicSiteConfig.contactEmail}
            </a>
            . Do not send passwords, financial details or private access codes.
          </p>
        ) : (
          <p className="text-sm leading-7 muted">
            VoltNest is an engineering portfolio project. Explore the walkthrough for the driver and
            host experience, and use fictional information in the interactive demo.
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/faq">Read the FAQs</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/guides">Charging guides</Link>
          </Button>
        </div>
      </div>
      <p className="mt-7 text-xs leading-6 muted">
        VoltNest does not provide emergency charging or roadside assistance. For immediate safety
        concerns, contact the facility operator or the appropriate local emergency service.
      </p>
    </div>
  );
}
export function Terms() {
  return (
    <article className="page max-w-3xl">
      <p className="eyebrow">Demo terms</p>
      <h1 className="my-5 text-4xl font-semibold">Clear expectations, from the start.</h1>
      {[
        [
          'Current availability',
          'VoltNest is a software portfolio project. Its interactive demo uses fictional chargers, simulated payments and disposable browser workspaces. Real charging reservations and payments are disabled.',
        ],
        [
          'Marketplace role',
          'VoltNest connects drivers and independent hosts. It does not own, install or operate charging facilities, supply electricity, employ operators or certify safety. Hosts must be authorized to offer facilities and remain responsible for safe, lawful operation and accurate listing information.',
        ],
        [
          'Simulated fees and advertising',
          'The simulator models zero commission, a deposit and balance, cancellations, refunds and host earnings using fictional funds. Advertising is disabled in the demo and preview modes.',
        ],
        [
          'Responsible participation',
          'Provide accurate information, use only photographs you are authorized to share, and avoid private addresses or access codes in public content. Do not submit harmful, misleading or unlawful content or attempt to bypass account, privacy or application controls. Applications may be declined or disabled with an administrative record.',
        ],
        [
          'Accounts and data',
          'Protect your sign-in credentials and use account settings for verified privacy requests. Administrator access is separately provisioned. The privacy information explains the intended handling of accounts, applications, interests and optional advertising.',
        ],
        [
          'Demonstration scope',
          'Booking records and receipts describe simulated software events. Physical charger access, energy delivery, payment settlement and operational support are outside this portfolio demonstration.',
        ],
      ].map(([title, body]) => (
        <section key={title} className="mt-8">
          <h2 className="mb-3 text-xl font-semibold">{title}</h2>
          <p className="text-sm leading-7 muted">{body}</p>
        </section>
      ))}
      <p className="mt-8 text-xs muted">
        Last updated 1 December 2026 ·{' '}
        <Link href="/privacy" className="text-teal-800 underline">
          Privacy & safety
        </Link>
      </p>
    </article>
  );
}
