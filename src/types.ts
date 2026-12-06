// Data model for Semester at a Glance (AMS 1910, Group 2).
// Tables follow the Phase 2 data dictionary; dates, titles and the Final Exam
// come from the Phase 3/4 assessment_schedule.csv.

export type CourseId = string;
export type StudentId = string;

/** Assessment code inside a course, e.g. A1, Q1, MID, FIN, PART. */
export type AssessmentCode = 'A1' | 'Q1' | 'A2' | 'MID' | 'A3' | 'Q2' | 'Q3' | 'FIN' | 'PART';

export type Category = 'Assignment' | 'Quiz' | 'Midterm' | 'Final' | 'Participation';

export type GradeStatus = 'Graded' | 'Missing' | 'Pending';

export interface Student {
  id: StudentId;
  program: string;
  admissionPct: number;
}

export interface Course {
  id: CourseId;
  name: string;
  /** Short label used across the dashboard (e.g. "Prob. and Stats"). */
  short: string;
  credits: number;
}

export interface Enrollment {
  id: string;
  studentId: StudentId;
  courseId: CourseId;
  section: number;
  instructorId: string;
  attendancePct: number;
  studyHours: number;
}

export interface Assessment {
  /** Phase 2 key, e.g. MATH1101-A1 (Final Project key MATH1101-PROJ maps to code FIN). */
  key: string;
  courseId: CourseId;
  code: AssessmentCode;
  title: string;
  category: Category;
  weightPct: number;
  maxScore: number;
  /** ISO date (YYYY-MM-DD) or null when no date applies (Participation). */
  dueDate: string | null;
  /** Status at the snapshot, from the schedule. */
  snapshotStatus: 'graded' | 'pending' | 'ongoing';
  /** Order inside the course, used for trend lines. */
  order: number;
}

export interface Grade {
  id: string;
  enrollmentId: string;
  assessmentKey: string;
  score: number | null;
  status: GradeStatus;
}

/** One assessment result for one enrollment, joined with its assessment. */
export interface ItemResult {
  assessment: Assessment;
  score: number | null;
  /** score / maxScore * 100, null if not graded. */
  pct: number | null;
  status: GradeStatus;
}

/** Everything the dashboard needs about one student in one course. */
export interface CourseResult {
  enrollment: Enrollment;
  course: Course;
  items: ItemResult[];
  /** Sum of weights of graded items that have a score. */
  gradedWeight: number;
  /** Sum of weights of items with status Missing (excluded, never zero). */
  missingWeight: number;
  /** Sum of weights still pending. */
  weightLeft: number;
  /** Sum of pct * weight / 100 over graded items: points earned out of 100. */
  earned: number;
  /** earned / gradedWeight * 100, null when nothing is graded. */
  standing: number | null;
  gradedCount: number;
  pendingCount: number;
}

export interface Distribution {
  n: number;
  mean: number;
  median: number;
  q1: number;
  q3: number;
  min: number;
  max: number;
  sd: number;
}

export interface CourseStats {
  courseId: CourseId;
  standing: Distribution;
  /** Class mean percentage for each assessment code that has grades. */
  itemMean: Partial<Record<AssessmentCode, number>>;
  /** Class mean percentage per category (graded categories only). */
  categoryMean: Partial<Record<Category, number>>;
  attendanceMean: number;
}

export interface Model {
  snapshot: string;
  students: Student[];
  studentById: Map<StudentId, Student>;
  courses: Course[];
  courseById: Map<CourseId, Course>;
  enrollments: Enrollment[];
  assessments: Assessment[];
  assessmentsByCourse: Map<CourseId, Assessment[]>;
  /** studentId -> courseId -> result */
  results: Map<StudentId, Map<CourseId, CourseResult>>;
  /** All results, one per enrollment. */
  allResults: CourseResult[];
  courseStats: Map<CourseId, CourseStats>;
}

export interface RawFiles {
  students: string;
  courses: string;
  enrollment: string;
  assessments: string;
  grades: string;
  schedule: string;
}
