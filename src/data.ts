// Builds the in-memory model from the Phase 2 cleaned tables and the Phase 3/4 schedule.
import { num, parseCsv, req } from './csv';
import { buildCourseStats, SNAPSHOT, standingOf } from './metrics';
import type {
  Assessment,
  AssessmentCode,
  Category,
  Course,
  CourseId,
  CourseResult,
  CourseStats,
  Enrollment,
  Grade,
  GradeStatus,
  ItemResult,
  Model,
  RawFiles,
  Student,
  StudentId,
} from './types';

/** Short course labels used in the Phase 4 mockups and the Phase 5 screenshots. */
export const COURSE_SHORT: Record<CourseId, string> = {
  MATH1101: 'Calculus I',
  MATH1120: 'Linear Algebra',
  MATH1130: 'Discrete Math',
  MATH1140: 'Prob. and Stats',
  MATH1150: 'Math Modeling',
};

/** Phase 2 assessment code -> Phase 3/4 schedule code (Final Project became the Final Exam). */
const CODE_MAP: Record<string, AssessmentCode> = {
  A1: 'A1',
  Q1: 'Q1',
  A2: 'A2',
  A3: 'A3',
  Q2: 'Q2',
  Q3: 'Q3',
  MID: 'MID',
  PROJ: 'FIN',
  FIN: 'FIN',
  PART: 'PART',
};

const CATEGORY_MAP: Record<string, Category> = {
  Assignment: 'Assignment',
  Quiz: 'Quiz',
  Midterm: 'Midterm',
  Exam: 'Midterm',
  Final: 'Final',
  Project: 'Final',
  Participation: 'Participation',
};

const ORDER: AssessmentCode[] = ['A1', 'Q1', 'A2', 'MID', 'A3', 'Q2', 'Q3', 'FIN', 'PART'];

