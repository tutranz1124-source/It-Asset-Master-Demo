// Browser-compatible in-memory + sessionStorage Store for static GitHub Pages demo.
import {
  chooseMutation,
  DEFAULT_HARDWARE,
  DEFAULT_SETTINGS,
  DomainError,
  normalizeState,
  publicState,
  receiptFor,
  validateEnvelope,
} from './domain.mjs';

const STORAGE_KEY = 'itam_demo_state_v34';

function createDemoSeedState() {
  const now = '2026-12-20T09:00:00.000Z';
  const yesterday = '2026-12-19T14:30:00.000Z';
  const lastWeek = '2026-12-14T10:15:00.000Z';
  const twoWeeksAgo = '2026-12-06T08:45:00.000Z';

  const staff = [
    {
      id: '10000000-0000-4000-8000-000000000001',
      name: 'Alex Rivera',
      email: 'alex.rivera@acmedemo.example',
      staffCode: 'ACME-001',
      site: 'Demo Office A',
      department: 'Design',
      title: 'Senior Product Designer',
      employmentType: 'Full-time',
      level: 'L4',
      seniority: 'Senior',
      reportingManager: 'Jordan Brooks',
      managerEmail: 'jordan.brooks@acmedemo.example',
      region: 'APAC',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000002',
      name: 'Priya Patel',
      email: 'priya.patel@acmedemo.example',
      staffCode: 'ACME-002',
      site: 'Demo Office A',
      department: 'Engineering',
      title: 'Staff Software Engineer',
      employmentType: 'Full-time',
      level: 'L5',
      seniority: 'Staff',
      reportingManager: 'Owen Grant',
      managerEmail: 'owen.grant@acmedemo.example',
      region: 'APAC',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000003',
      name: 'Marcus Chen',
      email: 'marcus.chen@acmedemo.example',
      staffCode: 'ACME-003',
      site: 'Demo Office B',
      department: 'Operations',
      title: 'Operations Specialist',
      employmentType: 'Full-time',
      level: 'L3',
      seniority: 'Mid',
      reportingManager: 'Elena Rossi',
      managerEmail: 'elena.rossi@acmedemo.example',
      region: 'EMEA',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000004',
      name: 'Sofia Morales',
      email: 'sofia.morales@acmedemo.example',
      staffCode: 'ACME-004',
      site: 'Demo Office B',
      department: 'Design',
      title: '3D Motion Designer',
      employmentType: 'Full-time',
      level: 'L4',
      seniority: 'Senior',
      reportingManager: 'Jordan Brooks',
      managerEmail: 'jordan.brooks@acmedemo.example',
      region: 'EMEA',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000005',
      name: "Liam O'Connor",
      email: 'liam.oconnor@acmedemo.example',
      staffCode: 'ACME-005',
      site: 'Demo Office C',
      department: 'Marketing',
      title: 'Creative Producer',
      employmentType: 'Full-time',
      level: 'L3',
      seniority: 'Mid',
      reportingManager: 'Clara Bennett',
      managerEmail: 'clara.bennett@acmedemo.example',
      region: 'AMER',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000006',
      name: 'Hana Sato',
      email: 'hana.sato@acmedemo.example',
      staffCode: 'ACME-006',
      site: 'Demo Office A',
      department: 'IT',
      title: 'IT Systems Engineer',
      employmentType: 'Full-time',
      level: 'L4',
      seniority: 'Senior',
      reportingManager: 'Owen Grant',
      managerEmail: 'owen.grant@acmedemo.example',
      region: 'APAC',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000007',
      name: 'Jordan Brooks',
      email: 'jordan.brooks@acmedemo.example',
      staffCode: 'ACME-007',
      site: 'Demo Office A',
      department: 'Design',
      title: 'Head of Design',
      employmentType: 'Full-time',
      level: 'L6',
      seniority: 'Lead',
      reportingManager: 'Clara Bennett',
      managerEmail: 'clara.bennett@acmedemo.example',
      region: 'APAC',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000008',
      name: 'Elena Rossi',
      email: 'elena.rossi@acmedemo.example',
      staffCode: 'ACME-008',
      site: 'Demo Office B',
      department: 'Operations',
      title: 'Operations Manager',
      employmentType: 'Full-time',
      level: 'L5',
      seniority: 'Lead',
      reportingManager: 'Clara Bennett',
      managerEmail: 'clara.bennett@acmedemo.example',
      region: 'EMEA',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000009',
      name: 'Noah Kim',
      email: 'noah.kim@acmedemo.example',
      staffCode: 'ACME-009',
      site: 'Remote Hub',
      department: 'Finance',
      title: 'Financial Analyst',
      employmentType: 'Full-time',
      level: 'L3',
      seniority: 'Mid',
      reportingManager: 'Owen Grant',
      managerEmail: 'owen.grant@acmedemo.example',
      region: 'AMER',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000010',
      name: 'Maya Singh',
      email: 'maya.singh@acmedemo.example',
      staffCode: 'ACME-010',
      site: 'Demo Office C',
      department: 'People',
      title: 'People Partner',
      employmentType: 'Full-time',
      level: 'L3',
      seniority: 'Mid',
      reportingManager: 'Clara Bennett',
      managerEmail: 'clara.bennett@acmedemo.example',
      region: 'AMER',
      status: 'Active',
      updatedAt: now,
    },
    {
      id: '10000000-0000-4000-8000-000000000011',
      name: 'Owen Grant',
      email: 'owen.grant@acmedemo.example',
      staffCode: 'ACME-011',
      site: 'Demo Office A',
      department: 'Engineering',
      title: 'VP of Engineering',
      employmentType: 'Full-time',
      level: 'L6',
      seniority: 'Executive',
      reportingManager: 'Clara Bennett',
      managerEmail: 'clara.bennett@acmedemo.example',
      region: 'APAC',
      status: 'Offboarded',
      updatedAt: lastWeek,
    },
    {
      id: '10000000-0000-4000-8000-000000000012',
      name: 'Clara Bennett',
      email: 'clara.bennett@acmedemo.example',
      staffCode: 'ACME-012',
      site: 'Remote Hub',
      department: 'Sales',
      title: 'Account Executive',
      employmentType: 'Contractor',
      level: 'L3',
      seniority: 'Mid',
      reportingManager: 'Elena Rossi',
      managerEmail: 'elena.rossi@acmedemo.example',
      region: 'AMER',
      status: 'Offboarded',
      updatedAt: twoWeeksAgo,
    },
  ];

  // [tag, category, brand, model, site, location, status, staffId, dept, purchaseDate, cost, condition, perfRate, deletedAt]
  const rawAssets = [
    ['ACME-001', 'Mac', 'Apple', 'MacBook Pro 16" M3 Max', 'Demo Office A', 'Demo Office A - Floor 3', 'Checked out', staff[0].id, 'Design', '2025-02-10', 4850, 'Excellent', 98, null],
    ['ACME-002', 'Mac', 'Apple', 'MacBook Pro 14" M3 Pro', 'Demo Office A', 'Demo Office A - Floor 3', 'Checked out', staff[1].id, 'Engineering', '2025-06-18', 3290, 'Excellent', 96, null],
    ['ACME-003', 'Laptop', 'Dell', 'Latitude 5440', 'Demo Office B', 'Demo Office B - Studio', 'Checked out', staff[2].id, 'Operations', '2024-03-12', 1850, 'Good', 88, null],
    ['ACME-004', 'Workstation', 'Dell', 'Precision 5680 RTX', 'Demo Office B', 'Demo Office B - Studio', 'Checked out', staff[3].id, 'Design', '2024-08-22', 4200, 'Excellent', 94, null],
    ['ACME-005', 'Laptop', 'Lenovo', 'ThinkPad X1 Carbon Gen 11', 'Demo Office C', 'Demo Office C - Hub', 'Checked out', staff[4].id, 'Marketing', '2023-11-05', 2450, 'Good', 84, null],
    ['ACME-006', 'Mac', 'Apple', 'MacBook Air 15" M3', 'Demo Office A', 'Demo Office A - Floor 3', 'Checked out', staff[5].id, 'IT', '2025-04-01', 2190, 'Excellent', 97, null],
    ['ACME-007', 'Monitor', 'Dell', 'UltraSharp U2723QE 4K', 'Demo Office A', 'Demo Office A - Floor 3', 'Checked out', staff[6].id, 'Design', '2024-01-19', 980, 'Good', 95, null],
    ['ACME-008', 'Monitor', 'LG', 'UltraFine 32UN880', 'Demo Office B', 'Demo Office B - Studio', 'Checked out', staff[7].id, 'Operations', '2023-07-14', 1120, 'Good', 91, null],
    ['ACME-009', 'Laptop', 'HP', 'EliteBook 840 G10', 'Remote Hub', 'Remote / Home', 'Checked out', staff[8].id, 'Finance', '2024-09-30', 1950, 'Good', 89, null],
    ['ACME-010', 'Mac', 'Apple', 'MacBook Air 13" M2', 'Demo Office C', 'Demo Office C - Hub', 'Checked out', staff[9].id, 'People', '2023-05-11', 1790, 'Good', 86, null],
    ['ACME-011', 'Laptop', 'Dell', 'XPS 15 9530', 'Demo Office A', 'Demo Office A - IT Cage', 'Available', null, '', '2026-02-01', 2890, 'Excellent', 99, null],
    ['ACME-012', 'Monitor', 'Dell', 'U2723QE 27" 4K', 'Demo Office A', 'Demo Office A - IT Cage', 'Available', null, '', '2025-09-15', 950, 'Excellent', 100, null],
    ['ACME-013', 'PC', 'HP', 'Z2 Mini G9 Workstation', 'Demo Office B', 'Demo Office B - Studio', 'Available', null, '', '2025-01-20', 2100, 'Good', 93, null],
    ['ACME-014', 'Audio', 'Sony', 'WH-1000XM5 Headset', 'Demo Office C', 'Demo Office C - Hub', 'Available', null, '', '2025-11-03', 490, 'Excellent', 96, null],
    ['ACME-015', 'Peripheral', 'Logitech', 'MX Master 3S + Keys Kit', 'Demo Office A', 'Demo Office A - IT Cage', 'Available', null, '', '2026-03-10', 310, 'Excellent', 100, null],
    ['ACME-016', 'Laptop', 'ASUS', 'ExpertBook B9', 'Demo Office B', 'Demo Office B - Studio', 'In repair', null, '', '2022-10-08', 2050, 'Fair', 65, null],
    ['ACME-017', 'Server', 'Dell', 'PowerEdge T350 Tower', 'Demo Office A', 'Demo Office A - IT Cage', 'In repair', null, '', '2021-04-22', 4600, 'Fair', 72, null],
    ['ACME-018', 'Laptop', 'Lenovo', 'ThinkPad T14 Gen 2', 'Demo Office C', 'Demo Office C - Hub', 'Broken', null, '', '2021-08-19', 1900, 'Poor', 42, null],
    ['ACME-019', 'Peripheral', 'Apple', 'iPad Air M2 Demo Kit', 'Remote Hub', 'Remote / Home', 'Lost', null, '', '2024-02-28', 1150, 'Unknown', 0, null],
    ['ACME-020', 'PC', 'HP', 'EliteDesk 800 G6', 'Demo Office A', 'Demo Office A - IT Cage', 'Retired', null, '', '2020-05-14', 1550, 'Fair', 58, null],
    ['ACME-021', 'Monitor', 'Dell', 'P2419H 24"', 'Demo Office B', 'Demo Office B - Studio', 'Retired', null, '', '2020-02-11', 390, 'Fair', 70, null],
    ['ACME-022', 'Laptop', 'HP', 'ProBook 450 G7', 'Demo Office C', 'Demo Office C - Hub', 'Disposed', null, '', '2019-11-20', 1350, 'Poor', 20, null],
    ['ACME-023', 'Mac', 'Apple', 'MacBook Pro 16" Intel', 'Demo Office A', 'Demo Office A - IT Cage', 'Sold', null, '', '2020-09-01', 3400, 'Fair', 60, null],
    ['ACME-DEL-01', 'Peripheral', 'Generic', 'USB-C Dock Gen 1', 'Demo Office A', 'Demo Office A - IT Cage', 'Available', null, '', '2021-03-10', 220, 'Poor', 50, yesterday],
    ['ACME-DEL-02', 'Audio', 'Jabra', 'Evolve2 65 Headset', 'Demo Office B', 'Demo Office B - Studio', 'Broken', null, '', '2022-01-15', 320, 'Poor', 35, twoWeeksAgo],
  ];

  const assets = rawAssets.map(([tag, category, brand, model, site, location, status, staffId, department, purchaseDate, cost, condition, performanceRate, deletedAt], i) => ({
    id: '20000000-0000-4000-8000-' + String(i + 1).padStart(12, '0'),
    tag,
    serial: `ACM-SN-${String(1000 + i * 17)}`,
    category,
    brand,
    model,
    site,
    location,
    department,
    status,
    staffId,
    purchaseDate,
    cost,
    condition,
    verifyRequired: i === 2 || i === 15 ? 'Yes' : '',
    replacementFixing: i === 15 ? 'Battery swap scheduled' : i === 17 ? 'Quoted replacement' : '',
    eventDates: '',
    eventDueDate: i === 15 ? '2027-01-15' : '',
    lastDeviceHealthCheckDate: '2026-11-15',
    performanceRate,
    deviceHealthCheckNote: i === 17 ? 'Mainboard fault diagnosed by IT.' : 'Routine quarterly check completed.',
    notes: i === 0 ? 'Primary creative workstation.' : 'Demo inventory record.',
    journal: i === 0
      ? [
          { id: '30000000-0000-4000-8000-000000000001', at: yesterday, kind: 'upgrade', text: 'Confirmed color profile calibration for studio display.', previousSpec: 'macOS 15', newSpec: 'macOS 15.2 + 64GB RAM verified', reason: 'Creative workload readiness' },
          { id: '30000000-0000-4000-8000-000000000002', at: twoWeeksAgo, kind: 'note', text: 'Initial onboarding intake check passed.', previousSpec: '', newSpec: '', reason: '' },
        ]
      : i === 3
        ? [{ id: '30000000-0000-4000-8000-000000000003', at: lastWeek, kind: 'note', text: 'GPU thermal paste inspected, temps normal under render load.', previousSpec: '', newSpec: '', reason: '' }]
        : [],
    deletedAt,
    updatedAt: deletedAt || now,
  }));

  const changeProposals = [
    {
      logId: 'CL-DEMO01',
      assetId: assets[0].id,
      assetTag: assets[0].tag,
      deviceName: assets[0].model,
      site: assets[0].site,
      reason: 'Direct Asset Assignment',
      status: 'Confirmed & Applied',
      timestamp: yesterday,
      confirmedAt: yesterday,
      requestedBy: 'Demo Admin',
      confirmedBy: 'Demo Admin',
      diffSummary: 'Assigned to: — → Alex Rivera; Status: Available → Checked out',
      fieldsModified: 'Assigned to, Status',
      rawChanges: [
        { field: 'Assigned to', oldValue: '', newValue: 'Alex Rivera' },
        { field: 'Status', oldValue: 'Available', newValue: 'Checked out' },
      ],
      beforeSnapshot: null,
      thread: [
        { id: 'TH-1', author: 'Demo Admin', role: 'Admin', message: 'Handed over at Demo Office A reception.', timestamp: yesterday },
      ],
      threadCount: 1,
    },
    {
      logId: 'CL-DEMO02',
      assetId: assets[15].id,
      assetTag: assets[15].tag,
      deviceName: assets[15].model,
      site: assets[15].site,
      reason: 'Warranty Repair Intake',
      status: 'Pending Review',
      timestamp: now,
      confirmedAt: '',
      requestedBy: 'Marcus Chen',
      confirmedBy: '',
      diffSummary: 'Status: Available → In repair; Replacement/Fixing: — → Battery swap scheduled',
      fieldsModified: 'Status, Replacement/Fixing',
      rawChanges: [
        { field: 'Status', oldValue: 'Available', newValue: 'In repair' },
        { field: 'Replacement/Fixing', oldValue: '', newValue: 'Battery swap scheduled' },
      ],
      beforeSnapshot: null,
      thread: [],
      threadCount: 0,
    },
    {
      logId: 'CL-DEMO03',
      assetId: assets[3].id,
      assetTag: assets[3].tag,
      deviceName: assets[3].model,
      site: assets[3].site,
      reason: 'Direct Asset Edit',
      status: 'Confirmed & Applied',
      timestamp: lastWeek,
      confirmedAt: lastWeek,
      requestedBy: 'Demo Admin',
      confirmedBy: 'Demo Admin',
      diffSummary: 'Location: Demo Office A - IT Cage → Demo Office B - Studio',
      fieldsModified: 'Location',
      rawChanges: [
        { field: 'Location', oldValue: 'Demo Office A - IT Cage', newValue: 'Demo Office B - Studio' },
      ],
      beforeSnapshot: null,
      thread: [],
      threadCount: 0,
    },
    {
      logId: 'CL-DEMO04',
      assetId: assets[17].id,
      assetTag: assets[17].tag,
      deviceName: assets[17].model,
      site: assets[17].site,
      reason: 'Condition Reclassification',
      status: 'Rejected',
      timestamp: twoWeeksAgo,
      confirmedAt: twoWeeksAgo,
      requestedBy: 'Demo Admin',
      confirmedBy: 'Demo Admin',
      diffSummary: 'Status: Broken → Retired (rejected pending disposal quote)',
      fieldsModified: 'Status',
      rawChanges: [
        { field: 'Status', oldValue: 'Broken', newValue: 'Retired' },
      ],
      beforeSnapshot: null,
      thread: [
        { id: 'TH-2', author: 'Demo Admin', role: 'Admin', message: 'Hold until vendor confirms mainboard quote.', timestamp: twoWeeksAgo },
      ],
      threadCount: 1,
    },
    {
      logId: 'CL-DEMO05',
      assetId: assets[10].id,
      assetTag: assets[10].tag,
      deviceName: assets[10].model,
      site: assets[10].site,
      reason: 'Direct Asset Registration',
      status: 'Confirmed & Applied',
      timestamp: yesterday,
      confirmedAt: yesterday,
      requestedBy: 'Demo Admin',
      confirmedBy: 'Demo Admin',
      diffSummary: 'Asset Tag ID: — → ACME-011; Status: — → Available',
      fieldsModified: 'Asset Tag ID, Status',
      rawChanges: [
        { field: 'Asset Tag ID', oldValue: '', newValue: 'ACME-011' },
        { field: 'Status', oldValue: '', newValue: 'Available' },
      ],
      beforeSnapshot: null,
      thread: [],
      threadCount: 0,
    },
    {
      logId: 'CL-DEMO06',
      assetId: assets[4].id,
      assetTag: assets[4].tag,
      deviceName: assets[4].model,
      site: assets[4].site,
      reason: 'Annual Health Check',
      status: 'Confirmed & Applied',
      timestamp: lastWeek,
      confirmedAt: lastWeek,
      requestedBy: 'Hana Sato',
      confirmedBy: 'Demo Admin',
      diffSummary: 'Performance Rate (%): 81 → 84',
      fieldsModified: 'Performance Rate (%)',
      rawChanges: [
        { field: 'Performance Rate (%)', oldValue: '81', newValue: '84' },
      ],
      beforeSnapshot: null,
      thread: [],
      threadCount: 0,
    },
  ];

  const recycleBin = [
    {
      recycleRow: 'RB-DEMO-1',
      logId: 'CL-OLD001',
      logType: 'asset_change_log',
      deletedAt: yesterday,
      deletedBy: 'Demo Admin',
      summary: 'Removed duplicate test edit on ACME-012',
      payload: {
        logId: 'CL-OLD001',
        assetId: assets[11].id,
        assetTag: assets[11].tag,
        deviceName: assets[11].model,
        site: assets[11].site,
        reason: 'Duplicate entry cleanup',
        status: 'Confirmed & Applied',
        timestamp: twoWeeksAgo,
        diffSummary: 'Notes updated',
        fieldsModified: 'Notes',
        rawChanges: [],
        thread: [],
        threadCount: 0,
      },
    },
    {
      recycleRow: 'RB-DEMO-2',
      logId: 'LOG-OLD002',
      logType: 'action_log',
      deletedAt: lastWeek,
      deletedBy: 'Demo Admin',
      summary: 'Archived quarterly stocktake reminder log',
      payload: {
        logId: 'LOG-OLD002',
        title: 'Q3 Stocktake Reminder',
        category: 'Audit',
        status: 'Completed',
        createdAt: twoWeeksAgo,
        description: 'Reminder sent to Demo Office A & B leads.',
      },
    },
  ];

  const hardware = {
    ...structuredClone(DEFAULT_HARDWARE),
    roles: [
      { roleId: 'designer', label: 'Designer', builtIn: true, archived: false },
      { roleId: '3d_designer', label: '3D Designer', builtIn: true, archived: false },
      { roleId: 'qa_traffic', label: 'QA / Traffic', builtIn: true, archived: false },
      { roleId: 'admin_team', label: 'Admin team', builtIn: true, archived: false },
    ],
    policies: {
      designer: { minRamGb: 16, minStorageGb: 512, recommendedRamGb: 32, targetLifeYears: 3, notes: 'Design suite workload' },
      '3d_designer': { minRamGb: 32, minStorageGb: 1000, recommendedRamGb: 64, targetLifeYears: 3, notes: 'GPU rendering workload' },
    },
    titleMappings: {
      'Senior Product Designer': 'designer',
      '3D Motion Designer': '3d_designer',
      'Operations Specialist': 'qa_traffic',
    },
    deviceSpecifications: {
      [assets[0].id]: { cpu: 'Apple M3 Max (16-core)', ramGb: 64, storageGb: 2000, gpu: '40-core GPU', os: 'macOS 15', updatedAt: yesterday },
      [assets[1].id]: { cpu: 'Apple M3 Pro (12-core)', ramGb: 36, storageGb: 1000, gpu: '18-core GPU', os: 'macOS 15', updatedAt: yesterday },
      [assets[3].id]: { cpu: 'Intel Core i9-13900H', ramGb: 64, storageGb: 2000, gpu: 'NVIDIA RTX 3500 Ada', os: 'Windows 11 Pro', updatedAt: lastWeek },
    },
    assessments: {
      [assets[0].id]: { status: 'Meets', summary: 'Exceeds design workload baseline.', assessedAt: yesterday },
      [assets[3].id]: { status: 'Meets', summary: 'RTX GPU verified for 3D motion.', assessedAt: lastWeek },
    },
  };

  return normalizeState({
    schema: 3,
    revision: 12,
    assets,
    staff,
    activity: [
      { id: 'act-1', at: now, action: 'asset.assign', entityId: assets[0].id, label: 'ACME-001' },
      { id: 'act-2', at: yesterday, action: 'asset.create', entityId: assets[10].id, label: 'ACME-011' },
      { id: 'act-3', at: lastWeek, action: 'asset.edit', entityId: assets[3].id, label: 'ACME-004' },
      { id: 'act-4', at: twoWeeksAgo, action: 'staff.offboard', entityId: staff[10].id, label: 'Owen Grant' },
    ],
    receipts: [],
    settings: structuredClone(DEFAULT_SETTINGS),
    changeProposals,
    staffChangeLogs: [
      {
        logId: 'SCL-DEMO01',
        staffId: staff[10].id,
        staffName: staff[10].name,
        email: staff[10].email,
        staffCode: staff[10].staffCode,
        site: staff[10].site,
        department: staff[10].department,
        action: 'OFFBOARD',
        rawChanges: [{ field: 'Status', oldValue: 'Active', newValue: 'Offboarded' }],
        changes: [{ field: 'Status', oldValue: 'Active', newValue: 'Offboarded' }],
        diffSummary: 'Status: Active → Offboarded',
        summary: 'Status: Active → Offboarded',
        timestamp: lastWeek,
        performedBy: 'Demo Admin',
        actor: 'Demo Admin',
      },
      {
        logId: 'SCL-DEMO02',
        staffId: staff[0].id,
        staffName: staff[0].name,
        email: staff[0].email,
        staffCode: staff[0].staffCode,
        site: staff[0].site,
        department: staff[0].department,
        action: 'CREATE',
        rawChanges: [{ field: 'Name', oldValue: '', newValue: staff[0].name }],
        changes: [{ field: 'Name', oldValue: '', newValue: staff[0].name }],
        diffSummary: 'Created staff Alex Rivera',
        summary: 'Created staff Alex Rivera',
        timestamp: twoWeeksAgo,
        performedBy: 'Demo Admin',
        actor: 'Demo Admin',
      },
    ],
    assetNotes: [
      {
        noteId: 'NOTE-DEMO01',
        assetId: assets[15].id,
        assetTag: assets[15].tag,
        status: 'Open',
        category: 'Hardware',
        noteText: 'Battery swelling check requested by studio lead.',
        authorName: 'Marcus Chen',
        authorEmail: 'marcus.chen@acmedemo.example',
        authorRole: 'Staff',
        createdAt: yesterday,
      },
    ],
    actionLogs: [
      {
        logId: 'LOG-DEMO01',
        title: 'Q4 Fleet Audit — Demo Office A',
        category: 'Audit',
        status: 'Open',
        priority: 'Medium',
        site: 'Demo Office A',
        description: 'Verify serial numbers for all monitors in Floor 3.',
        createdAt: yesterday,
        updatedAt: yesterday,
        author: 'Demo Admin',
      },
      {
        logId: 'LOG-DEMO02',
        title: 'Laptop Refresh Planning (FY27)',
        category: 'Procurement',
        status: 'In Progress',
        priority: 'High',
        site: 'Global',
        description: 'Identify End-of-Life laptops older than 3 years.',
        createdAt: lastWeek,
        updatedAt: yesterday,
        author: 'Demo Admin',
      },
    ],
    specialLogs: [
      {
        logId: 'SLOG-DEMO01',
        title: 'Annual Vendor Warranty Review',
        category: 'Compliance',
        status: 'Completed',
        site: 'Global',
        description: 'Renewed AppleCare+ and Dell ProSupport contracts for Acme Demo Corp.',
        createdAt: twoWeeksAgo,
        updatedAt: lastWeek,
        author: 'Demo Admin',
      },
    ],
    logVersions: [],
    dismissedNotifications: [],
    recycleBin,
    reconciliationSessions: [],
    importProfiles: [],
    staffImportSessions: [],
    arianeImportSessions: [],
    hardware,
  });
}

