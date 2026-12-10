import type { Bootstrap, WorkspaceDetails } from './product/server/workspaces'
import type { CompanyData } from './product/server/company'
import type { EmployeeDetail } from './product/server/employee-detail'
import type { DirectoryEmployee } from './product/server/directory'
import { emptyCompanyProfile, type PolicyView } from './product/shared/company'
import { emptyEmployee } from './product/shared/employee-input'

export const studioCity = 'Amsterdam'
export const studioTimeZone = 'Europe/Amsterdam'

// One fictional studio. IDs tie directory, reporting lines, schedules and operational records together.
const roster = [
  ['Emma', 'de Vries', 'Studio Operations', 'People Operations Lead', 'p02', '2022-08-15', '005'],
  ['Thomas', 'Vermeer', 'Studio Operations', 'Managing Partner', '', '2020-03-02', '001'],
  ['Clara', 'Moreau', 'Strategy', 'Strategy Director', 'p02', '2020-05-11', '002'],
  ['Felix', 'Weber', 'Design', 'Design Director', 'p02', '2020-06-08', '003'],
  ['Sofia', 'Rossi', 'Client Services', 'Client Services Lead', 'p02', '2021-10-18', '004'],
  ['Freja', 'Holm', 'Design', 'Senior Product Designer', 'p04', '2022-12-05', '006'],
  ['Hugo', 'Laurent', 'Strategy', 'Senior Researcher', 'p03', '2023-02-13', '007'],
  ['Elise', 'Janssen', 'Client Services', 'Account Director', 'p05', '2023-08-07', '008'],
  ['Leo', 'Fischer', 'Design', 'Visual Designer', 'p04', '2023-10-16', '009'],
  ['Anna', 'Novak', 'Studio Operations', 'Finance Officer', 'p02', '2024-01-08', '010'],
  ['Lucia', 'Costa', 'Strategy', 'Service Strategist', 'p03', '2024-04-22', '011'],
  ['Oscar', 'Lindberg', 'Design', 'Interaction Designer', 'p04', '2024-08-12', '012'],
  ['Emilia', 'Kowalska', 'Client Services', 'Project Producer', 'p05', '2025-01-13', '013'],
  ['Max', 'Becker', 'Design', 'Design Technologist', 'p04', '2025-06-02', '014'],
  ['Alice', 'Martin', 'Strategy', 'Research Associate', 'p03', '2026-01-12', '015'],
  ['Nina', 'Visser', 'Studio Operations', 'Studio Coordinator', 'p01', '2026-06-15', '016'],
] as const
const departmentDefinitions = [
  ['Studio Operations', 'p01', 'People, finance and day-to-day support for our studio.'],
  ['Strategy', 'p03', 'Field research, customer insight and service strategy.'],
  ['Design', 'p04', 'Product, brand and interaction design from concept through delivery.'],
  ['Client Services', 'p05', 'Client partnerships, project planning and delivery coordination.'],
] as const
export const departments = departmentDefinitions.map(([name, managerId, description], i) => ({
  id: `dept-${i + 1}`,
  name,
  managerId,
  description,
}))
const workingHours = `${studioCity} studio hours`
const id = 'acme'
const createdAt = new Date('2020-03-02T09:00:00Z')
export const people = roster.map(
  ([firstName, lastName, department, title, managerId, startDate, number], index) => {
    const memberId = `p${String(index + 1).padStart(2, '0')}`
    const role: DirectoryEmployee['role'] =
      index === 0 ? 'admin' : index <= 4 ? 'manager' : 'employee'
    const employmentType: NonNullable<DirectoryEmployee['employmentType']> =
      memberId === 'p14' ? 'Contract' : memberId === 'p15' ? 'Part-time' : 'Full-time'
    return {
      id: memberId,
      memberId,
      userId: memberId,
      recordId: memberId,
      workspaceId: id,
      name: `${firstName} ${lastName}`,
      firstName,
      lastName,
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase().replaceAll(' ', '.')}@acme.example`,
      department,
      departmentId: departments.find((d) => d.name === department)!.id,
      title,
      jobTitle: title,
      managerId,
      reportingManagerId: managerId,
      startDate,
      employmentType,
      employeeNumber: 'AC-' + number,
      role,
      avatarKey: `demo-portraits/${memberId}.webp`,
      workSchedule: memberId === 'p15' ? 'Research · three days' : workingHours,
      profileCompleted: true,
      status: 'active' as const,
      phone: '',
      birthDate: null,
      birthPlace: '',
      createdAt: new Date(startDate + 'T09:00:00Z'),
      updatedAt: new Date(startDate + 'T09:00:00Z'),
    }
  },
)
const workspace = {
  id,
  slug: id,
  name: 'Acme',
  description: `An independent ${studioCity} consultancy bringing strategy, research and design together to build useful services.`,
  country: 'Netherlands',
  industry: 'Design & Consulting',
  timeZone: studioTimeZone,
  managersEnabled: true,
  managerPermissions: [],
  logoKey: 'demo-brand/acme.svg',
  createdBy: 'p02',
  createdAt,
  updatedAt: createdAt,
}
export const workspaceData: WorkspaceDetails = {
  workspace,
  employee: people[0],
  employees: people,
  welcomeSeenAt: createdAt,
  invitations: [],
  permissions: { admin: true, invite: false, remove: false },
}
export const viewer: Bootstrap = {
  user: { id: people[0].userId, email: people[0].email, name: people[0].name },
  workspaces: [
    {
      id,
      name: workspace.name,
      slug: workspace.slug,
      role: people[0].role,
      profileCompleted: true,
    },
  ],
}
const faq = [
  [
    'Studio life',
    'Which days does the team work from the studio?',
    'Tuesday and Thursday are our shared studio days. Your project team can agree on other in-person days for workshops or client reviews.',
  ],
  [
    'Ways of working',
    'How do I hand over a project before leave?',
    'Update the project brief, name a cover person and walk them through open decisions. Let your producer know who will handle client questions.',
  ],
  [
    'Studio life',
    'Where do new team members start?',
    `Read the Studio handbook, meet your project buddy and schedule a first-week check-in with ${people[0].firstName} in Studio Operations.`,
  ],
  [
    'Ways of working',
    'When do we share work in progress?',
    'Design and Strategy meet on Thursday afternoons for an open critique. Bring one question and a small piece of work that the team can give feedback on.',
  ],
]
const company: CompanyData = {
  version: 1,
  admin: false,
  people,
  departments,
  profile: {
    ...emptyCompanyProfile,
    ...workspace,
    companySize: '11–50 employees',
    addressCountry: workspace.country,
    city: studioCity,
    province: 'North Holland',
    address: 'Studio 3, Westerdok',
    zipCode: '1013 BH',
    currency: 'EUR',
    email: 'studio@acme.example',
    founded: '2020',
    vision: 'Make everyday services easier to use across Europe.',
    mission:
      'Bring researchers, designers and client teams together to turn field insights into practical improvements.',
  },
  schedules: [workingHours, 'Research · three days'].map((name, i) => ({
    id: 'schedule-' + (i + 1),
    name,
    isDefault: i === 0,
    timeZone: workspace.timeZone,
    days: Array.from({ length: 7 }, (_, day) => ({
      day,
      enabled: i === 0 ? day > 0 && day < 6 : [1, 3, 5].includes(day),
      start: '09:00',
      end: '18:00',
      breakType: 'Fixed' as const,
      breakStart: '12:00',
      breakEnd: '13:00',
      breakMinutes: 60,
      lateMinutes: 10,
    })),
  })),
  topics: ['Studio life', 'Ways of working'],
  questions: faq.map(([topic, question, answer], i) => ({
    id: 'faq-' + i,
    topic,
    question,
    answer,
  })),
}
export const studioSchedule = company.schedules[0]
export const studioDepartments = departments
export const researchSchedule = company.schedules[1]
const policySections = [
  {
    title: 'Studio handbook',
    chapters: [
      [
        'Welcome to Acme',
        `We are a studio of researchers, designers and producers based in ${studioCity}. Your project lead sets up your first client briefing and pairs you with a studio buddy.`,
      ],
      [
        'Our working week',
        `Studio hours are 09:00–18:00 ${studioCity} time, with lunch from 12:00–13:00. Tuesday and Thursday are shared studio days. Check your assigned schedule for your working days.`,
      ],
      [
        'Getting support',
        `Ask your department lead about project priorities. ${people[0].firstName} and ${people[15].firstName} in Studio Operations can help with onboarding, schedules and leave.`,
      ],
    ],
  },
  {
    title: 'Research fieldwork guide',
    chapters: [
      [
        'Before a field visit',
        'Confirm the session plan with the researcher and producer. Share the meeting point and transport plan with the team before you travel.',
      ],
      [
        'Working with participants',
        'Explain the purpose of the visit and request consent before recording. Participants can pause the session or withdraw at any time.',
      ],
      [
        'After the session',
        'Debrief with your research partner the same day. Store anonymised notes in the project folder and share the main observations at the next team review.',
      ],
    ],
  },
]
const policies: PolicyView[] = policySections.map(({ title, chapters }, index) => ({
  id: `a3000000-0000-4000-8000-00000000000${index + 1}`,
  version: 1,
  published: true,
  hasChanges: false,
  departments: [],
  canEdit: false,
  updatedAt: '2026-10-21T08:30:00Z',
  document: {
    title,
    chapters: chapters.map(([caption, paragraph], n) => ({
      id: `chapter-${index + 1}-${n + 1}`,
      title: caption,
      content: {
        type: 'doc',
        content: [{ type: 'paragraph', content: [{ type: 'text', text: paragraph }] }],
      },
    })),
  },
}))
export function handlePeople(path: string, method = 'GET', _body?: unknown): unknown {
  if (method.toUpperCase() !== 'GET') return undefined
  const url = new URL(path, 'https://preview.rekann.app/')
  const key = url.pathname.replace(/^\/(?:api\/app\/)?/, '')
  switch (key) {
    case 'directory':
      return people
    case 'company':
      return company
    case 'company/policies':
      return policies
    case 'company/policy':
      return policies.find((policy) => policy.id === url.searchParams.get('id'))
    case 'employee/detail': {
      const person = people.find((p) => p.id === url.searchParams.get('id'))
      if (!person) return undefined
      const detail: Omit<EmployeeDetail, 'invite'> & { invite: null } = {
        id: person.id,
        memberId: person.id,
        fields: {
          ...emptyEmployee,
          fullName: person.name,
          email: person.email,
          employeeNumber: person.employeeNumber,
          employmentType: person.employmentType,
          jobTitle: person.jobTitle,
          startDate: person.startDate,
          reportingManagerId: person.managerId,
          department: person.department,
          workSchedule: person.workSchedule,
          workLocation: `${studioCity} studio`,
          role: person.role === 'manager' ? 'manager' : 'employee',
        },
        status: 'ready',
        avatarKey: person.avatarKey,
        version: 1,
        inactive: false,
        accountActive: true,
        invite: null,
        additionalContact: null,
        role: person.role,
        permissions: { edit: false, private: false, self: false, admin: false, review: false },
      }
      return detail
    }
    default:
      return undefined
  }
}

export const previewPolicyIds = policies.map((p) => p.id)
