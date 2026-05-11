// Seeded IRIS demo constants, roles, navigation, icons, and provider/driver data.
window.IRIS = window.IRIS || {};

const STORAGE_KEY = 'iris-parking-platform-state-v1';
const WEBGL_DISABLED_KEY = 'iris-parking-webgl-disabled';
const SPATIAL_LAYOUT_VERSION = 2;
const VISUAL_SPOTS_PER_LEVEL = 40;
const OCCUPANCY_SYNC_MS = 3600;
const ASSIGNED_LEVEL = 3;
const ASSIGNED_ZONE = 'B';
const ASSIGNED_SPOT = 'B-329';
const ASSIGNED_SPOT_REASON = 'IRIS selected B-329 because it is open, camera-confirmed, near the ramp exit, close to your destination, and outside restricted zones.';
const providerTypes = [
  'University',
  'Apartment Complex',
  'Office Building',
  'Event Venue',
  'Shopping Center',
  'Municipal Government',
  'Hospital',
  'Private Business',
  'Church',
  'Individual Property Owner',
  'Commercial Parking Company',
  'Other'
];

const navConfig = {
  provider: [
    { id: 'provider', label: 'Operations', icon: 'dashboard' },
    { id: 'detection', label: 'Camera detection', icon: 'camera' },
    { id: 'driver', label: 'Driver preview', icon: 'route' },
    { id: 'account', label: 'Account', icon: 'shield' }
  ],
  driver: [
    { id: 'driver', label: 'Find parking', icon: 'route' },
    { id: 'account', label: 'Account', icon: 'shield' }
  ]
};

const titles = {
  provider: {
    title: 'Provider command center',
    subtitle: 'Portfolio-wide parking operations, inventory, camera inference, rules, and revenue.'
  },
  detection: {
    title: 'Camera detection control',
    subtitle: 'Assign cameras, detect stalls, map zones, and publish occupancy to every role-aware surface.'
  },
  driver: {
    title: 'Driver parking guidance',
    subtitle: 'Free driver experience with live availability, exact location, and navigable 3D parking visualization.'
  },
  account: {
    title: 'Role and account settings',
    subtitle: 'Role-based permissions, provider billing, and supported operator models.'
  }
};

const icons = {
  dashboard: '<svg class="iris-icon" viewBox="0 0 24 24"><path d="M4 13h6V4H4v9Z"/><path d="M14 20h6V4h-6v16Z"/><path d="M4 20h6v-3H4v3Z"/></svg>',
  camera: '<svg class="iris-icon" viewBox="0 0 24 24"><path d="M5 7h9a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z"/><path d="m17 11 4-2v6l-4-2"/></svg>',
  route: '<svg class="iris-icon" viewBox="0 0 24 24"><path d="M5 19c5-9 9 1 14-8"/><path d="M14 5h5v5"/><path d="M7 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z"/></svg>',
  shield: '<svg class="iris-icon" viewBox="0 0 24 24"><path d="M12 3 5 6v5c0 4.5 2.9 8.4 7 10 4.1-1.6 7-5.5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-5"/></svg>',
  plus: '<svg class="iris-icon" viewBox="0 0 24 24"><path d="M12 5v14"/><path d="M5 12h14"/></svg>',
  scan: '<svg class="iris-icon" viewBox="0 0 24 24"><path d="M4 8V5a1 1 0 0 1 1-1h3"/><path d="M16 4h3a1 1 0 0 1 1 1v3"/><path d="M20 16v3a1 1 0 0 1-1 1h-3"/><path d="M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 12h8"/></svg>'
};

