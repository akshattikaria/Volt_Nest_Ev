export const guides = [
  {
    slug: 'choose-the-right-connector',
    category: 'Compatibility',
    minutes: 4,
    title: 'Start with the connector, not just the power.',
    summary:
      'A practical way to compare your vehicle, its charging inlet, and a host’s declared equipment.',
    sections: [
      [
        'Read your vehicle’s charging specification',
        'Look up the inlet type and supported AC and DC charging in the manufacturer’s handbook. A matching-looking plug is only the first check: the vehicle, cable, charger and communication standard must all be compatible. Do not assume a two-wheeler can use a car charger.',
      ],
      [
        'Understand AC and DC',
        'With AC charging, the vehicle’s onboard charger converts the supply to charge the battery. A DC charger performs that conversion outside the vehicle. A high advertised charger power does not mean your vehicle can accept the same power. The onboard limit, battery condition and equipment can reduce it.',
      ],
      [
        'Use the listing as a starting point',
        'Compare the connector, current type, declared power and compatible vehicle categories separately. Type 2 and CCS2 serve different charging configurations. LECCS is a light electric vehicle configuration and must be explicitly supported by the vehicle. Ask the host about the supplied cable and manufacturer-approved equipment.',
      ],
      [
        'Avoid improvised connections',
        'Do not use a household socket, extension lead or adaptor simply because it fits. The installation needs appropriate protection and authorization, and the vehicle manufacturer’s guidance still applies. If details are unclear, choose another facility rather than improvising.',
      ],
    ],
    source:
      'Vehicle documentation is the source of truth for compatibility. This guide is general planning information, not electrical installation advice.',
  },
  {
    slug: 'plan-your-charging-stop',
    category: 'For drivers',
    minutes: 3,
    title: 'Plan a charging stop with a little breathing room.',
    summary:
      'Check access, timing and an alternative location before building a journey around a charger.',
    sections: [
      [
        'Check the whole visit',
        'A charger may sit inside a hotel, office or residential parking area. Ask about parking access, security desks, vehicle height restrictions and whether you need to remain with the vehicle. Review opening hours in India Standard Time and allow for arrival and departure.',
      ],
      [
        'Time is different from energy',
        'A fixed slot reserves a period of access. It does not promise a particular battery percentage or number of kilowatt-hours. The vehicle’s starting charge, charging curve, temperature and equipment influence how much energy can be delivered.',
      ],
      [
        'Confirm before depending on a facility',
        'A host-declared listing or an approved application does not establish that the equipment is working at that moment. Check the host’s current instructions and keep enough range to reach an alternative. VoltNest is in prelaunch and must not be used to plan a real reservable stop today.',
      ],
      [
        'Know how payment will work',
        'VoltNest’s planned model has no booking commission. Charging fees will be paid directly to the host. The host’s charge, access conditions and any cancellation terms should be clear before a real reservation. No actual charging payments or reservations are available in the prelaunch product.',
      ],
    ],
    source:
      'Always follow your vehicle manufacturer’s charging and travel guidance. VoltNest does not provide emergency charging or roadside assistance.',
  },
  {
    slug: 'prepare-to-host',
    category: 'For hosts',
    minutes: 5,
    title: 'A useful host listing starts with clear expectations.',
    summary: 'What to prepare before applying to share an authorized charging facility.',
    sections: [
      [
        'Confirm that you can offer the facility',
        'You must own, control or have permission to offer the charging location. Review the permissions that apply to the property and equipment with the appropriate professionals. VoltNest does not install, operate or certify a charger, and application approval is not a safety inspection.',
      ],
      [
        'Record the technical facts',
        'Use the charger’s manufacturer documentation to identify its connector, AC or DC supply, rated power and supported vehicle categories. Include whether a cable is provided. Keep these facts separate from the description of the place, and do not claim compatibility you have not established.',
      ],
      [
        'Make arrival predictable',
        'Describe parking and access restrictions without publishing a private home address, entry code or personal phone number. Choose approximate public map coordinates. Use honest photographs, and exclude faces, registration plates and information that does not need to be public.',
      ],
      [
        'Set realistic availability',
        'Only offer hours you can support, and allow enough time for access and departure. Review indicative fixed-slot prices and explain what they cover. During prelaunch, this information is for preparing the network; it does not create real bookable slots.',
      ],
      [
        'Prepare for review and feedback',
        'Save a draft, upload the relevant photos, and submit when the application is ready. A reviewer may request changes. You can revise the application before submitting it again. Do not treat approval as a promise of customers, earnings or a launch date.',
      ],
    ],
    source:
      'Electrical safety, maintenance, lawful use and authorization remain the host’s responsibility. Consult qualified professionals where necessary.',
  },
  {
    slug: 'understand-charging-prices',
    category: 'Pricing',
    minutes: 3,
    title: 'Know what a charging price actually covers.',
    summary:
      'Reserved time, electricity, parking and platform fees are different things. Ask the right questions.',
    sections: [
      [
        'Read the pricing unit',
        'A fixed-slot price is a charge for a reserved time period. It is not automatically an energy tariff per kilowatt-hour. Metered pricing, parking and time-based access can describe different services. Confirm the host’s stated pricing unit before agreeing to pay.',
      ],
      [
        'Check what is included',
        'Ask whether parking and access charges are included in the displayed host price. Do not assume an indicative prelaunch price is a binding live offer. The real product will need clear host terms before reservations are enabled.',
      ],
      [
        'Understand VoltNest’s role',
        'VoltNest plans to earn from clearly labelled advertising instead of taking a commission from charging bookings. Drivers will pay hosts directly. VoltNest does not collect a deposit, settle funds to hosts or verify an external payment in the prelaunch product.',
      ],
      [
        'Keep demonstrations separate',
        'The development demo includes simulated deposits, balances and receipts so the engineering workflow can be tested. Those records are fictional. They are not payment confirmations, tax invoices, payouts or promises of energy delivery.',
      ],
    ],
    source:
      'This guide explains the planned marketplace experience. It is not a statement of an electricity tariff or a finalized commercial agreement.',
  },
] as const;
