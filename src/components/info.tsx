import { SiteLink as Link } from './site-link';
import { ArrowRight, Car, PlugZap, ShieldCheck, BadgeIndianRupee, Leaf } from 'lucide-react';
import { Button } from './ui/button';
import { appMode } from '@/lib/server/context';
import { publicSiteConfig } from '@/lib/config';
export function HowItWorks() {
  const demo = appMode() === 'demo';
  const steps = demo
    ? [
        [
          Car,
          '01 · Find your space',
          'Explore clearly fictional chargers. Search by city, connector and vehicle category.',
        ],
        [
          PlugZap,
          '02 · Try a reservation',
          'Reserve a future demo slot. The simulated deposit is part of the total, and no real money is collected.',
        ],
        [
          ShieldCheck,
          '03 · Test the full journey',
          'Simulate the balance payment, switch to host, verify the code, and complete a session.',
        ],
      ]
    : [
        [
          Car,
          '01 · Tell us what you need',
          'Register your interest in the cities and vehicle categories that matter to you. Real reservations are not open yet.',
        ],
        [
          PlugZap,
          '02 · Help build the network',
          'Authorized hosts can prepare an application with technical specifications, photos and realistic availability.',
        ],
        [
          ShieldCheck,
          '03 · Charge with clarity',
          'When reservations launch, review the host’s terms and compatibility before booking. Charging fees will be paid directly to the host.',
        ],
      ];
  return (
    <div className="page max-w-5xl">
      <p className="eyebrow">Good energy. Shared.</p>
      <h1 className="my-5 text-4xl font-semibold md:text-5xl">
        A little space.
        <br />
        <span className="text-teal-700">A lot of possibility.</span>
      </h1>
      <p className="max-w-2xl text-sm leading-7 muted">
        VoltNest connects EV drivers with independent charging hosts. We help make the information
        clearer and the connection simpler.{' '}
        {demo
          ? 'This is a fictional engineering demonstration.'
          : 'We are preparing the network before opening reservations.'}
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
          <h2 className="text-2xl font-semibold">No booking commission. Clearer connections.</h2>
          <p className="my-4 text-sm leading-7 muted">
            VoltNest’s planned revenue comes from clearly labelled advertising, rather than taking a
            percentage of charging fees. Drivers will pay hosts directly when reservations open.
            VoltNest does not collect a charging deposit, redistribute money, or verify an outside
            payment.{' '}
            {demo &&
              'A new ₹200 simulated session now shows ₹200 in estimated host earnings and ₹0 platform commission.'}
          </p>
          <p className="text-sm leading-7 muted">
            Advertising is optional and remains inactive until configured and approved. An ad is not
            a charger recommendation or a safety endorsement, and it will not change search ranking.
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
          <Link href={demo ? '/explore' : '/guides'}>
            {demo ? 'Explore the demo' : 'Read the charging guides'}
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
      'No. VoltNest is in prelaunch. We are preparing accounts, host applications and the network before enabling real reservations. Do not build a real journey around this website yet.',
    ],
    [
      'Does VoltNest take commission?',
      'No. The planned business model is advertising-supported with zero VoltNest booking commission. When reservations open, charging fees will be paid directly to the host. There is no live charging checkout or deposit collection.',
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
      'Hosts can save a draft, upload photos and submit for review. A reviewer may request changes, approve or reject the application with a reason. Approval does not open bookings during prelaunch and does not promise earnings or a launch date.',
    ],
    [
      'Will there be ads everywhere?',
      'No. Optional labelled advertising is limited to public information pages. It is excluded from sign-in, account settings, applications, administration and transactional screens. Ads stay inactive until provider setup and approval are complete.',
    ],
    [
      'Do advertisements influence charger ranking?',
      'No. An advertisement is separate from discovery results and does not imply that a facility is recommended, compatible or verified by VoltNest.',
    ],
    [
      'How are home addresses protected?',
      'Maps display approximate locations. Never place a home address, entry code or personal contact details in public descriptions or photographs. Exact residential access information is not collected for public discovery.',
    ],
    [
      'Can I withdraw my information?',
      'Signed-in account settings provide access to your data and privacy requests. Waitlist consent can be withdrawn through a verified account. The operator must publish a working privacy contact and retention policy before collecting real prelaunch submissions.',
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
        What is available now, what comes later, and how the marketplace works.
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
      'Prelaunch interests include email, city, driver/host interest, vehicle category and consent. Accounts include a verified identity and display name. Hosts may submit facility specifications, availability and photographs. Saved chargers, application revisions and necessary security/audit events support the service. We do not collect real payment-card, bank or UPI credentials.',
    ],
    [
      'Location and photographs',
      'Optional browser location is used to suggest a supported city and is not stored by VoltNest. Public map pins are approximate. Do not put private addresses, faces, number plates or entry codes in listing content. Draft photos are restricted to their owner and reviewers; uploaded images are sanitized before approved publication.',
    ],
    [
      'How information is used',
      'We use account information to provide access, review applications, remember preferences and handle verified privacy requests. Launch-interest consent is separate from optional advertising preferences. We do not sell a list of drivers or hosts to advertisers, and we do not use booking or account details as ad-targeting parameters.',
    ],
    [
      'Storage and access',
      demo
        ? 'This fictional demo uses server-side SQLite, isolated by a signed browser workspace cookie. It can reset and is not durable production storage. Real account data belongs in the separately configured Supabase service.'
        : 'Real accounts and submissions use the configured Supabase database, authentication and storage services with access restrictions. The product preview does not silently store personal information in a demo database when those services are unavailable.',
    ],
    [
      'Your choices',
      'You can edit account preferences, withdraw verified waitlist consent, export your account data, and submit an account-deletion request from account settings. Deletion requests are reviewed so necessary audit records and other people’s data are handled appropriately. Request status is visible to the account owner.',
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
        These prelaunch disclosures describe the product’s intended data handling. VoltNest is a
        provisional brand. The operator’s final contact and retention details must be published
        before real information is collected.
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
            'A public contact will be published before sign-ups open.'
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
        Read the FAQs for prelaunch availability, host applications and the planned commission-free
        model.
      </p>
      <div className="panel p-7">
        <Leaf className="mb-4 text-teal-700" />
        <h2 className="mb-3 text-xl font-semibold">Prelaunch enquiries</h2>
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
            Contact details will be published before sign-ups open. Until then, please do not send
            personal or facility information. No real reservations are available.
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
      <p className="eyebrow">Prelaunch terms</p>
      <h1 className="my-5 text-4xl font-semibold">Clear expectations, from the start.</h1>
      {[
        [
          'Current availability',
          'VoltNest is a prelaunch software product. Real reservations and charging payments are disabled. Indicative host information is not a binding offer of access, energy delivery or a launch date. Development demos are fictional and clearly labelled.',
        ],
        [
          'Marketplace role',
          'VoltNest connects drivers and independent hosts. It does not own, install or operate charging facilities, supply electricity, employ operators or certify safety. Hosts must be authorized to offer facilities and remain responsible for safe, lawful operation and accurate listing information.',
        ],
        [
          'Planned fees and advertising',
          'VoltNest charges no booking commission. Charging fees will be paid directly to hosts when real reservations launch. Advertising may support the product but is separate from charger ranking and is not an endorsement. No ad earnings, host revenue or customer demand is guaranteed.',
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
          'Before reservations launch',
          'Real booking terms, direct-host payment arrangements, cancellation processes and operational support will need to be published and reviewed before physical reservations are enabled. These prelaunch notes do not replace those future agreements.',
        ],
      ].map(([title, body]) => (
        <section key={title} className="mt-8">
          <h2 className="mb-3 text-xl font-semibold">{title}</h2>
          <p className="text-sm leading-7 muted">{body}</p>
        </section>
      ))}
      <p className="mt-8 text-xs muted">
        Last updated 29 October 2026 ·{' '}
        <Link href="/privacy" className="text-teal-800 underline">
          Privacy & safety
        </Link>
      </p>
    </article>
  );
}