const seedState = {
  currentRole: null,
  activeView: 'provider',
  selectedPropertyId: 'prop-charlotte',
  selectedLotId: 'lot-east1',
  driverLotId: 'lot-east1',
  driverLevel: 3,
  driverSpotLabel: 'B-329',
  provider: {
    onboarded: false,
    organizationName: 'Crown City Parking Group',
    providerType: 'Commercial Parking Company',
    contactName: 'Avery Morgan',
    contactEmail: 'ops@example.com',
    billing: {
      customerType: 'paid_provider',
      plan: 'Operator Pro - paid monthly',
      status: 'Active paid workspace'
    },
    providerParking: {
      freeInManagedLots: true
    },
    permissions: [
      'properties:read',
      'properties:write',
      'lots:read',
      'lots:write',
      'lots:delete',
      'cameras:assign',
      'pricing:write',
      'rules:write',
      'analytics:read',
      'provider_parking:free'
    ],
    properties: [
      {
        id: 'prop-charlotte',
        name: 'UNC Charlotte Demo Campus',
        address: '9201 University City Blvd, Charlotte, NC 28223',
        providerType: 'University',
        notes: 'Demo property seeded from public campus parking references. Not an official live integration.',
        facilities: [
          {
            id: 'lot-cri',
            name: 'CRI Deck 1 Demo',
            address: 'Robert D. Snyder Rd, Charlotte, NC 28223',
            type: 'Deck',
            levels: 7,
            totalCapacity: 1347,
            spotCounts: [193, 193, 193, 193, 193, 192, 190],
            reserved: 86,
            handicap: 28,
            ev: 18,
            staff: 520,
            visitor: 160,
            operatingHours: '24/7 with permit and visitor payment rules',
            pricingRules: '$5 first hour, $2 each additional hour, $15 daily max for visitor mode',
            validationRules: 'RFID permit, pay-on-foot visitor validation, event override',
            restrictions: 'Faculty, staff, student, visitor, and event configuration by level',
            notes: 'Seven-level public demo structure with published 1,347-space capacity.',
            metadata: 'Source: UNC Charlotte public article on CRI Deck 1 design and capacity.',
            images: ['parking-map.pdf'],
            occupancy: 68,
            cameras: [
              { id: 'CRI-L1-A', level: 1, zone: 'A', status: 'online', spacesDetected: 188, confidence: 97 },
              { id: 'CRI-L4-V', level: 4, zone: 'Visitor', status: 'online', spacesDetected: 180, confidence: 95 },
              { id: 'CRI-L7-EV', level: 7, zone: 'EV', status: 'calibrating', spacesDetected: 164, confidence: 86 }
            ],
            zones: ['A', 'B', 'Visitor', 'EV', 'Permit']
          },
          {
            id: 'lot-east1',
            name: 'East Deck 1 Demo',
            address: 'Mary Alexander Rd, Charlotte, NC 28223',
            type: 'Deck',
            levels: 5,
            totalCapacity: 760,
            spotCounts: [152, 152, 152, 152, 152],
            reserved: 44,
            handicap: 20,
            ev: 10,
            staff: 210,
            visitor: 190,
            operatingHours: '24/7 with visitor level rules',
            pricingRules: 'Visitor payment and permit validation by level',
            validationRules: 'Visitor entry on Level 1, permit access by zone',
            restrictions: 'East Deck demo levels map to visitor, commuter, and staff permissions',
            notes: 'Public campus map lists East Deck 1, East Deck 2, and East Deck 3.',
            metadata: 'Source: UNC Charlotte parking map and facilities building listing.',
            images: ['parking-map.pdf'],
            occupancy: 61,
            cameras: [
              { id: 'ED1-L1-Gate', level: 1, zone: 'Gate', status: 'online', spacesDetected: 150, confidence: 96 },
              { id: 'ED1-L3-B', level: 3, zone: 'B', status: 'online', spacesDetected: 151, confidence: 98 }
            ],
            zones: ['Gate', 'A', 'B', 'Visitor', 'Permit']
          },
          {
            id: 'lot-north',
            name: 'North Deck Demo',
            address: 'N Poplar St, Charlotte, NC 28223',
            type: 'Deck',
            levels: 6,
            totalCapacity: 960,
            spotCounts: [160, 160, 160, 160, 160, 160],
            reserved: 70,
            handicap: 22,
            ev: 14,
            staff: 300,
            visitor: 40,
            operatingHours: '24/7 permit access with event overrides',
            pricingRules: 'Permit-first deck with configurable event pricing',
            validationRules: 'Permit, event, and overflow validation',
            restrictions: 'Demo student, faculty, staff, event, and overflow zones',
            notes: 'Public campus map lists North Deck as a campus parking area.',
            metadata: 'Demo geometry uses public map naming and generalized deck levels.',
            images: ['parking-map.pdf'],
            occupancy: 42,
            cameras: [
              { id: 'ND-L1-A', level: 1, zone: 'A', status: 'online', spacesDetected: 158, confidence: 96 },
              { id: 'ND-L5-P', level: 5, zone: 'Permit', status: 'online', spacesDetected: 156, confidence: 93 }
            ],
            zones: ['A', 'B', 'Permit', 'Event']
          }
        ]
      },
      {
        id: 'prop-apartment',
        name: 'Meridian Apartments Demo',
        address: '2140 Hawkins St, Charlotte, NC',
        providerType: 'Apartment Complex',
        notes: 'Small to mid-sized provider with resident, guest, and staff lots.',
        facilities: [
          {
            id: 'lot-meridian-garage',
            name: 'Resident Garage',
            address: '2140 Hawkins St, Charlotte, NC',
            type: 'Garage',
            levels: 4,
            totalCapacity: 312,
            spotCounts: [78, 78, 78, 78],
            reserved: 64,
            handicap: 8,
            ev: 12,
            staff: 16,
            visitor: 28,
            operatingHours: '24/7 resident access',
            pricingRules: 'Monthly resident permit, guest passes by plate',
            validationRules: 'Resident RFID, guest QR, staff whitelist',
            restrictions: 'Resident-only after 9 PM except active guest sessions',
            notes: 'Designed for apartment operators with mixed resident and guest inventory.',
            metadata: 'Private apartment demo',
            images: [],
            occupancy: 74,
            cameras: [
              { id: 'MER-G-L2', level: 2, zone: 'Resident', status: 'online', spacesDetected: 76, confidence: 94 }
            ],
            zones: ['Resident', 'Guest', 'EV', 'Staff']
          },
          {
            id: 'lot-meridian-guest',
            name: 'Guest Surface Lot',
            address: '2140 Hawkins St, Charlotte, NC',
            type: 'Surface Lot',
            levels: 1,
            totalCapacity: 48,
            spotCounts: [48],
            reserved: 4,
            handicap: 2,
            ev: 2,
            staff: 4,
            visitor: 36,
            operatingHours: '6 AM - 1 AM',
            pricingRules: 'First 2 hours free, guest validation required after',
            validationRules: 'QR invite and license plate capture',
            restrictions: 'Towing after expired guest sessions',
            notes: 'Small lot example with simple surface geometry.',
            metadata: 'Apartment guest lot demo',
            images: [],
            occupancy: 37,
            cameras: [
              { id: 'MER-S-Gate', level: 1, zone: 'Guest', status: 'online', spacesDetected: 48, confidence: 91 }
            ],
            zones: ['Guest', 'ADA', 'EV']
          }
        ]
      },
      {
        id: 'prop-office',
        name: 'Southline Office Portfolio',
        address: 'Three office properties across Charlotte',
        providerType: 'Office Building',
        notes: 'Large operator model with HQ and satellite facilities under one account.',
        facilities: [
          {
            id: 'lot-hq-garage',
            name: 'HQ Garage',
            address: '401 Mint St, Charlotte, NC',
            type: 'Garage',
            levels: 8,
            totalCapacity: 1480,
            spotCounts: [185, 185, 185, 185, 185, 185, 185, 185],
            reserved: 210,
            handicap: 32,
            ev: 44,
            staff: 820,
            visitor: 210,
            operatingHours: '5 AM - 11 PM, badge access overnight',
            pricingRules: '$3 per 20 minutes, tenant validation up to 4 hours',
            validationRules: 'Tenant badge, visitor QR, event rule override',
            restrictions: 'Executive, tenant, visitor, dock, and fleet zones',
            notes: 'Enterprise operator example with high capacity and mixed rules.',
            metadata: 'Office portfolio demo',
            images: [],
            occupancy: 83,
            cameras: [
              { id: 'HQ-L1-Gate', level: 1, zone: 'Visitor', status: 'online', spacesDetected: 183, confidence: 98 },
              { id: 'HQ-L6-Exec', level: 6, zone: 'Executive', status: 'online', spacesDetected: 180, confidence: 96 }
            ],
            zones: ['Visitor', 'Tenant', 'Executive', 'Fleet', 'EV']
          }
        ]
      }
    ]
  },
  driver: {
    accountType: 'free_driver',
    permissions: ['parking:search', 'parking:reserve', 'parking:navigate', 'profile:read']
  }
};

window.IRIS.seedState = seedState;
window.IRIS.constants = { STORAGE_KEY, WEBGL_DISABLED_KEY, SPATIAL_LAYOUT_VERSION, VISUAL_SPOTS_PER_LEVEL, OCCUPANCY_SYNC_MS, ASSIGNED_LEVEL, ASSIGNED_ZONE, ASSIGNED_SPOT };
