import type { RosterRecord } from '../types';

export interface SampleStudentSeed {
  uid: string;
  name: string;
  studentId: string;
  course: string;
  yearLevel: string;
  email: string;
  verified: boolean;
}

export const SAMPLE_ROSTER: RosterRecord[] = [
  { studentId: '2023-00104', name: 'Elena Marie Reyes', course: 'BS Computer Science', yearLevel: '4th Year' },
  { studentId: '2023-00218', name: 'Marco Antonio Villanueva', course: 'BS Information Technology', yearLevel: '4th Year' },
  { studentId: '2024-00101', name: 'Maria Clara Santos', course: 'BS Computer Science', yearLevel: '3rd Year' },
  { studentId: '2024-00342', name: 'Rafael Luis Mendoza', course: 'BS Accountancy', yearLevel: '3rd Year' },
  { studentId: '2024-00519', name: 'Camille Joy Bautista', course: 'BS Nursing', yearLevel: '3rd Year' },
  { studentId: '2025-00087', name: 'Joshua Miguel Cruz', course: 'BS Civil Engineering', yearLevel: '2nd Year' },
  { studentId: '2025-00412', name: 'Sofia Isabel Navarro', course: 'BA Communication', yearLevel: '2nd Year' },
  { studentId: '2026-00155', name: 'Daniel Paolo Aquino', course: 'BS Psychology', yearLevel: '1st Year' },
];

export const SAMPLE_STUDENTS: SampleStudentSeed[] = [
  {
    uid: 'demo-student-01',
    name: 'Elena Marie Reyes',
    studentId: '2023-00104',
    course: 'BS Computer Science',
    yearLevel: '4th Year',
    email: 'elena.reyes@university.edu.ph',
    verified: true,
  },
  {
    uid: 'demo-student-02',
    name: 'Marco Antonio Villanueva',
    studentId: '2023-00218',
    course: 'BS Information Technology',
    yearLevel: '4th Year',
    email: 'marco.villanueva@university.edu.ph',
    verified: true,
  },
  {
    uid: 'demo-student-03',
    name: 'Maria Clara Santos',
    studentId: '2024-00101',
    course: 'BS Computer Science',
    yearLevel: '3rd Year',
    email: 'maria.santos@university.edu.ph',
    verified: false,
  },
  {
    uid: 'demo-student-04',
    name: 'Rafael Luis Mendoza',
    studentId: '2024-00342',
    course: 'BS Accountancy',
    yearLevel: '3rd Year',
    email: 'rafael.mendoza@university.edu.ph',
    verified: false,
  },
  {
    uid: 'demo-student-05',
    name: 'Camille Joy Bautista',
    studentId: '2024-00519',
    course: 'BS Nursing',
    yearLevel: '3rd Year',
    email: 'camille.bautista@university.edu.ph',
    verified: false,
  },
  {
    uid: 'demo-student-06',
    name: 'Joshua Miguel Cruz',
    studentId: '2025-00087',
    course: 'BS Civil Engineering',
    yearLevel: '2nd Year',
    email: 'joshua.cruz@university.edu.ph',
    verified: false,
  },
  {
    // Intentional roster mismatch for anti-fraud demo
    uid: 'demo-student-07',
    name: 'Sofia Navarro-Lim',
    studentId: '2025-00412',
    course: 'BS Architecture',
    yearLevel: '2nd Year',
    email: 'sofia.lim@university.edu.ph',
    verified: false,
  },
  {
    // Intentional unlisted ID for anti-fraud demo
    uid: 'demo-student-08',
    name: 'Kevin Tan',
    studentId: '2026-99999',
    course: 'BS Business Administration',
    yearLevel: '1st Year',
    email: 'kevin.tan@university.edu.ph',
    verified: false,
  },
];

export const SAMPLE_ROSTER_CSV = [
  'studentId,name,course,yearLevel',
  ...SAMPLE_ROSTER.map(
    (r) => `${r.studentId},"${r.name}","${r.course}","${r.yearLevel ?? ''}"`
  ),
].join('\n');

export function parseRosterCsv(csvText: string): RosterRecord[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) return [];

  const records: RosterRecord[] = [];
  const startIndex = lines[0].toLowerCase().includes('studentid') ? 1 : 0;

  for (let i = startIndex; i < lines.length; i++) {
    const cols: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let j = 0; j < lines[i].length; j++) {
      const ch = lines[i][j];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        cols.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    cols.push(current.trim());

    const studentId = (cols[0] ?? '').toUpperCase();
    const name = cols[1] ?? '';
    const course = cols[2] ?? '';
    const yearLevel = cols[3] ?? '';

    if (studentId && name && course) {
      records.push({
        studentId,
        name,
        course,
        ...(yearLevel ? { yearLevel } : {}),
      });
    }
  }

  return records;
}
