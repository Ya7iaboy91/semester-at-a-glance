// Bundles the dataset with the app. Edit the CSVs in /data and rebuild to refresh the dashboard.
import students from '../data/Students.csv?raw';
import courses from '../data/Courses.csv?raw';
import enrollment from '../data/Enrollment.csv?raw';
import assessments from '../data/Assessments.csv?raw';
import grades from '../data/Grades.csv?raw';
import schedule from '../data/assessment_schedule.csv?raw';
import { buildModel } from './data';
import type { Model } from './types';

export function loadModel(): Model {
  return buildModel({ students, courses, enrollment, assessments, grades, schedule });
}