export class Store {
  constructor() {
    this._cache = null;
  }

  _persist(state) {
    this._cache = { revision: state.revision, state: structuredClone(state) };
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      }
    } catch (_) {
      // Ignore storage quota errors while keeping in-memory state intact.
    }
  }

  async read() {
    if (this._cache) {
      return structuredClone(this._cache.state);
    }
    try {
      if (typeof sessionStorage !== 'undefined') {
        const raw = sessionStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          const state = normalizeState(parsed);
          this._cache = { revision: state.revision, state: structuredClone(state) };
          return structuredClone(state);
        }
      }
    } catch (_) {
      // Fall through to fresh seed if sessionStorage is unavailable or corrupt.
    }
    const seeded = createDemoSeedState();
    this._persist(seeded);
    return structuredClone(seeded);
  }

  async seed() {
    return this.read();
  }

  async reset() {
    this._cache = null;
    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch (_) {
      // Ignore storage errors.
    }
    const seeded = createDemoSeedState();
    this._persist(seeded);
    return structuredClone(seeded);
  }

  async view(requestId = null) {
    const s = await this.read();
    const r = requestId ? receiptFor(s, requestId) : null;
    return { ...publicState(s), receipt: r ? { id: r.id, revision: r.revision, entityId: r.entityId } : null };
  }

  async mutate(envelope, opts = {}) {
    validateEnvelope(envelope);
    const initial = await this.read();
    const next = chooseMutation(initial, envelope, undefined, opts);
    const response = (out) => ({
      state: publicState(out.state),
      receipt: { id: out.receipt.id, revision: out.receipt.revision, entityId: out.receipt.entityId },
      replay: out.replay,
    });
    if (next.replay) return response(next);
    if (next.state.revision <= initial.revision) {
      throw new DomainError('REVISION_CONFLICT', 409);
    }
    this._persist(next.state);
    return response(next);
  }

  async reserveLogin() { return true; }
  async resetLogin() { return undefined; }
  async createSession() { return 'demo-session-token'; }
  async sessionValid() { return true; }
  async revokeSession() { return undefined; }
  async pruneExpiredSessions() { return 0; }
}
