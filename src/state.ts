// App state and hash routing. The URL keeps the page, the student and the course,
// so any student's dashboard can be bookmarked or shared (e.g. #/courses/S0120/MATH1140).
import { DEFAULT_TARGET } from './metrics';
import type { Category, CourseId, StudentId } from './types';

export type Role = 'student' | 'instructor' | 'faculty';
export type StudentPage = 'overview' | 'courses' | 'grades' | 'schedule' | 'compare';
export type Page = StudentPage | 'instructor' | 'faculty' | 'login';
export type Scenario = 'same' | 'better' | 'worse';
export type SortDir = 'asc' | 'desc';

export interface State {
  page: Page;
  studentId: StudentId;
  courseId: CourseId;
  /** Target grade for the score-needed calculator and the goal line. */
  target: number;
  scenario: Scenario;
  /** Assessment shown in the My Courses drill-down; null = the latest graded one. */
  drillItem: string | null;
  gradesSort: { key: string; dir: SortDir };
  itemsCourse: 'all' | CourseId;
  itemsCategory: 'all' | Category;
  itemsSort: { key: string; dir: SortDir };
  overviewRange: 7 | 14;
  scheduleRange: 7 | 14;
  compareScope: 'class' | 'section';
  instCourse: CourseId;
  instSection: number;
  facultyProgram: 'all' | string;
  pickerOpen: boolean;
  pickerQuery: string;
  pickerFilter: 'all' | 'attention';
  loginId: string;
  /** Set when an instructor is viewing a student's pages (read-only). */
  viewFrom: { course: CourseId; section: number } | null;
  loginError: string;
}

export const STUDENT_PAGES: { id: StudentPage; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'courses', label: 'My Courses' },
  { id: 'grades', label: 'Grades' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'compare', label: 'Compare' },
];

export function roleOf(page: Page): Role {
  return page === 'instructor' ? 'instructor' : page === 'faculty' ? 'faculty' : 'student';
}

export function initialState(defaults: { studentId: StudentId; courseId: CourseId }): State {
  return {
    page: 'overview',
    studentId: defaults.studentId,
    courseId: defaults.courseId,
    target: DEFAULT_TARGET,
    scenario: 'same',
    drillItem: null,
    gradesSort: { key: 'course', dir: 'asc' },
    itemsCourse: 'all',
    itemsCategory: 'all',
    itemsSort: { key: 'due', dir: 'asc' },
    overviewRange: 14,
    scheduleRange: 7,
    compareScope: 'class',
    instCourse: defaults.courseId,
    instSection: 1,
    facultyProgram: 'all',
    pickerOpen: false,
    pickerQuery: '',
    pickerFilter: 'all',
    loginId: '',
    viewFrom: null,
    loginError: '',
  };
}

const PAGES: Page[] = ['overview', 'courses', 'grades', 'schedule', 'compare', 'instructor', 'faculty', 'login'];

/** Reads page/student/course from the hash into the state. Unknown parts keep their current values. */
export function readHash(
  hash: string,
  state: State,
  valid: { student: (id: string) => boolean; course: (id: string) => boolean; section: (c: string, s: number) => boolean },
): State {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const page = PAGES.includes(parts[0] as Page) ? (parts[0] as Page) : state.page;
  const next: State = { ...state, page };
  if (page === 'instructor') {
    if (parts[1] && valid.course(parts[1])) next.instCourse = parts[1];
    const sec = Number(parts[2]);
    if (Number.isInteger(sec) && valid.section(next.instCourse, sec)) next.instSection = sec;
  } else if (page !== 'faculty' && page !== 'login') {
    if (parts[1] && valid.student(parts[1].toUpperCase())) next.studentId = parts[1].toUpperCase();
    let rest = parts.slice(2);
    if (page === 'courses' && rest[0] && valid.course(rest[0])) {
      next.courseId = rest[0];
      rest = rest.slice(1);
    }
    // Instructor "view as student": .../from/<course>/<section>
    const sec = Number(rest[2]);
    next.viewFrom =
      rest[0] === 'from' && rest[1] && valid.course(rest[1]) && Number.isInteger(sec) && valid.section(rest[1], sec)
        ? { course: rest[1], section: sec }
        : null;
  } else {
    next.viewFrom = null;
  }
  return next;
}

function from(s: State): string {
  return s.viewFrom ? `/from/${s.viewFrom.course}/${s.viewFrom.section}` : '';
}

export function toHash(s: State): string {
  switch (s.page) {
    case 'instructor':
      return `#/instructor/${s.instCourse}/${s.instSection}`;
    case 'faculty':
      return '#/faculty';
    case 'login':
      return '#/login';
    case 'courses':
      return `#/courses/${s.studentId}/${s.courseId}${from(s)}`;
    default:
      return `#/${s.page}/${s.studentId}${from(s)}`;
  }
}