export function buildModel(raw: RawFiles): Model {
  // Students
  const students: Student[] = parseCsv(raw.students).map((r) => ({
    id: r.student_id,
    program: r.program,
    admissionPct: req(r.admission_score_pct, 'admission_score_pct'),
  }));
  const studentById = new Map(students.map((s) => [s.id, s]));

  // Courses
  const courses: Course[] = parseCsv(raw.courses).map((r) => ({
    id: r.course_id,
    name: r.course_name,
    short: COURSE_SHORT[r.course_id] ?? r.course_name,
    credits: req(r.credits, 'credits'),
  }));
  const courseById = new Map(courses.map((c) => [c.id, c]));

  // Enrollment
  const enrollments: Enrollment[] = parseCsv(raw.enrollment).map((r) => ({
    id: r.enrollment_id,
    studentId: r.student_id,
    courseId: r.course_id,
    section: req(r.section, 'section'),
    instructorId: r.instructor_id,
    attendancePct: req(r.attendance_pct, 'attendance_pct'),
    studyHours: req(r.weekly_study_hours, 'weekly_study_hours'),
  }));
  const enrollmentById = new Map(enrollments.map((e) => [e.id, e]));

  // Schedule (Phase 3/4): dates, titles, final exam
  const schedule = new Map<string, Record<string, string>>();
  for (const r of parseCsv(raw.schedule)) schedule.set(`${r.course_id}-${r.assessment_id}`, r);

  // Assessments (Phase 2) joined with the schedule
  const assessments: Assessment[] = parseCsv(raw.assessments).map((r) => {
    const rawCode = r.assessment_id.split('-')[1];
    const code = CODE_MAP[rawCode];
    if (!code) throw new Error(`Unknown assessment code ${r.assessment_id}`);
    const sched = schedule.get(`${r.course_id}-${code}`);
    const statusRaw = (sched?.status ?? r.snapshot_status).toLowerCase();
    const snapshotStatus: Assessment['snapshotStatus'] =
      statusRaw === 'graded' ? 'graded' : statusRaw === 'ongoing' ? 'ongoing' : code === 'PART' ? 'ongoing' : 'pending';
    const weight = req(r.weight_pct, 'weight_pct');
    if (sched && Number(sched.weight_pct) !== weight) {
      throw new Error(`Weight mismatch for ${r.assessment_id}: ${weight} vs ${sched.weight_pct}`);
    }
    return {
      key: r.assessment_id,
      courseId: r.course_id,
      code,
      title: sched?.assessment_name ?? r.title,
      category: CATEGORY_MAP[sched?.category ?? r.category] ?? 'Assignment',
      weightPct: weight,
      maxScore: req(r.max_score, 'max_score'),
      dueDate: (sched?.due_date || r.due_date) || null,
      snapshotStatus,
      order: ORDER.indexOf(code),
    };
  });
  const assessmentByKey = new Map(assessments.map((a) => [a.key, a]));
  const assessmentsByCourse = new Map<CourseId, Assessment[]>();
  for (const a of assessments) {
    const list = assessmentsByCourse.get(a.courseId) ?? [];
    list.push(a);
    assessmentsByCourse.set(a.courseId, list);
  }
  for (const list of assessmentsByCourse.values()) list.sort((a, b) => a.order - b.order);

  // Grades
  const grades: Grade[] = parseCsv(raw.grades).map((r) => ({
    id: r.grade_id,
    enrollmentId: r.enrollment_id,
    assessmentKey: r.assessment_id,
    score: num(r.raw_score),
    status: r.status as GradeStatus,
  }));
  const gradesByEnrollment = new Map<string, Grade[]>();
  for (const g of grades) {
    const list = gradesByEnrollment.get(g.enrollmentId) ?? [];
    list.push(g);
    gradesByEnrollment.set(g.enrollmentId, list);
  }

  // Results per enrollment
  const allResults: CourseResult[] = [];
  const results = new Map<StudentId, Map<CourseId, CourseResult>>();
  for (const e of enrollments) {
    const course = courseById.get(e.courseId);
    if (!course) throw new Error(`Enrollment ${e.id} points to unknown course ${e.courseId}`);
    const items: ItemResult[] = (gradesByEnrollment.get(e.id) ?? [])
      .map((g) => {
        const a = assessmentByKey.get(g.assessmentKey);
        if (!a) throw new Error(`Grade ${g.id} points to unknown assessment ${g.assessmentKey}`);
        const status: GradeStatus = g.status === 'Graded' && g.score === null ? 'Missing' : g.status;
        return {
          assessment: a,
          score: g.score,
          pct: status === 'Graded' && g.score !== null ? (g.score / a.maxScore) * 100 : null,
          status,
        };
      })
      .sort((x, y) => x.assessment.order - y.assessment.order);

    let gradedWeight = 0;
    let missingWeight = 0;
    let weightLeft = 0;
    let earned = 0;
    let gradedCount = 0;
    let pendingCount = 0;
    for (const it of items) {
      const w = it.assessment.weightPct;
      if (it.status === 'Graded' && it.pct !== null) {
        gradedWeight += w;
        earned += (it.pct * w) / 100;
        gradedCount++;
      } else if (it.status === 'Missing') {
        missingWeight += w;
      } else {
        weightLeft += w;
        pendingCount++;
      }
    }
    const result: CourseResult = {
      enrollment: e,
      course,
      items,
      gradedWeight,
      missingWeight,
      weightLeft,
      earned,
      standing: null,
      gradedCount,
      pendingCount,
    };
    result.standing = standingOf(result);
    allResults.push(result);
    const byCourse = results.get(e.studentId) ?? new Map<CourseId, CourseResult>();
    byCourse.set(e.courseId, result);
    results.set(e.studentId, byCourse);
  }

  const courseStats = new Map<CourseId, CourseStats>();
  for (const c of courses) courseStats.set(c.id, buildCourseStats(allResults, c.id));

  // Sanity: every enrollment must link to a known student
  for (const e of enrollmentById.values()) {
    if (!studentById.has(e.studentId)) throw new Error(`Enrollment ${e.id} points to unknown student ${e.studentId}`);
  }

  return {
    snapshot: SNAPSHOT,
    students,
    studentById,
    courses,
    courseById,
    enrollments,
    assessments,
    assessmentsByCourse,
    results,
    allResults,
    courseStats,
  };
}
